"use strict";
const {isMainThread,parentPort,Worker,workerData}=require("node:worker_threads");
const {report,bundle,need}=require("./v2_evidence.cjs");
const {check}=require("./v2_experiment.cjs");
const {digest}=require("./host/desktop_actions.cjs");
const pins=JSON.parse(require('node:fs').readFileSync(require('../electron/frozen_assets.cjs').file('study/observed_v2.json'),'utf8'));
const {diagnose}=require("./brief_diagnosis.cjs");
// Review only the independent roster included in the installed source.
// The renderer supplies neither a filename nor a hash.
async function inspect(){
 need(pins.length&&pins.length<=24&&new Set(pins.map(p=>p.id)).size===pins.length,"Invalid roster");
 const runs=[],unavailable=[];
 for(const p of pins){
   try{
    const b=bundle(p);
    const run=p.kind==="format"?report(b):
      b.p.schema==="hemlock.child-brief-development/1"?await require("./handoff.cjs").check(b):
      b.p.schema==="hemlock.mixed-cohort/1"?await require("./fleet.cjs").check(b):await check(b);
    if(p.kind==="team")for(const row of run.rows)row.diagnosis=diagnose(row);
    runs.push(run);
   }catch{unavailable.push({id:p.id,kind:p.kind});}
 }
 let excluded;
 try{excluded=[require("./excluded_v2.cjs").rejected()];}
 catch{excluded=[];unavailable.push({kind:"excluded"});}
 return {roster:digest(pins),checked:new Date().toISOString(),runs,excluded,unavailable};
}
function background(){
 return new Promise((resolve,reject)=>{
   const worker=new Worker(__filename,{workerData:"replay"});
   const clock=setTimeout(()=>{void worker.terminate();reject(Error("Test replay timed out"));},20000);
   let reported=false;
   worker.once("message",v=>{reported=true;clearTimeout(clock);resolve(v);});
   worker.once("error",()=>{clearTimeout(clock);reject(Error("Test replay was unavailable"));});
   worker.once("exit",()=>{clearTimeout(clock);if(!reported)reject(Error("Test replay was interrupted"));});
 });
}
function summary(r){
 return {kind:r.kind,model:r.engine,receipt:r.id,conditions:Object.fromEntries(Object.entries(r.scores).map(([k,v])=>[k,
   ["team","handoff","fleet"].includes(r.kind)?{worlds:v.episodes,outOf:4,strictJoins:v.strictJoin,wrongEdits:v.unwanted,generated:v.generated}:
    {pairs:v.pairs.length,outOf:6,episodes:v.episodes,of:12,wrongEdits:v.unwanted,generated:v.generated}])),
  evidence:"Open development. Replayed local receipts. No live rerun or fresh confirmation."};
}
if(!isMainThread&&workerData==="replay")inspect().then(v=>parentPort.postMessage(v));
else if(require.main===module)inspect().then(v=>{
 const totals=v.runs.reduce((s,x)=>({calls:s.calls+x.costs.calls,receipts:s.receipts+x.count,episodes:s.episodes+x.rows.length}),
    {calls:0,receipts:0,episodes:0});
 const rows=v.runs.map(({rows,...x})=>x);
 console.log(JSON.stringify({...v,runs:rows,totals},null,2));if(v.unavailable.length)process.exitCode=2;
}).catch(e=>{console.error(e.message);process.exitCode=2;});
module.exports={inspect,background,summary};
