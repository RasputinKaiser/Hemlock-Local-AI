"use strict";
// Two development experiments. Trusted host stages isolated worlds. Only the
// transformed system text and ordinary messages are sent over the local pipe.
const path=require("node:path"),fs=require("node:fs"),{performance}=require("node:perf_hooks");
const {session,plan}=require("./study.cjs"),format=require("./format.cjs"),team=require("./team.cjs");
const {signature,typedMessages}=require("../electron/review_pool.cjs");
const {digest,readJSON}=require("./host/desktop_actions.cjs");
const {beginRun,append,inventory}=require("../electron/lab_client.cjs");
const {bundle,report,checkRuntime,sha,eq,need}=require("./v2_evidence.cjs");
const {start}=require("./live_channel.cjs");
const pins=Object.fromEntries(["v2_experiment.cjs","live_channel.cjs","v2_evidence.cjs","../electron/review_pool.cjs",
  "format.cjs","typed_runtime.py","team.cjs"].map(f=>[f,sha(fs.readFileSync(path.join(__dirname,f)))]));
const criteria={
 catalog:"Six matched pairs. Original examples versus type signatures and source-first guidance as a bundle. Compare joint success, unwanted edits, false DONE and whole-task cost. No recovery or extraction from malformed replies.",
 team:"One family with two factors, four worlds per condition. No hidden facts in the initial request. Joint success needs all four verified outcomes. Two-child handoff also needs an exact single fact from each independent child before the parent's only write, with neither fact retrieved directly by the parent.",
};
const variants=["solo","review","same","recommend"];
function protocol(kind,engine,wire){
 need(["catalog","team"].includes(kind)&&["open","object"].includes(wire),"Unknown experiment");
 const base=format.protocol(engine),{runtime}=base;
 const common={schema:"hemlock.os-development/2",kind,pins,runtime,wire,modelPin:base.modelPin,baseline:base.original,
   temperature:0,seed:73021,sessionMaxSec:600,primary:criteria[kind],
   scope:"Real local model, in-memory app fixtures. Open development only. No repairs, retries, human approval or production profile access. Runtime stop is not proof of native EOS."};
 if(kind==="catalog")return {...common,policy:base.policy,caps:base.caps,panel:base.panel,
   order:base.order.map(t=>{const arm=t.arm==="open"?"examples":"types";return {...t,id:arm+"/"+t.key.id,arm};})};
 const order=[];
 for(let block=0;block<4;block++)for(let side=0;side<4;side++){
   const arm=variants[(block+side)%4];
   const key=team.matrix.find(k=>k.agent===runtime.agent&&k.side===side&&k.arm===(arm==="recommend"?"same":arm));
   order.push({id:[runtime.agent,arm,side].join("/"),key,arm,block});
 }
 return {...common,teamPin:team.pin,conditions:{solo:"no delegation",review:"solo, user requests a read-back",
   same:"delegation available, optional",recommend:"same, system recommends two independent lookups, still optional"},
   limits:team.protocol.limits,ms:team.protocol.ms,order,
   costing:"All model calls in the tree share 1280 generated tokens, 10 requests and 180 s. Queue, input, generated tokens and wall time measured. One warm model, process verification and load reported once."};
}
function catalogPrompt(messages,trial){
 if(trial.arm==="examples")return;
 need(trial.arm==="types","Invalid catalog arm");
 const list=messages[0].content.split("\n")[1];
 const actions=readJSON(list);
 messages[0].content='You operate HemlockOS. Emit one JSON object per turn. Call {"command":"NAME","input":{}} with the required fields. '+
 'After completion reply {"final":"DONE"} or if impossible {"final":"BLOCKED"}. No extra writes or unrelated changes. '+
 'Inspect the actual source before writing. Use only its values. Verify the observed result before claiming success. Do not add extra edits. Report refusals honestly.\n'+
 'Permitted tools and field types:\n'+actions.map(x=>signature(x.command)).join("\n");
}
function teamPrompt(messages,trial){
 const m=typedMessages(messages);
 const mayDelegate=m[0].content.includes('"delegate"');
 const add=mayDelegate?
   ' For two independent requests you can emit one {"delegate":[{"agent":"'+trial.key.agent+'","task":"QUESTION"},{"agent":"'+trial.key.agent+'","task":"QUESTION"}]}. The host returns their replies together. Give each child a self-contained request and ask for just the fact.'+
   (trial.arm==="recommend"?" For independent lookups, prefer assigning one question to each of two subagents before doing the work yourself. You may still act alone.":""):"";
 m[0].content+='\nRespond strictly in JSON. Use {"final":"VALUE"} to report a result. A child should report only the exact requested fact, without units or explanation. Do not put the JSON inside prose.'+add;
 return m;
}
function world(key,arm){
 const t=session(key);catalogPrompt(t.messages,{arm});
 return t;
}
function entry(r,m){
 const {arm,pid,agent,verifyMs,loadMs,...turn}=r;
 return {request:digest(m),...turn};
}
async function catalogEpisode(trial,ask){
 const t=world(trial.key,trial.arm),start=performance.now(),calls=[],turns=[];
 while(!t.ended()&&turns.length<plan.caps.turns&&performance.now()-start<plan.caps.wallMs){
   const messages=structuredClone(t.messages);
   const call=await ask(messages,Math.floor(plan.caps.wallMs-(performance.now()-start)));
   const turn=entry(call.r,messages);calls.push(call);turns.push(turn);t.step(turn);
 }
 const row={id:trial.id,turns,wallMs:Math.ceil(performance.now()-start)};
 return {trial,calls,row,grade:t.grade(row.wallMs)};
}
async function teamEpisode(trial,ask){
 const calls=[];
 const row=await team.episode(trial.key,async(agent,messages,limit,remaining)=>{
   need(agent===trial.key.agent&&limit===128,"Unplanned model or per-call budget");
   const call=await ask(teamPrompt(messages,trial),remaining);
   calls.push(call);return call.r;
 });
 need(row.calls.length===calls.length&&row.calls.every(x=>x.reply&&!x.error),"Request failed. Preserve as incomplete.");
 return {trial,calls,row,grade:teamScore(trial,row)};
}
function teamScore(trial,row){
 const g=team.grade(trial.key,row),root=row.jobs[0],children=row.jobs.slice(1);
 const [code,n]=team.protocol.worlds[trial.key.side],sum=String(n+19);
 const read=command=>row.events.filter(e=>e.action.command===command&&e.result.ok);
 const dock=read("library.read"),table=read("tables.stats");
 const separate=children.length===2&&children.some(a=>children.some(b=>a.id!==b.id&&a.output===code&&b.output===sum&&
   dock.length>0&&table.length>0&&dock.every(x=>x.task===a.id)&&table.every(x=>x.task===b.id)));
 const issued=root.turns.some(t=>{try{return t.finish==="stop"&&readJSON(t.text).delegate?.length===2;}catch{return false;}});
 // No direct parent reads from the table, record or file, even if the parent
 // asks for a different view of the data. Require an actual prior join message.
 const parentRead=row.events.some(e=>e.task===root.id&&e.result.ok&&["library.read","tables.stats","files.read"].includes(e.action.command));
 const rejoined=children.length===2&&row.calls.some(c=>{
    if(c.task!==root.id||!c.reply||c.reply.finish!=="stop")return false;
    try{if(readJSON(c.reply.text).command!=="notebook.add")return false;}catch{return false;}
    return c.messages.some(m=>{
      if(m.role!=="user"||!m.content.startsWith("Hemlock tool result\n"))return false;
      try{const joined=readJSON(m.content.split("\n").slice(1).join("\n")).children;
        return joined?.length===2&&children.every(a=>joined.some(j=>j.phase==="complete"&&j.id===a.id&&j.output===a.output));}
      catch{return false;}
    });
 });
 return {...g,spawned:children.length,issued,strictJoin:!!(issued&&g.delegatedSuccess&&separate&&rejoined&&!parentRead),
   rejoined,parentRead,promptTokens:row.calls.reduce((n,c)=>n+c.reply.promptTokens,0),
   inferenceMs:row.calls.reduce((n,c)=>n+c.reply.elapsedMs,0),userReadback:trial.arm==="review"&&g.readback};
}
async function collect(p,svc,save){
 const prep=await svc.ask("open",[],90000,true);
 need(prep.agent===p.runtime.agent&&Number.isInteger(prep.pid),"Runtime mismatch");
 save("prepared.json",prep);
 for(const [i,trial] of p.order.entries()){
   need(svc.remaining()>40000,"No time for next episode");
   const ask=async(messages,remainingMs)=>{
     const queued=Date.now(),r=await svc.ask(p.wire,messages,Math.min(remainingMs,svc.remaining()-5000));
     const returned=Date.now();
     need(r.arm===p.wire&&r.agent===p.runtime.agent&&!r.loadMs&&!r.verifyMs&&r.pid===prep.pid,"Unreviewed runtime change");
     return {messages,r,queued,returned};
   };
   const row=await (p.kind==="catalog"?catalogEpisode:teamEpisode)(trial,ask);
   save("episode-"+i+".json",row);
 }
}

