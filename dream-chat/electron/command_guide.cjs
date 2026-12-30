'use strict';
// A guide to ordinary interactive tasks. Calculate access with the same
// resolver as the live pool. This never creates a task, runs a tool or
// binds a private grant. Tool-specific preconditions still apply.
const {ACTIONS,PLUGIN_FOR,grants,studyGrant,permitted,writes}=require('./lab_workspace.cjs');
const {mutable,signature}=require('./lab_review.cjs');
const {exact}=require('./desktop_actions.cjs');
const root={id:'guide',root:'guide',parent:null};
const child={id:'child',root:'guide',parent:'guide'};
function* grantsOfSize(n,start=0,picked=[]){
 if(!n){
   if(!picked.includes('prepareExperiment')||picked.includes('readFiles')||picked.includes('readNotes'))yield picked;
   return;
 }
 for(let i=start;i<=grants.length-n;i++)yield* grantsOfSize(n-1,i+1,picked.concat(grants[i]));
}
const forecast=require('./edit_forecast.cjs');
const samples={
 'model.editWindow':'Use model.editWindow with trace maple and strength 1. Check the projected first change and whether any strength would preserve the earlier passage. Describe the limits of this evidence.',
 'notebook.search':'Look for the phrase "next step" with notebook.search. Use notebook.read on the newest match. Report the note number and quote the step. Say if it is missing.',
 'threads.search':'Use threads.search to find "next step" in saved replies. Use threads.passage on a matching output before quoting the next step. Identify an incomplete or missing reply.',
 'model.editEffects':'Compare recorded Maple runs with model.editEffects using left base, right target and view overview. Check view stories. Report how first-token scores differ from whole drafts. Leave all trials alone.',
 'desktop.list':'List open workspace apps with desktop.list. Summarize which are minimized. Leave the layout unchanged.',
 'plugins.list':'Use plugins.list to identify enabled and disabled local plugins and report what is available.',
 'lab.summary':'Read lab.summary and summarize the recorded tests and any missing evidence. Do not claim new measurements.',
 'training.status':'Use training.status and report the latest available training status. Distinguish a missing receipt from a failed run.',
 'files.list':'Use files.list to list the saved files and versions. Report names and versions only.',
 'notebook.list':'Use notebook.list to list available notes by number and title. Do not open note bodies.',
 'calculator.add':'Use calculator.add to add 17 and 25. Report the observed result.',
 'library.list':'Use library.list to find available records and summarize their labels. Only cite returned records.'
};
let registry;
function guide(){
 if(registry)return registry;
 const candidates=[0,1,2,3].flatMap(n=>[...grantsOfSize(n)]).concat([studyGrant,forecast.grant]);
 registry=Object.entries(ACTIONS).map(([name,shape])=>{
   const routes=[];
   for(const permissions of candidates){
     if(routes.some(route=>route.every(k=>permissions.includes(k))))continue;
     if(permitted(name,permissions,root))routes.push(permissions);
   }
   if(!routes.length)throw Error('Missing access description for '+name);
   return {name,signature:signature(name),input:JSON.parse(shape),routes,
     plugin:PLUGIN_FOR[name]||null,review:mutable.has(name),trial:writes.has(name),
     parentOnly:!routes.some(p=>!p.includes('prepareExperiment')&&permitted(name,p,child)),
     example:Object.hasOwn(samples,name)?samples[name]:null};
 });
 return registry;
}
function suggest(host,x){
 if(!exact(x,'source','command')||x.source!=='commands'||typeof x.command!=='string'||!Object.hasOwn(samples,x.command))throw Error('Choose a sample task from Agent commands.');
 const entry=guide().find(a=>a.name===x.command);
 if(!entry||entry.routes.length!==1||entry.review||entry.trial||
    (entry.plugin&&host.data.disabled.includes(entry.plugin)))throw Error('This sample is unavailable. Check Plugins.');
 return {source:'Agent commands',permissions:[...entry.routes[0]],task:entry.example};
}
module.exports={guide,suggest};
