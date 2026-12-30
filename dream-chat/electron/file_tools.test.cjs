'use strict';
// Real workspace and approval path. Model replies below are scripted fixtures.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {mkdtempSync,rmSync}=require('node:fs');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {Station}=require('./station_host.cjs');
const {interact,permitted}=require('./lab_workspace.cjs');
const {newSession}=require('./desktop_actions.cjs');
const name='crossing.md', initial='🛶 Blue water.\nThe boat sat still.\nLast line.';
const change={name,base:1,find:'sat still',replace:'turned east'};
const expected=initial.replace('sat still','turned east');
const call=(command,input)=>({command,input});
const setup=()=>({data:newSession(),documents:[{name,versions:[{text:initial,source:'You',at:1},{text:expected,source:'maple',at:2}]}]});
const read={permissions:['readFiles']}, history={permissions:['readFiles','readHistory']};
const run=(w,command,input,t=read)=>interact(w,call(command,input),t);
test('search finds saved contents, scopes results, and keeps raw text out of the event log',()=>{
 const w=setup();
 const res=run(w,'files.search',{query:'turned'});
 assert.equal(res.ok,true);
 assert.equal(res.value.results[0].name,name);
 assert.equal(res.value.results[0].line,2);
 assert.equal(res.value.results[0].version,2);
 assert.equal(run(w,'files.search',{query:'sat still'}).value.results.length,0);
 assert.equal(run(w,'files.search',{query:'turned'},{permissions:[]}).code,'PERMISSION_DENIED');
 assert.doesNotMatch(JSON.stringify(w.data.events),/turned|water/);
});
test('reading old versions requires its own grant and comparisons have exact Unicode offsets',()=>{
 const w=setup();
 for(const [k,input] of [['files.revision',{name,version:1}],['files.history',{name}],['files.compare',{name,from:1,to:2}]]){
   assert.equal(run(w,k,input).code,'PERMISSION_DENIED');
   assert.equal(run(w,k,input,{permissions:['readHistory']}).code,'PERMISSION_DENIED');
   assert.equal(run(w,k,input,history).ok,true);
 }
 assert.equal(run(w,'files.revision',{name,version:1},history).value.text,initial);
 const v=run(w,'files.compare',{name,from:1,to:2},history).value;
 assert.equal(initial.slice(0,v.start)+v.added+initial.slice(v.start+v.removedLength),expected);
 assert.deepEqual(run(w,'files.history',{name},history).value.versions.map(v=>v.version),[2,1]);
 assert.equal(run(w,'files.compare',{name,from:0,to:2},history).ok,false);
 assert.equal(run(w,'files.read',{name,version:1}).code,'VERSION_CONFLICT');
});
test('a review task can check a saved passage, including literal refrain counts, without writing',()=>{
 const w=setup(), phrase='the two boats crossed the channel with their lanterns lit';
 w.documents[0].versions[1].text=Array(6).fill(phrase).join(', ');
 const r=run(w,'files.check',{name,version:2,expected:{line:phrase,copies:2}});
 assert.ok(r.ok);
 assert.equal(r.value.expected.matches,false);
 assert.equal(r.value.runs[0].copies,6);
 assert.equal(r.value.version,2);
 assert.equal(JSON.stringify(r).includes('lanterns'),false);
 assert.equal(run(w,'files.check',{name,version:1}).code,'VERSION_CONFLICT');
});
test('a proposal needs reading and writing rights and precisely one match',()=>{
 const w=setup();
 for(const p of [[],['readFiles'],['writeFiles']])assert.equal(permitted('files.replace',p),false);
 assert.equal(permitted('files.replace',['readFiles','writeFiles']),true);
 const replace=v=>run(w,'files.replace',{...change,base:2,find:'turned',...v},null);
 assert.equal(replace({base:1}).code,'VERSION_CONFLICT');
 for(const find of ['','unseen','e','a']) assert.equal(replace({find}).ok,false);
 for(const extra of [{name:'../draft.md'},{unknown:true},{find:'turned',replace:'turned'},{replace:'\u0000'},{replace:'\ud800'},{replace:'x'.repeat(12001)}])assert.equal(replace(extra).ok,false);
 w.documents[0].versions[1].text='aaaa piece';
 assert.equal(replace({find:'aaa'}).code,'AMBIGUOUS_MATCH');
 assert.equal(w.documents[0].versions.length,2);
});
async function station(t,sequence,confirm=async()=>true){
 const profile=mkdtempSync(join(tmpdir(),'Hemlock-one-file-'));
 const messages=[];
 const h=new Station({profile,confirm,provider:async(agent,m)=>{
   messages.push(m);
   return {text:JSON.stringify(sequence.shift()||{final:'Done'}),finish:'stop',outputTokens:14,promptTokens:70,elapsedMs:1};
 }});
 t.after(async()=>{await h.shutdown();rmSync(profile,{recursive:true,force:true});});
 h.catalog=[{id:'qwen4',name:'Qwen',staged:true}];
 await h.command('tool',call('files.write',{name,base:0,text:initial}));
 await h.command('tool',call('files.write',{name:'other.md',base:0,text:'Secret alternate copy'}));
 return {h,messages};
}
const ask=async(h,kind='edit')=>{
 await h.command('suggest',{source:'files',name,version:1,kind});
 const s=h.snapshot().suggestion;
 return {mode:'agent',task:s.task,agent:'qwen4',permissions:s.permissions,fileFocus:s.fileFocus};
};
const task=async(h,id)=>{
 for(let i=0;i<160;i++){
  const j=h.pool.jobs.get(id);
  if(j.review||['complete','failed','cancelled'].includes(j.phase))return j;
  await new Promise(r=>setTimeout(r,4));
 }
 throw Error('No proposal or terminal result');
};
const actions=()=>[call('files.read',{name}),call('files.replace',change)];
test('a single-file task is bound to the saved version, reviewed exactly once and verified after approval',async t=>{
 const {h,messages}=await station(t,[...actions(),call('files.read',{name,version:2}),{final:'Read v2'}]);
 const q=await ask(h);
 assert.deepEqual(q.permissions,['oneFile']);
 const id=await h.command('start',q);
 const j=await task(h,id);
 assert.equal(j.phase,'review',j.error);
 assert.equal(h.documents[0].versions.length,1);
 assert.doesNotMatch(messages[0][0].content,/files\.write|files\.search|files\.revision|notebook\.|desktop\.list/);
 assert.match(messages[0][0].content,/files\.replace/);
 await h.command('decide',{ticket:j.review.ticket,allow:true});
 await h.pool.wait();
 assert.equal(j.phase,'complete',j.error);
 assert.deepEqual(h.documents[0].versions.map(v=>v.text),[initial,expected]);
 assert.equal(j.effects[0].target,name+' · v2');
 assert.equal(j.effects[0].readback,'complete');
 assert.match(messages.at(-1).at(-1).content,/turned east/);
 assert.doesNotMatch(JSON.stringify(messages),/Secret alternate/);
 assert.doesNotMatch(JSON.stringify(h.events),/Blue water|turned east|Secret alternate/);
});
test('no version on denial or when the file changes before approval',async t=>{
 for(const allow of [false,true]){
  const {h}=await station(t,actions());
  const j=await task(h,await h.command('start',await ask(h)));
  assert.ok(j.review);
  if(allow)await h.command('tool',call('files.write',{name,base:1,text:'Concurrent save'}));
  await h.command('decide',{ticket:j.review.ticket,allow});await h.pool.wait();
  assert.equal(j.phase,'failed');assert.deepEqual(h.documents[0].versions.map(v=>v.text),allow?[initial,'Concurrent save']:[initial]);
 }
});
test('one file never authorizes another file, history, listing, delegation or a second edit',async t=>{
 for(const first of [call('files.read',{name:'other.md'}),call('files.revision',{name,version:1}),call('files.list',{}),call('notebook.list',{}),call('files.write',{name:'copy.md',base:0,text:'x'}),{delegate:[{agent:'maple',task:'read'}]}]){
  const {h,messages}=await station(t,[first,{final:'Finished'}]);
  const j=await task(h,await h.command('start',await ask(h,'review')));
  assert.ok(!j.review);assert.equal(h.documents.length,2);
  assert.ok(j.phase==='failed'||messages.at(-1).at(-1).content.includes('PERMISSION_DENIED'));
  assert.doesNotMatch(JSON.stringify(messages),/Secret alternate/);
 }
 const {h}=await station(t,[...actions(),call('files.replace',{...change,base:2,find:'east',replace:'south'})]);
 const j=await task(h,await h.command('start',await ask(h)));
 await h.command('decide',{ticket:j.review.ticket,allow:true});await h.pool.wait();
 assert.equal(h.documents[0].versions.length,2);assert.equal(j.phase,'failed');
});

