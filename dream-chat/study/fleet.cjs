"use strict";
// Each tree runs the original AgentPool and application fixtures. The only
// shared resource between roots is a queue for one physical inference service.
const fs=require("node:fs"),path=require("node:path");
const team=require("./team.cjs"),ref=require("./v2_experiment.cjs");
const {beginRun,append,MODELS,inventory}=require("../electron/lab_client.cjs");
const {start}=require("./fleet_channel.cjs");
const {childBrief}=require("../electron/child_brief.cjs");
const {digest}=require("./host/desktop_actions.cjs");
const {bundle,eq,need,sha}=require("./v2_evidence.cjs");
const hash=f=>sha(fs.readFileSync(path.join(__dirname,f)));
const pins=Object.fromEntries(["fleet.cjs","fleet_channel.cjs","fleet_runtime.py","typed_runtime.py","v2_experiment.cjs",
 "v2_evidence.cjs","../electron/child_brief.cjs","../electron/review_pool.cjs"].map(f=>[f,hash(f)]));
const runtime={controller:hash("../electron/lab_service.py"),adapter:pins["fleet_runtime.py"],
 engines:{qwen4:"qwen4",liquid3:"liquid3",maple:"maple-final"},wires:{qwen4:"object",liquid3:"object",maple:"object"},
 underlying:pins["typed_runtime.py"],template:"3f9f91adce23f26eaac67d9f71cb6bd3042dcdfc613a946945167198cafd53dd",maxPhases:5};
