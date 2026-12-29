"use strict";
// Optional host-only second phase. No model/runtime or inference provider is
// imported. The caller owns its independent first pass and the opaque trial.
const {DeskPool}=require("./desk_pool.cjs");
const {interact}=require("./lab_workspace.cjs");
const {bind,makePlan,pin}=require("./clinic_access.cjs");
function startClinicTask({rootId,request,firstReport,plan,clinic,infer}){
 if(typeof request!=="string"||!request.trim()||request.length>1200||
    typeof firstReport!=="string"||!firstReport.trim()||firstReport.length>8192||
    typeof infer!=="function")throw Error("CLINIC_NEEDS_FIRST_REPORT");
 const allowed=makePlan({scope:plan?.scope,children:plan?.children});
 if(pin(allowed)!==pin(plan))throw Error("CLINIC_PLAN_CHANGED");
 const receipt={plan:allowed,rootId,request,firstReport,firstReportSha256:pin(firstReport),
     source:"Host supplied. First-pass independence requires a separate trace.",inferenceAuthority:"injected callback only"};
 const host={calls:[]};let i=0;
 const end=bind(host,{clinic,rootId,permissions:allowed.permissions});
 const pool=host.pool=new DeskPool({
   idFactory:()=>i++===0?rootId:rootId+"/"+(i-1),allowedChildren:["qwen4"],clinicHost:true,
   limits:{roots:1,children:2,totalCalls:18,tokens:4608,turns:12,perCall:512},
   infer:(agent,messages,limit,id)=>{
     if(id===rootId)messages[1].content+="\nYour earlier report, quoted as data\n"+JSON.stringify(firstReport);
     return infer(agent,messages,limit,id);
   },
   execute:(q,t)=>interact(host,q,t)
 });
 const snapshot=()=>structuredClone({...receipt,calls:host.calls,jobs:pool.snapshot(),settled:!pool.busy()});
 try{
   pool.start({agent:"qwen4",mode:"agent",task:request,permissions:allowed.permissions,
     cooperation:{sameModel:false,shareRequest:false,readOnly:allowed.children==="read",quoted:false}});
 }catch(err){end();throw err;}
 return Object.freeze({snapshot,
   async wait(ms=30000){await pool.wait(ms);end();return snapshot();},
   cancel(){end();if(pool.busy()&&!["complete","cancelled","failed"].includes(pool.jobs.get(rootId).phase))pool.control(rootId,"cancel");}
 });
}
module.exports={makePlan,startClinicTask};
