"use strict";
// Follow-up only. Same parent system, same original user request and scoring as
// the prior optional-delegation arm. No child exists until the model requests it.
const fs=require("node:fs"),path=require("node:path");
const {childBrief,styles}=require("../electron/child_brief.cjs");
const team=require("./team.cjs"),baseline=require("./v2_experiment.cjs");
const {start}=require("./live_channel.cjs");
const {beginRun,append,inventory}=require("../electron/lab_client.cjs");
const {digest,readJSON}=require("./host/desktop_actions.cjs");
const {bundle,checkRuntime,sha,eq,need}=require("./v2_evidence.cjs");
const arms=["solo",...styles];
const base=baseline.protocol("team","qwen4","open");
const pins=Object.fromEntries(["handoff.cjs","../electron/child_brief.cjs"].map(f=>[f,sha(fs.readFileSync(path.join(__dirname,f)))]));
const order=[];
for(let block=0;block<arms.length;block++)for(let side=0;side<4;side++){
 const arm=arms[(block+side)%arms.length],assigned=arm==="solo"?"solo":"same";
 const key=team.matrix.find(k=>k.agent==="qwen4"&&k.side===side&&k.arm===assigned);
 order.push({key,arm,block,id:"brief/"+arm+"/"+side});
}
const protocol={schema:"hemlock.child-brief-development/1",kind:"team",runtime:base.runtime,wire:base.wire,
  parentPlan:digest(base),prior:"cb7f36e0536cb0edf7782d0aae33300a2980adeda5527e6a6eb4085ddd1eeb84",
  pins,limits:base.limits,ms:base.ms,modelPin:base.modelPin,sessionMaxSec:base.sessionMaxSec,order,
  scope:"Open diagnostic after observing the initial optional-delegation failure. Same worlds, independent fresh tasks. No protected examples or changes to prior judgments.",
  purpose:"Estimate the effect of original request context and explicit string-only final type on autonomous task sharing. No model action, child, output normalization or permission grant is supplied by the host.",
  test:"Parent first messages must match exactly across all four optional arms. Separately report parent first-output agreement. Compare plain, type-only, brief-only and both on every side plus fresh solo. Require both rejoined, exact successful facts and no parent source lookup for strict credit.",
  primary:"All four strict handoffs with no false DONE, unwanted edit or missing evidence. Prespecify both versus plain. A correct app outcome alone is a secondary measure. Report costs against solo even with success.",
  analysis:"If first actions differ this is a total-system comparison, not an isolated child effect. Child evidence alone is never an app success."};
const pin=digest(protocol);
function render(messages,trial,isChild){
 const baseMessages=baseline.teamPrompt(messages,{key:trial.key,arm:trial.key.arm});
 if(!isChild)return baseMessages;
 need(trial.key.arm==="same","Unexpected child in solo");
 return childBrief(baseMessages,trial.arm,team.protocol.prompt+" "+team.protocol.arms.same);
}
function score(trial,row){
 const g=baseline.teamScore(trial,row);
 const kids=row.jobs.filter(x=>x.parent);
 const [code,n]=team.protocol.worlds[trial.key.side];
 const reports=(command,value)=>kids.some(j=>j.phase==="complete"&&j.output===value&&row.events.some(e=>e.task===j.id&&e.action.command===command&&e.result.ok));
 const children=kids.map(k=>k.turns.at(-1)?.text);
 let numbers=0;
 for(const text of children)try{if(typeof readJSON(text).final==="number")numbers++;}catch{}
 return {...g,codeReturned:reports("library.read",code),sumReturned:reports("tables.stats",String(n+19)),
  unquoted:numbers,fullTreePrompt:row.calls.reduce((n,x)=>n+x.reply.promptTokens,0)};
}
async function episode(trial,ask){
 let intended;
 const calls=[],roles=[];
 const row=await team.episode(trial.key,async(agent,m,cap,remaining)=>{
   need(agent==="qwen4"&&cap===128,"Unexpected runtime");
   if(!intended)intended=m[1].content;
   const child=m[1].content!==intended;
   const messages=render(m,trial,child);
   const c=await ask(messages,remaining);
   roles.push(child);calls.push(c);return c.r;
 });
 need(calls.length===row.calls.length&&calls.length>0&&row.calls.every((c,i)=>c.reply&&!c.error&&
   roles[i]===(c.task!==row.jobs[0].id)&&eq(calls[i].messages,render(c.messages,trial,c.task!==row.jobs[0].id))),"Ambiguous or failed role transport");
 return {trial,calls,row,grade:score(trial,row)};
}
async function collect(svc,save){
 const prep=await svc.ask("open",[],90000,true);
 need(prep.agent==="qwen4"&&Number.isSafeInteger(prep.pid),"Runtime mismatch");
 save("prepared.json",prep);
 for(const [i,t] of order.entries()){
   need(svc.remaining()>40000,"Reserve for release");
   const result=await episode(t,async(messages,remaining)=>{
      const queued=Date.now(),r=await svc.ask("open",messages,Math.min(remaining,svc.remaining()-5000)),returned=Date.now();
      need(r.pid===prep.pid&&r.agent===prep.agent&&!r.loadMs&&!r.verifyMs&&r.arm==="open","Controller identity changed");
      return {messages,queued,r,returned};
   });
   save("episode-"+i+".json",result);
 }
}
async function verifyEpisode(e){
 let n=0;
 const played=await episode(e.trial,async(messages)=>{
    const c=e.calls[n++];need(c&&eq(c.messages,messages)&&c.r.arm==="open","Child context or wrapper changed");return c;
 });
 need(n===e.calls.length&&eq(baseline.taskShape(played.row),baseline.taskShape(e.row)),"Role or execution drift");
 need(eq(team.grade(e.trial.key,e.row),e.row.grade)&&eq(score(e.trial,e.row),e.grade),"Grade mismatch");
 need(Number.isSafeInteger(e.row.wallMs)&&e.row.wallMs+4*n>=e.grade.inferenceMs,"Bad task timing");
 for(const j of e.row.jobs){
    const calls=e.row.calls.filter(c=>c.task===j.id);
    need(calls.length===j.turns.length&&j.turns.every((t,i)=>Number.isInteger(t.queueMs)&&t.queueMs>=0&&
       calls[i].requested>=0&&calls[i].returned>=calls[i].requested&&calls[i].returned<=e.row.wallMs+1),"Bad child clock");
 }
}
function analyze(episodes){
 need(episodes.length===order.length&&episodes.every((e,i)=>eq(order[i],e.trial)),"Wrong order or missing episode");
 const results={};
 for(const arm of arms){
   const group=episodes.filter(r=>r.trial.arm===arm);
   const sum=k=>group.reduce((n,r)=>n+Number(r.grade[k]),0);
   results[arm]={...baseline.teamSummary(episodes,arm),sumReturned:sum("sumReturned"),
      codeReturned:sum("codeReturned"),unquoted:sum("unquoted"),parentReads:sum("parentRead")};
 }
 const assignments=[];
 for(let side=0;side<4;side++){
    const group=episodes.filter(e=>e.trial.key.side===side&&e.trial.arm!=="solo");
    need(group.length===4&&new Set(group.map(e=>digest(e.calls[0].messages))).size===1,"Changed parent requests");
    assignments.push({side,sameFirstReply:new Set(group.map(e=>digest([e.calls[0].r.text,e.calls[0].r.finish]))).size===1,
       allIssued:group.every(e=>e.grade.issued)});
 }
 need(new Set(episodes.filter(e=>e.trial.arm!=="solo").map(e=>digest(e.calls[0].messages))).size===1,"Hidden app detail in request");
 return {results,assignments};
}