test('paged reads keep UTF-16 intact, cap serialized text, and authorize only a seen exact span',()=>{
 const w=setup(),s='a'.repeat(1099)+'🚢'+'\\'.repeat(1444)+'7"9';
 w.documents[0].versions.at(-1).text=s;
 const t={permissions:['readFiles','writeFiles'],agent:'maple'};
 const request={name,base:2,find:'7"9',replace:'10'};
 const first=run(w,'files.read',{name},t).value;
 assert.equal(first.next,1099);
 assert.equal(first.text,'a'.repeat(1099));
 assert.equal(run(w,'files.read',{name,offset:1100},t).ok,false);
 assert.equal(run(w,'files.replace',request,t).code,'READ_MATCH_FIRST');
 let offset=first.next,joined=first.text;
 while(offset!==null){
   const r=run(w,'files.read',{name,version:2,offset},t);
   assert.ok(r.ok&&r.value.text.isWellFormed()&&JSON.stringify(r.value).length<=2800);
   joined+=r.value.text;offset=r.value.next;
 }
 assert.equal(joined,s);
 const other={...t};
 assert.equal(run(w,'files.replace',request,other).code,'READ_MATCH_FIRST');
 assert.equal(run(w,'files.replace',request,t).ok,true);
 assert.equal(w.documents[0].versions.at(-1).text,s.replace('7"9','10'));
});
test('paged search and history have stable cursors and no hidden copies',()=>{
 const w=setup();
 w.documents=Array.from({length:12},(_,i)=>({name:'boat'+i+'.md',versions:Array.from({length:18},(_,j)=>({text:'original '+j,at:1+j,source:'You'}))}));
 let offset=0,all=[];
 do{
   const r=run(w,'files.search',{query:'boat',offset});
   assert.ok(r.ok);
   all.push(...r.value.results);offset=r.value.next;
 }while(offset!=null);
 assert.deepEqual(all.map(x=>x.name),w.documents.map(d=>d.name));
 assert.ok(all.every(x=>x.start===null&&x.version===18));
 const versions=[];
 let before=19;
 do{
   const r=run(w,'files.history',{name:'boat0.md',before},history);
   assert.ok(r.ok);
   versions.push(...r.value.versions);before=r.value.nextBefore;
 }while(before!=null);
 assert.deepEqual(versions.map(v=>v.version),Array.from({length:18},(_,i)=>18-i));
 assert.doesNotMatch(JSON.stringify(versions),/original/);
 for(const input of [{offset:0.5},{offset:-1},{offset:13},{query:''},{query:'\udfff'},{name:'x'}])
   assert.equal(run(w,'files.search',{query:'boat',...input}).ok,false);
});
test('a saved file changing even at the same length invalidates its outstanding ticket',async t=>{
 const {h}=await station(t,actions()),j=await task(h,await h.command('start',await ask(h)));
 assert.ok(j.review);
 h.documents[0].versions[0].text=initial.replace('Blue','Dark');
 await h.command('decide',{ticket:j.review.ticket,allow:true});await h.pool.wait();
 assert.equal(j.phase,'failed');assert.equal(h.documents[0].versions.length,1);
 assert.equal(h.documents[0].versions[0].text,initial.replace('Blue','Dark'));
});
test('no agent task after same-version content drift during consent or combined scopes',async t=>{
 let h;
 ({h}=await station(t,[],async()=>{h.documents[0].versions[0].text=initial.replace('Blue','Dark');return true}));
 const x=await ask(h);
 for(const q of [{...x,permissions:['oneFile','readFiles']},{...x,permissions:['readFiles']},
     {...x,fileFocus:{...x.fileFocus,extra:1}},{...x,fileFocus:{...x.fileFocus,kind:'compare'}},
     {...x,fileFocus:{...x.fileFocus,version:'1'}},{...x,fileFocus:null},{...x,mode:'chat'}])await assert.rejects(h.command('start',q));
 await assert.rejects(h.command('start',x),/changed/);
 assert.equal(h.pool.jobs.size,0);
});
test('a failed write to the profile leaves the entire original version intact',async t=>{
 const {h}=await station(t,[]);
 const original=structuredClone(h.documents),write=h.save;
 h.save=()=>{throw Error('no space')};
 try{
   assert.equal(h.action(call('files.replace',change)).code,'WORKSPACE_SAVE_FAILED');
   assert.deepEqual(h.documents,original);
 }finally{h.save=write}
});
test('comparison task may read revisions of its own file only',async t=>{
 const {h,messages}=await station(t,[call('files.history',{name}),call('files.compare',{name,from:1,to:2}),call('files.revision',{name,version:1}),{final:'Compared both versions'}]);
 await h.command('tool',call('files.write',{name,base:1,text:expected}));
 await h.command('suggest',{source:'files',name,version:2,kind:'compare'});
 const s=h.snapshot().suggestion;
 const j=await task(h,await h.command('start',{mode:'agent',task:s.task,agent:'qwen4',permissions:s.permissions,fileFocus:s.fileFocus}));
 assert.equal(j.phase,'complete',j.error);
 const str=JSON.stringify(messages);
 assert.match(str,/turned east/);assert.match(str,/sat still/);
 assert.doesNotMatch(str,/Secret alternate|files\.replace|files\.list/);
});

