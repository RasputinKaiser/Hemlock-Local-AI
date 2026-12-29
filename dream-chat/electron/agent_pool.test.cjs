"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {AgentPool}=require("./agent_pool.cjs");
const {newSession,dispatch,APPS}=require("./desktop_actions.cjs");
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const response=a=>({text:JSON.stringify(a),finish:"stop",outputTokens:8,promptTokens:70,elapsedMs:12});
const doIt=(command,input={})=>({command,input});
const children={delegate:[{agent:"liquid3",task:"Compute"},{agent:"qwen4",task:"Lookup"}]};
const caller=messages=>messages[1].content;
const until=async pred=>{for(let i=0;i<200;i++){if(pred())return;await sleep(4);}assert.fail("State did not arrive");};
function setup(ask,opts={}){
 const s=newSession({records:{P2:"Linden"}});
 const pool=new AgentPool({infer:ask,execute:a=>dispatch(s,a),...opts});
 return {pool,s};
}
test("two simultaneous roots, two mixed children, isolated contexts, plugin evidence rejoins before write",async()=>{
 let active=0,peak=0;const requests=[];
 const {pool,s}=setup(async(agent,m)=>{
   const label=caller(m);requests.push({label,agent,m});
   peak=Math.max(++active,peak);await sleep(12);active--;
   if(label==="Parent"){
     if(m.length===2)return response(children);
     if(m.length===4){
       assert.match(m[3].content,/Linden/);assert.match(m[3].content,/21/);
       return response(doIt("notebook.add",{title:"Linden",body:"21"}));
     }
     return response({final:"Filed"});
   }
   if(label==="Other")return response({final:"independent"});
   if(label==="Compute"){
     if(m.length===2)return response(doIt("calculator.subtract",{a:37,b:16}));
     assert.match(m[3].content,/21/);return response({final:"21"});
   }
   if(label==="Lookup"){
     if(m.length===2)return response(doIt("library.read",{id:"P2"}));
     assert.match(m[3].content,/Linden/);return response({final:"Linden"});
   }
   throw Error("Unknown task");
 },{parallel:2});
 const id=pool.start({agent:"maple",task:"Parent",permissions:["delegate","writeNotes","plugins"]});
 const other=pool.start({agent:"liquid3",task:"Other"});
 const rows=await pool.wait();assert.equal(rows.length,4);
 assert.deepEqual(rows.map(x=>x.phase),Array(4).fill("complete"));
 const parent=rows.find(x=>x.id===id);
 assert.equal(parent.children.length,2);assert.equal(parent.budget.tokens,56);assert.equal(peak,2);
 assert.equal(rows.filter(x=>x.parent===id).length,2);
 assert.ok(rows.find(x=>x.id===other).ended<parent.ended);
 assert.deepEqual(s.notes,[{id:1,title:"Linden",body:"21"}]);
 for(const {label,m} of requests.filter(r=>["Compute","Lookup"].includes(r.label))){
   assert.equal(m[1].content,label);assert.doesNotMatch(JSON.stringify(m),/Parent|Other|independent/);
 }
});
test("cancelling one subtree suppresses in-flight writes without cancelling the other root",async()=>{
 let release;const held=new Promise(r=>release=r);
 const {pool,s}=setup(async(_,m)=>{
   if(caller(m)==="Parent")return response(children);
   if(caller(m)==="Other")return response({final:"Survived"});
   await held;return response(doIt("notebook.add",{title:"No",body:"No"}));
 },{parallel:2});
 const id=pool.start({agent:"maple",task:"Parent",permissions:["writeNotes","delegate"]});
 await until(()=>pool.snapshot().filter(x=>x.phase==="running"&&x.parent).length===2);
 pool.start({agent:"liquid3",task:"Other"});
 pool.control(id,"cancel");release();
 const tasks=await pool.wait();
 assert.equal(tasks.filter(x=>x.phase==="cancelled").length,3);
 assert.equal(tasks.find(x=>x.task==="Other").output,"Survived");assert.equal(s.notes.length,0);
});

test("subagent denial is observed by parent, no privilege escalation or recursive delegation",async()=>{
 const {pool,s}=setup(async(_,m)=>{
   if(caller(m)==="Parent"){
     if(m.length===2)return response(children);
     assert.equal((m[3].content.match(/failed/g)||[]).length,2);
     return response({final:"Both blocked"});
   }
   return response(caller(m)==="Compute"?children:doIt("notebook.add",{title:"No",body:"No"}));
 });
 pool.start({agent:"maple",task:"Parent",permissions:["delegate"]});
 const tasks=await pool.wait();assert.equal(tasks[0].output,"Both blocked");
 assert.equal(tasks[0].budget.calls,4);assert.equal(s.notes.length,0);
 const t=setup(async()=>response({delegate:[{agent:"qwen4",task:"Escalate",permissions:["writeNotes"]}]}));
 t.pool.start({agent:"maple",task:"Parent",permissions:["delegate"]});
 const [bad]=await t.pool.wait();assert.match(bad.error,/elevate/);
});
test("pause holds a pending write, resume applies it once, serial inference stays serial",async()=>{
 let release,active=0,peak=0;
 const held=new Promise(r=>release=r);
 const {pool,s}=setup(async(_,m)=>{
   peak=Math.max(++active,peak);await held;active--;
   if(caller(m)==="test"&&m.length===2)return response(doIt("notebook.add",{title:"x",body:"y"}));
   return response({final:"ok"});
 });
 const id=pool.start({agent:"maple",task:"test",permissions:["writeNotes"]});
 pool.start({agent:"liquid3",task:"independent"});
 await until(()=>active===1);pool.control(id,"pause");release();
 await until(()=>pool.snapshot()[1].phase==="complete");
 assert.equal(pool.snapshot()[0].phase,"paused");assert.equal(s.notes.length,0);
 pool.control(id,"resume");await pool.wait();assert.equal(s.notes.length,1);assert.equal(peak,1);
});
test("hard budget prevents loop, unlisted commands and prose do not run",async()=>{
 for(const answer of [doIt("desktop.list"),doIt("shell.exec"),"run stuff"]){
   const {pool,s}=setup(async()=>response(answer),{limits:{totalCalls:2}});
   pool.start({agent:"maple",task:"test"});const [t]=await pool.wait();
   assert.equal(t.phase,"failed");assert(t.budget.calls<=2);assert.equal(s.notes.length,0);
 }
});
test("each declared app is discoverable, can be opened, inspected, placed and minimized",()=>{
 const state=newSession();
 for(const app of Object.keys(APPS)){
   for(const [id,args] of [["open",{}],["inspect",{}],["tile",{side:"left"}],["minimize",{}]]){
     assert(dispatch(state,doIt("desktop."+id,{app,...args})).ok,app+" "+id);
   }
   assert.equal(state.views[app],"minimized");
 }
});
