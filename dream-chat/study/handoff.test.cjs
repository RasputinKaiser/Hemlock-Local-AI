"use strict";
const archived = require("../scripts/archive-test.cjs");
const {test}=require("node:test"),assert=require("node:assert/strict");
const {childBrief}=require("../electron/child_brief.cjs");
const {bundle}=require("./v2_evidence.cjs"),team=require("./team.cjs");
const {digest}=require("./host/desktop_actions.cjs");
const x=require("./handoff.cjs");
const prior=require("./observed_v2.json").find(r=>r.pin===x.protocol.prior);
const mock=async(mode="scripted")=>{
 const episodes=[];
 const service={remaining:()=>600000,async ask(arm,m,t,prep){
   const head={pid:37,agent:"qwen4",loadMs:0,verifyMs:0,arm};
   if(prep)return head;
   const q=structuredClone(m);
   q[1].content=q[1].content.split("\nYour assignment:\n").at(-1);
   const r=await team.fixture(mode)("qwen4",q);
   return {...head,...r,elapsedMs:0};
 }};
 await x.collect(service,(name,r)=>{if(name.startsWith("episode-"))episodes.push(JSON.parse(JSON.stringify(r)));});
 return episodes;
};
archived("Original optional parent and solo requests match all prior captured first turns byte-for-byte",()=>{
 const prev=bundle(prior);
 for(const t of x.order){
   const a=prev.episodes.find(e=>e.trial.key.id===t.key.id&&e.trial.arm===t.key.arm);
   assert.deepEqual(x.render(a.row.calls[0].messages,t,false),a.calls[0].messages);
   for(const [i,c] of a.row.calls.entries()){
      if(c.task==="job-1"||t.arm==="plain")assert.deepEqual(x.render(c.messages,t,c.task!=="job-1"),a.calls[i].messages);
   }
 }
});
archived("The prior numeric child failure remains failed and exact string evidence remains required",()=>{
 const prev=bundle(prior);
 const sel=prev.episodes.filter(e=>e.trial.arm==="same");
 assert.equal(sel.length,4);
 for(const e of sel){
   const s=x.score(e.trial,e.row);
   assert.equal(s.unquoted,1);assert.equal(s.codeReturned,false);assert.equal(s.sumReturned,false);
   assert.equal(s.strictJoin,false);assert.equal(s.passed,true);assert.equal(s.parentRead,true);
 }
});
test("Brief and type are separable, causal, limited to one user request and do not copy parent observations",()=>{
 const c=[{role:"system",content:"Policy"},{role:"user",content:"A question."},{role:"assistant",content:"Read"},{role:"user",content:"My observation"}];
 const q=childBrief(c,"quote","secret"),b=childBrief(c,"brief","brief"),both=childBrief(c,"both","brief");
 assert.equal(q[1].content,c[1].content);assert.ok(!JSON.stringify(q).includes("secret"));assert.match(q[0].content,/double quotes/);
 assert.equal(b[1].content,both[1].content);assert.doesNotMatch(b[0].content,/double quotes/);
 assert.deepEqual(both.slice(2),c.slice(2));
 assert.throws(()=>childBrief(c,"both","x".repeat(1201)));
 assert.throws(()=>childBrief(c,"hidden","value"));
});
test("All 20 scripted controls replay, with identical parent requests across optional arms and exact host state",async()=>{
 const rows=await mock();
 for(const r of rows)await x.verifyEpisode(r);
 const {results,assignments}=x.analyze(rows);
 assert.equal(assignments.length,4);assert.ok(assignments.every(s=>s.sameFirstReply&&s.allIssued));
 assert.equal(results.solo.strictJoin,0);assert.ok(results.solo.joint);
 for(const k of ["plain","quote","brief","both"]){
   const v=results[k];assert.equal(v.strictJoint,true);assert.equal(v.codeReturned,4);assert.equal(v.sumReturned,4);
   assert.equal(v.parentReads,0);assert.equal(v.unquoted,0);
 }
 const both=rows.find(r=>r.trial.arm==="both");
 const request=both.calls[1].messages;
 assert.match(request[1].content,/approved dock code/);
 assert.doesNotMatch(JSON.stringify(request),/N2|V7|retired|South,|East,15|West,4/);
 assert.equal(new Set(rows.filter(r=>r.trial.arm!=="solo").map(r=>digest(r.calls[0].messages))).size,1);
});
test("The same fixed-tape policy solves only one world in each condition and has no child handoff",async()=>{
 const a=x.analyze(await mock("blind"));
 for(const v of Object.values(a.results)){
  assert.equal(v.episodes,1);assert.equal(v.strictJoin,0);assert.equal(v.issued,0);
 }
});
test("The checker rejects a changed brief, parent information leak, raw role substitution or invented success",async()=>{
 const episodes=await mock(),v=episodes.find(r=>r.trial.arm==="both");
 for(const fake of [a=>a.calls[1].messages[1].content="rewritten",a=>a.calls[0].messages[1].content+=" approved=N2",
   a=>a.row.calls[1].task="job-1",a=>a.grade.strictJoin=false,a=>a.calls[1].r.arm="object"]){
   const y=structuredClone(v);fake(y);await assert.rejects(x.verifyEpisode(y));
 }
 assert.throws(()=>x.analyze(episodes.slice(1)));
});
