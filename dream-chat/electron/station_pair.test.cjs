"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {Station}=require("./station_host.cjs");
const {APPS}=require("./lab_workspace.cjs");
const {active,createLayout,visible}=require("./station_layout.cjs");
const pairing=require("./station_pair.cjs");
const wide={width:1331,height:718},small={width:530,height:481};
const start=(s,...apps)=>s.command("pair",{action:"start",apps});
const undo=s=>s.command("pair",{action:"undo"});
const flip=s=>s.command("pair",{action:"switch"});
const geometry=w=>[w.state,w.snapTarget,w.bounds,w.restoreBounds,w.minimizedFrom??null];
function setup(t,provider=async()=>assert.fail("No model access")){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-pair-"));
 const s=new Station({profile,provider});
 t.after(async()=>{await s.shutdown();fs.rmSync(profile,{recursive:true,maxRetries:3});});
 return s;
}
test("fresh profiles open Command Center and existing profiles keep their windows",()=>{
 const ws=createLayout(wide);
 assert.deepEqual(Object.values(ws).filter(visible).map(w=>w.windowId),["center"]);
 assert.equal(active(createLayout(wide,{lab:{...ws.lab,state:"maximized"}})),"lab");
 assert.equal(active(createLayout(wide,{})),null);
});
test("pair, switch twice within one snapshot interval, undo without closing newly opened apps",async t=>{
 const s=setup(t);await s.command("resize",wide);
 const apps=["artifact","crew"];
 await start(s,...apps);
 const {pair,focus,windows:{artifact,crew}}=s.snapshot();
 assert.deepEqual(pair,{apps,mode:"split"});assert.equal(focus,"artifact");
 assert.deepEqual(artifact.bounds,{x:0,y:0,width:665,height:718});
 assert.deepEqual(crew.bounds,{x:665,y:0,width:666,height:718});
 await Promise.all([flip(s),flip(s)]);assert.equal(s.snapshot().focus,"artifact");
 await flip(s);assert.equal(s.snapshot().focus,"crew");
 assert.deepEqual(s.data.summaries.center.pair,pair);
 assert.equal(s.data.summaries.center.focus,"crew");
 await undo(s);assert.equal(s.snapshot().focus,"center");
 for(const id of apps)assert.equal(s.windows[id].state,"minimized");
 assert.equal(s.pair,null);
 assert.equal(s.pool.snapshot().length,0);
});
test("all ordered pairs fit in a split or stack and metadata cannot reference arbitrary apps",()=>{
 for(const canvas of [wide,small]){
   const source={canvas,windows:createLayout(canvas),settings:{scale:100}};
   for(const a of Object.keys(APPS))for(const b of Object.keys(APPS)){
     if(a===b)continue;
     const {windows,pair}=pairing.operate(source,{action:"start",apps:[a,b]});
     assert.equal(active(windows),a);assert.ok(visible(windows[b]));
     assert.equal(pair.mode,canvas===wide?"split":"stack");
     assert.equal(pair.mode==="split"?windows[b].bounds.x:windows[b].bounds.width,canvas===wide?665:530);
   }
 }
});
test("narrow and high-zoom reflow leaves focus, minimized state and original bounds intact",async t=>{
 const s=setup(t);await s.command("resize",wide);
 s.place("weights","open");s.place("weights","maximize");s.place("weights","minimize");
 s.place("dream","bounds",{x:167,y:57,width:719,height:561});
 const before=structuredClone(s.windows);
 await start(s,"dream","weights");await flip(s);
 await s.command("resize",small);assert.equal(s.pair.mode,"stack");
 assert.equal(s.snapshot().focus,"weights");
 assert.deepEqual(s.windows.weights.bounds,{...small,x:0,y:0});
 s.place("dream","minimize");
 await s.command("resize",wide);
 assert.equal(s.pair.mode,"split");assert.equal(s.windows.dream.state,"minimized");
 await s.command("resize",{width:1090,height:630});
 await s.command("setting",{name:"scale",value:200});
 assert.equal(s.pair.mode,"stack");assert.equal(s.windows.dream.state,"minimized");
 assert.equal(s.windows.dream.minimizedFrom,"maximized");
 await s.command("scale",{step:0});
 assert.equal(s.pair.mode,"split");await s.command("resize",wide);await undo(s);
 for(const id of ["dream","weights"])assert.deepEqual(geometry(s.windows[id]),geometry(before[id]));
 assert.equal(s.snapshot().focus,"dream");
});
test("preserve other windows and manual bounds across reflow, closing a partner ends pairing",async t=>{
 const s=setup(t);
 await start(s,"artifact","crew");
 s.place("settings","maximize");
 s.place("artifact","bounds",{x:10,y:30,width:450,height:375});
 await s.command("resize",wide);assert.equal(s.pair.mode,"free");assert.equal(s.windows.artifact.bounds.width,450);
 assert.equal(s.snapshot().focus,"artifact");
 await flip(s);assert.equal(s.snapshot().focus,"crew");
 s.place("settings","focus");await flip(s);assert.equal(s.snapshot().focus,"artifact");
 await start(s,"lab","crew");
 assert.equal(s.windows.artifact.state,"minimized");
 assert.equal(s.windows.settings.state,"maximized");
 s.place("crew","close");assert.equal(s.pair,null);
 await assert.rejects(flip(s),/No active/);
 await assert.rejects(undo(s),/No active/);
 assert.equal(s.windows.crew.state,"closed");
});
test("invalid requests are atomic even during Show Desktop",async t=>{
 const s=setup(t);await start(s,"notebook","artifact");await s.command("desktop");
 const before=structuredClone([s.windows,s.restore,s.pair]);
 for(const apps of [[],["lab","lab"],["lab","constructor"],["__proto__","lab"],[0,"crew"],["crew",["lab"]],["lab","crew","artifact"]]){
   await assert.rejects(start(s,...apps));assert.deepEqual([s.windows,s.restore,s.pair],before);
 }
 await assert.rejects(s.command("pair",{action:"undo",apps:["crew","lab"]}));
 await assert.rejects(s.command("pair",{action:"launch"}));
 assert.deepEqual([s.windows,s.restore,s.pair],before);
 await flip(s);assert.equal(s.restore,null);assert.equal(s.snapshot().focus,"artifact");
 await s.command("desktop");await undo(s);assert.equal(s.snapshot().focus,"center");
});
test("reflow preserves floating geometry across display changes and restart until a manual move",async t=>{
 const s=setup(t);await s.command("resize",wide);
 const before=geometry(s.windows.center);
 await s.command("resize",small);assert.ok(s.windows.center.preferred);
 const saved=JSON.parse(JSON.stringify(s.windows));
 assert.deepEqual(geometry(createLayout(wide,createLayout(small,saved)).center),before);
 await s.command("resize",wide);assert.deepEqual(geometry(s.windows.center),before);
 assert.equal(s.windows.center.preferred,undefined);
 await s.command("resize",small);
 const manual={x:31,y:14,width:450,height:390};
 s.place("center","bounds",manual);await s.command("resize",wide);
 assert.deepEqual(s.windows.center.bounds,manual);
});
const proposal={command:"desktop.pair",input:{first:"artifact",second:"notebook"}};
async function propose(t){
 const calls=[];
 const s=setup(t,async(_,m)=>{
   calls.push(m);
   return {text:JSON.stringify(calls.length===1?proposal:{final:"Done"}),finish:"stop",outputTokens:20,promptTokens:64,elapsedMs:1};
 });
 const id=s.pool.start({agent:"maple",task:"Open Files with Notebook",permissions:["apps"]});
 for(let i=0;i<100;i++){
   const job=s.pool.snapshot().find(item=>item.id===id);
   if(job?.review){
     assert.match(calls[0][0].content,/desktop\.pair\(first: app ID, second: app ID\)/);
     assert.deepEqual(job.review.action,proposal);assert.equal(s.pair,null);
     return {s,calls,id,ticket:job.review.ticket};
   }
   if(job?.error)assert.fail(job.error);
   await new Promise(resolve=>setTimeout(resolve,10));
 }
 assert.fail("Pair did not wait for approval");
}
test("one approved agent action opens both windows, exposes the real result, leaves undo to the user",async t=>{
 const {s,calls,ticket}=await propose(t);
 await s.command("decide",{ticket,allow:true});await s.pool.wait();
 assert.deepEqual(s.snapshot().pair,{apps:["artifact","notebook"],mode:"split"});
 assert.equal(calls.length,2);assert.match(calls[1].at(-1).content,/split/);
 assert.deepEqual(s.pool.snapshot()[0].effects.map(e=>[e.command,e.target]),[["desktop.pair","Files + Notebook · split"]]);
 const view=s.action({command:"desktop.inspect",input:{app:"center"}},{agent:"liquid3",permissions:[]});
 assert.deepEqual(view.value.summary.pair,s.snapshot().pair);
 assert.equal(view.value.summary.focus,"artifact");assert.ok(!JSON.stringify(view).includes("before"));
 await assert.rejects(s.command("decide",{ticket,allow:true}));
 await undo(s);assert.equal(s.snapshot().focus,"center");
});
test("denial, changed target and changed desktop all block the agent proposal",async t=>{
 for(const x of ["deny","geometry","scale","other pair"]){
   const {s,id,ticket,calls}=await propose(t);
   if(x==="geometry")s.place("notebook","open");
   if(x==="scale")await s.command("scale",{step:1});
   if(x==="other pair")await start(s,"crew","lab");
   const before=structuredClone(s.windows);
   await s.command("decide",{ticket,allow:x!=="deny"});await s.pool.wait();
   assert.deepEqual(s.windows,before);
   assert.match(s.pool.jobs.get(id).error,/DENIED_BY_USER|CONTEXT_CHANGED|current layout/);
   assert.equal(calls.length,1);
 }
});
test("pairing never bypasses task access or one-time human approval",t=>{
 const s=setup(t);
 for(const permissions of [[],["apps"]]){
   const fake={agent:"maple",permissions};
   const list=s.action({command:"desktop.list",input:{}},fake);
   assert.equal(list.value.actions.includes("desktop.pair"),!!permissions.length);
   const r=s.action(proposal,fake);
   assert.equal(r.code,permissions.length?"APPROVAL_REQUIRED":"PERMISSION_DENIED");
   assert.equal(s.pair,null);
 }
 assert.equal(s.action(proposal).code,"PERMISSION_DENIED");
 for(const input of [{},null,{first:"crew",second:"crew"},{first:["crew"],second:"lab"},
   {first:"constructor",second:"lab"},{...proposal.input,command:"task"}]){
   const r=s.action({command:proposal.command,input},{agent:"maple",permissions:["apps"]});
   assert.equal(r.code,"INVALID_INPUT");
 }
 assert.equal(s.snapshot().focus,"center");
});
