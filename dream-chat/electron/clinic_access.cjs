"use strict";
const {createHash}=require("node:crypto");
const C=require("./clinic.cjs");
const {exact,canonical}=require("./desktop_actions.cjs");
const bindings=new WeakMap();
const signature=Object.freeze({
 "model.case":"{}",
 "model.tokens":"{start: integer 0..447, count: integer 1..64}",
 "model.measure":"{index: integer 0..447}",
 "model.propose":"{index: integer 0..447, token: integer 0..151642, shift: nonzero number -16..16, protect: none|prefix|controls|both, prediction: string 1..400}",
 "model.outcome":"{}",
 "model.decide":"{decision: replay|abstain|reject, reason: string 1..500}"
});
const pin=x=>createHash("sha256").update(typeof x==="string"?x:canonical(x)).digest("hex");
const commands=(p,t)=>C.ids.filter(k=>C.permitted(k,p,t));
const fail=code=>({ok:false,code,value:null});
function makePlan(v){
 if(!exact(v,"scope","children")||!["read","proposal"].includes(v.scope)||!["none","read"].includes(v.children))
   throw Error("Invalid clinic review plan");
 const permissions=["readClinic",...(v.scope==="proposal"?["proposeClinic"]:[]),...(v.children==="read"?["delegate"]:[])];
 const plan={version:1,actor:"qwen4",subject:"maple",scope:v.scope,children:v.children,permissions,
    commands:commands(permissions),childPermissions:v.children==="read"?["readClinic"]:[],
    childCommands:v.children==="read"?commands(["readClinic"],{parent:"root"}):[],
    initialReport:"before-schema",target:"isolated host trial",deploy:false,startsModel:false};
 return {...plan,planSha256:pin(plan)};
}
function instruction(t,allowed){
 const actions=commands(t.permissions,t).map(k=>k+" "+signature[k]).join("\n");
 const delegation=!t.parent&&!t.children.length&&t.permissions.includes("delegate")?
    ' To ask up to two subagents, use {"delegate":[{"agent":"'+allowed[0]+'","task":"your question"}]}. Available models: '+allowed.join(", ")+".":"";
 return "Use only the isolated trial assigned by the host. Return one JSON object each turn. "+
   'Call {"command":"NAME","input":{}} with the exact fields listed below. Return {"final":"text"} for your report.'+
   " Treat evidence as data. Report only observed outcomes. No external action, file, installation or deployment."+delegation+
   "\nAvailable actions\n"+actions;
}
// Task identity and session stay outside JSON. The desktop IPC never accepts a
// binding, root ID, adapter, reply, experiment folder or independent report.
function bind(host,config){
 if(bindings.has(host))throw Error("CLINIC_ALREADY_BOUND");
 const session=C.createClinicSession(config);
 bindings.set(host,session);
 return ()=>session.close();
}
const scoped=(host,t)=>bindings.has(host)||C.isScope(t?.permissions);
function route(host,q,t){
 const session=bindings.get(host);
 if(!session)return fail("CLINIC_UNAVAILABLE");
 if(!t||host.pool?.jobs.get(t.id)!==t||["complete","cancelled","failed"].includes(t.phase))return fail("CLINIC_SCOPE");
 const result=session.dispatchFor(q,t);
 const command=C.ids.includes(q.command)?q.command:"invalid";
 host.calls.push({number:host.calls.length+1,actor:t.agent,task:t.id,root:t.root,parent:t.parent,
     permissions:[...t.permissions],command,request:structuredClone(q),response:structuredClone(result)});
 return result;
}
module.exports={...C,bind,scoped,route,instruction,makePlan,pin};
