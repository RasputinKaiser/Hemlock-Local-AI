"use strict";
// An opt-in interactive task can reuse one measured output configuration.
// The study controller already verifies, leases and contains exactly one
// specified model. The default service and the evaluation plans stay intact.
const path=require("node:path"),fs=require("node:fs"),readline=require("node:readline");
const {spawn}=require("node:child_process");
const {createHash}=require("node:crypto");
const {append}=require("./lab_client.cjs");
const {protocol}=require("../study/format.cjs");
const need=(v,m)=>{if(!v)throw Error(m);};
const normal="standard";
const selected={maple:"maple-final",liquid3:"liquid3",qwen4:"qwen4"};
const text="JSON study settings apply to this task and its children. Each call is capped at 128 generated tokens. Maple uses the final-only template with reasoning off. Changing engines or settings can require a new guard and load. These settings do not guarantee valid commands or task success.";
function config(mode,flag){
 need(flag===undefined||typeof flag==="boolean","Invalid response setting");
 need(!flag||mode==="agent","Structured output is available on agent tasks only");
 return flag===true;
}
function target(agent,enabled){
 need(typeof enabled==="boolean"&&Object.hasOwn(selected,agent),"Unknown agent settings");
 return enabled?selected[agent]:normal;
}
function launchPlan(run,engine){
 need(/^[0-9a-f]{32}$/.test(run.id)&&run.header?.kind==="workspace"&&run.header.id===run.id,"New workspace receipt required");
 need(Object.values(selected).includes(engine),"Unknown response template");
 const {runtime}=protocol(engine);
 need(runtime.controller===run.header.host&&runtime.controller==="4d12facf8398f254e9acf42dfd94894229ea2f81459d3211049a5e59b890a66c"&&
    runtime.adapter==="685ca66ebb08aef26294014a0dd98b52bfd34df78e17121982f9bb572308cc7c","Unreviewed service");
 return {run:run.id,runtime,arm:"object",maxTokens:128,scope:"Interactive workspace preferences. No benchmark score."};
}
function packet(plan,agent,messages,cap){
 need(plan.runtime.agent===agent&&Number.isSafeInteger(cap)&&cap>=plan.maxTokens&&Array.isArray(messages)&&messages.length>0,
   "Wrong model, request or remaining budget");
 return {agent,arm:plan.arm,messages,maxTokens:plan.maxTokens,remainingMs:90000,prepare:false};
}
function response(plan,r){
 need(r?.agent===plan.runtime.agent&&r.arm===plan.arm&&Number.isSafeInteger(r.pid)&&r.pid>0&&
    Number.isSafeInteger(r.outputTokens)&&r.outputTokens>=0&&r.outputTokens<=plan.maxTokens&&typeof r.text==="string",
    "Workspace response does not match its approved model settings");
 return r;
}
function openProfile(run,engine,progress){
 const plan=launchPlan(run,engine),file=path.join(__dirname,"../study/typed_runtime.py");
 need(createHash("sha256").update(fs.readFileSync(file)).digest("hex")===plan.runtime.adapter,"Adapter changed");
 const hash=append(run.dir,"format-plan.json",plan);
 const p=spawn(require("./runtime47.cjs").python("guarded"),["-I","-B","-S",file,"--format-session",run.id,engine,hash],
    {stdio:["pipe","pipe","ignore"],windowsHide:true,cwd:path.dirname(file)});
 let pending,closing=false,failed,released=false,finish;
 const done=new Promise(resolve=>{finish=resolve;});
 const fault=message=>{failed=message;pending?.reject(Error(message));pending=null;};
 p.on("error",()=>fault("Cannot start approved controller"));
 p.stdin.on("error",()=>fault("Workspace service input closed"));
 p.once("close",code=>{
   if(pending||!released||code!==0)fault(failed||"Controller stopped before confirmed release");
   finish({ok:!failed&&released&&code===0,blocked:failed});
 });
 const lines=readline.createInterface({input:p.stdout,crlfDelay:Infinity});
 lines.on("line",line=>{
   try{
     const m=JSON.parse(line);
     if(m.stage==="blocked")fault(m.error);
     else if(m.stage==="released")released=true;
     else if(m.stage==="answer"){
       need(pending,"Unexpected answer");pending.resolve(response(plan,m.answer));pending=null;
     }else progress(m);
   }catch{fault("Unexpected controller or model response");stop();}
 });
 function ask(agent,messages,cap){
   need(!closing&&!failed&&!pending&&!released,failed||"Workspace service unavailable");
   const request=packet(plan,agent,messages,cap);
   return new Promise((resolve,reject)=>{pending={resolve,reject};p.stdin.write(JSON.stringify(request)+"\n");});
 }
 function stop(){
   if(!closing){closing=true;if(p.stdin.writable)p.stdin.end('{"stop":true}\n');}
   return done;
 }
 return {ask,done,stop};
}
module.exports={target,config,normal,text,packet,launchPlan,response,openProfile};
