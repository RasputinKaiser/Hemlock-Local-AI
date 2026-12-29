"use strict";
// A completed assistant message is separate from a clean controller release.
// Store run identity and health status on the affected task, never task text
// in this transport ledger. There is no benchmark score for a workspace call.
const fs=require("node:fs"),path=require("node:path");
const {MODELS,OUT}=require("./lab_client.cjs");
const {launchPlan,normal}=require("./response_profile.cjs");
const {eq,need,read}=require("../study/v2_evidence.cjs");
const {digest}=require("./desktop_actions.cjs");
const guard="4d12facf8398f254e9acf42dfd94894229ea2f81459d3211049a5e59b890a66c";
function verify(run,profile,ledger){
 const {dir,id,header}=run,meta=fs.lstatSync(dir);
 need(meta.isDirectory()&&!meta.isSymbolicLink()&&!path.relative(dir,fs.realpathSync.native(dir))&&
    id===header.id&&header.kind==="workspace"&&header.host===guard&&header.models===digest(MODELS)&&
    eq(header,read(dir,"header.json").value),"Unexpected workspace identity");
 const {value:h,hash}=read(dir,"gpu-health.json");
 const start=Date.parse(h.startedAt),end=Date.parse(h.finishedAt);
 need(h.controller===guard&&h.exitCode===0&&Array.isArray(h.events)&&!h.events.length&&
    h.initial.gpuWindow.status==="clear at check"&&!h.initial.gpuHealthHold&&!h.initial.pause&&!h.initial.godotRunning&&
    h.diskFreeGiB>=24&&h.calls===ledger.length&&h.calls>0&&h.loads.length>0&&
    h.admission.length>h.loads.length&&h.admission.every(a=>a.disk>=24&&a.runway>=180)&&
    Date.parse(header.started)<=start&&start<end&&end<h.deadlineUnix*1000+5000,
    "Session health cannot be verified");
 const phases=ledger.filter((c,i)=>i===0||ledger[i-1].pid!==c.pid);
 need(h.loads.length===phases.length&&phases.every(({pid,agent},i)=>{
   const l=h.loads[i];
   return l.pid===pid&&Number.isSafeInteger(pid)&&pid>0&&l.agent===agent&&l.modelRoot===MODELS[agent].folder&&
     l.args[1]===MODELS[agent].alias&&l.args.includes("--chat-template-file")===(profile==="maple-final")&&
     l.before.utilizationPct<=15&&l.before.totalMiB-l.before.usedMiB>=21000;
 })&&ledger.every((c,i)=>!i||c.pid!==ledger[i-1].pid||c.agent===ledger[i-1].agent),"Unmatched model process");
 if(profile===normal){
   need(!h.formatTest&&!h.formatCalls&&!fs.existsSync(path.join(dir,"format-plan.json")),"Unexpected format intervention");
 }else{
   const plan=launchPlan(run,profile);
   need(eq(plan,read(dir,"format-plan.json").value)&&eq(h.formatTest,plan.runtime)&&
      ledger.every(c=>c.agent===plan.runtime.agent)&&eq(h.formatCalls,ledger.map(({agent,pid})=>
        ({agent,pid,arm:"object",format:{type:"json_object"}}))),"Unconfirmed output settings");
 }
 return {id,hash,calls:h.calls,status:"released"};
}
function monitor(service,run,profile){
 const ledger=[],tasks=new Set();
 const done=service.done.then(result=>{
   if(!result.ok)return {ok:false,blocked:result.blocked||"No verified release"};
   try{return {ok:true,proof:verify(run,profile,ledger)};}
   catch{return {ok:false,blocked:"Session health, model identity or calls could not be verified."};}
 });
 return {profile,id:run.id,tasks,done,stop(){service.stop();return done;},
   async ask(job,agent,messages,limit){
     tasks.add(job.id);tasks.add(job.root);
     const r=await service.ask(agent,messages,limit);
     need(r.agent===agent&&Number.isSafeInteger(r.pid)&&r.pid>0,"Model identity drift");
     ledger.push({pid:r.pid,agent});
     return r;
   }};
}
function settle(station,session,result){
 const {id,tasks}=session;
 const state=result.ok?result.proof:{id,status:"unconfirmed"};
 for(const t of [...station.pool.jobs.values(),...station.archive]){
   if(!tasks.has(t.id))continue;
   t.sessions??=[];
   const i=t.sessions.findIndex(v=>v.id===id);
   if(i<0)t.sessions.push(state);else t.sessions[i]=state;
 }
 if(result.ok)return;
 station.notice="Local session "+id.slice(0,8)+" closed without verified health. Related pending actions stopped. Check any earlier changes.";
 for(const t of station.pool.jobs.values()){
   if(tasks.has(t.id)&&!t.parent&&!["complete","failed","cancelled"].includes(t.phase))station.pool.control(t.id,"cancel");
 }
}
function restore(list,root=OUT){
 if(!Array.isArray(list))return [];
 return list.slice(0,24).map(value=>{
   const id=/^[0-9a-f]{32}$/.test(value?.id)?value.id:null;
   if(id&&value.status==="released"&&/^[0-9a-f]{64}$/.test(value.hash)){
     try{
       const dir=path.join(root,id);
       const s=fs.lstatSync(dir);
       need(s.isDirectory()&&!s.isSymbolicLink()&&!path.relative(dir,fs.realpathSync.native(dir)),"Unexpected folder");
       const h=read(dir,"header.json").value,item=read(dir,"gpu-health.json");
       if(h.kind==="workspace"&&h.id===id&&h.host===guard&&item.hash===value.hash&&
          item.value.exitCode===0&&item.value.events?.length===0&&item.value.diskFreeGiB>=24)
         return {id,hash:item.hash,status:"released",calls:item.value.calls};
     }catch{}
   }
   return {id:id||"unknown",status:"unconfirmed"};
 });
}
module.exports={verify,monitor,settle,restore};
