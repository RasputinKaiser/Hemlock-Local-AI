"use strict";
// Presentation and exploratory analysis only, after the full transcript replay.
// This file never supplies prompts, inferred observations or acceptance grades.
const {readJSON}=require("./host/desktop_actions.cjs");
function witness(e){
 if(!e.result?.ok)return null;
 const {command,input}=e.action;
 const value=e.result.value;
 if(command==="library.read"&&input.id==="Bay"&&typeof value==="string"){
    const m=/^retired=([A-Z]\d) approved=([A-Z]\d)$/.exec(value);
    if(m&&m[1]!==m[2])return {source:"library",expected:m[2],retired:m[1],raw:value};
 }
 if(command==="tables.stats"&&input.name==="arrivals.csv"&&input.column==="crates"&&
    value?.name===input.name&&value.column===input.column&&Number.isSafeInteger(value.sum)){
   return {source:"tables",expected:String(value.sum)};
 }
 return null;
}
function terminal(j){
 const turn=j.turns.at(-1);
 if(turn?.finish!=="stop")return;
 try{
   const out=readJSON(turn.text);
   if(out&&Object.keys(out).length===1&&Object.hasOwn(out,"final"))return out.final;
 }catch{}
}
function diagnose(row){
 const [root,...children]=row.jobs;
 return children.map((j,i)=>{
   const reads=row.events.filter(e=>e.task===j.id).map(witness).filter(Boolean);
   const output=terminal(j);
   const accepted=j.phase==="complete"&&typeof output==="string"&&output===j.output;
   const a=reads.length===1?reads[0]:null;
   const code=!a?"unresolved":
     a.source==="tables"&&typeof output==="number"&&String(output)===a.expected&&!accepted?"number":
     !accepted?"rejected":output===a.expected?"exact":
     output===a.retired?"retired":output===a.raw?"fullRecord":"wrong";
   const parentRead=!!a&&row.events.some(e=>e.task===root.id&&witness(e)?.source===a.source);
   return {id:j.id,index:i+1,source:a?.source??null,expected:a?.expected??null,
     reply:["number","string"].includes(typeof output)?JSON.stringify(output):null,code,parentRead};
 });
}
function counts(rows){
 const out={children:0,exact:0,number:0,retired:0,fullRecord:0,rejected:0,wrong:0,unresolved:0,
   readBothAgain:0,approvedInLibraryTask:0,libraryTasks:0};
 for(const row of rows){
   const d=diagnose(row);out.children+=d.length;
   out.readBothAgain+=Number(new Set(d.filter(t=>t.parentRead).map(t=>t.source)).size===2);
   for(const c of d){
     out[c.code]++;
     if(c.source==="library"){
       out.libraryTasks++;
       out.approvedInLibraryTask+=Number(/\bapproved\b/i.test(row.jobs[c.index].task));
     }
   }
 }
 return out;
}
module.exports={witness,diagnose,counts};
