'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {guide,suggest}=require('./command_guide.cjs');
const {ACTIONS,grants,permitted,PLUGIN_FOR}=require('./lab_workspace.cjs');
const {signature,mutable}=require('./lab_review.cjs');
const {Station}=require('./station_host.cjs');
const root={id:'guide',root:'guide',parent:null};
const open=profile=>new Station({profile,training:async()=>({runs:[]}),confirm:async()=>{throw Error('no consent requested')},
  provider:async()=>{throw Error('no agent invoked')}});
test('guide enumerates exactly the interactive command vocabulary, valid minimal routes and reviews',()=>{
 const g=guide();
 assert.deepEqual(g.map(e=>e.name),Object.keys(ACTIONS));
 for(const e of g){
   assert.equal(e.signature,signature(e.name));
   assert.equal(e.review,mutable.has(e.name));
   assert.deepEqual(e.input,JSON.parse(ACTIONS[e.name]));
   assert.equal(e.plugin,PLUGIN_FOR[e.name]||null);
   for(const p of e.routes){
     if(e.name==='model.editWindow'){
       assert.deepEqual(p,['readEditForecast']);
       assert.equal(e.parentOnly,true);
     }else if(['model.editEffects','model.editText'].includes(e.name)){
       assert.deepEqual(p,['readEditStudy']);
       assert.equal(e.parentOnly,true);
     }else assert.ok(p.every(k=>grants.includes(k)));
     assert.ok(permitted(e.name,p,root),e.name);
     for(const permission of p){
       const reduced=p.filter(k=>k!==permission);
       if(reduced.includes('prepareExperiment')&&!reduced.some(k=>['readNotes','readFiles'].includes(k)))continue;
       assert.equal(permitted(e.name,reduced,root),false,e.name+' should require '+permission);
     }
   }
 }
 assert.deepEqual(g.find(e=>e.name==='files.preview').routes,[['readFiles']]);
 assert.equal(g.find(e=>e.name==='files.preview').review,false);
 assert.deepEqual(g.find(e=>e.name==='files.replace').routes,[['readFiles','writeFiles']]);
 assert.deepEqual(g.find(e=>e.name==='files.compare').routes,[['readFiles','readHistory']]);
 assert.equal(g.find(e=>e.name==='experiment.propose').routes.length,2);
 assert.ok(g.find(e=>e.name==='experiment.propose').parentOnly);
 assert.equal(g.find(e=>e.name==='tables.stats').plugin,'tables');
});
test('a sample prepares only the displayed access and never runs a command',()=>{
 const host={data:{disabled:[]}};
 const prepare=command=>suggest(host,{source:'commands',command});
 assert.equal(guide().filter(x=>x.example).length,12);
 for(const e of guide()){
   if(!e.example){assert.throws(()=>prepare(e.name));continue}
   const next=prepare(e.name);
   assert.equal(e.review||e.trial,false);
   assert.deepEqual(next.permissions,e.routes[0]);
   assert.equal(next.task,e.example);
   assert.ok(!next.permissions.includes('delegate'));
 }
 host.data.disabled.push('calculator');
 assert.throws(()=>prepare('calculator.add'));
 assert.throws(()=>prepare('__proto__'));
 assert.throws(()=>suggest(host,{source:'commands',command:'files.list',permissions:['writeFiles']}));
});
test('settings and a saved draft survive restart, invalid values do not change any settings',async t=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'Hemlock-guide-'));
 let h=open(profile);
 t.after(async()=>{await h.shutdown();fs.rmSync(profile,{recursive:true,force:true})});
 assert.equal((await h.command('command-guide')).length,guide().length);
 await h.command('suggest',{source:'commands',command:'files.list'});
 assert.deepEqual(h.snapshot().suggestion.permissions,['readFiles']);
 assert.equal(h.pool.jobs.size,0);
 assert.deepEqual(h.snapshot().settings,{wallpaper:'dusk',scale:100,reduced:false,contrast:false});
 for(const [name,value] of [['scale',200],['reduced',true],['contrast',true],['wallpaper','dawn']])
   await h.command('setting',{name,value});
 for(const [name,value] of [['scale',199],['scale','200'],['scale',0],['wallpaper','custom'],['contrast',1],['other',true]])
   await assert.rejects(h.command('setting',{name,value}));
 const value={name:'new.md',text:'Draft stays local',dirty:true,base:0};
 await h.command('draft',{id:'artifact',value});
 await h.shutdown();h=open(profile);
 assert.deepEqual(h.snapshot().settings,{wallpaper:'dawn',scale:200,reduced:true,contrast:true});
 assert.deepEqual(h.drafts.find(d=>d.id==='artifact').value,value);
 assert.equal(h.pool.jobs.size,0);
});
test('consecutive focus and size commands use the latest host state before the renderer refreshes',async t=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'Hemlock-cycle-')),h=open(profile);
 t.after(async()=>{await h.shutdown();fs.rmSync(profile,{recursive:true,force:true})});
 for(const app of ['lab','artifact','settings'])await h.command('window',{app,action:'open'});
 const first=h.snapshot().focus;
 await h.command('cycle',{backward:false});
 assert.notEqual(h.snapshot().focus,first);
 await h.command('cycle',{backward:true});
 assert.equal(h.snapshot().focus,first);
 await Promise.all([1,1,1,1,1,1,1,-1].map(step=>h.command('scale',{step})));
 assert.equal(h.settings.scale,175);
 await assert.rejects(h.command('scale',{step:NaN}));
 await assert.rejects(h.command('cycle',{backward:1}));
});
