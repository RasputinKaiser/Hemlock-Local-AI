"use strict";
// Only this host-owned export may be read. No renderer path, live folder
// lookup or generated fallback. Validation and inspection never authorize use.
const fs=require("node:fs"),path=require("node:path"),{createHash}=require("node:crypto");
const {readJSON,exact,canonical}=require("./desktop_actions.cjs");
const clinic=require("./clinic.cjs");
const expected="1693ce649430115f3c24e319b7493eda00ce2beab1b754334a5cb83ad48773c2";
const cap=2*1024*1024;
const need=(ok,why)=>{if(!ok)throw Error(why);};
const sha=b=>createHash("sha256").update(b).digest("hex");
const pin=s=>typeof s==="string"&&/^[0-9a-f]{64}$/.test(s);
const text=(x,n,empty=false)=>typeof x==="string"&&(empty||x.trim().length>0)&&x.length<=n;
const validInt=x=>Number.isSafeInteger(x)&&x>=0;
function split(a,b){
 let n=0;while(n<a.length&&n<b.length&&a[n]===b[n])n++;
 return n===a.length&&n===b.length?null:n;
}
function sample(d){
 need(exact(d,"text","stop","tokens")&&text(d.text,50000,true)&&text(d.stop,100)&&
   Array.isArray(d.tokens)&&d.tokens.length<=4096&&d.tokens.every(x=>validInt(x)&&x<151936),"Invalid generated passage");
}
function checkedRow(r){
 need(exact(r,"id","request","original","diagnosis","calls","decision","reason","candidate","edited","controls","verdict","caveat"),"Wrong case schema");
 need(text(r.id,120)&&text(r.request,10000)&&text(r.diagnosis,32768,true)&&text(r.verdict,4000)&&text(r.caveat,4000,true),"Invalid case label");
 need(Array.isArray(r.calls)&&r.calls.length<=128&&Array.isArray(r.controls)&&r.controls.length<=128,"Invalid case list");
 sample(r.original);
 const proposals=[],decisions=[],accepted=[];
 for(const event of r.calls){
   need(exact(event,"command","input","reply")&&text(event.command,80),"Unexpected command record");
   const {command,input,reply}=event;
   need(exact(reply,"ok","code","value")&&typeof reply.ok==="boolean"&&text(reply.code,100)&&
      Buffer.byteLength(JSON.stringify(reply.value),"utf8")<=10000,"Invalid reply envelope");
   if(reply.ok){
     need(reply.code==="OK"&&clinic.valid(command,input),"Unsupported successful request");
     accepted.push(event);
     if(command==="model.propose")proposals.push(event);
     if(command==="model.decide")decisions.push(input);
   }else need(reply.value===null&&reply.code!=="OK","Invalid failure envelope");
 }
 let binding=null;
 if(r.candidate!==null){
   const c=r.candidate;
   need(exact(c,"index","token","shift","protect","prediction","norm","projectedBefore","projectedAfter","sha256")&&
     pin(c.sha256)&&Number.isFinite(c.norm)&&c.norm>=0&&[c.projectedBefore,c.projectedAfter].every(x=>validInt(x)&&x<151936),"Invalid candidate");
   const {index,token,shift,protect,prediction}=c;
   const command=proposals.at(-1),final=accepted.at(-1),value=command?.reply.value;
   need(final?.command==="model.decide"&&final.input.decision==="replay"&&r.decision==="replay","Replay not committed");
   need(command&&canonical(command.input)===canonical({index,token,shift,protect,prediction}),"Not the latest accepted proposal");
   need(value?.status==="projected"&&value.norm===c.norm&&value.projectedBefore===c.projectedBefore&&
        value.projectedAfter===c.projectedAfter,"Projection does not match recorded reply");
   binding={acceptedProposals:proposals.length,proposalCall:r.calls.indexOf(command)+1,decisionCall:r.calls.indexOf(final)+1};
 }
 const last=decisions.at(-1);
 need(last?r.decision===last.decision&&r.reason===last.reason:
   (r.decision===null||r.decision==="")&&(r.reason===null||text(r.reason,2000,true)),"Unbound decision");
 let observed=null;
 if(r.edited!==null){
   need(r.candidate!==null,"Replay lacks candidate");sample(r.edited);
   const x=r.original,y=r.edited,n=split(x.tokens,y.tokens);
   observed={firstDifference:n,originalID:n===null?null:x.tokens[n]??null,editedID:n===null?null:y.tokens[n]??null,
     firstTextDifference:split(Array.from(x.text),Array.from(y.text)),sameStop:x.stop===y.stop,
     requestedByAgent:r.decision==="replay"};
   const {index:at,projectedBefore,projectedAfter}=r.candidate;
   observed.position={index:at,originalID:x.tokens[at]??null,editedID:y.tokens[at]??null,
      relation:at>=x.tokens.length||at>=y.tokens.length?"outside":n===null?"same":n===at?"at":n<at?"before":"after"};
   const before=at<x.tokens.length?x.tokens[at]===projectedBefore:null;
   const after=at<y.tokens.length?y.tokens[at]===projectedAfter:null;
   observed.forecast={before,after,both:before===false||after===false?false:before===null||after===null?null:true,
       sameHistory:at<x.tokens.length&&at<y.tokens.length&&(n===null||n>=at)};
 }
 const ids=new Set();
 for(const c of r.controls){
   need(exact(c,"name","identical","firstDifference")&&text(c.name,200)&&!ids.has(c.name)&&
     typeof c.identical==="boolean"&&(c.identical?c.firstDifference===null:validInt(c.firstDifference)),"Invalid control");
   ids.add(c.name);
 }
 return {...r,observed,binding};
}
function validate(bytes,hash){
 need(Buffer.isBuffer(bytes)&&bytes.length<=cap&&pin(hash)&&sha(bytes)===hash,"Unverified clinic export");
 const d=readJSON(new TextDecoder("utf-8",{fatal:true}).decode(bytes),cap);
 need(exact(d,"schema","label","actor","transport","scope","cases","sourcePins")&&d.schema==="hemlock.clinic.review.v1","Wrong review schema");
 need(text(d.label,500)&&text(d.actor,1000)&&text(d.transport,2000)&&text(d.scope,4000),"Invalid review context");
 need(d.sourcePins&&typeof d.sourcePins==="object"&&!Array.isArray(d.sourcePins)&&Object.keys(d.sourcePins).length>0&&
   Object.entries(d.sourcePins).every(([key,h])=>text(key,250)&&pin(h)),"Missing source digests");
 need(Array.isArray(d.cases)&&d.cases.length>0&&d.cases.length<=64&&new Set(d.cases.map(x=>x.id)).size===d.cases.length,"Invalid case roster");
 return {...d,cases:d.cases.map(checkedRow),reviewSha256:hash,status:"verified"};
}
function review(){
 if(expected===null)return {status:"pending",measured:false};
 try{
   const f=require('./frozen_assets.cjs').local('clinic_evidence.json'),s=fs.lstatSync(f);
   need(s.isFile()&&s.nlink===1&&!s.isSymbolicLink()&&!path.relative(f,fs.realpathSync.native(f))&&s.size<=cap,"No verified copy");
   return validate(fs.readFileSync(f),expected);
 }catch{return {status:"unavailable",measured:false};}
}
module.exports={review,validate,checkedRow};
