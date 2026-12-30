"use strict";
// Only the host resolves an archived exchange. Never accept history bytes
// from a renderer. Capture the choice before the dialog, then bind it again.
const {canonical}=require("./desktop_actions.cjs");
function plan(host,x){
 if(x.mode!=="chat"){
   if(x.continueId||x.usePrevious!==undefined)throw Error("Only chat can include a previous reply.");
   return null;
 }
 const id=x.continueId;
 if(x.usePrevious!==undefined&&(typeof x.usePrevious!=="boolean"||!id))throw Error("Choose a previous exchange in this conversation.");
 const last=id?host.archive.findLast(t=>t.thread===host.chat.thread&&t.mode==="chat"):null;
 if(id&&(!last||last.id!==id||!last.thread||last.agent!==x.agent||host.chat.agent!==x.agent))
   throw Error("Conversation changed. Review the latest turn.");
 const available=typeof last?.output==="string"&&!!last.output.trim();
 const include=x.usePrevious??(available&&last.phase==="complete");
 if(include&&!available)throw Error("There is no previous answer to include.");
 const choice=!include?"fresh":last.phase==="complete"?"previous":"partial";
 return {choice,agent:x.agent,thread:last?.thread||null,prior:id||null,task:x.task,
   history:include?[{role:"user",content:last.task},{role:"assistant",content:last.output}]:[]};
}
function explain(plan){
 if(!plan)return "";
 if(plan.choice==="fresh")return "\nFresh context. No previous messages will be sent.";
 return plan.choice==="partial"?"\nIncludes the previous question and its incomplete reply.":
   "\nIncludes the previous question and its answer.";
}
function verify(host,x,approved){
 if(canonical(plan(host,x))!==canonical(approved))throw Error("Conversation changed during confirmation. Review the latest turn.");
}
module.exports={plan,explain,verify};
