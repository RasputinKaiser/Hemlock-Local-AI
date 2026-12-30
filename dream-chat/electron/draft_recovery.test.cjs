'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {Station}=require('./station_host.cjs');

function profile(t){
 const p=fs.mkdtempSync(path.join(os.tmpdir(),'Hemlock-typing-'));
 const sessions=[];
 t.after(()=>{
   for(const h of sessions){h.enabled=false;clearTimeout(h.flush)}
   if(path.dirname(p)!==os.tmpdir()||!/^Hemlock-typing-[a-zA-Z0-9]{6}$/.test(path.basename(p)))throw Error('fixture');
   fs.rmSync(p,{recursive:true,force:true,maxRetries:5,retryDelay:80});
 });
 const full=path.join(p,'workspace.json'),journal=path.join(p,'drafts.pending.json');
 const boot=(more={})=>{
  const state=new Station({profile:p,training:async()=>({runs:[]}),provider:async()=>assert.fail('no models'),...more});
  sessions.push(state);return state;
 };
 return {p,full,journal,boot};
}
function listen(f){
 const events=[];
 const log=x=>events.push(structuredClone(x));
 const h=f.boot({notify:log,notifyDraft:log});
 async function flushed(){
  for(let i=0;i<120;i++){if(events.length)return events.shift();await new Promise(resolve=>setTimeout(resolve,10))}
  throw Error('No update');
 }
 return {h,flushed,events};
}
const type=(h,text)=>h.command('draft',{id:'artifact',value:{base:0,name:'brief.txt',text,dirty:true}});
const body=h=>h.drafts.find(r=>r.id==='artifact')?.value.text;
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));

test('One committed frame per burst, no archive or documents, restart before and after consolidation',async t=>{
 const f=profile(t),{h,flushed,events}=listen(f);
 h.save();const whole=fs.readFileSync(f.full),base=h.version;
 await type(h,'a');await type(h,'b');await type(h,'c');
 const patch=await flushed();
 assert.equal(patch.kind,'drafts');
 assert.deepEqual(Object.keys(patch).sort(),['base','drafts','kind','version']);
 assert.equal(patch.base,base);assert.equal(patch.version,h.version);
 assert.equal(patch.drafts[0].value.text,'c');
 assert.deepEqual(fs.readFileSync(f.full),whole);
 assert.equal(body(f.boot()),'c');assert.equal(events.length,0);
 await h.shutdown();
 assert.equal(body(f.boot()),'c');
 assert.equal(read(f.full).drafts[0].value.text,'c');
 assert.equal(fs.existsSync(f.journal),false);
});
test('Any non-draft event in the same timer wins, including a later window change',async t=>{
 const f=profile(t),{h,flushed}=listen(f);h.save();
 for(const reverse of [true,false]){
   const a=()=>type(h,'work '+reverse),b=()=>h.command('setting',{name:'contrast',value:reverse});
   if(reverse){await b();await a()}else{await a();await b()}
   const state=await flushed();
   assert.ok(state.documents&&state.settings);assert.equal(state.settings.contrast,reverse);
   assert.equal(body(f.boot()),'work '+reverse);assert.equal(fs.existsSync(f.journal),false);
 }
});
test('An unmodified older profile upgrades on its next durable save and preserves old drafts',async t=>{
 const f=profile(t);
 fs.writeFileSync(f.full,JSON.stringify({notes:[],drafts:[{id:'memory',value:{title:'Keep',body:'me',draft:true}}]}));
 const {h,flushed}=listen(f);
 assert.equal(h.drafts[0].value.title,'Keep');
 await type(h,'first');
 assert.ok((await flushed()).settings);
 await type(h,'second');assert.equal((await flushed()).kind,'drafts');
 const restored=f.boot();assert.equal(restored.drafts[0].value.title,'Keep');assert.equal(body(restored),'second');
});

