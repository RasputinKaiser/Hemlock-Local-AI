"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const {sessionDrafts,chatKey}=require("../src/station/sessionDrafts.js");
const key=chatKey("maple",null),chat=(text,thread=null)=>({agent:"maple",thread,text});
test("each desktop owns its editor state and never serializes or reuses a draft",()=>{
 const d=sessionDrafts(),fresh=sessionDrafts();
 const events=[],off=d.subscribe(()=>events.push(d.snapshot()));
 const first=d.put(key,chat("  Blue 🌙 "));
 const same=d.put(key,chat("  Blue 🌙 "),first);
 a.notEqual(first,same);a.equal(d.snapshot()[0].text,"  Blue 🌙 ");
 a(Object.isFrozen(d.snapshot()));a(Object.isFrozen(same));
 a.deepEqual(fresh.snapshot(),[]);a.equal(d.drop(first),false);
 a.equal(d.put(key,chat("other"),first),undefined);
 a.equal(d.drop(same),true);a.deepEqual(d.snapshot(),[]);
 off();d.put(key,chat("after"));
 a.equal(events.length,3);a.equal(JSON.stringify(d),"{}");
});
test("a pending confirmation spans a close, blocks repeat submission and retains a cancelled draft",async()=>{
 const d=sessionDrafts(),row=d.put(key,chat("Ask once"));
 let resume,requests=0;
 const blocked=()=>{throw Error("second request")};
 const ready=d.review(row,()=>new Promise(ok=>{requests++;resume=ok}));
 const current=d.snapshot()[0];a(current.busy);
 a.equal(d.drop(current),false);a.equal(d.put(key,chat("oops"),current),undefined);
 a.equal(await d.review(current,blocked),undefined);
 a.equal(await d.review(row,blocked),undefined);
 resume(null);a.equal(await ready,null);a.equal(d.snapshot()[0],row);
 await a.rejects(d.review(row,async()=>{throw Error("interrupted")}),/interrupted/);
 a.equal(d.snapshot()[0],row);
 a.equal(await d.review(row,async()=>{requests++;return "task-id"}),"task-id");
 a.equal(await d.review(row,blocked),undefined);
 a.deepEqual(d.snapshot(),[]);a.equal(requests,2);
});
test("changing recipients cannot replace a draft or leak stale context into a fresh chat",async()=>{
 const d=sessionDrafts(),old=chatKey("maple","id");
 const source=d.put(old,chat("Reply","id")),other=d.put(key,chat("Unrelated"));
 const third=d.put(chatKey("liquid3",null),{agent:"liquid3",thread:null,text:"Question"});
 a.equal(d.fresh(source),undefined);a.equal(d.snapshot().length,3);
 a(d.drop(other));const moved=d.fresh(source);
 a.equal(moved.text,"Reply");a.equal(moved.agent,"maple");a.equal(moved.thread,null);
 a.equal(moved.key,key);a.equal(d.fresh(source),undefined);
 a.equal(d.drop(source),false);a(d.snapshot().includes(third));
 a.notEqual(chatKey("maple",null),chatKey("maple","new"));
 a.notEqual(chatKey("maple","a:b"),chatKey("maple:a","b"));
});
test("returning from confirmation cannot delete a draft for another model or another thread",async()=>{
 const d=sessionDrafts(),row=d.put(key,chat("Original"));
 const next=chatKey("maple","next");
 let other;
 await d.review(row,async()=>{
   other=d.put(next,chat("Original","next"));
   return "done";
 });
 a.deepEqual(d.snapshot(),[other]);
});
