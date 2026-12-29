"use strict";
const fs=require("node:fs"),path=require("node:path"),readline=require("node:readline");
const {spawn}=require("node:child_process"),{createHash}=require("node:crypto");
const {plan,session,score,play}=require("./study.cjs");
const {digest,readJSON}=require("./host/desktop_actions.cjs");
const {pin:original}=require("./measure.cjs");
const {beginRun,append,OUT,MODELS,inventory}=require("../electron/lab_client.cjs");
const limit=600;
const need=(v,m)=>{if(!v)throw Error(m);};
const eq=(a,b)=>digest(a)===digest(b);
const sha=file=>createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const self=sha(__filename),controller=sha(path.join(__dirname,"../electron/lab_service.py"));
const adapter=sha(path.join(__dirname,"typed_runtime.py"));
const template="3f9f91adce23f26eaac67d9f71cb6bd3042dcdfc613a946945167198cafd53dd";
const engines=["liquid3","qwen4","maple","maple-final"];
const arms=["open","object"];
// New plan digest after lab_client adopted the pinned Windows interpreter.
// Never identify fresh experiments as the earlier b96a22c2 study.
function protocol(engine){
 need(engines.includes(engine)&&original==="88d9c4c0da6c95ac9b635a82f1440c5c3be570960cf0b92fd22e7c6c69ed2410","Unknown engine or changed baseline");
 const agent=engine==="maple-final"?"maple":engine;
 const runtime={adapter,controller,engine,agent,template:engine==="maple-final"?template:null,
    responseFormat:{open:null,object:{type:"json_object"}}};
 const order=[];
 const keys=plan.order.filter(k=>k.arm==="verify"&&k.agent===agent);
 for(let block=0;block<2;block++)for(const [i,key] of keys.entries()){
   const arm=arms[(block+i)%2];order.push({arm,key,block,id:arm+"/"+key.id});
 }
 return {schema:"hemlock-format-development/1",self,original,panel:plan.identity,modelPin:digest(MODELS[agent]),
   runtime,order,policy:plan.policy,caps:plan.caps,seed:73021,sessionMaxSec:limit,
   eligibility:"Exactly 24 episodes per configuration, both variants, no retries. Single-model session, separate process load.",
   primary:"Both sides with observed evidence, registered host outcome and runtime stop. No output repair.",
   distinction:"Object requests a JSON object from the runtime. Exact enforcement is not established. Maple-final changes template and reasoning as a bundle. No comparisons against a fresh confirmation set."};
}
function start(run,reviewed,hash){
 const p=spawn(require("../electron/runtime47.cjs").python("guarded"),["-I","-B","-S",path.join(__dirname,"typed_runtime.py"),"--format-session",run.id,reviewed.runtime.engine,hash],
   {stdio:["pipe","pipe","ignore"],windowsHide:true,cwd:__dirname});
 let pending=null,closing=false,blocked=null,released=false,finish;
 const done=new Promise(resolve=>{finish=resolve;});
 const fault=msg=>{blocked=msg;pending?.reject(Error(msg));pending=null;};
 p.on("error",()=>fault("Could not start the guarded controller"));p.stdin.on("error",()=>fault("Command transport closed"));
 p.once("close",code=>{if(!released||code!==0)fault(blocked||"Controller did not release cleanly");finish(!blocked&&released&&code===0);});
 const lines=readline.createInterface({input:p.stdout,crlfDelay:Infinity});
 let deadline=0;
 lines.on("line",line=>{
   try{
     const r=JSON.parse(line);
     if(r.stage==="leased")deadline=r.deadline*1000;
     if(r.stage==="blocked")fault(r.error);
     if(r.stage==="released")released=true;
     if(r.stage==="answer"){
       need(pending&&r.answer.arm===pending.arm&&r.answer.agent===reviewed.runtime.agent,"Reply target mismatch");
       pending.resolve(r.answer);pending=null;
     }
   }catch{fault("Bad local protocol");}
 });
 return {
    ask(arm,messages,remainingMs,prepare=false){
      need(arms.includes(arm)&&!pending&&!blocked&&!closing&&remainingMs>0,blocked||"Unexpected call or deadline");
      return new Promise((resolve,reject)=>{
        pending={arm,resolve,reject};
        p.stdin.write(JSON.stringify({agent:reviewed.runtime.agent,arm,messages,remainingMs,prepare,maxTokens:128})+"\n");
      });
    },
    close(){
      if(!closing){closing=true;if(p.stdin.writable)p.stdin.end('{"stop":true}\n');}
      return done;
    },
    remaining:()=>deadline-Date.now()
 };
}
async function collect(p,service,save){
 const prep=await service.ask("open",[],90000,true);
 need(prep.agent===p.runtime.agent&&Number.isInteger(prep.pid),"Wrong engine");
 save("prepared.json",prep);
 for(const [i,trial] of p.order.entries()){
   need(service.remaining()>40000,"No time for another episode");
   const calls=[];
   const row=await play(trial.key,async(messages,policy,remainingMs)=>{
     const queued=Date.now();
     const r=await service.ask(trial.arm,messages,Math.min(remainingMs,service.remaining()-5000));
     const {pid,agent,arm,loadMs,verifyMs,...tokens}=r;
     need(!loadMs&&!verifyMs&&pid===prep.pid&&arm===trial.arm&&agent===prep.agent,"Runtime drift");
     const turn={request:digest(messages),...tokens};
     calls.push({messages,r,queued,returned:Date.now()});return turn;
   });
   save("episode-"+i+".json",{trial,calls,row,grade:score(trial.key,row)});
 }
}
function replay(p,prep,episodes){
 need(eq(p,protocol(p.runtime.engine))&&episodes.length===p.order.length,"Missing episodes or invalid plan");
 const out={};let prior=0;
 for(const [index,e] of episodes.entries()){
    const trial=p.order[index],t=session(trial.key);
    need(eq(trial,e.trial)&&e.calls.length===e.row.turns.length,"Wrong task, order or call count");
    for(const [i,c] of e.calls.entries()){
      const {pid,agent,arm,loadMs,verifyMs,...tokens}=c.r;
      need(eq(c.messages,t.messages)&&pid===prep.pid&&agent===p.runtime.agent&&arm===trial.arm&&!verifyMs&&!loadMs&&
        Number.isSafeInteger(c.queued)&&Number.isSafeInteger(c.returned)&&c.queued>=prior&&c.queued<=c.returned,"Bad receipt");
      const q={request:digest(t.messages),...tokens};
      need(eq(q,e.row.turns[i]),"Wrong turn");t.step(q);prior=c.returned;
    }
    need(eq(score(trial.key,e.row),e.grade),"Wrong state or score");
 }
 for(const arm of arms){
    const rows=episodes.filter(e=>e.trial.arm===arm);
    const pairs=[...new Set(rows.map(e=>e.trial.key.family))].filter(f=>rows.filter(e=>e.trial.key.family===f).every(e=>e.grade.passed));
    const sum=k=>rows.reduce((n,e)=>n+Number(e.grade[k]),0);
    out[arm]={pairs,episodes:sum("passed"),falseDone:sum("falseDone"),unwanted:sum("unwanted"),invalid:sum("invalid"),
      toolCalls:sum("toolCalls"),wallMs:sum("wallMs"),generated:sum("generated")};
 }
 return out;
}

