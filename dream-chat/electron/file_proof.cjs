"use strict";
// Only one-file tasks. Raw pages stay in the ordinary tool transcript. A
// returned page may never reach a following inference, e.g. at a turn cap.
const {digest,canonical}=require("./desktop_actions.cjs");
const {LIMIT}=require("./result_pages.cjs");
const ledger=new WeakMap();
function blank(version){
 return {version,reads:0,returned:"none",inPrompt:"none"};
}
function begin(t,binding){
 ledger.set(t,{name:binding.name,pages:[]});
 t.fileProof={schema:1,kind:binding.kind,source:blank(binding.version),saved:null};
}
function saved(t,version){
 const entry=ledger.get(t);
 if(entry)t.fileProof.saved=blank(version);
}
function coverage(pages){
 if(!pages.length)return "none";
 const size=pages[0].size;
 let reached=0;
 for(const p of pages.slice().sort((a,b)=>a.start-b.start)){
   if(p.size!==size||p.start>reached)break;
   reached=Math.max(reached,p.end);
 }
 return reached===size?"complete":"partial";
}
function returned(t,r){
 const entry=ledger.get(t);
 if(!entry||!r.ok||r.value?.name!==entry.name)return;
 const item=t.fileProof.saved||t.fileProof.source;
 const {version,offset,text,characters}=r.value;
 if(version!==item.version||!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(characters)||
    !text||typeof text!=="string"||offset+text.length>characters)return;
 const body=canonical(r);
 entry.pages.push({version,start:offset,end:offset+text.length,size:characters,
   hash:body.length<=LIMIT?digest("Hemlock tool result\n"+body):null,prompt:false});
 item.reads++;
 item.returned=coverage(entry.pages.filter(p=>p.version===version));
}
function observedPrompt(t,messages){
 const entry=ledger.get(t);
 if(!entry||!entry.pages.length)return;
 // Skip the initial request and every assistant-generated string. Partial
 // previews and malformed results never match a complete page digest.
 for(let i=3;i<messages.length;i+=2){
   const m=messages[i];
   if(m.role!=="user"||messages[i-1]?.role!=="assistant"||typeof m.content!=="string"||!m.content.startsWith("Hemlock tool result\n"))continue;
   const hash=digest(m.content);
   for(const p of entry.pages)if(p.hash===hash)p.prompt=true;
 }
 for(const item of [t.fileProof.source,t.fileProof.saved].filter(Boolean)){
   item.inPrompt=coverage(entry.pages.filter(p=>p.version===item.version&&p.prompt));
 }
}
module.exports={begin,saved,returned,observedPrompt};
