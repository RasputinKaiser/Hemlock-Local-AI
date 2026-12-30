"use strict";
// Extend the interactive surface only. The measured study still imports the original registry.
const fs=require("node:fs"), path=require("node:path"),crypto=require("node:crypto"),{spawnSync}=require("node:child_process");
const core=require("./workspace_actions.cjs"),{exact}=require("./desktop_actions.cjs");
const clinic=require("./clinic_access.cjs");
const workshop=require("./workshop/access.cjs");
const drafts=require("./selection/review.cjs");
const stories=require("./story/keep.cjs");
const incidents=require("./private_grants.cjs");
const studio=require("./studio.cjs"),boundary=require("./boundary.cjs");
const desk=require('./experiment.cjs');
const files=require("./file_tools.cjs");
const pages=require("./result_pages.cjs");
const edits=require("./edit_evidence.cjs");
const forecast=require("./edit_forecast.cjs");
const APPS={...core.APPS,weights:"Model Lab"};
const vectors={
 "model.challenge":{case:"x01"},"model.inspectVector":{episode:"episode"},
 "model.vector":{episode:"episode",parent:"base",vector:[0,0,0]},
 "model.compareVectors":{episode:"episode",left:"base",right:"candidate"},
 "model.submitVector":{episode:"episode",id:"candidate"}
};
const formulas={...vectors,...studio.forms,...boundary.forms,...edits.forms,...forecast.forms,
 "model.passages":{}, "model.passage":{case:"oar",adapter:"ranking"}, "model.excerpt":{case:"tins",arm:"original",offset:0},
 "model.inspect":{}, "model.begin":{}, "model.observe":{trial:"trial"},
 "model.propose":{trial:"trial",parent:"base",mode:"target",strength:1,intent:"Protect the refrain",prediction:{advanceWins:6,retainWins:6}},
 "model.revise":{trial:"trial",parent:"base",case:"m4-1-advance",strength:1},
 "model.test":{trial:"trial",id:"candidate"}, "model.compare":{trial:"trial",left:"base",right:"candidate"},
 "model.opportunity":{trial:"trial",goal:"all",depth:2}, "model.divergence":{trial:"trial",id:"candidate",case:"chalk"},
 "model.xray":{trial:"trial",id:"candidate"},"model.evidence":{trial:"trial",id:"candidate"}, "model.read":{trial:"trial",id:"candidate",case:"chalk"},
 "model.branch":{trial:"trial",id:"candidate"}, "model.rollback":{trial:"trial"}
};
const {taskOutcome,reviewFacts}=require("../src/station/taskOutcome.js");
const search=require("./saved_search.cjs");
const {checkReply}=require("./reply_check.cjs");
const {checked:checkedLookup}=require("./lookup_proof.cjs");
const threadTools=new Set(["threads.check","threads.reviews","threads.result"]);
const extraTools={...search.forms,"threads.check":{id:"thread ID"},"threads.reviews":{id:"thread ID"},"threads.result":{id:"thread ID"},"desktop.pair":{first:"artifact",second:"crew"}};
const ACTIONS={...core.ACTIONS,...Object.fromEntries(Object.entries({...extraTools,...formulas,...desk.tools,...files.forms}).map(([name,input])=>[name,JSON.stringify(input)]))};
const rootOnly=new Set(["model.challenge","model.submitVector"]);
const writes=new Set([...rootOnly,"model.vector","model.begin","model.propose","model.revise","model.test","model.branch","model.rollback"]);
// The dedicated recording scope is exclusive. It is an available task grant,
// never part of the interactive desktop's ordinary set of permissions.
const grants=[...core.grants,"readHistory","prepareExperiment","readWeights","editWeights","selectWeights","readVectors","proposeVectors"];
const studyGrant=Object.freeze(["readEditStudy"]);
const selection=new Set(["model.branch","model.rollback"]);
const permitted=(k,p,task=null)=>forecast.selected(p)||k===forecast.key?forecast.allowed(k,p,task):
 edits.selected(p)||typeof k==="string"&&Object.hasOwn(edits.forms,k)?edits.allowed(k,p,task):files.mine(p)||files.has(task)?files.allowed(k,p,task):incidents.mine(p)||incidents.has(task)?incidents.has(task)&&k===incidents.commandFor(task):incidents.isCommand(k)?false:stories.mine(p)||stories.has(task)?stories.has(task)&&k===stories.keep:k===stories.keep?false:drafts.mine(p)||drafts.has(task)?drafts.has(task)&&drafts.commands.has(k):drafts.commands.has(k)?false:workshop.scope(p)||workshop.has(task)?workshop.allowed(k,workshop.phase(p)):Object.hasOwn(workshop.actions,k)?false:clinic.isScope(p)?clinic.permitted(k,p,task):Object.hasOwn(desk.tools,k)?desk.permits(k,p,task):Array.isArray(p)&&(search.handles(k)?p.includes(search.permission(k)):threadTools.has(k)?p.includes("readThreads"):k==="desktop.pair"?p.includes("apps"):Object.hasOwn(vectors,k)?
 p.includes("readVectors")&&(!writes.has(k)||p.includes("proposeVectors"))&&!(task?.parent&&rootOnly.has(k)):
 Object.hasOwn(formulas,k)?p.includes("readWeights")&&(!writes.has(k)||p.includes("editWeights"))&&(!selection.has(k)||p.includes("selectWeights")):files.handles(k)?files.allowed(k,p,task):core.permitted(k,p));
