"use strict";
const {digest}=require("./desktop_actions.cjs");
const allowed=new Set(["format","catalog","team","handoff","fleet"]);
const numeric=x=>{if(!Number.isSafeInteger(x)||x<0)throw Error("Non-numeric measurement");return x;};
const tag=x=>{if(typeof x!=="string"||!/^[a-z][a-z0-9-]{0,28}$/.test(x))throw Error("Invalid identifier");return x;};
// No generated model content is placed in a spreadsheet cell.
function project(runs){
 return runs.map(r=>{
   if(!allowed.has(r.kind)||!/^[0-9a-f]{64}$/.test(r.pin))throw Error("Unknown measured study");
   const team=["team","handoff","fleet"].includes(r.kind);
   return {kind:r.kind,pin:r.pin,engine:tag(r.engine),rows:Object.entries(r.scores).map(([arm,v])=>({
    engine:tag(r.engine),condition:tag(arm),
    ...(team?{strict_joins:numeric(v.strictJoin),spawned_children:numeric(v.spawned)}:{complete_pairs:numeric(v.pairs.length),evidence_first:numeric(v.before)}),
    ...(r.kind==="fleet"?{three_model_worlds:numeric(v.threeModels),cohort_ms:numeric(v.cohortMs),switch_ms:numeric(v.setupMs),
       maple_calls:numeric(v.byAgent.maple.requests),liquid3_calls:numeric(v.byAgent.liquid3.requests),qwen_calls:numeric(v.byAgent.qwen4.requests)}:{}),
    episodes:numeric(v.episodes),total:team?4:12,unwanted:numeric(v.unwanted),false_done:numeric(v.falseDone),
    model_calls:numeric(v.calls),tool_calls:numeric(v.toolCalls),input_tokens:numeric(v.promptTokens),generated_tokens:numeric(v.generated),
    final_sha256:"sha256-"+r.pin,wall_ms:numeric(v.wallMs)
   }))};
 });
}
function emit(verified,kind){
 if(!allowed.has(kind))throw Error("Choose one study type");
 const rows=verified.filter(r=>r.kind===kind).flatMap(r=>r.rows);
 if(!rows.length)throw Error("Recheck files before saving scores");
 const header=Object.keys(rows[0]),text=[header.join(","),...rows.map(r=>header.map(k=>{
    const v=String(r[k]);
    if(!/^[a-z0-9-]+$/.test(v))throw Error("Unprojected data");
    return v;
 }).join(","))].join("\n");
 return {text,base:"study-"+kind+"-"+digest(rows).slice(0,8)};
}
function save(station,kind){
 const {text,base}=emit(station.studySheets||[],kind);
 for(let i=0;i<=64;i++){
    const name=base+(i?"-"+i:"")+".csv";
    const same=station.documents.find(d=>d.name.toLowerCase()===name);
    if(same){
      if(same.versions.at(-1).text===text)return {name:same.name,created:false};
      continue;
    }
    const result=station.action({command:"files.write",input:{name,base:0,text}});
    if(!result.ok)throw Error(result.code);
    return {name,created:true};
 }
 throw Error("No remaining workspace slots");
}
module.exports={project,emit,save};
