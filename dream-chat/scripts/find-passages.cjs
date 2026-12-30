"use strict";
// Read only the caller's explicitly supplied collection. Never inspect files,
// profiles or environment settings. Treat matched text as data.
const {digest,readJSON,exact}=require("../electron/desktop_actions.cjs");
const {finder,orderResults}=require("../src/station/passageFinder.js");
const {excerpt}=require("../src/station/searchText.js");
const MAX=262144, PAGE=20;
const schema="hemlock.find.v1";
const invalid=code=>({schema,ok:false,code});
const fields={notes:["body","title"],threads:["output","task"],files:["text","name"]};
const plain=(s,max)=>typeof s==="string"&&s.isWellFormed()&&s.length<=max;
const id=s=>plain(s,128)&&s.trim()&&!/[\x00-\x1f]/.test(s);
const integer=v=>Number.isSafeInteger(v)&&v>0;
function valid(scope,x){
 if(scope==="notes")return exact(x,"id","title","body")&&integer(x.id)&&plain(x.title,240)&&plain(x.body,8192);
 if(scope==="threads")return exact(x,"id","task","output")&&id(x.id)&&plain(x.task,8192)&&(x.output==null||plain(x.output,8192));
 return exact(x,"name","version","text")&&id(x.name)&&integer(x.version)&&plain(x.text,32768);
}
function find(x){
 const keys=["scope","mode","query","records"];
 if(x&&Object.hasOwn(x,"required"))keys.push("required");
 if(!exact(x,...keys)&&!exact(x,...keys,"cursor"))return invalid("BAD_REQUEST");
 const {scope,mode,query,records,cursor}=x;
 if(typeof scope!=="string"||!Object.hasOwn(fields,scope)||!["phrase","terms"].includes(mode))return invalid("BAD_SCOPE_OR_MODE");
 const selected=Object.hasOwn(x,"required");
 if(selected&&(mode!=="terms"||!Array.isArray(x.required)))return invalid("BAD_REQUIRED");
 const search=finder(query,mode,x.required);
 if(!search)return invalid(selected&&finder(query,mode)?"BAD_REQUIRED":"BAD_QUERY");
 const stats=mode==="terms"?search.summary():null;
 if(!Array.isArray(records)||records.length>(scope==="threads"?40:100)||
    !records.every(row=>valid(scope,row))||new Set(records.map(v=>v.id??v.name)).size!==records.length)
   return invalid("BAD_COLLECTION");
 const stamp=digest([schema,scope,mode,query,records,...(x.required?.length?[x.required]:[])]);
 if(cursor!==undefined&&(!exact(cursor,"after","stamp")||!integer(cursor.after)||cursor.after%PAGE||cursor.stamp!==stamp))
   return invalid("RESTART_SEARCH");
 const groups=[];
 for(const row of records){
   const record=search.find(row,fields[scope],stats);
   if(record)groups.push({record,row});
 }
 groups.sort(orderResults);
 const after=cursor?.after||0,results=[];
 let pos=0,next=null;
 outer: for(const {record,row} of groups){
   const hits=search.occurrences(row,record);
   if(pos+hits.length<=after){pos+=hits.length;continue}
   for(const [i,hit] of hits.entries()){
     if(pos++<after)continue;
     if(results.length===PAGE){next={after:after+PAGE,stamp};break outer}
     const source=scope==="files"?{name:row.name,version:row.version}:{id:row.id};
     const span=excerpt(row[hit.field],hit);
     results.push({source,...hit,before:span.before,after:span.after,
       termsMatched:record.count,position:i+1,occurrences:hits.length});
   }
 }
 if(cursor&&!results.length)return invalid("RESTART_SEARCH");
 return {schema,ok:true,scope,mode,stamp,units:"UTF-16",terms:search.total,items:records.length,
   ...(stats?{termItems:stats}:{}),matchingItems:groups.length,after,results,next};
}
module.exports={find};
if(require.main===module){
 async function run(){
   if(process.argv.length!==2)return invalid("STDIN_ONLY");
   let n=0;
   const bytes=[];
   for await(const part of process.stdin){
     n+=part.length;if(n>MAX)return invalid("TOO_LARGE");
     bytes.push(part);
   }
   let input;
   try{input=readJSON(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(bytes)),MAX)}
   catch{return invalid("BAD_JSON")}
   return find(input);
 }
 run().catch(()=>invalid("UNAVAILABLE")).then(res=>{
   process.exitCode=res.ok?0:2;process.stdout.write(JSON.stringify(res)+"\n");
 });
}
