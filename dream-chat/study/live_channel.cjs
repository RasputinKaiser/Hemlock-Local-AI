"use strict";
// Frozen copy of the v1 reviewed bounded channel, separately checked against
// format.cjs. It has one in-flight request. Nothing starts on module import.
const path=require("node:path"),readline=require("node:readline"),{spawn}=require("node:child_process");
const arms=["open","object"];
const need=(v,m)=>{if(!v)throw Error(m);};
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

module.exports={start};
