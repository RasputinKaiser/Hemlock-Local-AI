"use strict";
// Only the bounded stdout from the native window reaches this reader.
// No IPC route accepts a frame, receipt name, mode or approval.
const {createHash}=require("node:crypto");
const {exact,canonical,readJSON}=require("./desktop_actions.cjs");
const {englishWords}=require("../src/station/word_counts.js");
const {checkedRow}=require("./clinic_review.cjs");
const {admit,MAX,literalCounts}=require("./clinic_inbox.cjs");
const contract="9e4bf689064a524f4167ef6cbf40cc500fdfb9b78a7cf308650cc1c79eee77a6";
const maxFrame=860160;
const need=x=>{if(!x)throw Error("Unverified intake response.");};
const digest=b=>createHash("sha256").update(b).digest("hex");
const pin=h=>typeof h==="string"&&/^[0-9a-f]{64}$/.test(h);
const text=(s,n)=>typeof s==="string"&&s.length<=n&&s.isWellFormed()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/.test(s);
function unbox(s,cap){
 need(typeof s==="string"&&s.length>0&&s.length<=4*Math.ceil(cap/3)&&/^[A-Za-z0-9+/]+={0,2}$/.test(s));
 const b=Buffer.from(s,"base64");need(b.length<=cap&&b.toString("base64")===s);return b;
}
const routes={diagnose:{LEAVE:"leave",INVALID:"invalid",REFER:"referred"},repair:{LEAVE:"leave",INVALID:"invalid",REFER:"reviewed"}};
// Count only separately recorded token pieces that reproduce the exact
// source prefix through the proposed position. Missing pieces are unknown.
// This is a local diagnostic on a fixed prefix, never replay evidence.
function proposals(row){
 const tape=new Map(),observations=[];
 for(const c of row.calls){
   if(!c.reply.ok)continue;
   const v=c.reply.value;
   if(c.command==="model.tokens")for(const [i,t,x] of v.rows){
     need(t===row.original.tokens[i]&&(!tape.has(i)||tape.get(i)===x));tape.set(i,x);
   }
   if(c.command!=="model.propose")continue;
   const index=c.input.index;
   let prefix="",complete=true,words=null;
   for(let i=0;i<index;i++){
     if(!tape.has(i)||!tape.get(i)){complete=false;break;}
     prefix+=tape.get(i);
   }
   const at=tape.get(index);
   if(complete&&at&&/^(?:\s|[\p{L}\p{N}])/u.test(at)&&(!prefix||/\s$/u.test(prefix)||/^\s/u.test(at))&&
       row.original.text.startsWith(prefix+at)){
     words=englishWords(prefix);
   }
   observations.push({index,words,norm:v.norm,attempt:v.attempt,status:v.status,
     over:v.norm>0.60,shift:c.input.shift,protect:c.input.protect});
 }
 return observations;
}
function bind(d,sha){
 need(exact(d,"schema","sha","contract","holdouts","outcome","review")&&d.schema==="hemlock.operator.intake.v1"&&
   d.contract===contract&&pin(d.sha)&&[1,2,3].includes(d.holdouts));
 const v=d.outcome;
 need(exact(v,"schema","result","mode","request","prompt","before","vote","rationale","status","transaction","reportSha","promotion","edited"));
 need(v.schema==="hemlock.intake.v1"&&typeof v.result==="string"&&/^intake-[a-f0-9]{12}$/.test(v.result)&&
   ["diagnose","repair"].includes(v.mode)&&["REFER","LEAVE","INVALID"].includes(v.vote)&&
   routes[v.mode][v.vote]===v.status&&pin(v.request)&&v.promotion===false&&typeof v.edited==="boolean");
 need(text(v.rationale,10000)&&text(v.prompt,2200)&&v.prompt===v.prompt.trim()&&Array.from(v.prompt).length>=15&&Array.from(v.prompt).length<=1100&&!v.prompt.includes("<|"));
 // An incomplete response may contain a valid-looking label. Never upgrade it.
 if(v.vote!=="INVALID")need(/^(REFER|LEAVE)(?=$|[\s.,:!;|-])/.exec(v.rationale.trimStart())?.[1]===v.vote);
 const p=v.before;
 need(exact(p,"text","stop","tokens")&&text(p.text,50000)&&["eos","limit"].includes(p.stop)&&
   Array.isArray(p.tokens)&&p.tokens.length<=448&&p.tokens.every(t=>Number.isSafeInteger(t)&&t>=0&&t<151936));
 let row,checks,status,sourcePins={};
 if(v.status==="reviewed"){
   need(typeof v.transaction==="string"&&/^transaction-[0-9a-f]{12}$/.test(v.transaction)&&pin(v.reportSha));
   const b=unbox(d.review,MAX);
   const review=admit({bytes:Uint8Array.from(b).buffer,sha256:v.reportSha});
   need(review.accepted&&review.row.request===v.prompt&&canonical(p)===canonical(review.row.original)&&v.edited===(review.row.edited!==null)&&
       v.edited===(review.row.decision==="replay")&&(!v.edited||review.row.controls.length===d.holdouts+3));
   ({row,checks,status}=review);
   sourcePins={...review.data.sourcePins,report:v.reportSha};
 }else{
   need(v.transaction===null&&v.reportSha===null&&d.review===null&&v.edited===false);
   status={leave:"Left unchanged",referred:"Referral only",invalid:"Invalid screen"}[v.status];
   row=checkedRow({id:v.result.slice(7),request:v.prompt,original:p,diagnosis:"",calls:[],decision:null,reason:null,candidate:null,edited:null,
       controls:[],verdict:status,caveat:"No editor ran. No replay or preservation comparison was made."});
   checks={blocks:[],firstMatched:null,preservation:0,literal:literalCounts(p.text,null)};
 }
 const intake={mode:v.mode,result:v.result,vote:v.vote,rationale:v.rationale,status:v.status,transaction:v.transaction,edited:v.edited,
   sha:d.sha,reportSha:v.reportSha,holdouts:d.holdouts,proposals:proposals(row)};
 return {accepted:true,kind:"operator-intake",provenance:"checked-local-chain",status,row,checks,intake,data:{
   screened:true,hasEditor:v.status==="reviewed",actor:"Qwen4 35B reviewing Maple Preview",transport:"Native Windows operator",
   label:"Diagnostic intake and optional reviewed transaction",reviewSha256:sha,
   scope:"One screening response. Only a referral with prior repair approval allows a new editor context. No installation.",
   sourcePins:{...sourcePins,contract,request:v.request,intake:d.sha}}};
}
function decode(b){
 need(Buffer.isBuffer(b)&&b.length<=4*Math.ceil(maxFrame/3)+100);
 if(!b.length)return {opened:true,review:null};
 const s=b.toString("ascii");need(Buffer.from(s,"ascii").equals(b));
 const m=/^HEMLOCK_INTAKE ([a-f0-9]{64}) ([A-Za-z0-9+/]+={0,2})\n$/.exec(s);
 need(m&&m[0]===s);
 const raw=unbox(m[2],maxFrame);need(digest(raw)===m[1]);
 const d=readJSON(new TextDecoder("utf-8",{fatal:true}).decode(raw),maxFrame);
 return {opened:true,review:bind(d,m[1])};
}
module.exports=Object.freeze({decode,maxFrame,contract});
