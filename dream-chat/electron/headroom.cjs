"use strict";
const path=require("node:path");
const {execFile}=require("node:child_process");
const {promisify}=require("node:util");
const source="4d12facf8398f254e9acf42dfd94894229ea2f81459d3211049a5e59b890a66c";
function explain(v,now=Date.now()){
 const time=Date.parse(v?.sample);
 const failure={state:"unavailable",checked:now,reasons:["The full workstation check was unavailable."]};
 if(!Number.isFinite(time)||time>now+2000||time<=now-15000||v.controller!==source||
   !["admission","owner","contender","ready","pause","hold","game"].every(k=>typeof v[k]==="boolean")||
   !["disk","runway","used","total","utilization"].every(k=>Number.isFinite(v[k]))||
   v.disk<0||v.used<0||v.total<v.used||v.utilization<0||v.utilization>100)return failure;
 const reasons=[];
 if(v.hold||v.pause)reasons.push("A health hold or pause is active.");
 if(v.owner||v.contender||v.game)reasons.push("Another session is active or waiting.");
 if(!v.ready||v.runway<780)reasons.push("The scheduled workload needs this window. Allow 13 clear minutes.");
 if(v.disk<24)reasons.push("Hemlock needs at least 24 GiB free on the workspace drive.");
 if(v.used>=3000||v.total-v.used<21000||v.utilization>15)reasons.push("Current GPU activity or memory use is too high.");
 if(!v.admission&&!reasons.length)reasons.push("The workstation guard has not cleared this window.");
 return {state:reasons.length?"defer":"clear",checked:time,reasons,disk:v.disk,freeVRAM:v.total-v.used,utilization:v.utilization,runway:v.runway};
}
async function sample(){
 try{
   const r=await promisify(execFile)(process.env.HEMLOCK_PYTHON||"python.exe",["-B","-I","-S",path.join(__dirname,"headroom.py"),"--sample"],
     {env:{...process.env,CUDA_VISIBLE_DEVICES:"-1"},cwd:__dirname,timeout:22000,maxBuffer:16000,windowsHide:true,encoding:"utf8"});
   return explain(JSON.parse(r.stdout));
 }catch{return explain(null);}
}
module.exports={source,explain,sample};
if(require.main===module)sample().then(r=>{console.log(JSON.stringify(r,null,2));if(r.state==="unavailable")process.exitCode=2;});