const arms=["solo","both","mixed"];
const order=arms.flatMap(arm=>[2,0,3,1].map(side=>{
 const key=team.matrix.find(k=>k.agent==="qwen4"&&k.arm===(arm==="both"?"same":arm)&&k.side===side);
 return {arm,key,id:"fleet/"+arm+"/"+side};
}));
const protocol={
 schema:"hemlock.mixed-cohort/1",runtime,pins,team:team.pin,models:digest(MODELS),limits:team.protocol.limits,ms:team.protocol.ms,
 parentStudy:"cb494ea866900656c05a2e41a678461b47f052ca8868c7c1974c10e340815f84",
 wireStudy:"9a9bebac8721417fd14312bd34a02bd3ff91dba5995f46870b6e869b2ce07e44",
 selection:"New exploratory cohort following the later Qwen field-type catalog result. All models receive object requests. Earlier open Verify comparisons and selection are unchanged. Same and mixed use the original-plus-quote child brief.",
 order,arms,temperature:0,cache:false,seed:73021,
 task:"Original four crossed Intake worlds, Qwen coordinator. Independent concurrent roots in a fixed cohort order. Same child context and quote requirement in both delegable arms. Parent chooses whether to delegate, to which permitted agents and for what. No required split or supplied answers.",
 engine:"Only Qwen may act as a parent. Mixed children use Liquid 3 or Maple final with JSON requested. One resident process. Inspect each tree separately. A two-child request without both distinct non-parent models earns no mixed credit.",
 residency:"The original within-tree queue permits at most two overtakes. In each cohort serve resident roots first, then pending children with same-resident priority and a Liquid 3 tie break, then pending parents. Max three child residence phases in either order, max one returning Qwen phase. At most one running server.",
 timing:"Shared Qwen startup reported separately. Four roots per cohort share a serial model queue. Each tree gets 180 seconds including waits and model swaps, ten calls and 1280 generated tokens. Report summed task time and makespan separately. More than five loads, deadline miss, identity error or failed guard invalidates the run.",
 endpoint:"Report all-four correct worlds, strict joins and actual three-model use. A mixed benefit requires all four strict mixed joins, more verified worlds than solo, no added unwanted or false reports, and no more generated tokens than the same-model team. Report all costs even on failure.",
 limitsOfEvidence:"Same open cases. Post-hoc system comparison. Assignment, model, host placement and output settings can change together. No confirmation, automatic retries or inferred model substitutions."
};
const pin=digest(protocol);
function render(messages,trial,child){
 const m=ref.teamPrompt(messages,{...trial,arm:trial.key.arm});
 if(child)return childBrief(m,"both",team.protocol.prompt+" "+team.protocol.arms[trial.key.arm]);
 if(trial.arm==="mixed"&&m[0].content.includes('"delegate"')){
   const pattern='{"agent":"qwen4","task":"QUESTION"}';
   const replacement=a=>'{"agent":"'+a+'","task":"QUESTION"}';
   need(m[0].content.split(pattern).length===3,"Wrong optional roster");
   m[0].content=m[0].content.replace(pattern,replacement("maple")).replace(pattern,replacement("liquid3"));
 }
 return m;
}
// All first parent requests run while Qwen is warm. Drain an available
// model before switching. Defer returning parents until all children finish.
// A slow task can delay another. The 180s wall budget includes that wait.
function choose(pending,resident,children){
 const available=a=>pending.findIndex(x=>x.agent===a);
 if(!children&&available("qwen4")>=0)return available("qwen4");
 if(resident!=="qwen4"&&available(resident)>=0)return available(resident);
 if(available("liquid3")>=0)return available("liquid3");
 if(available("maple")>=0)return available("maple");
 return available("qwen4");
}
const turn=()=>new Promise(r=>setImmediate(r));
async function cohort(arm,invoke){
 need(arms.includes(arm),"Unknown cohort");
 const group=order.filter(x=>x.arm===arm),pending=[],created=Date.now();
 let pump=false,active="qwen4",children=false,n=0,error;
 async function drain(){
   await turn();await turn();
   if(!pending.length){pump=false;return;}
   const index=choose(pending,active,children);
   const [job]=pending.splice(index,1);
   try{
     if(error)throw error;
     const {messages,trial,agent,requested}=job;
     active=agent;if(agent!=="qwen4")children=true;
     const queued=Date.now(),remaining=team.protocol.ms-(queued-created);
     need(remaining>0&&n<40,"Batch idle limit or call cap");
     const r=await invoke(agent,messages,Math.min(remaining,job.remaining),trial,n);
     const returned=Date.now();
     need(returned-created<=team.protocol.ms&&r.agent===agent&&r.arm===runtime.wires[agent],"Missed deadline or wrong engine");
     job.resolve({index:n++,agent,messages,requested,queued,returned,r});
   }catch(e){error=e;job.reject(e);}
   void drain();
 }
 function enqueue(data){return new Promise((resolve,reject)=>{
   if(error){reject(error);return;}
   pending.push({...data,resolve,reject});
   if(!pump){pump=true;void drain();}
 });}
 const rows=await Promise.all(group.map(async trial=>{
   const calls=[];
   const root=team.protocol.prompt+" "+team.protocol.arms[trial.key.arm];
   const row=await team.episode(trial.key,async(agent,messages,cap,remaining)=>{
     need(cap===128&&Object.hasOwn(runtime.wires,agent),"Wrong token limit or model");
     const child=messages[1].content!==root;
     const adapted=render(messages,trial,child);
     const call=await enqueue({trial,messages:adapted,agent,remaining,requested:Date.now()});
     calls.push(call);return call.r;
   });
   return {trial,created,calls,row};
 }));
 if(error)throw error;
 for(const e of rows){
   validateRole(e);
   e.grade=score(e.trial,e.row,e.calls);
 }
 return rows;
}
function score(t,row,calls){
 const g=ref.teamScore(t,row);
 const used=new Set(calls.map(c=>c.agent));
 return {...g,threeModels:used.size===3,serviceQueueMs:calls.reduce((n,x)=>n+x.queued-x.requested,0)};
}
function validateRole({row,calls,trial}){
 need(row.calls.length===calls.length&&calls.length>0&&row.calls.every((c,i)=>{
   const child=c.task!==row.jobs[0].id,agent=c.agent;
   const roster=child&&trial.arm==="mixed"?["maple","liquid3"]:["qwen4"];
   return c.reply&&!c.error&&roster.includes(agent)&&agent===calls[i].agent&&eq(c.reply,calls[i].r)&&
     eq(calls[i].messages,render(c.messages,trial,child));
 }),"Ambiguous role, lost call or wrong model");
}

