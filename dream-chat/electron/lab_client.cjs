"use strict";
// The guarded Python process is the only route to the local engines. It owns its job,
// launcher, key, hard timeout and the workstation mutex. A transaction is never retried.
const fs=require("node:fs"),path=require("node:path");
const {createHash,randomUUID}=require("node:crypto");
const {spawn}=require("node:child_process");
const readline=require("node:readline");
const {digest,readJSON}=require("./desktop_actions.cjs");
const {CASES,SCHEMA,PANEL,POLICY,SYSTEM,AGENTS,play,score}=require("./agent_panel.cjs");
const MODELS=require("./lab_models.json");
const ROOT=path.resolve(__dirname,"../../..");
const OUT=path.resolve(__dirname,"../../local-results");
const sha=x=>createHash("sha256").update(x).digest("hex");
const isRun=id=>typeof id==="string"&&/^[\da-f]{32}$/.test(id);
const requireOk=(yes,why)=>{if(!yes)throw Error(why);};
const now=()=>new Date().toISOString();
function checkPath(p,dir=false){
  const s=fs.lstatSync(p);
  requireOk(!s.isSymbolicLink() && (dir?s.isDirectory():s.isFile()&&s.nlink===1)
    && path.relative(p,fs.realpathSync.native(p))==="","Redirected or invalid local file");
  return s;
}
function inventory(){
  return AGENTS.map(id=>{
    const m=MODELS[id], missing=[];
    for(const f of m.files){
      try{if(checkPath(path.join(ROOT,"models",m.folder,f.file)).size!==f.size)missing.push(f.file);}
      catch{missing.push(f.file);}
    }
    for(const file of Object.keys(m.runtimePins)){
      try{checkPath(path.join(ROOT,m.runtime,file));}catch{missing.push(file);}
    }
    return {id,name:m.name,alias:m.alias,revision:m.revision,flavor:m.flavor,backend:m.backend,folder:m.folder,
      staged:!missing.length,missing,bytes:m.files.reduce((a,f)=>a+f.size,0)};
  })
}
function read(dir,name){
  const p=path.join(dir,name),s=checkPath(p);
  requireOk(s.size>0&&s.size<=1024*1024,"Oversized receipt");
  const raw=fs.readFileSync(p);
  return {value:readJSON(raw.toString("utf8"),1024*1024),hash:sha(raw)};
}
function append(dir,name,value){
  const data=JSON.stringify(value,null,2)+"\n";
  fs.writeFileSync(path.join(dir,name),data,{flag:"wx"});
  return sha(data);
}
function beginRun(kind){
  const id=randomUUID().replaceAll("-","");
  fs.mkdirSync(OUT,{recursive:true});checkPath(OUT,true);
  const dir=path.join(OUT,id);fs.mkdirSync(dir);
  const header={id,kind,schema:SCHEMA,started:now(),panel:PANEL,models:digest(MODELS),
    host:sha(fs.readFileSync(path.join(__dirname,"lab_service.py")))};
  append(dir,"header.json",header);
  return {id,dir,header};
}
function openService(run,progress=()=>{}){
  const py=require("./runtime47.cjs").python("guarded");
  const p=spawn(py,["-I","-B","-S",path.join(__dirname,"lab_service.py"),"--owned-session",run.id],
                {stdio:["pipe","pipe","ignore"],windowsHide:true,cwd:__dirname});
  let pending=null,blocked=null,closing=false,released=false,active=false,exit;
  const done=new Promise(resolve=>{exit=resolve;});
  function reject(why){blocked=why;pending?.reject(Error(why));pending=null;}
  p.on("error",()=>reject("Could not start the local controller."));
  p.stdin.on("error",()=>reject("The local controller closed its input."));
  p.once("close",code=>{if(!released||code!==0)reject(blocked||"The controller stopped. Inspect the local health receipt.");exit({ok:released&&code===0,blocked});});
  const lines=readline.createInterface({input:p.stdout,crlfDelay:Infinity});
  lines.on("line",line=>{
    try{
      const m=JSON.parse(line);
      if(m.stage==="answer"){
        if(!pending)return;
        const {resolve,agent}=pending;
        requireOk(m.answer.agent===agent,"Mismatched local model");
        pending=null;resolve(m.answer);
      }else if(m.stage==="blocked")reject(m.error);
      else if(m.stage==="released")released=true;
      else {if(m.stage==="leased")active=true;progress(m);}
    }catch{reject("Malformed local response");}
  });

  function ask(agent,messages,maxTokens=96,remainingMs=90000,prepare=false){
    requireOk(!closing&&!pending&&!blocked&&AGENTS.includes(agent),blocked||"Only one inference can run at once");
    return new Promise((resolve,reject)=>{
      pending={resolve,reject,agent};p.stdin.write(JSON.stringify({agent,messages,maxTokens,remainingMs,prepare})+"\n");
    });
  }
  function stop(){
    if(!closing){
      closing=true;if(p.stdin.writable)p.stdin.end(JSON.stringify({stop:true})+"\n");
    }
    return done;
  }
  return {ask,stop,done,alive:()=>active&&!closing&&!blocked&&!released};
}
const cleanTurn=(reply,messages)=>{
  const {agent,pid,verifyMs,loadMs,...row}=reply;
  return {request:digest(messages),...row};
};
async function runPanel(progress=()=>{},signal,study=null){
  const models=inventory();
  requireOk(models.every(m=>m.staged),"Missing model files. Check inventory.");
  const run=beginRun("panel");
  append(run.dir,"plan.json",{agents:AGENTS,policy:POLICY,system:SYSTEM,panel:PANEL,cases:CASES,
    scope:"Open development tasks. Local model, runtime stop, no cold-load or general skill claim."});
  let deadline=0;
  const emit=data=>{if(data.deadline)deadline=data.deadline;progress({id:run.id,...data});};
  const service=openService(run,emit);
  const abort=()=>{void service.stop();};
  if(signal?.aborted)abort();
  signal?.addEventListener("abort",abort,{once:true});
  const hashes={};
  try{
    for(const agent of AGENTS){
      const calls=[],start=now();
      const ask=async messages=>{
        const queued=now();
        const result=await service.ask(agent,messages,POLICY.max_tokens);
        const {pid,loadMs,verifyMs}=result;
        const turn=cleanTurn(result,messages);
        calls.push({queued,received:now(),pid,loadMs,verifyMs});
        append(run.dir,agent+"-call-"+calls.length+".json",{turn,timing:calls.at(-1)});
        return turn;
      };
      const rows=await play(ask,(c,i)=>emit({agent,stage:"case",case:c.id,index:i}));
      const raw={agent,alias:MODELS[agent].alias,id:run.id,panel:PANEL,start,finish:now(),calls,rows};
      hashes[agent]=append(run.dir,agent+".json",raw);
      emit({agent,stage:"observed",passed:score(rows).passed});
    }
    if(study)await study({run,service,emit,deadline});
    const outcome=await service.stop();
    requireOk(outcome.ok&&!signal?.aborted,outcome.blocked||"Cancelled");
    const health=read(run.dir,"gpu-health.json");
    append(run.dir,"final.json",{hashes,id:run.id,completed:now(),supplementalCalls:study?health.value.calls-AGENTS.reduce((n,a)=>n+read(run.dir,a+'.json').value.calls.length,0):0,health:health.hash,header:read(run.dir,"header.json").hash,
      plan:read(run.dir,"plan.json").hash});
    return verify(run.id);
  }catch(e){
    await service.stop();
    append(run.dir,"interrupted.json",{id:run.id,at:now(),error:e.message});
    throw Error(e.message+" ["+run.id+"]");
  }finally{signal?.removeEventListener("abort",abort);}
}
function replay({header,plan,health,final,arms},id){
  const h=header.value,f=final.value,g=health.value;
  requireOk(isRun(id)&&id===h.id&&f.id===id&&h.kind==="panel"&&h.schema===SCHEMA&&h.panel===PANEL&&h.models===digest(MODELS),"Unrecognized plan");
  requireOk(f.health===health.hash&&f.header===header.hash&&f.plan===plan.hash&&plan.value.panel===PANEL
    &&digest(plan.value.cases)===digest(CASES)&&digest(plan.value.policy)===digest(POLICY)&&plan.value.system===SYSTEM
    &&digest(plan.value.agents)===digest(AGENTS),"Evidence changed");
  requireOk(g.controller===h.host&&g.exitCode===0&&g.events?.length===0&&g.diskFreeGiB>=24&&g.loads.length>=AGENTS.length
    &&g.initial.gpuWindow.status==="clear at check"&&!g.initial.pause&&!g.initial.gpuHealthHold&&!g.initial.godotRunning,"Missing GPU release");
  let total=0;
  const results=AGENTS.map((agent,index)=>{
    const {value:arm,hash}=arms[agent],load=g.loads[index];
    requireOk(f.hashes[agent]===hash&&arm.id===id&&arm.panel===PANEL&&arm.agent===agent&&arm.alias===MODELS[agent].alias
      &&load.agent===agent&&load.modelRoot===MODELS[agent].folder&&load.args[1]===arm.alias,"Arm identity mismatch");
    const result=score(arm.rows);
    requireOk(result.calls===arm.calls.length&&arm.calls.every((t,i)=>t.pid===load.pid&&t.loadMs===(i?0:load.loadMs)
      &&t.verifyMs===(i?0:load.verifyMs)&&Date.parse(t.queued)<=Date.parse(t.received)),"Response timing mismatch");
    total+=result.calls;
    return {agent,...result,loadMs:load.loadMs,verifyMs:load.verifyMs,hash,start:arm.start,finish:arm.finish};
  });
  requireOk(g.calls===total+(f.supplementalCalls||0),"Coverage mismatch");
  return {id,schema:SCHEMA,panel:PANEL,started:h.started,completed:f.completed,source:"local-model",results,
    digest:final.hash,elapsedSec:g.elapsedSec};
}
function verify(id,pin){
  requireOk(isRun(id),"Invalid run ID");
  const dir=path.join(OUT,id);checkPath(dir,true);
  const final=read(dir,"final.json");
  requireOk(!pin||pin===final.hash,"Final digest mismatch");
  return replay({header:read(dir,"header.json"),health:read(dir,"gpu-health.json"),plan:read(dir,"plan.json"),
    final,arms:Object.fromEntries(AGENTS.map(id=>[id,read(dir,id+".json")]))},id);
}

