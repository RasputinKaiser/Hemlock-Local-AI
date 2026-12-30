"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {ReviewPool,typedMessages,verifyApproval,stamp,mutable,signature}=require("./review_pool.cjs");
const {ACTIONS}=require("./workspace_actions.cjs");
const {Station}=require("./station_host.cjs");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const reply=obj=>({text:JSON.stringify(obj),finish:"stop",outputTokens:25,promptTokens:90,elapsedMs:1});
const note={command:"notebook.add",input:{title:"Taken",body:"2"}};
const task=(name="Write")=>({agent:"liquid3",permissions:["writeNotes","readFiles","plugins","delegate"],task:name});
const script=(name,m)=>{
 if(name==="Other")return {final:"Unaffected"};
 if(name==="Delegate"&&m.length===2)return {delegate:[{agent:"maple",task:"Write"}]};
 if(name==="Inspect"&&m.length===2)return {command:"tables.stats",input:{name:"time.csv",column:"count"}};
 if(m.length===(name==="Inspect"?4:2))return note;
 return {final:"Filed"};
};
function make(t,respond=script){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-review-")),calls=[];
 const h=new Station({profile,provider:async(a,m)=>{calls.push(m);return reply(respond(m[1].content,m));},training:async()=>({runs:[]})});
 t.after(async()=>{await h.shutdown();fs.rmSync(profile,{recursive:true});});
 const wait=async(id)=>{
   for(let i=0;i<100;i++){
     const it=h.pool.snapshot().find(j=>j.id===id&&j.review);
     if(it)return it;
     await new Promise(r=>setTimeout(r,5));
   }
   throw Error("No review");
 };
 return {h,p:h.pool,wait,calls};
}
test("Typed catalog exposes the full granted tool set and no canned argument values",async t=>{
 const {p,calls,wait}=make(t);
 const id=p.start(task());await wait(id);
 const sys=calls[0][0].content;
 for(const k of Object.keys(ACTIONS))assert.ok(signature(k).startsWith(k+"("));
 assert.match(sys,/calculator.subtract\(a: number, b: number\)/);
 assert.doesNotMatch(sys,/Plain text|draft.md|data.csv|"a":1|A1|files.write\(/);
 const chat=[{role:"system",content:"private"},{role:"user",content:"Hi"}];
 assert.deepEqual(typedMessages(chat),chat);
 assert.equal(mutable.size,8);
});
test("An explicit approval admits one immutable proposal. Other roots finish while it waits.",async t=>{
 const {h,p,wait}=make(t);const id=p.start(task());const other=p.start(task("Other"));
 const {review}=await wait(id);
 assert.equal(p.jobs.get(other).phase,"complete");assert.equal(h.data.notes.length,0);
 assert.equal(p.needsCompute(),false);
 assert.throws(()=>p.decide("not a ticket",true));
 assert.throws(()=>p.decide(review.ticket,1));
 await assert.rejects(h.command("decide",{ticket:review.ticket,allow:true,input:"swap"}));
 review.action.input.body="overwritten snapshot";
 await h.command("decide",{ticket:review.ticket,allow:true});
 assert.throws(()=>p.decide(review.ticket,true));await p.wait();
 assert.equal(h.data.notes[0].body,"2");assert.equal(p.jobs.get(id).effects.length,1);
});
test("Decline ends a model request and leaves host state unchanged",async t=>{
 const {h,p,wait,calls}=make(t);const id=p.start(task()),q=await wait(id);
 await h.command("decide",{ticket:q.review.ticket,allow:false});await p.wait();
 assert.equal(p.jobs.get(id).error,"DENIED_BY_USER");assert.equal(calls.length,1);
 assert.deepEqual(h.data.notes,[]);
});
test("Parent pause and subtree cancellation invalidate pending child work",async t=>{
 const {h,p,wait}=make(t);const id=p.start(task("Delegate"));
 await new Promise(r=>setImmediate(r));const child=p.jobs.get(id).children[0],q=await wait(child);
 p.control(id,"pause");assert.throws(()=>p.decide(q.review.ticket,true),/paused/);
 p.control(id,"resume");p.control(id,"cancel");
 assert.throws(()=>p.decide(q.review.ticket,true));await p.wait();
 assert.equal(p.pending.size,0);assert.deepEqual(h.data.notes,[]);
 assert.ok(p.snapshot().every(x=>x.phase==="cancelled"&&!x.review));
});
test("Two pending notes cannot silently race. A stale decision fails without an automatic retry.",async t=>{
 const {h,p,wait}=make(t);const a=p.start(task()),b=p.start(task());
 const [x,y]=await Promise.all([wait(a),wait(b)]);
 p.decide(x.review.ticket,true);p.decide(y.review.ticket,true);await p.wait();
 assert.equal(h.data.notes.length,1);assert.match(p.jobs.get(b).error,/CONTEXT_CHANGED|Approval/);
});
test("File changes after a calculation invalidate approval even for a different target",async t=>{
 const {h,p,wait}=make(t);
 const file=base=>h.action({command:"files.write",input:{name:"time.csv",base,text:"count\n"+(2+base)}});
 assert.ok(file(0).ok);const id=p.start(task("Inspect")),q=await wait(id);
 assert.match(q.sources[0].preview,/"sum":2/);assert.equal(q.sources[0].revision,1);
 assert.ok(file(1).ok);p.decide(q.review.ticket,true);await p.wait();
 assert.match(p.jobs.get(id).error,/SOURCE_CHANGED/);assert.equal(h.data.notes.length,0);
});
test("A separate model envelope or an out-of-scope child cannot authorize proposals",async t=>{
 const {p,h}=make(t,()=>({command:"decide",input:{ticket:"injected",allow:true}}));
 const id=p.start(task());await p.wait();
 assert.deepEqual(p.jobs.get(id).failure,{code:"unknownTool",call:1});
 assert.match(p.jobs.get(id).error,/outside the desktop tool list/);
 assert.equal(p.pending.size,0);
 assert.throws(()=>verifyApproval(h,p.jobs.get(id),note));
 const denied=new ReviewPool({infer:async()=>reply(note),execute:()=>assert.fail()});
 const x=denied.start({...task(),permissions:[]});await denied.wait();
 // The standalone legacy pool retains its original error. DeskPool scope is covered by reply_failures.test.cjs.
 assert.equal(denied.pending.size,0);
 assert.equal(denied.jobs.get(x).error,"Command or permission denied");
});
test("Unrelated window focus cannot invalidate a different target's approval",async t=>{
 const {h}=make(t),a={command:"desktop.minimize",input:{app:"notebook"}};
 const before=stamp(h,a);h.place("crew","open");assert.equal(stamp(h,a),before);
 h.place("notebook","open");assert.notEqual(stamp(h,a),before);
});