const bad=code=>({ok:false,code,value:null});
const good=value=>({ok:true,code:"OK",value});
const cli=path.join(__dirname,"model_lab.py");
const expected="ff0f988f84ec6511b8fe4b373114d7c39bbdaa1c2388b28fef8d514f53af3065";
function invoke(q){
 if(!exact(q,"command","input")||!Object.hasOwn(formulas,q.command)||!q.input||Array.isArray(q.input)||typeof q.input!=="object")return bad("INVALID_INPUT");
 if(q.command===forecast.key)return forecast.answer(q);
 if(Object.hasOwn(edits.forms,q.command))return edits.answer(q);
 if(Object.hasOwn(boundary.forms,q.command))return boundary.answer(q);
 if(Object.hasOwn(studio.forms,q.command))return studio.answer(q);
 const input=JSON.stringify(q);
 if(Buffer.byteLength(input)>8192)return bad("REQUEST_SIZE");
 try{
   const f=fs.lstatSync(cli);
   if(!f.isFile()||f.nlink!==1||f.isSymbolicLink()||crypto.createHash("sha256").update(fs.readFileSync(cli)).digest("hex")!==expected)return bad("PIN_MISMATCH");
   const env={SystemRoot:process.env.SystemRoot,Path:process.env.Path||process.env.PATH,CUDA_VISIBLE_DEVICES:"-1"};
   const r=spawnSync(require("./runtime47.cjs").python("inspect"),["-I","-B","-S",cli],{input,cwd:__dirname,env,encoding:"utf8",timeout:7000,maxBuffer:131072,windowsHide:true,shell:false});
   if(r.status!==0||r.error)return bad("MODEL_LAB_UNAVAILABLE");
   const response=JSON.parse(r.stdout);
   if(typeof response?.ok!=="boolean"||typeof response.code!=="string")return bad("INVALID_RECEIPT");
   return response;
 }catch{return bad("MODEL_LAB_UNAVAILABLE");}
}
function compact(id,v){
 if(id==="model.passage"){
   const {document,...review}=v;
   return review;
 }
 if(id==="model.observe"){
   const failures=v.rows.filter(x=>!x.fullCorrect).map(x=>[x.id,x.expected,x.first,+x.margin.toFixed(2)]);
   return {trial:v.trial,id:v.id,metrics:v.metrics,failed:[["case","desired","picked","pairMargin"],...failures],
     kind:"Predicted next token. 151645 means end. Pair scores cannot certify behavior."};
 }
 if(id==="model.inspect"&&v.candidates)return {active:v.active,trial:v.trial,budget:v.budget,candidates:v.candidates.map(c=>[c.id,c.mode,c.strength,c.tested])};
 if(id==="model.propose"||id==="model.revise")return {trial:v.trial,id:v.id,mode:v.mode,strength:v.strength,remaining:v.budget,patch:v.candidateSha256};
 if(id==="model.opportunity"){
   // This is a projection from the original. No trial edit is created.
   const {trial,id:base,goal,depth,decision,correctOriginal,bestObservedPreview,upperBound,denominator,pathsChecked,regressing,limit,studySha256}=v;
   const a=v.suggested,blocked=Object.entries(v.fixed).map(([name,x])=>[name,x.uneditableWinner,x.lockedGap]);
   return {trial,id:base,goal,depth,decision,measured:false,correctOriginal,bestObservedPreview,upperBound,denominator,
     pathsChecked,regressing,blocked,blockedColumns:["case","fixedWinner","deficit"],
     suggested:a?{path:a.path,candidateSha256:a.id,full:a.full,advance:a.advance,retain:a.retain,stops:a.stops,lost:a.lost,won:a.won}:null,
     limit,studySha256};
 }
 if(id==="model.divergence"){
   const {trial,id:branch,measured,measuredArm,reference,case:name,kind,sharedTokens,touchesEditedRow,
     baseReceiptSha256,receiptSha256,candidateSha256,inputSha256,limit}=v;
   const side=({firstDifferentId,count,stop,window})=>({firstDifferentId,count,stop,window});
   return {trial,id:branch,measured,measuredArm,reference,case:name,kind,sharedTokens,touchesEditedRow,
     original:side(v.original),edited:side(v.edited),baseReceiptSha256,receiptSha256,candidateSha256,inputSha256,limit};
 }
 if(id==="model.xray")return {blocked:v.blocked,gained:v.gained,lost:v.lost,pairOnly:v.pairOnly,disagreements:v.disagreements,scope:v.scope};
 if(id==="model.evidence")return {id:v.id,measured:v.measured,regime:v.regime||null,receipt:v.receiptSha256,metrics:v.nativeMetrics,prose:v.prose};
 if(id==="model.branch"||id==="model.rollback")return {trial:v.trial,active:v.active,undoDepth:v.undoDepth};
 return v;
}
// Numerical exercises have a different grant, folder, budget and receipt namespace.
function practice(host,q,task){
 const {command:k,input:v}=q;
 const registry=host.vectorScopes??=new Map();
 const scope=task?.root||task?.id;
 if(task){
   if(!scope)return bad("NO_TASK_SCOPE");
   if(k==="model.challenge"){
     if(registry.has(scope))return bad("EXERCISE_EXISTS");
   }else if(!registry.has(scope)||registry.get(scope)!==v.episode)return bad("EXERCISE_NOT_SHARED");
 }else if(k!=="model.challenge"&&writes.has(k)&&[...registry.values()].includes(v.episode)){
   return bad("AGENT_REVIEW_ACTIVE");
 }
 const r=invoke(q);
 if(!r.ok)return r;
 const x=r.value;
 if(k==="model.challenge"&&task)registry.set(scope,x.episode);
 if(writes.has(k)&&!x.reused){
   host.vectorStatus={episode:x.episode,case:x.case,receiptSha256:x.receiptSha256,
       remaining:x.remaining,sealed:x.sealed,agent:task?.agent||null,id:x.id||x.submission?.id||null,
       at:Date.now(),action:k};
 }
 return r;
}
function lab(host,q,task){
 if(Object.hasOwn(studio.forms,q.command)||Object.hasOwn(boundary.forms,q.command)){
   if(task&&(!task.id||task.parent&&!task.root))return bad("NO_TASK_SCOPE");
   return Object.hasOwn(boundary.forms,q.command)?boundary.answer(q):studio.answer(q,!task);
 }
 if(Object.hasOwn(vectors,q.command))return practice(host,q,task);
 const id=q.command,v=q.input;
 const scope=task?(task.root||task.id):null;
 const registry=host.labScopes??=new Map();
 if(task){
   if(!scope)return bad("NO_TASK_SCOPE");
   if(id==="model.begin"&&registry.has(scope))return bad("TRIAL_EXISTS");
   if(Object.hasOwn(v,"trial")&&(!registry.has(scope)||v.trial!==registry.get(scope)))return bad("TRIAL_NOT_SHARED");
 }
 const r=invoke(q);
 if(!r.ok)return r;
 const result=r.value;
 if(id==="model.begin"&&scope)registry.set(scope,result.trial);
 if(writes.has(id)){
    host.labRevision=(host.labRevision||0)+1;
    host.labTrial=result.trial;
    host.labStatus={trial:result.trial,action:id,revision:host.labRevision,at:Date.now(),
      id:result.id||result.active||null,source:task?.agent||"You",metrics:result.metrics||null};
 }
 return task?good(compact(id,result)):r;
}
function validPair(v){
 return exact(v,"first","second")&&v.first!==v.second&&
   [v.first,v.second].every(id=>typeof id==="string"&&Object.hasOwn(APPS,id));
}
function interact(host,q,task){
 if(forecast.selected(task?.permissions)||q?.command===forecast.key)return forecast.interact(host,q,task);
 if(edits.selected(task?.permissions)||typeof q?.command==="string"&&Object.hasOwn(edits.forms,q.command)){
   const permittedStudy=!task||task.id&&edits.allowed(q?.command,task.permissions,task);
   const result=permittedStudy?edits.answer(q):bad("PERMISSION_DENIED");
   const command=typeof q?.command==="string"&&Object.hasOwn(edits.forms,q.command)?q.command:"model.recording.denied";
   host.data.events.push({seq:(host.data.events.at(-1)?.seq||0)+1,command,result:{ok:result.ok,code:result.code}});
   return result;
 }
 if(files.mine(task?.permissions)||files.has(task)||typeof q?.command==="string"&&files.handles(q.command)){
   const allowed=!task||permitted(q?.command,task.permissions,task);
   const r=allowed&&q?files.route(host,q,task):bad("PERMISSION_DENIED");
   const command=typeof q?.command==="string"&&files.handles(q.command)?q.command:"files.denied";
   host.data.events.push({seq:(host.data.events.at(-1)?.seq||0)+1,command,result:{ok:r.ok,code:r.code}});
   return r;
 }
 if(incidents.has(task)||incidents.mine(task?.permissions)||incidents.isCommand(q?.command)){
   const r=incidents.route(host,q,task);
   host.data.events.push({seq:(host.data.events.at(-1)?.seq||0)+1,command:incidents.isCommand(q?.command)?q.command:incidents.commandFor(task),result:{ok:r.ok,code:r.code}});
   return r;
 }
 if(stories.has(task)||stories.mine(task?.permissions)||q?.command===stories.keep){
   const r=stories.route(host,q,task);
   host.data.events.push({seq:(host.data.events.at(-1)?.seq||0)+1,command:q?.command===stories.keep?stories.keep:"story.denied",result:{ok:r.ok,code:r.code}});
   return r;
 }
 if(drafts.has(task)||drafts.mine(task?.permissions)||drafts.commands.has(q?.command)){
   const r=drafts.route(host,q,task);
   host.data.events.push({seq:(host.data.events.at(-1)?.seq||0)+1,command:drafts.commands.has(q?.command)?q.command:"draft.denied",result:{ok:r.ok,code:r.code}});
   return r;
 }
 if(clinic.scoped(host,task))return clinic.route(host,q,task);
 const k=q?.command,v=q?.input,permissions=task?(Array.isArray(task.permissions)?task.permissions:[]):grants;
 let r;
 if(workshop.has(task)||workshop.scope(task?.permissions)||typeof k==="string"&&Object.hasOwn(workshop.actions,k)){
    r=workshop.route(host,q,task);
    const cmd=typeof k==="string"&&Object.hasOwn(workshop.actions,k)?k:"workshop.denied";
    host.data.events.push({seq:(host.data.events.at(-1)?.seq||0)+1,command:cmd,result:{ok:r.ok,code:r.code}});
    return r;
 }
 if(search.handles(k)){
   r=permitted(k,permissions,task)?search.route(host,q,task):bad("PERMISSION_DENIED");
   host.data.events.push({seq:(host.data.events.at(-1)?.seq||0)+1,command:k,result:{ok:r.ok,code:r.code}});
   return r;
 }
 if(threadTools.has(k)){
   if(!permitted(k,permissions,task))r=bad("PERMISSION_DENIED");
   else if(!exact(q,"command","input")||!exact(v,"id")||typeof v.id!=="string"||!v.id||v.id.length>128)r=bad("INVALID_INPUT");
   else{
     const rows=host.archive.filter(t=>t.id===v.id),row=rows[0];
     const facts=rows.length===1&&(k==="threads.check"?checkReply(host,row):
       k==="threads.result"?taskOutcome(checkedLookup(row)):reviewFacts(host.archive,row));
     r=facts?good(facts):bad("THREAD_UNAVAILABLE");
   }
   host.data.events.push({seq:(host.data.events.at(-1)?.seq||0)+1,command:k,result:{ok:r.ok,code:r.code}});
   return r;
 }
 if(k==="desktop.pair"){
   // Stage the request. Only Station may change the actual window layout.
   if(!task||!permitted(k,permissions,task))r=bad("PERMISSION_DENIED");
   else if(!exact(q,"command","input")||!validPair(v))r=bad("INVALID_INPUT");
   else if(host.pair||host.restore)r=bad("LAYOUT_BUSY");
   else r=good({apps:[v.first,v.second]});
   host.data.events.push({seq:(host.data.events.at(-1)?.seq||0)+1,command:k,result:{ok:r.ok,code:r.code}});
   return r;
 }
 if(typeof k==="string"&&Object.hasOwn(desk.tools,k)){
   r=desk.recommend(host,q,task);
   host.data.events.push({seq:(host.data.events.at(-1)?.seq||0)+1,command:k,result:{ok:r.ok,code:r.code}});
   return r;
 }
 if(typeof k==="string"&&(Object.hasOwn(formulas,k)||k.startsWith("desktop.")&&v?.app==="weights")){
  if(!exact(q,"command","input")||!v||typeof v!=="object"||Array.isArray(v))r=bad("INVALID_INPUT");
  else if(!permitted(k,permissions,task))r=bad("PERMISSION_DENIED");
  else if(Object.hasOwn(formulas,k))r=lab(host,q,task);
  else{
    const tile=k==="desktop.tile";
    if(!(tile?exact(v,"app","side")&&["left","right"].includes(v.side):exact(v,"app")))r=bad("INVALID_INPUT");
    else if(k==="desktop.inspect")r=good({name:APPS.weights,state:host.data.views.weights||"closed",summary:host.data.summaries.weights});
    else if(k==="desktop.minimize"&&(!host.data.views.weights||host.data.views.weights==="closed"))r=bad("WINDOW_CLOSED");
    else r=good({app:"weights",state:tile?v.side:k==="desktop.open"?"normal":"minimized"});
  }
  host.data.events.push({seq:(host.data.events.at(-1)?.seq||0)+1,command:k,result:{ok:r.ok,code:r.code}});
  return r;
 }
 r=core.interact(host,task?pages.baseRequest(q):q,task);
 if(task&&r.ok){
   const partial=pages.page(q,r,task);
   if(!partial.ok)Object.assign(host.data.events.at(-1).result,{ok:false,code:partial.code});
   r=partial;
 }
 if(r.ok&&k==="desktop.list"){
   r.value.apps.push({id:"weights",name:APPS.weights,state:host.data.views.weights||"closed"});
   r.value.actions.push(...Object.keys({...extraTools,...formulas,...desk.tools,...files.forms}).filter(k=>permitted(k,permissions,task)));
 }
 return r;
}
module.exports={...core,APPS,ACTIONS,validPair,permitted,grants,studyGrant,interact,invoke,formulas,writes};
