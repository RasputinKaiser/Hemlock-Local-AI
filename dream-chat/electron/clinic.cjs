"use strict";
// Host-only, synchronous capability for one opaque experiment. No paths, model
// selection, service discovery, file access, prompts or grading live here.
const {types}=require("node:util");
const ids=Object.freeze(["model.case","model.tokens","model.measure","model.propose","model.outcome","model.decide"]);
const permittedGrants=Object.freeze(["readClinic","proposeClinic","delegate"]);
const isScope=p=>Array.isArray(p)&&(p.includes("readClinic")||p.includes("proposeClinic"));
const grantsOK=p=>Array.isArray(p)&&p.includes("readClinic")&&p.every(x=>permittedGrants.includes(x));
const writes=k=>k==="model.propose"||k==="model.decide";
const permitted=(k,p,task)=>ids.includes(k)&&grantsOK(p)&&(!writes(k)||p.includes("proposeClinic"))&&!(task?.parent&&k==="model.decide");
const bad=code=>({ok:false,code,value:null});
const int=(x,lo,hi)=>Number.isInteger(x)&&x>=lo&&x<=hi;
const text=(x,max)=>typeof x==="string"&&x.trim().length>0&&x.length<=max;
const own=(obj,keys)=>{
 if(!obj||typeof obj!=="object"||types.isProxy(obj)||Array.isArray(obj)||![Object.prototype,null].includes(Object.getPrototypeOf(obj)))return false;
 const names=Reflect.ownKeys(obj);
 if(names.length!==keys.length)return false;
 return names.every(k=>{
   if(!keys.includes(k))return false;
   const d=Object.getOwnPropertyDescriptor(obj,k);
   return d.enumerable&&Object.hasOwn(d,"value");
 });
};
function valid(k,v){
 switch(k){
 case "model.case":case "model.outcome":return own(v,[]);
 case "model.tokens":return own(v,["start","count"])&&int(v.start,0,447)&&int(v.count,1,64);
 case "model.measure":return own(v,["index"])&&int(v.index,0,447);
 case "model.propose":return own(v,["index","token","shift","protect","prediction"])&&
    int(v.index,0,447)&&int(v.token,0,151642)&&Number.isFinite(v.shift)&&v.shift!==0&&Math.abs(v.shift)<=16&&
    ["none","prefix","controls","both"].includes(v.protect)&&text(v.prediction,400);
 case "model.decide":return own(v,["decision","reason"])&&["replay","abstain","reject"].includes(v.decision)&&text(v.reason,500);
 default:return false;
 }
}
// Check JSON representability before serialization. Getters, promises, class
// instances, discarded fields, sparse arrays and silent NaN -> null are errors.
function packet(v){
 let nodes=0;
 function copy(x,d){
    if(d>24||++nodes>5500)throw Error();
    if(x===null||typeof x==="boolean"||Number.isFinite(x))return x;
    if(typeof x==="string"&&x.length<=10000)return x;
    if(typeof x!=="object"||types.isProxy(x))throw Error();
    const arr=Array.isArray(x),keys=Reflect.ownKeys(x);
    if(arr){
       if(Object.getPrototypeOf(x)!==Array.prototype||keys.length!==x.length+1||x.length>5000)throw Error();
       keys.pop();
    }else if(![Object.prototype,null].includes(Object.getPrototypeOf(x)))throw Error();
    const out=arr?[]:Object.create(null);
    for(let j=0;j<keys.length;j++){
       const k=keys[j],prop=Object.getOwnPropertyDescriptor(x,k);
       if(typeof k!=="string"||k.length>10000||["__proto__","constructor","prototype"].includes(k)||
          arr&&String(j)!==k||!prop.enumerable||!Object.hasOwn(prop,"value"))throw Error();
       out[k]=copy(prop.value,d+1);
    }
    return out;
 }
 const json=JSON.stringify(copy(v,0));
 if(Buffer.byteLength(json,"utf8")>10000)throw Error();
 return JSON.parse(json);
}
function createClinicSession({clinic,rootId,permissions}){
 if(!text(rootId,160)||!grantsOK(permissions)||!clinic||typeof clinic.handle!=="function"||types.isAsyncFunction(clinic.handle))
    throw Error("INVALID_CLINIC_BINDING");
 const ceiling=Object.freeze([...new Set(permissions)]),handle=clinic.handle.bind(clinic);
 const owner=Object.freeze({id:rootId,root:rootId,parent:null,permissions:ceiling});
 let closed=false,running=false;
 function route(q,t){
    if(closed)return bad("CLINIC_CLOSED");
    if(running)return bad("CLINIC_BUSY");
    const child=t?.parent!=null;
    if(!t||!text(t.id,160)||t.root!==rootId||(child?(t.id===rootId||t.parent!==rootId||!ceiling.includes("delegate")):t.id!==rootId)||
       !grantsOK(t.permissions)||t.permissions.some(p=>!ceiling.includes(p)||child&&p==="delegate"))return bad("CLINIC_SCOPE");
    if(!own(q,["command","input"])||!ids.includes(q.command))return bad("INVALID_REQUEST");
    const k=q.command;
    if(!permitted(k,t.permissions,t))return bad("PERMISSION_DENIED");
    if(!valid(k,q.input))return bad("INVALID_INPUT");
    running=true;
    try{
       let answer;
       try{answer=handle(k,{...q.input});}
       catch(err){
          // The adapter may deliberately reject a request. Never echo a stack or host path.
          const code=typeof err?.code==="string"&&/^CLINIC_[A-Z_]{2,42}$/.test(err.code)?err.code:"CLINIC_REFUSED";
          return bad(code);
       }
       try{return {ok:true,code:"OK",value:packet(answer)};}
       catch{
          // A write with missing evidence must never be repeated automatically.
          if(writes(k))closed=true;
          return bad("INVALID_CLINIC_RECEIPT");
       }
    }finally{running=false;}
 }
 // dispatch takes exactly a model envelope. dispatchFor is for the host scheduler,
 // with its trusted task argument supplied out of band.
 return Object.freeze({dispatch:q=>route(q,owner),dispatchFor:(q,t)=>route(q,t),
        close:()=>{closed=true;},rootId,permissions:ceiling});
}
module.exports=Object.freeze({createClinicSession,ids,isScope,grantsOK,permitted,writes,valid});
