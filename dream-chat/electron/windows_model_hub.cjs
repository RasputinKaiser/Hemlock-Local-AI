"use strict";
const fs=require("node:fs");
const path=require("node:path");
const net=require("node:net");
const {spawn}=require("node:child_process");
const {setTimeout:sleep}=require("node:timers/promises");
const PORT=18697;
const rows=[
 {id:"cedar",title:"Cedar (Qwen3.5 baseline)",dream:true},
 {id:"maple",title:"Maple Preview",dream:true,dir:"Maple-Preview",model:"maple-preview-TQ2_0-head-F16.gguf",context:131072,bytes:6349082144},
 {id:"qwen4",title:"Qwen4 35B-A3B",dir:"Qwen4-35B-A3B-UD-IQ4_XS",model:"Qwen4-35B-A3B-UD-IQ4_XS-00001-of-00002.gguf",context:131072,bytes:20516282464,extra:"Qwen4-35B-A3B-UD-IQ4_XS-00002-of-00002.gguf",extraBytes:11520258240},
 {id:"liquid3",title:"Liquid LFM3 1.7B",dir:"LFM3-1.7B",model:"LFM3-1.7B-Q8_0.gguf",context:262144,bytes:1846238496},
 {id:"liquid25",title:"Liquid LFM2.5 8B-A1B",dir:"LFM25-8B",model:"LFM2.5-8B-A1B-Q4_K_M.gguf",context:128000,bytes:5155564768},
 {id:"nanbeige",title:"Nanbeige4.3 3B",dir:"Nanbeige43",model:"Nanbeige4.3-3B-Q6_K.gguf",context:131072,bytes:3722832480},
 {id:"loyal",title:"Loyal 6GB (patched runtime needed)"},
];
const rt=base=>path.join(base,"runtime","llama-b13382-cuda124");
const modelDir=(base,r)=>path.join(base,"models",r.dir);
function ready(base,r,exists){
 if(r.id==="cedar")return true;
 if(!r.model)return false;
 const d=modelDir(base,r);
 return exists(path.join(rt(base),"verified.ready"))&&exists(path.join(d,"verified.ready"))
   &&exists(path.join(d,r.model),r.bytes)&&(!r.extra||exists(path.join(d,r.extra),r.extraBytes));
}
function staged(p,bytes){
 try{const s=fs.lstatSync(p);return s.isFile()&&!s.isSymbolicLink()&&(!bytes||s.size===bytes);}
 catch{return false;}
}
function listModels(base,exists=staged){
 return rows.map(r=>({id:r.id,title:r.title,dream:!!r.dream,role:r.dream?"dreamer":"worker",canSupplyTrainingData:true,ready:ready(base,r,exists),context:r.context||null}));
}
function recipeAdmission(input){
 return input?.reviewed===true&&input?.synthetic===true&&rows.some(r=>r.id===input.modelId);
}
function workerPlan(base,id,exists=staged){
 const r=rows.find(x=>x.id===id);
 if(!r?.model||!ready(base,r,exists))throw Error("Model is not available on this PC yet.");
 const args=["-m",path.join(modelDir(base,r),r.model),"--alias",id,"--host","127.0.0.1","--port",String(PORT),"-c",String(r.context),"-np","1","-ngl","99","--fit","on","--fit-target","2304","-t","6","-fa","on","-ctk","q8_0","-ctv","q8_0","--reasoning-budget","0"];
 if(r.id==="qwen4")args.push("--n-cpu-moe","24","-ot","per_layer_token_embd=CPU");
 return {args,executable:path.join(rt(base),"llama-server.exe"),cwd:rt(base),baseUrl:"http://127.0.0.1:"+PORT,model:id,driver:"openai"};
}
async function portFree(){
 const server=net.createServer();
 await new Promise((ok,fail)=>{server.once("error",fail);server.listen(PORT,"127.0.0.1",ok);});
 await new Promise(ok=>server.close(ok));
}
function createWindowsModelHub(base){
 let active=null,busy=false,closing=false;
 function stop(){
  const child=active?.child;
  active=null;
  if(!child||child.exitCode!==null||child.signalCode!==null)return Promise.resolve();
  return new Promise(resolve=>{
   const cap=setTimeout(resolve,3500);
   child.once("exit",()=>{clearTimeout(cap);resolve();});
   try{child.kill();}catch{clearTimeout(cap);resolve();}
  });
 }
 async function start(id){
  if(closing||busy)throw Error("Wait for the current model switch.");
  if(active?.plan.model===id&&active.child.exitCode===null)return active.plan;
  const plan=workerPlan(base,id);
  busy=true;
  try{
   await stop();
   if(closing)throw Error("HemlockOS is closing.");
   await portFree();
   const child=spawn(plan.executable,plan.args,{cwd:plan.cwd,windowsHide:true,stdio:["ignore","ignore","pipe"]});
   let details="",err=null;
   child.stderr?.on("data",part=>{details=(details+part.toString()).slice(-1400)});
   child.once("error",error=>{err=error;});
   active={plan,child};
   const until=Date.now()+90000;
   while(Date.now()<until&&!closing){
    if(err||child.exitCode!==null||child.signalCode!==null)throw Error("Local model did not start: "+(err?.message||details.slice(-600)||"runtime exited"));
    try{
     const h=await fetch(plan.baseUrl+"/health",{redirect:"error",signal:AbortSignal.timeout(1500)});
     if(h.ok&&(await h.json())?.status==="ok")return plan;
    }catch{}
    await sleep(650);
   }
   throw Error("Local model did not become ready in time.");
  } catch(e){await stop();throw e;}
  finally{busy=false;}
 }
 return {list:()=>listModels(base),start,close:()=>{closing=true;return stop();}};
}
module.exports={listModels,workerPlan,recipeAdmission,createWindowsModelHub};
