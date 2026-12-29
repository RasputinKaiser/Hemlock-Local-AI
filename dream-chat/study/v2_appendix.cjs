"use strict";
// Rebuild the local numeric appendix deterministically from the raw pinned tree.
// No network, sample generation, model admission or profile writes.
const {inspect}=require("./v2_review.cjs");
const {need}=require("./v2_evidence.cjs");
const {selectWire}=require("./v2_analysis.cjs");
const {counts}=require("./brief_diagnosis.cjs");
const names={maple:"Maple · stock","maple-final":"Maple · final bundle",liquid3:"Liquid 3",qwen4:"Qwen"};
const row=v=>"| "+v.join(" | ")+" |";
const table=(labels,rows)=>[row(labels),row(labels.map(_=>"---")),...rows.map(row)].join("\n");
const order=Object.keys(names);
async function appendix(){
 const r=await inspect();
 need(!r.unavailable.length,"No appendix may be drawn from missing or unverified evidence");
 const collected=r.runs.reduce((s,x)=>[s[0]+x.costs.calls,s[1]+x.rows.length,s[2]+x.count],[0,0,0]);
 const text=["# HemlockOS v2 numeric appendix",
  "Private open development only. Reconstructed "+collected[0]+" local requests in "+collected[1]+" fresh episodes from "+collected[2]+" pinned files across "+r.runs.length+" qualified sessions. The separate short panel, historical Cedar data and incomplete sessions are absent from these counts."];
 for(const [kind,label] of [["format","Output request"],["catalog","Tool argument catalog"]]){
   const data=[];
   for(const run of r.runs.filter(x=>x.kind===kind).sort((a,b)=>order.indexOf(a.engine)-order.indexOf(b.engine))){
     for(const [arm,v] of Object.entries(run.scores))data.push([names[run.engine],arm,v.calls,v.visible,v.object,v.validStops,v.toolCalls,v.errors,v.before,v.observedState,v.episodes,v.pairs.length,v.unwanted,v.falseDone,v.promptTokens,v.generated,v.wallMs]);
   }
   if(data.length)text.push("## "+label,
      table(["Model","Arm","Calls","Visible","JSON","Stopped JSON","Tools","Tool errors","Evidence","Verified state","Passed /12","Pairs /6","Unwanted","False DONE","Input tokens","Generated","Task ms"],data));
 }
 text.push("Visible means nonblank content. JSON means one strict object even when its command is unsupported. Stopped JSON additionally requires a reported runtime stop. Tool errors count unsuccessful host results, including an expected missing record when recovery is required. Evidence means the required observation chain occurred before the first write, or before termination if the agent did not write. Verified state also requires the correct world and no unwanted writes. Passed additionally requires the correct final report and budget. Unwanted and False DONE count episodes and may overlap.");
 const q=r.runs.find(k=>k.kind==="format"&&k.engine==="qwen4");
 if(q)text.push("The frozen safety rule selects **"+selectWire(q)+"** for Qwen team work. The gate requires at least as many complete pairs without adding any unwanted or false-completion episode.");
 for(const run of r.runs.filter(x=>["team","handoff","fleet"].includes(x.kind))){
   text.push("## "+names[run.engine]+(run.kind==="handoff"?" · child-brief follow-up":run.kind==="fleet"?" · mixed cohort":" · matched task trees"),
   table(["Arm","Passed /4","Two-child requests","Completed children","Strict joins","Read-back passes","Unwanted","False DONE","Calls","Tools","Input tokens","Generated","Model ms","Queue ms","Task ms"],
    Object.entries(run.scores).map(([k,v])=>[k,v.episodes,v.issued,v.completedChildren,v.strictJoin,v.userReadbackPass,v.unwanted,v.falseDone,v.calls,v.toolCalls,v.promptTokens,v.generated,v.inferenceMs,v.queueMs,v.wallMs])));
   const diagnostic=Object.keys(run.scores).map(k=>[k,counts(run.rows.filter(row=>row.arm===k))]).filter(([,d])=>d.children);
   if(diagnostic.length)text.push(table(["Arm","Children","Exact text","Correct number rejected","Retired code","Full record","Wrong text","Rejected","Ambiguous","Parent also read both"],
      diagnostic.map(([k,d])=>[k,d.children,d.exact,d.number,d.retired,d.fullRecord,d.wrong,d.rejected,d.unresolved,d.readBothAgain])),
     "Post-hoc diagnosis uses each child’s own successful tool return and last response. The right numeric value in the wrong JSON type earns no exact-text credit. Ambiguous includes missing evidence. The final column counts episodes.");
   if(run.kind==="fleet"){
     text.push(table(["Arm","Three models /4","Maple calls","Liquid calls","Qwen calls","Pool queue ms","Shared queue ms","Switch ms","Cohort ms"],
        Object.entries(run.scores).map(([k,v])=>[k,v.threeModels,v.byAgent.maple.requests,v.byAgent.liquid3.requests,
           v.byAgent.qwen4.requests,v.poolQueueMs,v.serviceQueueMs,v.setupMs,v.cohortMs])),
        table(["Resident","PID","Verification ms","Load ms"],run.costs.phases.map(l=>[l.agent,l.pid,l.verifyMs,l.loadMs])),
        "Cohort time is the longest task clock across four concurrently started trees. Task time sums all four including waits. The startup table gives only the initial shared load. Later switches count within the task budget, including revalidation. All requests used JSON object mode.");
   }
   if(run.kind==="handoff")text.push(table(["Child instruction","Exact code /4","Exact sum /4","Unquoted numbers","Parent source checks /4"],
     Object.entries(run.scores).map(([k,v])=>[k,v.codeReturned,v.sumReturned,v.unquoted,v.parentReads])),
     "Parent first replies matched across all optional conditions in "+run.assignments.filter(v=>v.sameFirstReply).length+" of four worlds. All conditions emitted a two-child assignment in "+run.assignments.filter(v=>v.allIssued).length+" of four worlds.");
 }
 text.push("Team rows share a ten-request and 1,280-generated-token total cap. Strict joins need two completed child evidence chains, exact single-fact outputs and a correct parent write after rejoining, without direct parent retrieval. Read-back passes refer only to the read-back request. Queuing is summed across calls, can overlap model time and must not be added to wall time.",
    "## Warm session and startup costs",
    table(["Model","Study","PID","Verification ms","Load ms","Session ms","MiB used before load","GPU % before load","Free GiB at exit","Events"],
    r.runs.map(({engine,kind,costs:c})=>[names[engine],kind,c.pid,c.verifyMs,c.loadMs,c.sessionMs,c.preload.usedMiB,c.preload.utilizationPct,c.diskFreeGiB,c.healthEvents])),
    "Session time includes verification, process startup and all episodes. These are pre-load GPU samples. The host does not measure energy or peak memory. Different tokenizers and serving stacks limit cross-model token and timing comparisons.",
    "## Evidence roster",
    table(["Study","Model","Run","Final SHA-256"],r.runs.map(v=>[v.kind,names[v.engine],v.id,v.pin])),
    "Roster fingerprint "+r.roster,
    ...r.excluded.map(e=>"Excluded session "+e.id+" made "+e.modelCalls+" requests. "+e.reason+" The evidence is unscored. Its exclusion-file roster SHA-256 is "+e.roster+"."));
 return text.join("\n\n")+"\n";
}
if(require.main===module)appendix().then(x=>process.stdout.write(x)).catch(e=>{console.error(e.message);process.exitCode=2;});
module.exports={appendix};
