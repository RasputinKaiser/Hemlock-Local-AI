"use strict";
const archived = require("../scripts/archive-test.cjs");
const {test}=require("node:test"),assert=require("node:assert/strict");
const {DeskPool}=require("./desk_pool.cjs");
const {newSession}=require("./desktop_actions.cjs");
const {interact}=require("./workspace_actions.cjs");
const {inspect}=require("../study/v2_review.cjs");
const tick=()=>new Promise(r=>setTimeout(r,4));
const next=async(p,old)=>{
 const until=Date.now()+2000;
 for(;;){
    const t=p.snapshot().find(t=>t.review&&t.review.ticket!==old);
    if(t)return t;
    assert.ok(Date.now()<until,"No proposal");await tick();
 }
};
const note={command:"notebook.add",input:{title:"Delta",body:"18"}};
const setup=actions=>{
 const host={data:newSession(),archive:[],catalog:[],documents:[],pinned:[],reviewed:[]};
 const p=new DeskPool({infer:async(a,m)=>({text:JSON.stringify(actions[(m.length-2)/2]||{final:"DONE"}),
    outputTokens:15,promptTokens:100,elapsedMs:1,finish:"stop"}),execute:(a,t)=>interact(host,a,t)});
 const start=()=>p.start({task:"Write only what is requested",agent:"maple",permissions:["writeNotes"]});
 return {p,start,host};
};
archived("Replaying the recorded Maple loop as interface input never gives an identical note a second one-click approval",async()=>{
 const study=await inspect(),run=study.runs.find(v=>v.engine==="maple-final"&&v.kind==="catalog");
 const rows=run.rows.filter(r=>r.arm==="types"&&r.family==="reconcile");
 assert.equal(rows.length,2);
 for(const row of rows){
   const writes=row.turns.slice(1);
   assert.equal(writes.length,5);assert.equal(new Set(writes.map(t=>t.text)).size,1);
   assert.ok(writes.every(t=>t.observed?.ok));
   const {p,start,host}=setup(writes.map(t=>JSON.parse(t.text)));start();
   const t=await next(p),first=t.review.ticket;
   assert.equal(t.repeat,undefined);assert.throws(()=>p.decide(first,true,true),/Unexpected/);
   p.decide(first,true);const again=await next(p,first);
   assert.deepEqual(again.repeat,{copies:1,last:1});
   assert.throws(()=>p.decide(again.review.ticket,true),/explicitly/);
   assert.equal(host.data.notes.length,1);
   p.decide(again.review.ticket,false);const [done]=await p.wait();
   assert.equal(done.phase,"failed");assert.equal(host.data.notes.length,1);
 }
});
test("A deliberate repeat consumes its own ticket. A different body and another root start without this reminder.",async()=>{
 const {p,start,host}=setup([note,{input:{body:"18",title:"Delta"},command:"notebook.add"},{...note,input:{...note.input,body:"19"}}]);
 start();const a=await next(p);p.decide(a.review.ticket,true);
 const b=await next(p,a.review.ticket);assert.ok(b.repeat);
 p.decide(b.review.ticket,true,true);assert.throws(()=>p.decide(b.review.ticket,true,true));
 const c=await next(p,b.review.ticket);assert.equal(c.repeat,undefined);
 p.decide(c.review.ticket,true);await p.wait();
 assert.equal(host.data.notes.length,3);
 const root=start();const fresh=await next(p);
 assert.equal(root,fresh.id);assert.equal(fresh.repeat,undefined);
 p.control(root,"cancel");await p.wait();
 assert.equal(host.data.notes.length,3);
});
test("A child note is counted by the parent, with no access to unrelated stored documents",async()=>{
 const host={data:newSession(),archive:[],catalog:[],documents:[],pinned:[],reviewed:[]};
 const p=new DeskPool({infer:async(a,m)=>({text:JSON.stringify(m[1].content==="Parent"?
   (m.length===2?{delegate:[{agent:"liquid3",task:"Child"}]}:note):(m.length===2?note:{final:"Stored"})),
   outputTokens:12,promptTokens:100,elapsedMs:1,finish:"stop"}),execute:(a,t)=>interact(host,a,t)});
 const root=p.start({agent:"qwen4",task:"Parent",permissions:["delegate","writeNotes"]});
 const first=await next(p);assert.equal(first.parent,root);
 p.decide(first.review.ticket,true);
 const second=await next(p,first.review.ticket);
 assert.equal(second.id,root);assert.deepEqual(second.repeat,{copies:1,last:1});
 p.control(root,"cancel");await p.wait();
 assert.equal(host.data.notes.length,1);
});