test('single-file search counts overlapping literal spans and never confers read-before-edit authority',()=>{
 const w=setup(), t={permissions:['readFiles','writeFiles']};
 const query='++',text='A🚡\r\n'+'+'.repeat(11)+' [target]';
 w.documents[0].versions[1].text=text;
 const find=(q,o=0)=>run(w,'files.locate',{name,version:2,query:q,offset:o},t);
 const a=find(query).value,b=find(query,a.next).value;
 assert.equal(a.matches,10);assert.equal(a.next,8);
 assert.deepEqual([...a.positions,...b.positions].map(x=>text.slice(x.start,x.end)),Array(10).fill(query));
 assert.equal(b.next,null);
 assert.equal(find('TARGET').value.matches,0);
 const hit=find('[target]').value.positions[0];
 assert.equal(text.slice(hit.start,hit.end),'[target]');
 assert.equal(find('',-1).ok,false);
 assert.equal(find('A',2).ok,false);
 assert.equal(run(w,'files.locate',{name,version:1,query},t).code,'VERSION_CONFLICT');
 const replace=()=>run(w,'files.replace',{name,base:2,find:'[target]',replace:'complete'},t);
 assert.equal(replace().code,'READ_MATCH_FIRST');
 assert.ok(run(w,'files.read',{name,version:2,offset:hit.start},t).ok);
 assert.ok(replace().ok);
});
test('sentence anchors, find and browser offsets keep the original UTF-16 slices including CRLF and emoji',()=>{
 const {findSpans,editorOffset,changedSpan,copyName}=require('../src/station/fileText.js');
 const w=setup(),src='🚢 North.\r\nEcho stays. Echo stays.';
 w.documents[0].versions[1].text=src;
 const r=run(w,'files.check',{name,version:2}).value;
 assert.deepEqual(r.sentences,[[2,3]]);
 for(const [i,{id,start,end}] of r.anchors[0].entries()){
  assert.equal(id,i+2);assert.equal(src.slice(start,end),'Echo stays.');
  assert.equal(src.replace(/\r\n/g,'\n').slice(editorOffset(src,start),editorOffset(src,end)),'Echo stays.');
 }
 assert.deepEqual(findSpans('İ[.]* X/x','[.]*',false),[{start:1,end:5}]);
 assert.deepEqual(findSpans('🚢🚢🚢','🚢🚢',false),[{start:0,end:4},{start:2,end:6}]);
 assert.equal(findSpans('İAäAa','A',false).length,3);
 assert.deepEqual(changedSpan('👩🏾‍🔬a','👩🏾‍🚀a'),{line:1,start:0,removed:'👩🏾‍🔬',added:'👩🏾‍🚀'});
 const f=copyName('a'.repeat(55)+'.json',[]);
 assert.ok(f.length<=60&&f.endsWith('-copy.json'));
 assert.equal(copyName('File.md',[{name:'file-COPY.md'}]),'File-copy-2.md');
});

