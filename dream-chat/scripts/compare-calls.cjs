"use strict";
// Retrospective comparison of caller-supplied strings, including an
// unexecuted last choice. No parsing, tool calls, file reads or model access.
const {exact}=require("../electron/desktop_actions.cjs");
const {previousCall}=require("../src/station/readReturns.js");
const schema="hemlock.calls.v1";
const invalid=code=>({schema,ok:false,code});
const text=(s,max)=>typeof s==="string"&&s.length<=max&&s.isWellFormed();
function compare(x){
 if(!exact(x,"calls")||!Array.isArray(x.calls)||x.calls.length<1||x.calls.length>64)return invalid("BAD_TRACE");
 const keys=[],revisits=[],first=new Map();
 let unknown=0,consecutive=0;
 for(const [i,r] of x.calls.entries()){
   if(!exact(r,"request","response")&&!exact(r,"request","response","context"))return invalid("BAD_CALL");
   if(!text(r.request,8192)||!r.request.trim()||r.response!==null&&!text(r.response,8192)||
      Object.hasOwn(r,"context")&&(!text(r.context,128)||!r.context.trim()))return invalid("BAD_CALL");
   if(r.response===null)unknown++;
   // The same text may denote a different item, for example after a new
   // search. Only compare within an explicitly supplied context or none.
   const key=JSON.stringify([r.context??null,r.request]);
   keys.push(key);
   const prior=previousCall(i,j=>keys[j]);
   if(!prior){first.set(key,i+1);continue}
   if(prior===i)consecutive++;
   const a=x.calls[prior-1].response,b=r.response;
   const result=a===null||b===null?"unknown":a===b?"same":"changed";
   revisits.push({call:i+1,first:first.get(key),previous:prior,result});
 }
 return {schema,ok:true,comparison:"literal",calls:keys.length,missingResponses:unknown,
   distinct:first.size,consecutive,nonconsecutive:revisits.length-consecutive,revisits};
}
module.exports={compare};
if(require.main===module)require("./json-query.cjs")(compare,invalid);
