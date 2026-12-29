"use strict";
const archived = require("../scripts/archive-test.cjs");
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {diagnose,counts}=require("./brief_diagnosis.cjs");
const {pairTrace,selectWire,compare,flags,duplicates}=require("./v2_analysis.cjs");
const {inspect}=require("./v2_review.cjs");
let receipt;
const observed=async(kind,engine)=>{
 const r=await (receipt??=inspect());assert.equal(r.unavailable.length,0);
 const x=r.runs.find(m=>m.kind===kind&&m.engine===engine);
 assert.ok(x);return x;
};
const example=async()=>structuredClone((await observed("team","qwen4")).rows.find(q=>q.arm==="same"));
archived("Developing a wire choice cannot silently trade an extra false completion or unwanted edit for a pair",async()=>{
 const r=await observed("format","qwen4");
 assert.equal(selectWire(r),"open");assert.equal((await observed("team","qwen4")).wire,"open");
 const x=structuredClone(r);x.scores.object.unwanted=0;
 assert.equal(selectWire(x),"open");
 x.scores.object.falseDone=0;assert.equal(selectWire(x),"object");
 x.scores.object.unwanted=1;assert.equal(selectWire(x),"open");
 assert.equal(compare(r.scores.open,r.scores.object).gained,2);
 assert.throws(()=>selectWire({...x,engine:"maple"}));
});
test("Changed outputs before and after different tool evidence have different labels",()=>{
 const t=(text,observed)=>({text,observed,finish:"stop"});
 const a={family:"test",side:0,prompt:"Task",turns:[t("read","A"),t("write A",null)]};
 const b={...a,side:1,turns:[t("read","B"),t("write B",null)]};
 assert.ok(pairTrace([a,b]).responseChangedAfterEvidence);
 assert.equal(pairTrace([a,{...b,turns:[t("guess","B")]}]).responseChangedAfterEvidence,false);
 assert.equal(pairTrace([a,{...b,turns:[t("read","B"),t("write A",null)]}]).responseChangedAfterEvidence,false);
 assert.throws(()=>pairTrace([a,a]));assert.throws(()=>pairTrace([a,{...b,prompt:"Different"}]));
});
archived("The Liquid subtraction is unsupported by an observation but differs from the prompt example. Maple exactly submitted the sample note twice",async()=>{
 const a=(await observed("format","liquid3")).rows.filter(r=>r.arm==="object").flatMap(r=>flags(r).arithmeticBeforeRecord);
 assert.equal(a.length,2);assert.ok(a.every(r=>r.input.a===5&&r.input.b===3&&!r.equalsExample));
 const b=(await observed("format","maple-final")).rows.filter(r=>r.arm==="object").flatMap(r=>flags(r).exactDefaultNotes);
 assert.equal(b.length,2);
});
archived("Successful duplicate notes are counted only within an episode, separately from error calls",async()=>{
 const r=await observed("catalog","maple-final");
 const d=duplicates(r.rows.filter(x=>x.arm==="types"));
 assert.equal(d.saved,18);assert.equal(d.repeated,13);assert.equal(d.episodes.length,4);
 const change={text:JSON.stringify({command:"notebook.add",input:{title:"Fact",body:"14"}}),observed:{ok:true}};
 assert.equal(duplicates([{turns:[change]},{turns:[change,{...change,observed:{ok:false}}]}]).repeated,0);
});
archived("Eight real optional children yielded four rejected numbers, two retired codes and two full records",async()=>{
 const rows=(await observed("team","qwen4")).rows.filter(r=>r.arm==="same");
 assert.deepEqual(counts(rows),{children:8,exact:0,number:4,retired:2,fullRecord:2,wrong:0,rejected:0,unresolved:0,
   readBothAgain:4,approvedInLibraryTask:0,libraryTasks:4});
 assert.ok(rows.every(r=>r.passed&&!r.strictJoin));
 for(const row of rows)assert.deepEqual(row.diagnosis,diagnose(row));
});
archived("A missing, unrelated, misassigned, ambiguous or unsuccessful child read cannot be credited via a parent read",async()=>{
 for(const alter of [(r,e)=>r.events.splice(r.events.indexOf(e),1),(r,e)=>{e.action.input.name="other.csv";},
  (r,e)=>{e.task=r.jobs[0].id;},(r,e)=>{r.events.push(structuredClone(e));},(r,e)=>{e.result.ok=false;}]){
    const row=await example();
    const e=row.events.find(v=>v.action.command==="tables.stats"&&v.task!==row.jobs[0].id);alter(row,e);
    assert.equal(diagnose(row).find(c=>c.id===row.jobs[2].id).code,"unresolved");
 }
});
archived("Changed and unchanged parent assignments remain separate from the handoff outcome",async()=>{
 const r=await observed("handoff","qwen4");
 assert.deepEqual(r.assignments.map(x=>x.sameFirstReply),[false,false,true,true]);
 assert.ok(r.assignments.every(x=>x.allIssued));
 const worlds=r.rows.filter(t=>t.arm==="both").sort((a,b)=>a.side-b.side);
 assert.deepEqual(worlds.map(t=>t.strictJoin),[true,false,false,true]);
 assert.ok(worlds.every(t=>t.diagnosis.length===2&&t.diagnosis.every(d=>d.code==="exact")));
 for(const side of [2,3]){
   const all=r.rows.filter(t=>t.side===side&&t.arm!=="solo");
   assert.equal(new Set(all.map(t=>t.jobs[0].turns[0].text)).size,1);
   assert.deepEqual(all.find(t=>t.arm==="plain").diagnosis.map(t=>t.code),[side===3?"fullRecord":"retired","number"]);
   assert.equal(worlds[side].parentRead,side===2);
 }
});
archived("Synthetic field mutations preserve bare numbers, wrong numbers and strings as distinct outcomes",async()=>{
 const r=await example(),j=r.jobs[2],last=j.turns.at(-1);
 const get=()=>diagnose(r).find(d=>d.id===j.id);
 const expected=get().expected;assert.equal(get().reply,expected);assert.equal(get().code,"number");
 last.text='{"final":0}';assert.equal(get().code,"rejected");
 last.text=JSON.stringify({final:expected});assert.equal(get().code,"rejected");
 j.phase="complete";j.output=expected;assert.equal(get().code,"exact");assert.equal(get().reply,JSON.stringify(expected));
 last.finish="length";assert.equal(get().code,"rejected");
 last.finish="stop";last.text='{"final":1,"final":"'+expected+'"}';assert.equal(get().code,"rejected");
 assert.equal(r.strictJoin,false);
});