test('large readback requires a contiguous union from the same version and the same task',()=>{
 const w=setup(),t={permissions:['readFiles','writeFiles'],agent:'maple',effects:[]};
 const text='X'+'y'.repeat(3000);
 w.documents[0].versions[1].text=text;
 assert.ok(run(w,'files.read',{name},t).ok);
 assert.ok(run(w,'files.replace',{name,base:2,find:'X',replace:'Z'},t).ok);
 const effect={file:name,version:3,readback:'none'};t.effects.push(effect);
 run(w,'files.read',{name},{...t,effects:[]});
 assert.equal(effect.readback,'none');
 run(w,'files.read',{name,offset:2100},t);
 run(w,'files.read',{name,offset:1100},t);
 assert.equal(effect.readback,'partial');
 run(w,'files.read',{name,offset:0},t);
 assert.equal(effect.readback,'complete');
});
test('a rejected edit gives actionable feedback but never creates a ticket until a valid proposal',async t=>{
 const sequence=[call('files.replace',change),call('files.read',{name}),
   call('files.replace',{...change,find:'absent'}),call('files.replace',{...change,find:'e'}),
   call('files.replace',change),{final:'Saved.'}];
 const {h,messages}=await station(t,sequence);
 const j=await task(h,await h.command('start',await ask(h)));
 assert.equal(j.phase,'review',j.error);
 assert.equal(messages.length,5);
 for(const [i,code] of [[1,'READ_MATCH_FIRST'],[3,'NO_MATCH'],[4,'AMBIGUOUS_MATCH']])
   assert.ok(messages[i].at(-1).content.includes(code));
 assert.deepEqual(j.review.action,call('files.replace',change));
 assert.equal(h.documents[0].versions.length,1);
 await h.command('decide',{ticket:j.review.ticket,allow:true});await h.pool.wait();
 assert.equal(j.phase,'complete');assert.equal(j.effects[0].readback,'none');
 assert.deepEqual(h.documents[0].versions.map(v=>v.text),[initial,expected]);
});