function sequence(rows){
 const all=rows.flatMap(e=>e.calls).sort((a,b)=>a.index-b.index);
 need(all.every((c,i)=>c.index===i),"Missing or repeated request");
 return all;
}
function summarize(rows){
 const arm=rows[0].trial.arm;
 const r=ref.teamSummary(rows,arm);
 const wire=sequence(rows),sum=key=>rows.reduce((n,e)=>n+Number(e.grade[key]),0);
 return {...r,threeModels:sum("threeModels"),serviceQueueMs:sum("serviceQueueMs"),
   queueMs:r.queueMs+sum("serviceQueueMs"),poolQueueMs:r.queueMs,
   cohortMs:Math.max(...rows.map(e=>e.row.wallMs)),
   setupMs:sum("loadMs")+sum("verificationMs"),
   byAgent:Object.fromEntries(Object.keys(runtime.engines).map(agent=>{
     const x=wire.filter(c=>c.agent===agent).map(c=>c.r);
     return [agent,{requests:x.length,generated:x.reduce((n,c)=>n+c.outputTokens,0),input:x.reduce((n,c)=>n+c.promptTokens,0)}];
   }))};
}
async function verifyGroup(arm,rows){
 const original=order.filter(t=>t.arm===arm);
 need(eq(rows.map(e=>e.trial),original)&&new Set(rows.map(e=>e.created)).size===1,"Group incomplete or reordered");
 const wire=sequence(rows);
 let i=0;
 const played=await cohort(arm,async(agent,messages,remaining,trial,n)=>{
    const c=wire[i++];
    need(c&&n===c.index&&agent===c.agent&&eq(messages,c.messages)&&rows.find(e=>e.trial.id===trial.id).calls.includes(c),"Dispatch or prompt drift");
    return c.r;
 });
 need(i===wire.length,"Missing model calls");
 for(const [j,e] of rows.entries()){
   validateRole(e);
   const {trial,row,calls,created}=e;
   need(eq(ref.taskShape(row),ref.taskShape(played[j].row)),"State machine or tool drift");
   need(eq(team.grade(trial.key,row),row.grade)&&eq(score(trial,row,calls),e.grade),"Grade drift");
   need(Number.isSafeInteger(row.wallMs)&&row.wallMs>0&&row.wallMs<=team.protocol.ms&&e.grade.within,"Task clock or token limit");
   let last=created;
   for(const [k,c] of calls.entries()){
      need(c.requested>=last&&c.queued>=c.requested&&c.returned>=c.queued&&c.returned<=created+row.wallMs+8&&
         Math.abs((c.requested-created)-row.calls[k].requested)<=10&&Math.abs((c.returned-created)-row.calls[k].returned)<=10,
         "Clock or wait drift");
      last=c.returned;
   }
   for(const task of row.jobs){
     const actual=row.calls.filter(x=>x.task===task.id);
     need(task.turns.length===actual.length&&task.turns.every((v,k)=>Number.isSafeInteger(v.queueMs)&&v.queueMs>=0&&
       Math.abs(actual[k].returned-actual[k].requested-v.wallMs)<=12),"Agent counter mismatch");
   }
 }
 return summarize(rows);
}
function runtimeCheck(b,wire){
 const {p,prep,health:h,head}=b,loads=h.loads,first=loads[0];
 const phases=loads.map(l=>l.agent);
 need(phases.filter(a=>a!=="qwen4").length<=3&&phases.slice(1,-1).every(a=>a!=="qwen4")&&
   phases.every((a,i)=>a!==phases[i-1]&&Object.hasOwn(runtime.engines,a)),"Unreviewed load sequence");
 need(eq(p,protocol)&&eq(runtime,h.fleet)&&h.controller===runtime.controller&&h.exitCode===0&&h.events?.length===0&&
   h.initial.gpuWindow.status==="clear at check"&&h.initial.pause===false&&!h.initial.gpuHealthHold&&!h.initial.godotRunning&&
   h.diskFreeGiB>=24&&h.calls===wire.length&&h.calls>0&&h.calls<=120&&loads.length<=5&&
   h.admission.length>=1+loads.length&&h.admission.every(a=>a.disk>=24&&a.runway>=180),"Study or guard mismatch");
 need(first.agent==="qwen4"&&first.pid===prep.pid&&prep.agent==="qwen4"&&prep.arm===runtime.wires.qwen4&&prep.loadMs===first.loadMs&&
   prep.verifyMs===first.verifyMs&&new Set(loads.map(l=>l.pid)).size===loads.length,"Unbound load");
 for(const l of loads){
   need(l.modelRoot===MODELS[l.agent].folder&&l.args[1]===MODELS[l.agent].alias&&
      Number.isSafeInteger(l.pid)&&l.pid>0&&Number.isSafeInteger(l.loadMs)&&l.loadMs>0&&Number.isSafeInteger(l.verifyMs)&&l.verifyMs>=0&&
      l.before.utilizationPct<=15&&l.before.totalMiB-l.before.usedMiB>=21000&&
      ((l.agent==="maple")?(l.args.at(-4)==="--chat-template-file"&&l.args.at(-3).endsWith("final-only.jinja")&&
        l.args.at(-2)==="--reasoning"&&l.args.at(-1)==="off"):!l.args.includes("--chat-template-file")),"Wrong runtime or swap");
 }
 const start=Date.parse(h.startedAt),end=Date.parse(h.finishedAt);
 need(Date.parse(head.started)<=start&&end>start&&end<h.deadlineUnix*1000+5000,"Session clock mismatch");
 let k=0,last=start;
 const expected=wire.map(c=>{
   const {r,agent,queued,returned}=c;
   const switched=loads[k].agent!==agent;
   if(switched)k++;
   const owner=loads[k],arm=runtime.wires[agent];
   need(r.agent===agent&&r.arm===arm&&owner?.agent===agent&&r.pid===owner.pid&&
     r.verifyMs===(switched?owner.verifyMs:0)&&r.loadMs===(switched?owner.loadMs:0)&&
     [queued,returned,c.requested,r.elapsedMs,r.promptTokens,r.outputTokens].every(Number.isSafeInteger)&&
     c.requested>=start&&queued>=last&&returned>=queued&&returned<=end&&r.elapsedMs>=0&&
     r.elapsedMs+r.loadMs+r.verifyMs<=returned-queued+30&&r.promptTokens>0&&r.outputTokens>=0&&r.outputTokens<=128&&
     typeof r.text==="string"&&(!r.text||r.outputTokens>0)&&r.promptTokens+r.outputTokens<=4096&&["stop","length","other"].includes(r.finish),
     "Unbound model, cost or clock");
   last=returned;
   return {agent,arm,pid:owner.pid,format:arm==="open"?null:{type:"json_object"}};
 });
 need(k+1===loads.length&&eq(expected,h.fleetCalls),"Unexpected model transitions");
 return {loadMs:first.loadMs,verifyMs:first.verifyMs,pid:first.pid,calls:h.calls,sessionMs:Math.round(h.elapsedSec*1000),
    preload:first.before,diskFreeGiB:h.diskFreeGiB,healthEvents:0,
    phases:loads.map(({agent,pid,loadMs,verifyMs})=>({agent,pid,loadMs,verifyMs}))};
}
async function check(b){
 const {id,kind,p,count,head,episodes}=b;
 need(kind==="team"&&eq(p,protocol)&&eq(episodes.map(t=>t.trial),order),"Wrong mixed protocol");
 const scores={},wire=[];
 for(const arm of arms){
   const group=episodes.filter(e=>e.trial.arm===arm);
   scores[arm]=await verifyGroup(arm,group);
   wire.push(...sequence(group));
 }
 const costs=runtimeCheck(b,wire);
 const rows=episodes.map(({trial,grade,row})=>({id:trial.id,arm:trial.arm,side:trial.key.side,...grade,
   jobs:row.jobs.map(({id,agent,parent,task,output,error,phase,turns})=>({id,agent,parent,task,output,error,phase,turns})),
   events:row.events,calls:row.calls.map(({task,agent,reply})=>({task,agent,text:reply.text,finish:reply.finish,
     outputTokens:reply.outputTokens,elapsedMs:reply.elapsedMs}))}));
 return {id,pin:b.pin,count,kind:"fleet",plan:pin,engine:"qwen4",agent:"qwen4",started:head.started,costs,scores,rows};
}