test('Old journal left behind after a newer full commit never rolls the user back',async t=>{
 const f=profile(t),{h,flushed}=listen(f);
 h.save();await type(h,'first');await flushed();
 const old=fs.readFileSync(f.journal);
 await type(h,'next');await h.shutdown();
 assert.equal(body(f.boot()),'next');
 fs.writeFileSync(f.journal,old);
 const after=f.boot();
 assert.equal(body(after),'next');assert.deepEqual(after.recoveredDrafts,[]);
 after.save();
 assert.equal(fs.existsSync(f.journal),false);
});

test('A damaged, foreign or orphaned recovery frame cannot replace the profile',async t=>{
 const f=profile(t),{h,flushed}=listen(f);
 h.save();await type(h,'pending');await flushed();
 const saved=fs.readFileSync(f.full),good=fs.readFileSync(f.journal);
 const other=profile(t),alternate=other.boot();
 alternate.save();
 const foreign=fs.readFileSync(other.full);
 fs.writeFileSync(other.journal,good);
 assert.throws(()=>other.boot(),/recovery/);
 assert.deepEqual(fs.readFileSync(other.full),foreign);
 const orphan=profile(t);fs.writeFileSync(orphan.journal,good);
 assert.throws(()=>orphan.boot(),/recovery/);
 assert.equal(fs.existsSync(orphan.full),false);
 const wrong=JSON.parse(good);
 wrong.drafts[0].value.text='another';
 for(const input of [good.subarray(0,50),Buffer.from(JSON.stringify(wrong)),Buffer.alloc(128*1024+1)]){
   fs.writeFileSync(f.journal,input);
   assert.throws(()=>f.boot(),/recovery/);
   assert.deepEqual(fs.readFileSync(f.journal),input);
   assert.deepEqual(fs.readFileSync(f.full),saved);
 }
 fs.writeFileSync(f.journal,good);
 fs.writeFileSync(f.full,Buffer.concat([saved,Buffer.from('\n')]));
 assert.throws(()=>f.boot(),/recovery/);
});

test('Validated shape also required after a checksum is recalculated',async t=>{
 const f=profile(t),{h,flushed}=listen(f);h.save();
 await type(h,'pending');await flushed();
 const good=read(f.journal);
 for(const tamper of [
    x=>x.drafts.push(x.drafts[0]),
    x=>x.drafts[0].value.grant=['delegate'],
    x=>x.drafts[0].value.dirty='true',
    x=>x.drafts[0].value.base=-1,
    x=>x.drafts[0].id='crew',
    x=>x.anchor.revision++,
    x=>x.workspace='0'.repeat(64),
    x=>x.drafts[0].value.text='a'.repeat(12001)
 ]){
   const {checksum,...payload}=structuredClone(good);
   tamper(payload);
   const digest=require('node:crypto').createHash('sha256').update(JSON.stringify(payload)).digest('hex');
   fs.writeFileSync(f.journal,JSON.stringify({...payload,checksum:digest}));
   assert.throws(()=>f.boot(),/recovery/);
 }
});

test('A linked pending file is neither followed nor retired',async t=>{
 const f=profile(t),{h,flushed}=listen(f);
 h.save();await type(h,'pending');await flushed();
 const copy=path.join(f.p,'other.json');
 fs.linkSync(f.journal,copy);
 const before=fs.readFileSync(copy);
 assert.throws(()=>f.boot(),/recovery/);assert.throws(()=>h.save(),/recovery/);
 assert.deepEqual(fs.readFileSync(copy),before);
 assert.equal(fs.lstatSync(f.journal).nlink,2);
});

test('A stale second host preserves both the committed draft and its own unsaved local copy',async t=>{
 const f=profile(t),first=listen(f);
 first.h.save();const second=listen(f);
 await type(first.h,'new');await first.flushed();
 await type(second.h,'late');const warning=await second.flushed();
 assert.ok(warning.saveFault);
 assert.equal(body(second.h),'late');
 await assert.rejects(second.h.shutdown(),/pending draft/);
 assert.equal(second.h.enabled,true);
 assert.equal(body(f.boot()),'new');
 await first.h.shutdown();
 assert.throws(()=>second.h.save(),/workspace changed/);
 assert.equal(body(f.boot()),'new');
});