async function check(b){
 const {id,kind,p,head,prep,count,episodes}=b;
 need(kind==="team"&&eq(p,protocol),"Unknown follow-up");
 const costs=checkRuntime(b,episodes.flatMap(e=>e.calls));
 for(const e of episodes)await verifyEpisode(e);
 const {results:scores,assignments}=analyze(episodes);
 const rows=episodes.map(({trial,row,grade})=>({id:trial.id,arm:trial.arm,side:trial.key.side,...grade,
   jobs:row.jobs.map(({id,agent,parent,task,output,error,phase,turns})=>({id,agent,parent,task,output,error,phase,turns})),
   events:row.events,calls:row.calls.map(({task,reply})=>({task,text:reply.text,finish:reply.finish,
     outputTokens:reply.outputTokens,elapsedMs:reply.elapsedMs}))}));
 return {id,pin:b.pin,count,kind:"handoff",plan:pin,engine:p.runtime.engine,agent:prep.agent,started:head.started,costs,scores,assignments,rows,wire:p.wire};
}
async function run(expected){
 need(expected===pin&&inventory().find(m=>m.id==="qwen4")?.staged,"Missing reviewed plan or model");
 need(process.platform==="win32"&&process.env.CUDA_VISIBLE_DEVICES!=="-1","Use the Windows guard");
 const run=beginRun("team"),hashes={"header.json":sha(fs.readFileSync(path.join(run.dir,"header.json")))};
 const save=(name,value)=>{hashes[name]=append(run.dir,name,value);};
 save("format-plan.json",{run:run.id,...protocol});
 const svc=start(run,protocol,hashes["format-plan.json"]),abort=()=>void svc.close();
 process.once("SIGINT",abort);
 try{
   await collect(svc,save);
   need(await svc.close(),"Lease or release failure");
   hashes["gpu-health.json"]=sha(fs.readFileSync(path.join(run.dir,"gpu-health.json")));
   const final=append(run.dir,"team-final.json",{id:run.id,pin,hashes});
   return await check(bundle({id:run.id,pin:final,kind:"team"}));
 }catch(e){
   await svc.close();append(run.dir,"interrupted.json",{reason:e.message,at:Date.now()});throw Error(e.message+" ["+run.id+"]");
 }finally{process.removeListener("SIGINT",abort);}
}
if(require.main===module){
 const [op,a,b]=process.argv.slice(2);
 (async()=>{
   if(op==="plan")return {pin,protocol};
   let r;
   if(op==="verify")r=await check(bundle({kind:"team",id:a,pin:b}));
   else if(op==="--confirm-local-gpu")r=await run(a);
   else throw Error("Use plan or verify ID SHA");
   const {rows,...summary}=r;return summary;
 })().then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=2;});
}
module.exports={protocol,pin,order,episode,collect,verifyEpisode,check,analyze,score,render};
