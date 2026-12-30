"use strict";
// The caller supplies a hypothetical configuration, never profile or task
// data. Project the same standard-task catalog as Agents. Do not run a tool.
const {guide}=require("../electron/command_guide.cjs");
const {readJSON,exact}=require("../electron/desktop_actions.cjs");
const {PLUGINS}=require("../electron/lab_workspace.cjs");
const {describeAccess,invalidAccess,groups}=require("../src/station/taskAccess.js");
const list=items=>items.map(x=>x.name);
const header={schema:"hemlock.access.v1",authorization:false,execution:false};
const invalid=code=>({...header,ok:false,code});
function plan(v){
 if(!exact(v,"permissions","readOnlyChildren","disabledPlugins","check"))return invalid("BAD_REQUEST");
 const {permissions:p,readOnlyChildren:locked,disabledPlugins:off,check}=v;
 const issue=invalidAccess(p);
 if(issue)return invalid(issue);
 if(typeof locked!=="boolean"||locked&&!p.includes("delegate"))return invalid("CHILD_MODE");
 if(!Array.isArray(off)||new Set(off).size!==off.length||!off.every(k=>typeof k==="string"&&Object.hasOwn(PLUGINS,k)))
   return invalid("PLUGIN_LIST");
 if(!Array.isArray(check)||check.length>32||check.some(x=>!exact(x,"by","command")||!["parent","child"].includes(x.by)||
    typeof x.command!=="string"||!/^[a-z]+\.[a-zA-Z0-9]{1,64}$/.test(x.command)))return invalid("BAD_CHECK");
 const index=guide(),view=describeAccess(index,p,locked,off);
 if(!view)return invalid("NO_CATALOG");
 const results=check.map(({by,command})=>{
   const item=index.find(x=>x.name===command);
   const base={by,command};
   if(!item)return {...base,code:"UNKNOWN_COMMAND"};
   const known={...base,review:item.review,trial:item.trial,plugin:item.plugin};
   if(!view[by])return {...known,code:"NO_DELEGATION"};
   if(!view.parent.includes(item)){
     const normal=groups.flatMap(([,keys])=>keys);
     const routes=item.routes.filter(keys=>keys.every(k=>normal.includes(k))).map(keys=>keys.filter(k=>!p.includes(k)));
     return routes.length?{...known,code:"MISSING_ACCESS",missingAnyOf:routes}:{...known,code:"SPECIAL_SCOPE"};
   }
   if(!view[by].includes(item))return {...known,code:item.parentOnly?"PARENT_ONLY":"READ_ONLY_CHILD"};
   if(view.off.includes(item))return {...known,code:"PLUGIN_OFF"};
   return {...known,code:"IN_SCOPE",signature:item.signature};
 });
 return {...header,ok:true,code:"PLANNED",allInScope:results.length?results.every(x=>x.code==="IN_SCOPE"):null,
   listed:{parent:list(view.parent),childCeiling:view.child?list(view.child):null,disabled:list(view.off),
     separateReview:list(view.approval),trial:list(view.trial)},results};
}
module.exports={plan};
if(require.main===module){
 async function main(){
   if(process.argv.length!==2)return invalid("STDIN_ONLY");
   let raw="";
   process.stdin.setEncoding("utf8");
   for await(const part of process.stdin){
     raw+=part;
     if(Buffer.byteLength(raw)>8192)return invalid("TOO_LARGE");
   }
   let input;
   try{input=readJSON(raw)}catch{return invalid("INVALID_JSON")}
   return plan(input);
 }
 main().catch(()=>invalid("UNAVAILABLE")).then(row=>{
   process.exitCode=!row.ok?2:row.allInScope===false?3:0;
   process.stdout.write(JSON.stringify(row)+"\n");
 });
}