async function run(expected){
 need(expected===pin&&Object.keys(runtime.engines).every(agent=>inventory().find(x=>x.id===agent)?.staged),"Missing reviewed fleet");
 need(process.platform==="win32"&&process.env.CUDA_VISIBLE_DEVICES!=="-1","Windows coordinated slot required");
 const record=beginRun("team"),hashes={"header.json":sha(fs.readFileSync(path.join(record.dir,"header.json")))};
 const save=(name,value)=>{hashes[name]=append(record.dir,name,value);};
 save("format-plan.json",{run:record.id,...protocol});
 const svc=start(record,protocol,hashes["format-plan.json"]);
 const abort=()=>void svc.close();
 process.once("SIGINT",abort);
 const pending=[];
 try{
   save("prepared.json",await svc.ask("qwen4",[],90000,true));
   let i=0;
   for(const arm of arms){
     need(svc.remaining()>195000,"Insufficient time for another complete cohort");
     pending.length=0;
     const rows=await cohort(arm,async(agent,messages,remaining,trial,n)=>{
       const r=await svc.ask(agent,messages,Math.min(remaining,svc.remaining()-5000));
       pending.push({id:trial.id,n,agent,messages,r});
       return r;
     });
     for(const row of rows)save("episode-"+(i++)+".json",row);
     pending.length=0;
   }
   need(await svc.close(),"Controller release failed");
   hashes["gpu-health.json"]=sha(fs.readFileSync(path.join(record.dir,"gpu-health.json")));
   const final=append(record.dir,"team-final.json",{id:record.id,pin,hashes});
   return await check(bundle({id:record.id,pin:final,kind:"team"}));
 }catch(e){
   await svc.close();save("interrupted.json",{reason:e.message,pending,at:Date.now()});
   throw Error(e.message+" ["+record.id+"]");
 }finally{process.removeListener("SIGINT",abort);}
}
if(require.main===module){
 const [op,a,b]=process.argv.slice(2);
 (async()=>{
   if(op==="plan")return {pin,protocol};
   const r=op==="--confirm-local-gpu"?await run(a):op==="verify"?await check(bundle({kind:"team",id:a,pin:b})):null;
   need(r,"Use plan or verify ID SHA");const {rows,...summary}=r;return summary;
 })().then(v=>console.log(JSON.stringify(v,null,2))).catch(e=>{console.error(e.message);process.exitCode=2;});
}
module.exports={protocol,pin,order,cohort,verifyGroup,choose,render,score,check,sequence,runtimeCheck};