test('A failed publication leaves the previous frame valid, reports failure and retries without retyping',async t=>{
 const f=profile(t),{h,flushed}=listen(f);
 h.save();await type(h,'last good');await flushed();
 const before=fs.readFileSync(f.journal);
 const rename=fs.renameSync;
 try{
  fs.renameSync=(from,to)=>{if(to===f.journal)throw Error('simulated write fault');return rename(from,to)};
  await type(h,'unsaved');const failed=await flushed();
  assert.ok(failed.saveFault);assert.equal(body(failed),'unsaved');
  assert.equal(body(f.boot()),'last good');
  assert.deepEqual(fs.readFileSync(f.journal),before);
 }finally{fs.renameSync=rename}
 await h.command('retry-save');
 const ok=await flushed();assert.equal(ok.saveFault,null);
 assert.equal(body(f.boot()),'unsaved');
 assert.equal(fs.existsSync(f.journal),false);
});

test('A full save that has replaced the profile stays successful if journal cleanup is interrupted',async t=>{
 const f=profile(t),{h,flushed}=listen(f);
 h.save();await type(h,'pending');await flushed();
 const unlink=fs.unlinkSync;
 try{
   fs.unlinkSync=file=>{if(file===f.journal)throw Error('simulated cleanup fault');return unlink(file)};
   const r=h.action({command:'files.write',input:{name:'work.txt',base:0,text:'Stored'}});
   assert.equal(r.ok,true);
 }finally{fs.unlinkSync=unlink}
 assert.equal(fs.existsSync(f.journal),true);
 const other=f.boot();assert.equal(other.documents[0].versions[0].text,'Stored');assert.equal(body(other),'pending');
 assert.deepEqual(other.recoveredDrafts,[]);
});
test('Only bounded draft fields cross the save boundary even with maximum escaping',async t=>{
 const f=profile(t),{h,flushed}=listen(f);
 h.save();
 await assert.rejects(type(h,'x'.repeat(12001)));
 await assert.rejects(h.command('draft',{id:'notebook',value:{title:'a',body:'b',draft:true},other:1}));
 const clip={title:'🪵'.repeat(45),body:'"'.repeat(1800),draft:true};
 for(const id of ['dream','memory','notebook'])await h.command('draft',{id,value:clip});
 clip.title='mutated by caller';
 await type(h,'"'.repeat(12000));
 await flushed();
 const other=f.boot();
 assert.equal(body(other).length,12000);assert.equal(other.drafts[0].value.title.length,90);
 assert.equal(other.recoveredDrafts.length,4);
});


test('A draft at the documented text limit can still become a saved file even when JSON escaping doubles its length',async t=>{
 const f=profile(t),{h}=listen(f);
 const text='"'.repeat(12000);
 await type(h,text);
 const saved=await h.command('tool',{command:'files.write',input:{name:'brief.txt',base:0,text}});
 assert.equal(saved.version,1);
 assert.equal(read(f.full).documents[0].versions[0].text,text);
 await assert.rejects(h.command('tool',{command:'files.write',input:{name:'brief.txt',base:1,text:text+'a'}}));
 await assert.rejects(h.command('tool',{command:'files.read',input:{name:'brief.txt',extra:text}}));
 assert.equal(read(f.full).documents[0].versions.length,1);
});

test('Burst coalescing, no-op suppression and immediate shutdown retain the last submitted text',async t=>{
 const f=profile(t),{h,flushed,events}=listen(f);h.save();
 for(let i=0;i<120;i++)await type(h,'draft '+i);
 const update=await flushed();
 assert.equal(update.kind,'drafts');assert.equal(update.version,120);
 assert.equal(body(update),'draft 119');assert.equal(events.length,0);
 await type(h,'draft 119');assert.equal(h.version,120);assert.equal(h.flush,null);
 const boot=f.boot();
 await type(boot,'exit without a timer');
 assert.ok(boot.immediate);
 await boot.shutdown();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(fs.existsSync(f.journal),false);
 assert.equal(body(f.boot()),'exit without a timer');
});