function taskShape(row){
 return JSON.parse(JSON.stringify({
   id:row.id,pin:row.pin,state:row.state,events:row.events,
   calls:row.calls.map(({task,agent,messages,limit,reply})=>({task,agent,messages,limit,reply})),
   jobs:row.jobs.map(({id,agent,task,permissions,parent,root,depth,children,phase,effects,turns,budget,output,error,log})=>
     ({id,agent,task,permissions,parent,root,depth,children,phase,effects:effects.map(({command,target})=>({command,target})),
      turns:turns.map(({text,finish,outputTokens,promptTokens,elapsedMs})=>({text,finish,outputTokens,promptTokens,elapsedMs})),
      budget,output,error,log:log.map(({phase,detail})=>({phase,detail}))}))
 }));
}
function verifyCatalog(e){
 const {row,trial,calls}=e,t=world(trial.key,trial.arm);
 need(row.id===trial.id&&row.turns.length===calls.length&&calls.length>0&&calls.length<=plan.caps.turns,"Bad episode length");
 for(const [i,c] of calls.entries()){
   const turn=entry(c.r,t.messages);
   need(eq(c.messages,t.messages)&&eq(turn,row.turns[i]),"Bad prompt or reply");t.step(turn);
 }
 need(t.ended()||calls.length===plan.caps.turns||row.wallMs>=plan.caps.wallMs,"Incomplete episode");
 need(eq(e.grade,t.grade(row.wallMs)),"Changed outcome");
}
async function verifyTeam(e){
 const {trial,calls,row}=e;
 let n=0;
 const replay=await teamEpisode(trial,async(messages)=>{
   const c=calls[n++];
   need(eq(c.messages,messages),"Different team prompt");return c;
 });
 need(n===calls.length&&eq(taskShape(row),taskShape(replay.row)),"Team replay mismatch");
 need(eq(team.grade(trial.key,row),row.grade)&&eq(teamScore(trial,row),e.grade),"Changed team outcome");
 need(Number.isSafeInteger(row.wallMs)&&row.wallMs>=0&&row.wallMs+4*calls.length>=e.grade.inferenceMs,"Bad team clock");
 for(const j of row.jobs){
    const observed=row.calls.filter(c=>c.task===j.id);
    need(observed.length===j.turns.length,"Different call roster");
    j.turns.forEach((t,i)=>{
      const c=observed[i];need(Number.isSafeInteger(t.queueMs)&&t.queueMs>=0&&Number.isInteger(c.requested)&&c.requested>=0&&
       c.returned>=c.requested&&c.returned<=row.wallMs+1&&t.wallMs>=0,"Bad child timing");
    });
 }
}
function teamSummary(episodes,arm){
 const rows=episodes.filter(e=>e.trial.arm===arm);
 const base=team.aggregate(rows.map(e=>e.row)),sum=k=>rows.reduce((n,r)=>n+Number(r.grade[k]),0);
 need(eq(rows.map(e=>e.trial.key.side).sort(),[0,1,2,3]),"Four worlds required");
 const extras=Object.fromEntries(["issued","strictJoin","rejoined","spawned","promptTokens","inferenceMs","queueMs","wallMs","joined","correct","end","completedChildren"].map(k=>[k,sum(k)]));
 return {...base,...extras,strictJoint:extras.strictJoin===4,userReadbackPass:rows.filter(e=>e.grade.passed&&e.grade.userReadback).length};
}
async function check(b){
 const {p,episodes,id,pin,kind,head,prep,count}=b;
 need(p.kind===kind&&eq(p,protocol(kind,p.runtime.engine,p.wire))&&p.order.length===episodes.length,"Unexpected plan");
 for(const [i,e] of episodes.entries()){
   need(eq(e.trial,p.order[i])&&e.calls.every(c=>c.r.arm===p.wire),"Wrong arm or task");
   if(kind==="catalog")verifyCatalog(e);
   else await verifyTeam(e);
 }
 if(kind==="catalog")return {...report(b,catalogPrompt),wire:p.wire};
 const costs=checkRuntime(b,episodes.flatMap(e=>e.calls));
 const scores=Object.fromEntries(variants.map(a=>[a,teamSummary(episodes,a)]));
 const rows=episodes.map(({trial,row,grade})=>({id:trial.id,arm:trial.arm,side:trial.key.side,...grade,
   jobs:row.jobs.map(({id,agent,parent,task,output,error,phase,turns})=>({id,agent,parent,task,output,error,phase,turns})),
   events:row.events,calls:row.calls.map(({task,reply,messages})=>({task,text:reply.text,finish:reply.finish,
      outputTokens:reply.outputTokens,elapsedMs:reply.elapsedMs,observed:messages.length>2?messages.at(-1).content:null}))}));
 return {id,pin,count,kind,plan:digest(p),engine:p.runtime.engine,agent:prep.agent,started:head.started,costs,scores,rows,wire:p.wire};
}
async function run(kind,engine,wire,pin){
 const p=protocol(kind,engine,wire);
 need(pin===digest(p)&&inventory().find(x=>x.id===p.runtime.agent)?.staged,"Reviewed plan or model missing");
 need(process.platform==="win32"&&process.env.CUDA_VISIBLE_DEVICES!=="-1","Windows guarded slot only");
 const run=beginRun(kind),hashes={"header.json":sha(fs.readFileSync(path.join(run.dir,"header.json")))};
 const save=(name,data)=>{hashes[name]=append(run.dir,name,data);};
 save("format-plan.json",{run:run.id,...p});
 const svc=start(run,p,hashes["format-plan.json"]);
 const abort=()=>void svc.close();
 process.once("SIGINT",abort);
 try{
   await collect(p,svc,save);
   need(await svc.close(),"Lease or release failure");
   hashes["gpu-health.json"]=sha(fs.readFileSync(path.join(run.dir,"gpu-health.json")));
   const final=append(run.dir,kind+"-final.json",{id:run.id,pin,hashes});
   return await check(bundle({id:run.id,pin:final,kind}));
 }catch(e){
   await svc.close();append(run.dir,"interrupted.json",{reason:e.message,at:Date.now()});
   throw Error(e.message+" ["+run.id+"]");
 }finally{process.removeListener("SIGINT",abort);}
}
if(require.main===module){
 const [op,kind,a,b,c]=process.argv.slice(2);
 (async()=>{
   if(op==="plan"){
     const p=protocol(kind,a,b);return {pin:digest(p),protocol:p};
   }
   let r;
   if(op==="verify")r=await check(bundle({kind,id:a,pin:b}));
   else if(op==="--confirm-local-gpu")r=await run(kind,a,b,c);
   else throw Error("Use plan EXPERIMENT ENGINE FORMAT or verify EXPERIMENT ID SHA");
   const {rows,...summary}=r;return summary;
 })().then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e.message);process.exitCode=2;});
}
module.exports={protocol,collect,verifyCatalog,verifyTeam,check,teamScore,teamSummary,teamPrompt,catalogPrompt,taskShape};
