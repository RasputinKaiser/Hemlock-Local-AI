"use strict";
// Single-flight private research adapter. The configured agent and its wire
// format must both match the pending request. No controller starts on import.
const path=require("node:path"),readline=require("node:readline"),{spawn}=require("node:child_process");
const need=(v,m)=>{if(!v)throw Error(m);};
function start(run,reviewed,hash){
 const p=spawn("python.exe",["-I","-B","-S",path.join(__dirname,"fleet_runtime.py"),"--reviewed",run.id,hash],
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
       need(pending&&r.answer.arm===pending.arm&&r.answer.agent===pending.agent,"Reply target mismatch");
       pending.resolve(r.answer);pending=null;
     }
   }catch{fault("Bad local protocol");}
 });
 return {
    ask(agent,messages,remainingMs,prepare=false){
      const arm=reviewed.runtime.wires[agent];
      need(Object.hasOwn(reviewed.runtime.wires,agent)&&!pending&&!blocked&&!closing&&remainingMs>0,blocked||"Unexpected call or deadline");
      return new Promise((resolve,reject)=>{
        pending={agent,arm,resolve,reject};
        p.stdin.write(JSON.stringify({agent,arm,messages,remainingMs,prepare,maxTokens:128})+"\n");
      });
    },
    close(){
      if(!closing){closing=true;if(p.stdin.writable)p.stdin.end('{"stop":true}\n');}
      return done;
    },
    remaining:()=>deadline-Date.now()
 };
}

module.exports={start};
