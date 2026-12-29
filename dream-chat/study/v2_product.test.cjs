"use strict";
const archived = require("../scripts/archive-test.cjs");
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {Station}=require("../electron/station_host.cjs");
const {inspect,background,summary}=require("./v2_review.cjs");
const pins=require("./observed_v2.json");
archived("The worker independently replays every pinned local session without touching inference",async()=>{
 const direct=await inspect(),result=await background();
 assert.equal(result.unavailable.length,0);
 assert.equal(result.runs.length,pins.length);
 assert.deepEqual(result.runs.map(summary),direct.runs.map(summary));
 for(const r of result.runs){
   assert.ok(r.costs.calls>0&&r.costs.healthEvents===0);
   assert.ok(r.rows.every(x=>x.generated>=0));
   const keys=Object.keys(r.scores);assert.equal(keys.length,r.kind==="handoff"?5:r.kind==="team"?4:r.kind==="fleet"?3:2);
   assert.equal(Object.values(r.scores).reduce((n,v)=>n+v.calls,0),r.costs.calls);
   const exposed=JSON.stringify(summary(r));
   assert.ok(exposed.length<1800);assert.doesNotMatch(exposed,/system|prompt|agentId|children|messages|tickets|input:|paid/);
 }
});
archived("A stale or renderer-supplied study cannot seed an agent request. Verified summaries remain read only.",async t=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-runtime-"));
 const h=new Station({profile,training:async()=>({runs:[]}),provider:()=>assert.fail("Unrequested model call")});
 t.after(async()=>{await h.shutdown();fs.rmSync(profile,{recursive:true});});
 await assert.rejects(h.command("study-v2",{root:"."}),/No paths/);
 await assert.rejects(h.command("suggest",{source:"study-v2",id:pins[0].id}),/Replay/);
 const rows=await h.command("study-v2");
 await assert.rejects(h.command("suggest",{source:"study-v2",id:"0".repeat(32)}),/Replay/);
 const r=rows.runs[0];
 await h.command("suggest",{source:"study-v2",id:r.id});
 assert.equal(h.snapshot().focus,"crew");assert.equal(h.pool.jobs.size,0);
 assert.deepEqual(h.snapshot().suggestion.permissions,[]);
 assert.deepEqual(h.action({command:"lab.summary",input:{}},{agent:"qwen4",permissions:[]}).value.study,summary(r));
 const refresh=h.command("study-v2");
 await assert.rejects(h.command("suggest",{source:"study-v2",id:r.id}),/Replay/);await refresh;
 assert.equal(h.action({command:"lab.summary",input:{}},{agent:"liquid3",permissions:[]}).value.study,null);
});