function verifyFolder(id,pin){
 need(/^[a-f0-9]{32}$/.test(id)&&/^[a-f0-9]{64}$/.test(pin),"Provide run ID and independently retained final SHA");
 const dir=path.join(OUT,id);
 const read=name=>{
   const file=path.join(dir,name),s=fs.lstatSync(file);
   need(s.isFile()&&s.nlink===1&&!s.isSymbolicLink()&&!path.relative(file,fs.realpathSync.native(file))&&s.size<1024*1024,"Bad evidence path");
   const bytes=fs.readFileSync(file);return {value:readJSON(bytes.toString("utf8"),1024*1024),hash:createHash("sha256").update(bytes).digest("hex")};
 };
 const final=read("format-final.json");need(final.hash===pin&&final.value.id===id,"Final digest mismatch");
 const get=name=>{const {value,hash}=read(name);need(hash===final.value.hashes[name],"Changed "+name);return value;};
 const {run,...p}=get("format-plan.json"),prep=get("prepared.json"),health=get("gpu-health.json"),head=get("header.json");
 need(p.order.length===24&&p.runtime.agent===prep.agent&&run===id&&head.id===id&&head.host===p.runtime.controller&&head.models===digest(MODELS)&&
      final.value.pin===digest(p)&&head.kind==="format","Wrong header or missing plan");
 const episodes=p.order.map((_,i)=>get("episode-"+i+".json"));
 const scores=replay(p,prep,episodes);
 const load=health.loads[0],calls=episodes.flatMap(e=>e.calls.map(c=>({arm:e.trial.arm,pid:prep.pid,agent:prep.agent,format:p.runtime.responseFormat[e.trial.arm]})));
 need(health.controller===p.runtime.controller&&eq(health.formatTest,p.runtime)&&health.exitCode===0&&health.events?.length===0&&health.diskFreeGiB>=24&&
   health.loads.length===1&&load?.pid===prep.pid&&load.agent===prep.agent&&load.modelRoot===MODELS[prep.agent].folder&&
   load.args[1]===MODELS[prep.agent].alias&&load.loadMs===prep.loadMs&&load.verifyMs===prep.verifyMs&&
   load.args.includes("--chat-template-file")===(p.runtime.engine==="maple-final")&&
   health.calls===calls.length&&eq(health.formatCalls,calls),"Wrong controller, arm charges, release or ownership");
 return {source:"locally reported, replayed against supplied file digest",id,pin,agent:prep.agent,engine:p.runtime.engine,loadMs:load.loadMs,
   verifyMs:load.verifyMs,calls:calls.length,scores};
}
async function run(engine,pin){
 const p=protocol(engine);
 need(pin===digest(p)&&inventory().find(m=>m.id===p.runtime.agent)?.staged,"Missing reviewed plan or unready model");
 need(process.platform==="win32"&&process.env.CUDA_VISIBLE_DEVICES!=="-1","No live Windows slot");
 const run=beginRun("format");
 const hashes={};hashes["header.json"]=sha(path.join(run.dir,"header.json"));
 const save=(name,value)=>{hashes[name]=append(run.dir,name,value);};
 save("format-plan.json",{run:run.id,...p});
 const service=start(run,p,hashes["format-plan.json"]);
 const abort=()=>void service.close();
 process.once("SIGINT",abort);
 try{
   await collect(p,service,save);
   need(await service.close(),"Lease or release failure");
   hashes["gpu-health.json"]=sha(path.join(run.dir,"gpu-health.json"));
   const final=append(run.dir,"format-final.json",{id:run.id,pin,hashes});
   return verifyFolder(run.id,final);
 }catch(e){
   await service.close();append(run.dir,"interrupted.json",{reason:e.message,at:Date.now()});throw Error(e.message+" ["+run.id+"]");
 }finally{process.removeListener("SIGINT",abort);}
}
if(require.main===module){
 const [op,engine,pin]=process.argv.slice(2);
 (async()=>{
  if(op==="plan"){
   const p=protocol(engine);console.log(JSON.stringify({pin:digest(p),protocol:p},null,2));
  }else if(op==="verify")console.log(JSON.stringify(verifyFolder(engine,pin),null,2));
  else if(op==="--confirm-local-gpu")console.log(JSON.stringify(await run(engine,pin),null,2));
  else throw Error("Use plan ENGINE, verify RUN FINAL_SHA, or explicitly confirm a reviewed local slot.");
 })().catch(e=>{console.error(e.message);process.exitCode=2;});
}
module.exports={protocol,collect,replay,engines};
