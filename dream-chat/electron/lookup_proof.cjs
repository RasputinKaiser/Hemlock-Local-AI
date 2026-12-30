"use strict";
// Keep user text out of the durable proof. Associate a returned result only
// with its own next inference, even if another tool returns identical bytes.
const {digest,exact}=require("./desktop_actions.cjs");
const {lookupFacts,category}=require("../src/station/lookupFacts.js");
const searches=require("./saved_search.cjs");
const focus=require("./focused_lookup.cjs");
const {previousRead}=require("../src/station/readReturns.js");
const pending=new WeakMap(),returns=new WeakMap();

// Retain comparison facts only. The response hashes stay in the live task.
// Focused calls already have a checked digest of the complete tool message.
function returnSeal(t,row,call,same){
 const prior=t.lookupProof.steps[call-1];
 const facts=r=>[r.call,r.name,r.status,t.turns[r.call-1].text,r.matches??null,r.units??null,r.source?.stamp??null];
 return digest(["read-return-v1",t.id,t.task,facts(prior),facts(row),same]);
}
function compare(t,row,content){
 if(t.lookupProof.schema!==2||row.status!=="returned"||row.name==="other")return;
 const seen=returns.get(t)||new Map(),hash=digest(content),call=previousRead(t,row.call-1);
 if(call&&seen.has(call)){
   const same=seen.get(call)===hash;
   row.returnCheck={call,same,seal:returnSeal(t,row,call,same)};
 }
 seen.set(row.call,hash);returns.set(t,seen);
}
function validReturn(t,row,i){
 if(row?.returnCheck===undefined)return true;
 const v=row.returnCheck;
 return t.lookupProof.schema===2&&exact(v,"call","same","seal")&&typeof v.same==="boolean"&&
   Number.isSafeInteger(v.call)&&v.call>0&&row.call===i+1&&v.call===previousRead(t,i)&&
   v.seal===returnSeal(t,row,v.call,v.same);
}

// A checksum for local corruption, never proof of a trustworthy machine.
// Consistency can still be checked after a source ages out of the archive.
function seal(t,row){
 const {from,until,items,stamp}=row.scan;
 // Earlier builds interpreted braces as quantifiers. An old scan can
 // have the same number of matches but point to a different item.
 const raw=t.turns?.[row.call-1]?.text;
 const query=JSON.parse(raw)?.input?.query;
 const domain=/[{}]/.test(query)?"search-literal-braces":"search-v1";
 return digest([domain,t.id,t.task,row.call,row.name,row.matches,row.seen,
   raw,from,until,items,stamp]);
}
function checked(t){
 const proof=t?.lookupProof;
 if(!Array.isArray(proof?.steps))return t;
 try{
   if(proof.steps.length<=8&&proof.steps.every((r,i)=>validReturn(t,r,i))){
     if(focus.active(t))return focus.checked(t);
     if(proof.steps.every(r=>r?.scan===undefined||r.scan&&r.scan.seal===seal(t,r)))return t;
   }
 }catch{}
 return {...t,lookupProof:{...proof,invalidScan:true}};
}

