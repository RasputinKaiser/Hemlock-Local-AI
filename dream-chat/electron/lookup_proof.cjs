"use strict";
// Keep user text out of the durable proof. Associate a returned result only
// with its own next inference, even if another tool returns identical bytes.
const {digest,exact}=require("./desktop_actions.cjs");
const {lookupFacts,category}=require("../src/station/lookupFacts.js");
const pending=new WeakMap();

function begin(t){
 const notes=t.permissions.includes("readNotes"),threads=t.permissions.includes("readThreads");
 if(notes||threads)t.lookupProof={schema:1,notes,threads,steps:[]};
}
function describe(t,command,content){
 const p=t.lookupProof;
 if(!p)return;
 const name=category(command);
 const call=t.turns.length;
 const row={call,name,seen:false};
 if(name!=="delegation"){
   const prefix="Hemlock tool result\n";
   let sent;
   try{if(content.startsWith(prefix))sent=JSON.parse(content.slice(prefix.length))}catch{}
   row.status=typeof sent?.ok!=="boolean"?"invalid":!sent.ok?"failed":sent.truncated?"preview":"returned";
   const v=sent?.value||{};
   if(row.status==="returned"){
     if(name==="notebook.search"||name==="threads.search")row.matches=Array.isArray(v.results)?v.results.length:null;
     if(name==="threads.read")row.units=(v.task?.length||0)+(v.output?.length||0);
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
 if(item?.answered&&item.row.call===t.turns.length)item.row.seen=true;
}
// Recheck the current backing record and its ID. A matching local digest
// supports consistency only. It is not an independent execution attestation.
function inspect(h,v){
 if(!exact(v,"id","call")||typeof v.id!=="string"||!Number.isSafeInteger(v.call))throw Error("Select a saved read.");
 const tasks=h.archive.filter(t=>t.id===v.id),t=tasks[0];
 const p=tasks.length===1&&lookupFacts(t);
 const step=p?.reads?.find(r=>r.call===v.call&&r.hasSource);
 if(step){
   const proof=t.lookupProof.steps.find(r=>r.call===step.call);
   const {source:{id,field,offset,stamp},units}=proof;
   const rows=(field==="body"?h.data.notes:h.archive).filter(r=>r.id===id);
   const original=rows.length===1&&rows[0][field];
   if(typeof original==="string"){
     const text=original.slice(offset,offset+units);
     if(text.length===units&&digest([id,field,offset,text])===stamp)
       return {field,offset,text};
   }
 }
 throw Error("This original passage is no longer available for comparison.");
}
module.exports={begin,describe,answered,observed,inspect};
