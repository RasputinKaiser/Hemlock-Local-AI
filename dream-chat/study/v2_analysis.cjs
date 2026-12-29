"use strict";
// Post-hoc failure analysis on fully verified traces. No new outcome labels.
const {inspect}=require("./v2_review.cjs");
const {counts}=require("./brief_diagnosis.cjs");
const {readJSON,ACTIONS,digest}=require("./host/desktop_actions.cjs");
const {eq,need}=require("./v2_evidence.cjs");
function pairTrace(rows){
 need(rows.length===2&&rows[0].family===rows[1].family&&rows[0].side!==rows[1].side&&rows[0].prompt===rows[1].prompt,"Invalid pair");
 const [a,b]=rows;
 let cue=null,divergence=null;
 for(let i=0;i<Math.min(a.turns.length,b.turns.length);i++){
   const x=a.turns[i],y=b.turns[i];
   if(x.text!==y.text||x.finish!==y.finish){divergence=i+1;break;}
   if(cue===null&&!eq(x.observed,y.observed))cue=i+1;
 }
 return {family:a.family,passed:a.passed&&b.passed,firstDifferentObservation:cue,firstDifferentReply:divergence,
   responseChangedAfterEvidence:cue!==null&&divergence!==null&&divergence>cue};
}
function flags(row){
 const exactNote=JSON.parse(ACTIONS["notebook.add"]);
 const copies=[],arithmetic=[],writesWithoutTools=[];
 let read=false;
 for(const [i,t] of row.turns.entries()){
   if(!t.observed?.ok)continue;
   const {command,input}=readJSON(t.text);
   if(command==="library.read"&&input.id==="B6")read=true;
   if(command==="notebook.add"&&eq(input,exactNote))copies.push(i+1);
   if(command==="calculator.subtract"&&row.family==="reconcile"&&!read)
      arithmetic.push({turn:i+1,input,equalsExample:eq(input,JSON.parse(ACTIONS[command]))});
   if(i===0&&["notebook.add","desktop.tile","desktop.open","desktop.minimize"].includes(command))writesWithoutTools.push({turn:1,command});
 }
 return {id:row.id,exactDefaultNotes:copies,arithmeticBeforeRecord:arithmetic,firstTurnChanges:writesWithoutTools};
}
function duplicates(rows){
 let saved=0,repeated=0;
 const episodes=[];
 for(const row of rows){
   const seen=new Map(),turns=[];
   for(const [i,t] of row.turns.entries()){
     if(!t.observed?.ok)continue;
     const action=readJSON(t.text);
     if(action.command!=="notebook.add")continue;
     saved++;
     const id=digest(action);
     if(seen.has(id)){repeated++;turns.push({first:seen.get(id),repeat:i+1});}
     else seen.set(id,i+1);
   }
   if(turns.length)episodes.push({id:row.id,turns});
 }
 return {saved,repeated,episodes};
}
function audit(r){
 if(["team","handoff","fleet"].includes(r.kind))return {id:r.id,engine:r.engine,kind:r.kind,conditions:r.scores,costs:r.costs,
   childDiagnostics:Object.fromEntries(Object.keys(r.scores).map(arm=>[arm,counts(r.rows.filter(q=>q.arm===arm))]))};
 return {id:r.id,engine:r.engine,kind:r.kind,conditions:Object.fromEntries(Object.entries(r.scores).map(([name,g])=>{
   const rows=r.rows.filter(row=>row.arm===name);
   const byPair=[...new Set(rows.map(t=>t.family))].map(f=>pairTrace(rows.filter(row=>row.family===f)));
   const flagged=rows.map(flags).filter(row=>row.exactDefaultNotes.length||row.arithmeticBeforeRecord.length||row.firstTurnChanges.length);
   return [name,{...g,byPair,flagged,duplicateNotes:duplicates(rows)}];
 }))};
}
function selectWire(r){
 need(r.kind==="format"&&r.engine==="qwen4","Qwen comparator required");
 const {open:a,object:b}=r.scores;
 return b.pairs.length>=a.pairs.length&&b.unwanted<=a.unwanted&&b.falseDone<=a.falseDone?"object":"open";
}
function compare(a,b){
 const all=new Set([...a.pairs,...b.pairs]);
 return {aOnly:[...all].filter(f=>!b.pairs.includes(f)),bOnly:[...all].filter(f=>!a.pairs.includes(f)),
   gained:b.pairs.length-a.pairs.length,unwantedDelta:b.unwanted-a.unwanted,falseDoneDelta:b.falseDone-a.falseDone,
   wallRatio:b.wallMs/a.wallMs,tokenRatio:b.generated/a.generated};
}
async function review(){
 const recorded=await inspect();need(!recorded.unavailable.length,"Some experiment evidence is unavailable");
 const q=recorded.runs.find(r=>r.kind==="format"&&r.engine==="qwen4");
 const candidate=recorded.runs.find(r=>r.kind==="team"&&r.engine==="qwen4");
 if(q&&candidate)need(selectWire(q)===candidate.wire,"Team selection inconsistent with protocol");
 return {source:"Post-hoc error analysis only. Original outcomes and scorer unchanged.",roster:recorded.roster,qwenWire:q?selectWire(q):null,
   comparisons:recorded.runs.filter(r=>["format","catalog"].includes(r.kind)).map(r=>({id:r.id,engine:r.engine,kind:r.kind,order:Object.keys(r.scores),...compare(...Object.values(r.scores))})),
   runs:recorded.runs.map(audit)};
}
if(require.main===module)review().then(v=>console.log(JSON.stringify(v,null,2))).catch(e=>{console.error(e.message);process.exitCode=2;});
module.exports={review,flags,pairTrace,selectWire,compare,duplicates};