test('user count is checked before a review, again at commit, and never counts as an edit on its own',async t=>{
 const find='The boat sat still.',v={name,base:1,find,replace:''};
 const {h,messages}=await station(t,[
    call('files.read',{name}),call('files.preview',v),call('files.replace',v),
    call('files.replace',{...change,find:'Blue',replace:'Clear'}),
    call('files.read',{name,version:2}),{final:'Verified'}]);
 const x=await ask(h);x.fileFocus.keep={phrase:find,count:1};
 const id=await h.command('start',x);
 const j=await task(h,id);
 assert.equal(j.phase,'review',j.error);
 assert.equal(j.review.action.input.find,'Blue');
 assert.deepEqual(j.review.keep,{phrase:find,count:1});
 assert.equal(h.pool.pending.size,1);
 assert.equal(h.documents[0].versions.length,1);
 assert.equal(j.effects.length,0);
 assert.match(messages[0][0].content,/The boat sat still/);
 const result=i=>JSON.parse(messages[i].at(-1).content.split('Hemlock tool result\n')[1]);
 assert.deepEqual(result(2).value.requirement,{before:1,after:0,required:1,met:false});
 assert.equal(result(3).code,'COUNT_MISMATCH');
 assert.deepEqual(result(3).value,{before:1,after:0,required:1,met:false});
 // A renderer cannot weaken the host binding by changing the original request.
 x.fileFocus.keep.count=0;
 assert.equal(h.action(call('files.preview',v),j).value.requirement.required,1);
 await h.command('decide',{ticket:j.review.ticket,allow:true});
 await h.pool.wait();
 assert.equal(j.phase,'complete',j.error);
 assert.equal(j.effects.length,1);
 assert.equal(j.effects[0].readback,'complete');
 assert.equal(h.documents[0].versions[1].text,initial.replace('Blue','Clear'));
 assert.equal(h.documents[0].versions.length,2);
});
test('confirmation binds the specific count and phrase, even when the document is unchanged',async t=>{
 let x;
 const {h}=await station(t,[],async(_,detail)=>{
   assert.match(detail,/exactly 1/);
   x.fileFocus.keep.phrase='Last line.';
   return true;
 });
 x=await ask(h);x.fileFocus.keep={phrase:'Blue',count:1};
 await assert.rejects(h.command('start',x),/changed/);
 assert.equal(h.pool.jobs.size,0);
});
test('malformed and wrongly scoped counts fail before consent',async t=>{
 let prompts=0;
 const {h}=await station(t,[],async()=>{prompts++;return false});
 const x=await ask(h);
 for(const keep of [null,{},...['','\n','x'.repeat(321),'\ud800','\u202eX'].map(phrase=>({phrase,count:1})),
    ...[-1,1.5,321,'1',NaN].map(count=>({phrase:'boat',count})),{phrase:'ok',count:0,other:true}]){
   await assert.rejects(h.command('start',{...x,fileFocus:{...x.fileFocus,keep}}));
 }
 await assert.rejects(h.command('start',{...x,fileFocus:{...x.fileFocus,kind:'review',keep:{phrase:'ok',count:1}}}));
 assert.equal(prompts,0);
 assert.equal(h.pool.jobs.size,0);
});