function begin(t){
 const notes=t.permissions.includes("readNotes"),threads=t.permissions.includes("readThreads");
 if(notes||threads)t.lookupProof={schema:2,notes,threads,steps:[]};
}
function describe(t,command,content,input,reply){
 const p=t.lookupProof;
 if(!p)return;
 const name=category(command);
 const call=t.turns.length;
 const compact=focus.active(t);
 const row=compact?focus.describe(t,content,reply):{call,name,seen:false};
 if(!compact&&name!=="delegation"){
   const prefix="Hemlock tool result\n";
   let sent;
   try{if(content.startsWith(prefix))sent=JSON.parse(content.slice(prefix.length))}catch{}
   row.status=typeof sent?.ok!=="boolean"?"invalid":!sent.ok?"failed":sent.truncated?"preview":"returned";
   const v=sent?.value||{};
   if(row.status==="returned"){
     if(name==="notebook.search"||name==="threads.search"){
       row.matches=Array.isArray(v.results)?v.results.length:null;
       const scan=searches.takeRange(t,name,input,reply);
       if(scan&&digest(reply)===digest(sent)){
         row.scan=scan;scan.seal=seal(t,row);
       }
     }
     if(name==="threads.read"&&typeof v.task==="string"&&(v.output===null||typeof v.output==="string")){
       const id=input?.id,reply=v.output??"";
       row.units=v.task.length+reply.length;
       row.source={id,field:"preview",requestUnits:v.task.length,replyUnits:reply.length,
         stamp:digest([id,"preview",v.task,reply])};
     }
     if(name==="threads.passage"||name==="notebook.read"){
       const note=name==="notebook.read";
       const s=note?v.body:v.text;
       if(typeof s==="string"&&s.length){
         row.units=s.length;
         const field=note?"body":v.field,offset=v.offset??0;
         row.source={id:v.id,field,offset,stamp:digest([v.id,field,offset,s])};
       }
     }
   }
 }
 p.steps.push(row);
 compare(t,row,content);
 pending.set(t,{row,at:t.messages.length+2,hash:digest([t.turns.at(-1).text,content])});
}
// The real dispatch is downstream of the desk's instruction transforms.
function answered(t,messages){
 const item=pending.get(t);
 if(!item)return;
 const {row,at,hash}=item;
 const assistant=messages[at-1],result=messages[at];
 if(typeof assistant?.content==="string"&&typeof result?.content==="string"&&
    row.call===t.turns.length&&at===messages.length-1&&assistant?.role==="assistant"&&result?.role==="user"&&
    hash===digest([assistant.content,result.content]))item.answered=true;
}
// The pool has now accepted a valid inference response.
function observed(t){
 const item=pending.get(t);
 pending.delete(t);
 if(item?.answered&&item.row.call===t.turns.length){
   item.row.seen=true;
   if(focus.active(t))item.row.seal=focus.seal(t,item.row);
   if(item.row.scan)item.row.scan.seal=seal(t,item.row);
 }
}
// An ID may be exactly what the user asked for. Report raw equality only,
// without copying the result list or guessing whether the answer was useful.
function finish(t){
 if(focus.active(t))return;
 for(const row of t.lookupProof.steps){
   if(!row.seen||!row.matches||!["notebook.search","threads.search"].includes(row.name))continue;
   const m=t.messages[2*row.call],prefix="Hemlock tool result\n";
   if(m?.role!=="user"||!m.content.startsWith(prefix))continue;
   let sent;
   try{sent=JSON.parse(m.content.slice(prefix.length))}catch{continue}
   const hits=sent.value?.results;
   if(Array.isArray(hits)&&hits.some(hit=>hit?.id!=null&&String(hit.id)===t.output))row.replyIsId=true;
 }
}
// Recheck the current backing record and its ID. A matching local digest
// supports consistency only. It is not an independent execution attestation.
function inspect(h,v){
 const locate=exact(v,"id","call","kind","match")&&Number.isSafeInteger(v.match)&&v.match>=1&&v.match<=5;
 const search=(locate||exact(v,"id","call","kind"))&&v.kind==="search";
 if((!search&&!exact(v,"id","call"))||typeof v.id!=="string"||!Number.isSafeInteger(v.call))throw Error("Select a saved read.");
 const tasks=h.archive.filter(t=>t.id===v.id),t=tasks[0];
 const p=tasks.length===1&&lookupFacts(checked(t));
 if(p&&focus.active(t))return focus.inspect(h,t,v);
 if(search){
   if(p?.reads?.some(r=>r.call===v.call&&r.coverage)){
     const term=JSON.parse(t.turns[v.call-1].text).input.query;
     const result=searches.recheck(h,t.lookupProof.steps[v.call-1],term,locate?v.match:undefined);
     if(result)return result;
   }
   throw Error("The original search is no longer available for comparison.");
 }
 const step=p?.reads?.find(r=>r.call===v.call&&r.hasSource);
 if(step){
   const proof=t.lookupProof.steps.find(r=>r.call===step.call);
   const {source:{id,field,offset,stamp},units}=proof;
   const rows=(field==="body"?h.data.notes:h.archive).filter(r=>r.id===id);
   if(field==="preview"&&rows.length===1){
     // Mirrors the archived request and first 1,000 units returned by threads.read.
     // Never pass the rest of the reply or combine the two fields.
     const {task:request,output}=rows[0],reply=typeof output==="string"?output.slice(0,1000):"";
     if(typeof request==="string"&&(output==null||typeof output==="string")&&
        request.length===step.requestUnits&&reply.length===step.replyUnits&&digest([id,"preview",request,reply])===stamp)
       return {field,request,reply,more:(output?.length||0)>reply.length};
   }
   const original=field!=="preview"&&rows.length===1&&rows[0][field];
   if(typeof original==="string"){
     const text=original.slice(offset,offset+units);
     if(text.length===units&&digest([id,field,offset,text])===stamp)
       return {field,offset,text};
   }
 }
 throw Error("This original passage is no longer available for comparison.");
}
module.exports={begin,describe,answered,observed,finish,inspect,checked};