function history(){
  if(!fs.existsSync(OUT))return [];
  checkPath(OUT,true);
  const entries=fs.readdirSync(OUT,{withFileTypes:true}).filter(f=>f.isDirectory()&&isRun(f.name))
    .map(f=>({id:f.name,time:fs.statSync(path.join(OUT,f.name)).mtimeMs})).sort((a,b)=>b.time-a.time);
  return entries.slice(0,32).flatMap(({id})=>{
    try{
      const dir=path.join(OUT,id);checkPath(dir,true);
      const h=read(dir,"header.json").value;
      if(h.kind!=="panel"||h.id!==id)return [];
      return [{id,started:h.started,state:fs.existsSync(path.join(dir,"final.json"))?"recorded":"incomplete"}];
    }catch{return [];}
  });
}
module.exports={inventory,runPanel,verify,replay,history,beginRun,append,openService,MODELS,ROOT,OUT};
if(require.main===module){
  (async()=>{
    const [cmd,id,pin]=process.argv.slice(2);
    if(cmd==="inventory")return inventory();
    if(cmd==="plan")return {schema:SCHEMA,panel:PANEL,policy:POLICY,agents:AGENTS,system:SYSTEM,cases:CASES};
    if(cmd==="history")return history();
    if(cmd==="verify")return verify(id,pin);
    if(cmd==="run"&&id==="--confirm-local-gpu"&&pin===PANEL){
      const abort=new AbortController();
      process.once("SIGINT",()=>abort.abort());
      return runPanel(x=>console.error(JSON.stringify(x)),abort.signal);
    }
    throw Error("Use inventory, plan, history, verify ID [SHA256], or run --confirm-local-gpu PANEL_SHA256");
  })().then(r=>console.log(JSON.stringify(r,null,2)),e=>{console.error(JSON.stringify({status:"unscored",error:e.message}));process.exitCode=2;});
}
