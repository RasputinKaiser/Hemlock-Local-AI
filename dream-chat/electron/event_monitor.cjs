"use strict";
const fs=require("node:fs/promises");
const CHUNK=1024*1024, MAX_PAGE=40, MAX_TEXT=16000;
const secret=/^(authorization|cookie|set[-_]?cookie|api[-_]?key|access[-_]?token|refresh[-_]?token|password|credentials?|client[-_]?secret|reasoning(?:[-_]?content)?|system[-_]?prompt)$/i;
function viewValue(x,depth=0){
 if(typeof x==="string")return x.length>MAX_TEXT?x.slice(0,MAX_TEXT)+" [display capped; original log unchanged]":x;
 if(x===null||typeof x==="boolean"||typeof x==="number")return x;
 if(depth>=8)return "[display depth capped]";
 if(Array.isArray(x))return x.slice(0,120).map(v=>viewValue(v,depth+1)).concat(x.length>120?["[more items in the original log]"]:[]);
 if(x&&typeof x==="object"){
   const fields=Object.entries(x);
   const result=Object.fromEntries(fields.slice(0,100).map(([k,v])=>[k,secret.test(k)?"[redacted]":viewValue(v,depth+1)]));
   if(fields.length>100)result._display_capped=true;
   return result;
 }
 return null;
}
async function eventPage(file,{before=null,limit=24}={}){
 if(before!==null&&(!Number.isSafeInteger(before)||before<0))throw Error("Invalid event cursor");
 if(!Number.isSafeInteger(limit)||limit<1||limit>MAX_PAGE)throw Error("Invalid event page size");
 let fd;try{fd=await fs.open(file,"r");}catch(e){if(e.code==="ENOENT")return {items:[],before:null,skipped:0};throw e}
 try{
  const info=await fd.stat();if(!info.isFile())throw Error("Event journal unavailable");
  const end=before===null?info.size:Math.min(before,info.size);
  if(!end)return {items:[],before:null,skipped:0};
  const start=Math.max(0,end-CHUNK),buf=Buffer.alloc(end-start);
  const {bytesRead:n}=await fd.read(buf,0,buf.length,start);
  const block=buf.subarray(0,n);
  const first=start===0?0:block.indexOf(10)+1;
  if(start>0&&!first)return {items:[],before:start,skipped:1};
  const rows=[];let skipped=0;let lo=first;const index=[];
  for(let lf=block.indexOf(10,lo);lf!==-1;lf=block.indexOf(10,lo)){
   if(lf>lo)index.push([lo,lf]);lo=lf+1;
  }
  // Include a complete latest row without a final newline, but not a torn append.
  if(lo<block.length&&before===null)index.push([lo,block.length]);
  let earliest=null;
  for(let i=index.length-1;i>=0&&rows.length<limit;i--){
   const [a,b]=index[i];earliest=a;
   try{
    const raw=JSON.parse(block.subarray(a,b).toString("utf8"));
    if(!raw||typeof raw!=="object"||typeof raw.type!=="string"){skipped++;continue;}
    const view=viewValue(raw),str=JSON.stringify(view);
    rows.push({lineOffset:start+a,event:Buffer.byteLength(str)>96000?{id:raw.id,type:raw.type,status:raw.status,createdAt:raw.createdAt,displayCapped:true}:view});
   }catch{skipped++}
  }
  const cursor=earliest===null?start:start+earliest;
  return {items:rows,before:cursor>0?cursor:null,skipped};
 }finally{await fd.close();}
}
module.exports={eventPage,viewValue};
