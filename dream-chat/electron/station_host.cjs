"use strict";
const fs=require("node:fs"),path=require("node:path");
const {performance}=require("node:perf_hooks");
const {readJsonFile}=require("./durable_io.cjs");
const lookup=require("./lookup_proof.cjs");
const forecast=require("./edit_forecast.cjs");
const guide=require("./lookup_guide.cjs");
const {DraftRecovery,validDraft,validDrafts}=require("./draft_recovery.cjs");
const workshop=require("./workshop/access.cjs");
const drafts=require("./selection/review.cjs");
const stories=require("./story/keep.cjs");
const incidents=require("./private_grants.cjs");
const labDesk=require("./experiment.cjs");
const {terminal}=require("./agent_pool.cjs");
const fileTools=require("./file_tools.cjs");
const reviewSet=require("./review_set.cjs");
const lookupSet=require("./lookup_set.cjs");
const direct=require("./direct_file.cjs");
const chatContext=require("./chat_context.cjs");
const quotes=require("./review_quotes.cjs");
const {stamp,verifyApproval}=require("./lab_review.cjs");
const {DeskPool,rules}=require("./desk_pool.cjs");
const profileSettings=require("./response_profile.cjs");
const {monitor,settle,restore:restoreSessions}=require("./session_receipt.cjs");
const {newSession,canonical}=require("./desktop_actions.cjs");
const {APPS,PLUGINS,ACTIONS,interact}=require("./lab_workspace.cjs");
const pairing=require("./station_pair.cjs");
const {nextWindowInCycle}=require("../src/workspaceNavigation.js");
const displaySizes=[100,115,130,150,175,200];
const {active,ordered,layout,projection,createLayout}=require("./station_layout.cjs");
const {ROOT,OUT,inventory,runPanel,history,beginRun,openService,MODELS}=require("./lab_client.cjs");
const {CASES,PANEL,SYSTEM,POLICY}=require("./agent_panel.cjs");
const {trainingSnapshot}=require("./cedar_training_monitor.cjs");
const {EXPERIMENTS,DEFAULTS}=require("./physics_sandbox.cjs");
const need=(x,why)=>{if(!x)throw Error(why);};
const safeText=(s,n)=>typeof s==="string"&&s.trim().length>0&&s.length<=n;
const stage=(s)=>({phase:s.stage,agent:s.agent||null,case:s.case||null,index:s.index??null});
const cleanT=t=>({id:t.id,thread:t.thread,chatContext:t.chatContext,parent:t.parent,agent:t.agent,task:t.task,mode:t.mode,output:t.output,phase:t.phase,
  ended:t.ended,sessions:t.sessions,studyProfile:t.studyProfile,fileProof:t.fileProof,...(t.forecast?{forecast:t.forecast}:{}),...(t.lookupProof?{lookupProof:t.lookupProof}:{}),fixture:t.fixture,reading:t.reading,turns:t.turns,log:t.log,effects:t.effects,error:t.error,failure:t.failure,children:t.children,cooperation:t.cooperation});
const keepActive=t=>!terminal(t);
const EXAMPLES={T8:"draft=G9 approved=H4",B6:"capacity=49 occupied=18",A4:"code=L6"};

const {loadReport,observed}=require("../study/review.cjs");
function panelHistory(){
   const entries=history();
   // A long sequence of interactive sessions must not evict the pinned comparison.
   if(!entries.some(x=>x.id===observed.id)&&fs.existsSync(path.join(OUT,observed.id))){
     try{const run=loadReport(observed.id);entries.push({id:run.id,state:"recorded",started:run.started});}
     catch{entries.push({id:observed.id,state:"invalid",started:null});}
   }
   return entries;
}
class Station{
 constructor({profile,operatorReady=false,notify=()=>{},notifyDraft=null,confirm=async()=>false,provider=null,training=()=>trainingSnapshot(ROOT)}){
   this.profile=profile;this.operatorReady=operatorReady===true;this.notify=notify;this.notifyDraft=notifyDraft;this.confirm=confirm;this.training=training;
   this.file=path.join(profile,"workspace.json");
   if(fs.existsSync(this.file)){
     const st=fs.lstatSync(this.file);
     need(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size<=20*1024*1024,"Unsafe workspace file");
   }
   const loaded=readJsonFile(this.file,null,{quarantine:false,onIntegrity:()=>{this.notice="Workspace unreadable. The damaged copy was preserved.";}});
   const restored=loaded||{};
   if(loaded==null&&fs.existsSync(this.file))throw Error("Cannot read the existing workspace. No changes saved.");
   need(typeof restored==="object"&&!Array.isArray(restored)&&
     ["notes","disabled","experiments","actions","events","archive","pinned","drafts","reviewed","documents"].every(k=>restored[k]===undefined||Array.isArray(restored[k]))&&
     (!restored.documents||restored.documents.every(d=>d&&typeof d.name==="string"&&Array.isArray(d.versions)&&d.versions.length&&d.versions.every(v=>typeof v?.text==="string"))),
     "Unexpected workspace format. Original file left intact.");
   this.documents=restored.documents||[];
   this.writingReceipts=restored.writingReceipts??[];
   need(Array.isArray(this.writingReceipts)&&this.writingReceipts.length<=128&&this.writingReceipts.every(incidents.verifyHandoff),"Invalid private decision receipt");
   const prefs=restored.settings;
   this.settings={wallpaper:["dusk","dawn","pine"].includes(prefs?.wallpaper)?prefs.wallpaper:"dusk",
     reduced:prefs?.reduced===true,contrast:prefs?.contrast===true,
     scale:displaySizes.includes(prefs?.scale)?prefs.scale:100};
   this.canvas={width:1330,height:680};
   this.windows=createLayout(this.canvas,restored.windows);
   this.restore=null;this.pair=null;
   this.data=newSession({notes:restored.notes||[],disabled:restored.disabled||[],records:restored.records||EXAMPLES});
   this.data.experiments=restored.experiments||[];this.data.events=restored.actions||[];
   this.archive=(restored.archive||[]).slice(-40).map(t=>({...forecast.checked(lookup.checked(t)),sessions:restoreSessions(t.sessions)}));this.chat={agent:"liquid3",thread:null};
   this.events=restored.events||[];this.pinned=restored.pinned||[];
   need(validDrafts(restored.drafts??[]),"Unexpected draft format. Original file left intact.");
   this.recovery=new DraftRecovery(this.file,restored);
   this.drafts=this.recovery.recovered??restored.drafts??[];this.reviewed=restored.reviewed||[];
   this.recoveredDrafts=this.recovery.recovered?.filter(d=>d.id==="artifact"?d.value.dirty:d.value.title||d.value.body).map(d=>d.id)||[];
   this.saveFault=null;this.fullPending=false;
   labDesk.init(this,restored.research);labDesk.invalidate(this);
   this.catalog=inventory();this.reports=panelHistory();
   this.selected=null;this.report=null;
   for(const r of this.reports.filter(r=>r.state==="recorded").slice(0,8)){
     try{this.report=loadReport(r.id);break;}catch{r.state="invalid";}
   }
   this.enabled=true;this.running=null;this.mode="idle";this.backend=null;
   this.saved=new Set();this.provider=provider;this.version=0;this.refreshSummary();
   this.pool=new DeskPool({current:t=>this.enabled&&(direct.has(t)?direct.current(this,t):fileTools.current(this,t)),infer:(...args)=>this.infer(...args),
     record:(...args)=>this.record(...args),contextStamp:(a,t)=>stamp(this,a,t),
     execute:async(a,t)=>{
       if(a.command==="training.status"){
         await this.command("training");
         if(terminal(t))throw Error("Task ended");
       }
       verifyApproval(this,t,a);
       return this.action(a,t);
     },onChange:()=>this.touch()});
 }
 refreshSummary(){
   this.data.views=projection(this.windows);
   const records=this.reports.length;
   this.data.summaries={...this.data.summaries,center:{windows:ordered(this.windows).length,focus:active(this.windows),pair:pairing.summary(this.pair)},
     settings:{theme:this.settings.wallpaper,blockedPlugins:this.data.disabled},threads:{archived:this.archive.length},
     chat:{mode:"local",network:false},artifact:{files:this.documents.length},
     memory:{pinned:this.pinned.length},sips:{records:Object.keys(this.data.records).length},
     dream:{selected:this.reviewed.length,trainingAvailable:false},lab:{runs:records,latest:this.report?.results.map(a=>({agent:a.agent,passed:a.passed,total:CASES.length}))||[],study:this.study||null},
     activity:{events:this.events.length},receipts:{runs:records},grove:{experiments:this.data.experiments.length},
     notebook:{notes:this.data.notes.length},map:{apps:Object.keys(APPS).length},plugins:{available:Object.keys(PLUGINS).length-this.data.disabled.length},
     weights:{ready:!!this.labTrial,mode:"scratch",engine:"Maple · FP16 head"},
     crew:{inference:"serial",model:this.running?.agent||null}};
 }
 save(){
   need(this.file===this.recovery.file,"Invalid local profile file");
   labDesk.invalidate(this);
   this.recovery.commit({research:this.research,writingReceipts:this.writingReceipts,documents:this.documents,windows:this.windows,settings:this.settings,notes:this.data.notes,disabled:this.data.disabled,
     records:this.data.records,experiments:this.data.experiments.slice(-30),events:this.events.slice(-150),
     archive:this.archive.slice(-40),actions:this.data.events.slice(-50),drafts:this.drafts,pinned:this.pinned,reviewed:this.reviewed});
   this.saveFault=null;
 }

 record(source,action,detail,result="OK"){
   this.events.push({at:Date.now(),source,action,detail:String(detail||"").slice(0,360),result});
   this.events=this.events.slice(-150);
 }
 captureResults(){
     for(const t of this.pool.snapshot()){
       if(terminal(t)&&!this.saved.has(t.id)){
         // snapshot() clones rows. Release the actual job that owns the approved collection.
         lookupSet.release(this.pool.jobs.get(t.id));
       if(t.reading)t.reading.quotes=quotes.summary(this,t);
         this.saved.add(t.id);this.archive.push(cleanT(t));this.archive=this.archive.slice(-40);
         this.record(t.agent,"task."+t.phase,t.task,t.phase);
       }
     }
     this.pool.retire();
     // Trial grants are transient and scoped to one live task tree.
     for(const root of this.labScopes?.keys()||[]){
       const task=this.pool.jobs.get(root);
       if(!task||terminal(task))this.labScopes.delete(root);
     }
     for(const root of this.vectorScopes?.keys()||[]){
       const task=this.pool.jobs.get(root);
       if(!task||terminal(task))this.vectorScopes.delete(root);
     }
     for(const id of this.saved)if(!this.pool.jobs.has(id))this.saved.delete(id);
 }
 touch(kind){
   if(!this.enabled)return;
   const base=this.version++;
   if(kind!=="draft")this.fullPending=true;
   const now=performance.now();
   const idle=this.lastChange===undefined||now-this.lastChange>=65;
   this.lastChange=now;
   if(this.flush)return;
   // A single edit after a quiet interval should not wait another whole
   // timer period. Continuous input still shares the 30 ms batch window.
   const publish=()=>{
     this.flush=null;
     if(!this.enabled)return;
     const small=!this.fullPending&&!this.saveFault;
     this.fullPending=false;
     let savedDrafts=false;
     try{
       savedDrafts=small&&this.recovery.writeDrafts(this.drafts);
       if(!savedDrafts){
         this.captureResults();
         this.refreshSummary();
         this.save();
       }
     }catch{this.saveFault="Changes have not been saved. Keep this window open and check your local storage.";}
     if(!this.enabled)return;
     if(savedDrafts&&this.notifyDraft){
       this.notifyDraft({kind:"drafts",base,version:this.version,drafts:this.drafts});
     }else this.notify(this.snapshot());
   };
   this.immediate=kind==="draft"&&idle&&!!this.recovery.anchor&&!this.saveFault;
   this.flush=this.immediate?setImmediate(publish):setTimeout(publish,30);
 }
 snapshot(){
   return {operatorReady:this.operatorReady,vectorLab:this.vectorStatus||null,modelLab:this.labStatus||null,suggestedFile:this.suggestedFile||null,capacity:this.capacity||null,suggestion:this.suggestion||null,fixture:!!this.provider,apps:APPS,plugins:PLUGINS,actions:ACTIONS,chat:this.chat,agentPool:this.pool.snapshot(),archive:this.archive,events:this.events,
     settings:this.settings,windows:this.windows,pair:pairing.summary(this.pair),focus:active(this.windows),settingsNotice:this.notice||null,saveFault:this.saveFault,recoveredDrafts:this.recoveredDrafts,
     pinned:this.pinned,reviewed:this.reviewed,experiments:this.data.experiments.slice(-20),records:this.data.records,
     disabled:this.data.disabled,notes:this.data.notes,catalog:this.catalog,reports:this.reports,mode:this.mode,
     progress:this.running,version:this.version,canRestore:!!this.restore,training:this.trainSnap||null,
     selection:this.selected,latest:this.report?.id||null,documents:this.documents.map(d=>d.story?{...d,story:stories.provenance(d),originChecked:true}:d),drafts:this.drafts,tools:EXPERIMENTS,defaults:DEFAULTS};
 }
 place(id,op,arg){
   this.windows=layout(this.windows,this.canvas,id,op,arg);
   this.pair=pairing.afterPlacement(this.pair,id,op);
   this.restore=null;this.data.views=projection(this.windows);
 }
 arrangePair(input){
   const result=pairing.operate(this,input);
   this.windows=result.windows;this.pair=result.pair;this.restore=null;
   this.data.views=projection(this.windows);
 }
 action(request,task){
   this.refreshSummary();
   const isWindow=["desktop.open","desktop.tile","desktop.minimize"].includes(request.command);
   const s=this.data;
   const previous={docs:this.documents.length,tail:this.documents.map(d=>d.versions.length),pinned:this.pinned.length,
     reviewed:this.reviewed.length,notes:s.notes.length,experiments:s.experiments.length};
   const result=interact(lookupSet.view(this,task),request,task);
   if(result.ok&&["files.write","files.replace",stories.keep,"notebook.add","physics.run","memory.pin","review.submit"].includes(request.command)){
     try{this.save();}
     catch{
       this.documents.length=previous.docs;this.documents.forEach((doc,i)=>doc.versions.length=previous.tail[i]);
       this.pinned.length=previous.pinned;this.reviewed.length=previous.reviewed;
       s.notes.length=previous.notes;s.experiments.length=previous.experiments;
       Object.assign(result,{ok:false,code:"WORKSPACE_SAVE_FAILED",value:null});
     }
   }
   if(result.ok&&request.command==="files.replace")fileTools.advanced(this,task);
   if(result.ok&&request.command==="desktop.pair"){
     try{
       verifyApproval(this,task,request);
       this.arrangePair({action:"start",apps:result.value.apps});
       result.value=pairing.summary(this.pair);
     }catch{Object.assign(result,{ok:false,code:"APPROVAL_REQUIRED",value:null});}
   }
   if(result.ok&&isWindow){
     try{
       const {app,state}=result.value;
       this.place(app,state==="minimized"?"minimize":state==="normal"?"open":state);
       result.value.state=s.views[app];
     }catch{
       s.views=projection(this.windows);Object.assign(result,{ok:false,code:"TILE_TOO_NARROW",value:null});
     }
   }
   const event=s.events.at(-1);
   event.result={ok:result.ok,code:result.code};
   const privateRead=(fileTools.handles(request.command)&&request.command!=="files.replace")||String(request.command).startsWith("model.")||["notebook.read","notebook.list","library.read","files.read","threads.read","threads.result","threads.reviews","threads.check","threads.search","threads.passage","notebook.search"].includes(request.command);
   this.record(task?.agent||"You",event.command,result.ok?
     (privateRead?"Read completed":request.command==="notebook.add"?result.value.title:canonical(result.value)):result.code,result.code);
   if(s.events.length>100)s.events=s.events.slice(-100);
   this.touch();return result;
 }
 async infer(agent,msgs,limit,id){
   const task=this.pool.jobs.get(id);
   const episode=task?.permissions.includes("readVectors")&&this.vectorScopes?.get(task.root);
   if(episode){
     const note="\nAuthorized synthetic exercise "+episode+". model.inspectVector {\"episode\":\""+episode+"\"} returns the checks and proposals.";
     msgs=[{...msgs[0],content:msgs[0].content+note},...msgs.slice(1)];
   }
   const shared=task?.permissions.includes("readWeights")&&this.labScopes?.get(task.root);
   if(shared&&!task.permissions.includes("editWeights")){
     const note="\nAuthorized Model Lab trial "+shared+". Read it with model.inspect {\"trial\":\""+shared+"\"}.";
     msgs=[{...msgs[0],content:msgs[0].content+note},...msgs.slice(1)];
   }
   incidents.validateDispatch(this,task);
   direct.check(this,task,agent,msgs,limit);
   if(this.provider){
     if(task)task.fixture=true;
     const reply=await this.provider(agent,msgs,limit,id);
     if(task?.lookupProof)lookup.answered(task,msgs);
     return reply;
   }
   if(this.draining)need((await this.draining).ok,"Previous service release was not verified");
   const job=this.pool.jobs.get(id);
   need(job&&!terminal(job)&&!this.pool.blocked(job)&&this.enabled,"Agent unavailable");
   const profile=profileSettings.target(agent,this.pool.jobs.get(job.root).studyProfile);
   if(this.backend&&this.backend.profile!==profile){
     const previous=this.backend;
     const closed=await previous.stop();
     need(closed.ok&&!this.backend,"Could not verify release of previous local model");
     need(this.enabled&&!terminal(job)&&!this.pool.blocked(job),"Task ended while switching model");
   }
   incidents.validateDispatch(this,job);
   direct.check(this,job,agent,msgs,limit);
   if(!this.backend){
     const run=beginRun("workspace");
     const progress=m=>{this.running=stage(m);this.touch();};
     const service=profile===profileSettings.normal?openService(run,progress):profileSettings.openProfile(run,profile,progress);
     const backend=monitor(service,run,profile);
     this.backend=backend;this.mode="agents";
     backend.done.then(r=>{
       if(this.backend===backend){this.backend=null;this.pool.resident=null;this.mode="idle";this.running=null;}
       settle(this,backend,r);
       this.record("Host","compute.released",r.ok?"Exclusive session closed":r.blocked,r.ok?"OK":"blocked");
       this.touch();
     });
   }
   const backend=this.backend;
   for(const t of new Set([job,this.pool.jobs.get(job.root)])){
     t.sessions??=[];
     if(!t.sessions.some(s=>s.id===backend.id))t.sessions.push({id:backend.id,status:"pending"});
   }
   try{
     const reply=await backend.ask(job,agent,msgs,limit);
     if(job.lookupProof)lookup.answered(job,msgs);
     return reply;
   }
   finally{
     this.running=null;
     setTimeout(()=>{
       if(this.backend===backend&&!this.pool.needsCompute()){
         this.draining=backend.stop().finally(()=>{this.draining=null;});
       }
     },250);
   }
 }
 async runTest(){
   need(!this.provider,"Panels are unavailable in fixture sessions");
   need(!this.pool.busy()&&!this.backend&&this.mode==="idle","A local job is in progress");
   this.mode="confirming";this.touch();
   const approved=await this.confirm("Run all three local models?","Maple, Liquid 3 and Qwen run one at a time for up to ten minutes total. Test Lab uses eight fixed tasks, local GPU time and fresh result files. The workstation guard must be clear.");
   if(!this.enabled||!approved){this.mode="idle";this.touch();return false;}
   this.mode="panel";this.control=new AbortController();this.touch();
   const signal=this.control.signal;
   this.panelJob=runPanel(data=>{this.running=stage(data);this.touch();},signal)
     .then(r=>{this.selected=null;this.report=loadReport(r.id);this.record("Host","lab.completed",r.id);})
     .catch(e=>{this.notice=signal.aborted?"Panel cancelled. Partial receipts kept.":e.message;this.record("Host","lab.interrupted",this.notice,"blocked");})
     .finally(()=>{this.reports=panelHistory();this.mode="idle";this.running=null;this.control=null;this.touch();});
   return true;
 }

 archiveRead(){
   try{return {available:true,...require("./cedar_archive.cjs").inspectArchive()};}
   catch{return {available:false};}
 }
 async command(op,x={}){
   if(op==="experiment")return labDesk.desktop(this,x);
   if(op==="writing-incident")return incidents.desktop(this,x);
   if(op==="draft-review")return ["story-save","story-open"].includes(x?.op)?stories.desktop(this,x):drafts.desktop(this,x);
   if(op==="workshop")return workshop.desktop(x);
   if(op==="clinic-request")return require("./clinic_request.cjs").prepare(x);
   // A valid 12,000-unit text can be much longer on the wire. Only these
   // two paths accept it, and both validate exact fields and text bounds.
   const carryingText=op==="draft"||op==="tool"&&x?.command==="files.write";
   need(typeof op==="string"&&x&&typeof x==="object"&&JSON.stringify(x).length<(carryingText?76000:15000),"Bad workspace request");
   if(op==="lookup-set")return lookupSet.start(this,x);
   if(op==="stop-lookups")return lookupSet.stop(this,x);
   if(op==="review-set")return reviewSet.start(this,x);
   if(op==="review-source")return quotes.inspect(this,x);
   if(op==="lookup-source")return lookup.inspect(this,x);
   if(op==="stop-reviews")return reviewSet.stop(this,x);
   if(op==="archive")return this.archiveRead();
   if(op==="edit-recording")return require("./edit_evidence.cjs").desktop(x);
   if(op==="clinic-plan")return require("./clinic_access.cjs").makePlan(x);
   if(op==="clinic-review"){
     need(!Array.isArray(x)&&!Object.keys(x).length,"No review arguments accepted");
     return require("./clinic_review.cjs").review();
   }
   if(op==="capacity"){
     need(!Object.keys(x).length,"No arguments accepted");
     if(!this.headroomJob){
       const {sample,explain,source}=require("./headroom.cjs");
       const read=this.provider?Promise.resolve({...explain({sample:new Date().toISOString(),controller:source,owner:false,
         contender:false,ready:true,game:false,hold:false,pause:false,disk:22.9,runway:3040,admission:false,
         total:24564,used:1300,utilization:9}),fixture:true}):sample();
       this.headroomJob=read.then(v=>{this.capacity=v;this.touch();return v;}).finally(()=>{this.headroomJob=null;});
     }
     return this.headroomJob;
   }
   if(op==="study-v2"){
     need(!Object.keys(x).length,"No paths accepted");
     if(!this.reviewJob){
       this.study=null;this.studyChoices=null;this.studySheets=null;
       this.reviewJob=require("../study/v2_review.cjs").background().then(value=>{
         this.studyChoices=value.runs.map(require("../study/v2_review.cjs").summary);
         this.studySheets=require("./study_file.cjs").project(value.runs);
         return value;
       }).finally(()=>{this.reviewJob=null;});
     }
     return this.reviewJob;
   }
   if(op==="study-file"){
     need(!this.reviewJob&&this.studySheets&&Object.keys(x).length===1&&typeof x.kind==="string","Recheck results first");
     const file=require("./study_file.cjs").save(this,x.kind);
     this.suggestedFile=file.name;this.place("artifact","open");this.touch();return file;
   }
   if(op==="hide-file-handoff"){this.suggestedFile=null;this.touch();return true;}
   if(op==="snapshot")return this.snapshot();
   if(op==="command-guide")return require("./command_guide.cjs").guide();
   if(op==="report"){
     const report=x.id?loadReport(x.id):this.report;
     return {report,cases:CASES,panel:PANEL,system:SYSTEM,policy:POLICY};
   }
   if(op==="select-report"){
     need(this.reports.some(r=>r.state==="recorded"&&r.id===x.id),"Unknown comparison");
     this.selected=x.id;this.place("lab","open");
   }else if(op==="resize"){
     need(Number.isSafeInteger(x.width)&&Number.isSafeInteger(x.height)&&x.width>=240&&x.height>=146&&x.width<=20000&&x.height<=20000,"Invalid desktop dimensions");
     this.canvas={width:x.width,height:x.height};
     this.windows=createLayout(this.canvas,this.windows);
   }else if(op==="pair"){
     this.arrangePair(x);
   }else if(op==="window"){
     this.place(x.app,x.action,x.bounds);
   }else if(op==="cycle"){
     // Window commands may arrive faster than the 30 ms snapshot interval.
     // Always advance from authoritative state, even in rapid succession.
     need(typeof x.backward==="boolean","Invalid window direction");
     const next=nextWindowInCycle(this.windows,active(this.windows),x.backward);
     if(next)this.place(next,"focus");
   }else if(op==="scale"){
     need([-1,0,1].includes(x.step),"Invalid size change");
     const i=displaySizes.indexOf(this.settings.scale);
     this.settings.scale=x.step===0?100:displaySizes[Math.min(displaySizes.length-1,Math.max(0,i+x.step))];
   }else if(op==="desktop"){
     if(!this.restore){
       this.restore=ordered(this.windows);
       for(const id of this.restore)this.windows=layout(this.windows,this.canvas,id,"minimize");
     }else{
       for(const id of this.restore.reverse())this.windows=layout(this.windows,this.canvas,id,"open");
       this.restore=null;
     }
   }else if(op==="tool"){
     const result=this.action(x);
     need(result.ok,result.code);
     return result.value;
   }else if(op==="enable"){
     need(Object.hasOwn(PLUGINS,x.plugin)&&typeof x.enabled==="boolean","Unknown plugin");
     this.data.disabled=[...new Set([...this.data.disabled,x.plugin])].filter(k=>!(k===x.plugin&&x.enabled));
     this.record("You",x.enabled?"plugin.enabled":"plugin.disabled",x.plugin);
   }else if(op==="suggest"){
     if(x.source==="incident"||x.source==="milestones"||x.source==="experiment")this.suggestion=incidents.suggestion(this,x);
     else if(x.source==="draft-review")this.suggestion=drafts.suggestion(x);
     else if(x.source==="story")this.suggestion=stories.suggestion(this,x);
     else if(x.source==="letter-workshop")this.suggestion=workshop.suggestion(x);
     else if(x.source==="lab"){
       this.suggestion={source:"Test Lab",task:"Use lab.summary to check the last recorded open comparison for Maple, Liquid 3 and Qwen. Inspect a failed task with lab.result. Report only supported facts and explain the limitations.",permissions:[]};
     }else if(x.source==="studio"){
       const names=["original","first","thursday","opened"];
       need(Object.keys(x).length===3&&names.includes(x.arm)&&names.includes(x.reference)&&x.arm!==x.reference,"Choose two archived envelope drafts");
       const arm=x.arm,ref=x.reference;
       this.suggestion={source:"Envelope analysis",permissions:["readWeights"],
         task:"Review the recorded envelope case. Use model.studioCompare with left "+ref+" and right "+arm+". Check model.studioEvidence and model.patterns for both arms, plus model.studioDraft if needed. Separate intended and observed effects, length, repetition, controls and remaining uncertainty. No editing, trial or deployment."};
     }else if(x.source==="passage"){
       need(["oar","tins"].includes(x.case)&&["start","protected","ranking"].includes(x.adapter),"Choose a recorded passage and adapter");
       const inputs=JSON.stringify({case:x.case,adapter:x.adapter});
       this.suggestion={source:"Writing review",permissions:["readWeights"],
         task:"Use model.passage "+inputs+" and model.excerpt to check the first difference and the ending of both archived passages. Quote a concrete failure against the prompt. Distinguish repeated sentences, a natural stop and story progress. Recommend what to keep or reject and state a retest. No trial or edit."};
     }else if(x.source==="vectors"){
       need(typeof x.case==="string"&&/^x(0[1-9]|1[0-2])$/.test(x.case),"Choose a development exercise");
       this.suggestion={source:"Vector practice",permissions:["readVectors","proposeVectors"],
        task:"Open model.challenge with case "+x.case+". Propose one absolute integer vector with model.vector. Check each signed margin and revise if needed. Aim for the smallest squared norm that passes every check. Seal exactly one candidate with model.submitVector, or submit null if impossible. State any unresolved failure. This is synthetic practice only."};
     }else if(x.source==="study-v2"){
       const report=this.studyChoices?.find(r=>r.receipt===x.id);
       need(report&&!this.reviewJob,"Replay the study first");
       this.study=report;
       this.suggestion={source:"Test Lab",task:"Use lab.summary to inspect study receipt "+report.receipt+". Compare its observed conditions and unwanted edits. Explain what the numbers cannot establish. No app changes.",permissions:[]};
     }else if(x.source==="edit-window"){
       this.suggestion=forecast.suggestion(x);
     }else if(x.source==="edit-study"){
       this.suggestion=require("./edit_evidence.cjs").suggestion(x);
     }else if(x.source==="commands"){
       this.suggestion=require("./command_guide.cjs").suggest(this,x);
     }else if(x.source==="files"){
       this.suggestion=fileTools.suggestion(this,x);
     }else throw Error("Unknown suggestion");
     this.place("crew","open");
   }else if(op==="dismiss-suggestion")this.suggestion=null;
   else if(op==="chat"){
     need(Object.hasOwn(MODELS,x.agent),"Unknown model");
     const item=x.thread&&this.archive.find(t=>t.mode==="chat"&&t.agent===x.agent&&t.thread===x.thread);
     need(!x.thread||item,"No matching local conversation");
     this.chat={agent:x.agent,thread:item?.thread||null};
     this.place("chat","open");
   }else if(op==="start"){
     need(!this.approving&&!this.control&&this.mode!=="confirming","Another request needs your attention");
     need(this.catalog.find(m=>m.id===x.agent)?.staged&&safeText(x.task,1200)&&["agent","chat"].includes(x.mode),"Select a staged model and provide a task");
     need(Array.isArray(x.permissions)&&x.permissions.every(v=>typeof v==="string"),"Invalid permissions");
     need(!require("./clinic.cjs").isScope(x.permissions),"Clinic tasks require an isolated host");
     if(x.permissions.includes("prepareExperiment"))need(x.mode==="agent"&&!x.continueId&&
       (x.permissions.includes("readFiles")||x.permissions.includes("readNotes")),"Choose Read files or Read notes for an experiment proposal.");
     if(forecast.selected(x.permissions)||x.permissions.includes("readEditStudy"))need(x.permissions.length===1&&x.mode==="agent"&&!x.continueId,"Start a separate recording review.");
     const fileBinding=fileTools.bind(this,x);
     if(x.permissions.includes("readHistory"))need(x.permissions.includes("readFiles"),"Enable file reading before reading earlier versions.");
     const privateReview=incidents.mine(x.permissions)?incidents.ask(this,x):null;
     const storyRequest=stories.mine(x.permissions)?stories.ask(this,x):null;
     const choiceAccess=drafts.mine(x.permissions)?drafts.labels[drafts.key(x.permissions)]:null;
     if(choiceAccess)need(x.mode==="agent"&&!x.reviewTrial&&!x.reviewExercise&&!x.continueId&&!x.studyProfile,"Start a fresh draft review");
     const workshopAccess=workshop.scope(x.permissions)?workshop.describe(x.permissions):null;
     if(workshopAccess)need(x.mode==="agent"&&!x.reviewTrial&&!x.reviewExercise&&!x.continueId,"Start a fresh workshop review");
     const reviewExercise=x.reviewExercise,receipt=this.vectorStatus?.receiptSha256;
     const validExercise=()=>x.mode==="agent"&&x.permissions.includes("readVectors")&&!x.permissions.includes("proposeVectors")&&
       typeof reviewExercise==="string"&&/^[a-f0-9]{24}$/.test(reviewExercise)&&reviewExercise===this.vectorStatus?.episode&&
       receipt===this.vectorStatus?.receiptSha256;
     if(reviewExercise!==undefined)need(validExercise(),"Select the latest exercise with read-only vector access");
     if(x.permissions.includes("proposeVectors"))need(x.mode==="agent"&&x.permissions.includes("readVectors"),"Enable vector inspection before proposals");
     const reviewTrial=x.reviewTrial,revision=this.labRevision;
     const validReview=()=>x.mode==="agent"&&x.permissions.includes("readWeights")&&
       !x.permissions.includes("editWeights")&&!x.permissions.includes("selectWeights")&&
       typeof reviewTrial==="string"&&/^[0-9a-f]{24}$/.test(reviewTrial)&&
       reviewTrial===this.labTrial&&revision===this.labRevision;
     if(reviewTrial!==undefined)need(validReview(),"Select the current Model Lab trial with read-only access");
     const cooperation=rules(x.cooperation,x.permissions);
     const studyProfile=profileSettings.config(x.mode,x.studyProfile);
     const pauseReads=require("./read_watch.cjs").enabled(x);
     const lookupGuide=guide.enabled(x);
     const children=x.permissions.includes("delegate")?"\nChild models · "+(cooperation.sameModel?"same as parent":"any staged model")+
       ". Child access · "+(cooperation.readOnly?"read only":"same or narrower grants")+
       ". Share original task text · "+(cooperation.shareRequest?"yes":"no")+".":"";
     this.approving=true;
     try{
       const context=chatContext.plan(this,x);
       const scopes=x.mode==="agent"?x.permissions.join(", ")||"summary only":"conversation only";
       const ok=await this.confirm("Start "+MODELS[x.agent].name+" locally?",
         "Uses guarded local GPU time. The host may load one model at a time. Access for this task and its children · "+scopes+
         ". Workspace changes require separate review. No shell, training or external services are available."+children+
         (fileBinding?"\nSelected file · "+fileTools.describe(fileBinding):"")+
         (forecast.selected(x.permissions)?"\nBuilt-in forecasts only. One Maple trace and one fictional example. No pasted data, trials, files, edits or delegation.":"")+
         (x.permissions.includes("readEditStudy")?"\nRecorded Maple studies only. No private files, changes, trials or delegation.":"")+
         (x.permissions.includes("readThreads")?"\nRead threads includes full archived requests and visible replies from up to 40 recent tasks and chats.":"")+
         (x.permissions.includes("readHistory")?"\nRead history includes older versions of every saved workspace file.":"")+
         (incidents.confirmation(privateReview)??(privateReview?"\nOne private writing review · "+privateReview.record.incidentSha256.slice(0,12)+" · "+privateReview.record.evidence.words+" words. This local model receives only the request, exact draft and recurrence observations. No edits, other files, delegation or execution.\nWriting request · "+privateReview.request.slice(0,240)+"\nDraft opening · "+privateReview.text.slice(0,240):""))+
         (storyRequest?"\nOne story task. May request a new copy of "+storyRequest.name+" only. No other file or model changes. You must approve the copy separately.":"")+
         (choiceAccess?"\n"+choiceAccess+". Three archived drafts, decision only. One format correction allowed. No replay or change.":"")+
         (workshopAccess?"\n"+workshopAccess+" Only that phase is available to this task and its children.":"")+
         (x.permissions.includes("prepareExperiment")?"\nThe root agent can propose a method and forecast for one readable draft or pinned note. The plan is held for you in Experiments. No private review, training or deployment starts from a proposal.":"")+
         (reviewExercise?"\nShare synthetic exercise "+reviewExercise+" with this task and its authorized children for read-only review.":"")+
         (x.permissions.includes("proposeVectors")?"\nOne synthetic exercise. Up to four proposals shared by this task and its children. Only the parent can seal it. This grant allows no weight edits.":"")+
         (reviewTrial?"\nShare Model Lab trial "+reviewTrial+" read-only with this task and authorized children. They can read edits, observations and sample prose.":"")+
         (x.permissions.includes("editWeights")?"\nModel Lab permits up to 12 saved FP16 trial edits on disposable copies. Original models are unaffected.":"")+
         (x.permissions.includes("selectWeights")?"\nSelecting or rolling back a branch requires another approval.":"")+
         (lookupGuide?"\n"+guide.describe(x.permissions[0]):"")+
         (pauseReads?"\nPause this task or each eligible child once if the same read or pair of reads returns identical results three times.":"")+
         (studyProfile?"\n"+profileSettings.text:"")+chatContext.explain(context)+"\n\n"+(cooperation.shareRequest||context||lookupGuide?x.task:x.task.slice(0,200)));
       if(!ok||!this.enabled||(privateReview&&ok!==true))return null;
       chatContext.verify(this,x,context);
       const history=context?.history||[];
       if(reviewExercise!==undefined)need(validExercise(),"Exercise changed during approval. Check the latest revision.");
       if(reviewTrial!==undefined)need(validReview(),"Model Lab changed during approval. Review the current trial first.");
       if(fileBinding){
         const current=fileTools.bind(this,x);
         need(current&&canonical(current)===canonical(fileBinding),"The selected file or its rule changed during confirmation.");
       }
       if(privateReview)incidents.ask(this,x,privateReview);
       if(storyRequest)stories.ask(this,x,storyRequest.current);
       if(choiceAccess)stories.close(this);
       const id=this.pool.start({agent:x.agent,task:x.task,permissions:x.permissions,mode:x.mode,history,cooperation,studyProfile,pauseReads,lookupGuide,fileBinding,incident:privateReview});
       if(reviewTrial)(this.labScopes??=new Map()).set(id,reviewTrial);
       if(reviewExercise)(this.vectorScopes??=new Map()).set(id,reviewExercise);
       if(x.mode==="chat"){
         const thread=context.thread||id;
         this.pool.jobs.get(id).chatContext=context.choice;
         this.pool.jobs.get(id).thread=thread;this.chat={agent:x.agent,thread};
       }
       this.record("You","task.started",MODELS[x.agent].name);this.touch();return id;
     }finally{this.approving=false;}
   }else if(op==="decide"){
     const repeat=Object.hasOwn(x,"repeat");
     need(typeof x.ticket==="string"&&typeof x.allow==="boolean"&&Object.keys(x).length===(repeat?3:2)&&(!repeat||x.repeat===true),"Unknown proposal");
     this.pool.decide(x.ticket,x.allow,repeat);
   }else if(op==="control"){
     this.pool.control(x.id,x.action);
     if(x.action==="cancel"&&!this.pool.snapshot().some(keepActive)&&this.backend)void this.backend.stop();
   }else if(op==="panel"){
     need(!this.approving,"Finish the open permission request first");return this.runTest();
   }else if(op==="stop-panel"){
     this.control?.abort();
   }else if(op==="setting"){
     if(x.name==="wallpaper")need(["dusk","dawn","pine"].includes(x.value),"Unknown wallpaper");
     else if(x.name==="scale")need(displaySizes.includes(x.value),"Unknown size");
     else need(["contrast","reduced"].includes(x.name)&&typeof x.value==="boolean","Unknown preference");
     this.settings[x.name]=x.value;
   }else if(op==="draft"){
     need(validDraft(x),"Invalid draft");
     const prior=this.drafts.find(d=>d.id===x.id)?.value;
     if(prior&&Object.keys(x.value).every(k=>prior[k]===x.value[k]))return true;
     this.drafts=this.drafts.filter(d=>d.id!==x.id);
     this.drafts.push(structuredClone(x));
     this.touch("draft");return true;
   }else if(op==="record"){
     need(typeof x.name==="string"&&/^[A-Za-z0-9._-]{1,32}$/.test(x.name)&&!Object.hasOwn(this.data.records,x.name)&&
       !["__proto__","prototype","constructor"].includes(x.name)&&Object.keys(this.data.records).length<100&&safeText(x.body,1200),"Use a new short record ID and text");
     this.data.records[x.name]=x.body;this.record("You","library.add",x.name);
   }else if(op==="pin"||op==="review"){
     need(this.data.notes.some(n=>n.id===x.id),"Missing note");
     const list=op==="pin"?this.pinned:this.reviewed;
     if(!list.includes(x.id))list.push(x.id);else list.splice(list.indexOf(x.id),1);
     labDesk.invalidate(this);
     this.record("You",op,"Notebook · "+x.id);
   }else if(op==="refresh"||op==="training"){
     if(op==="refresh"){
     this.catalog=inventory();this.reports=panelHistory();this.selected=null;
     const valid=this.reports.find(r=>r.state==="recorded");
     this.report=null;
     if(valid){try{this.report=loadReport(valid.id);}catch{valid.state="invalid";this.notice="Unverified test receipt. Scores are unavailable.";}}
     }
     try{
       this.trainSnap=await this.training();
       this.data.summaries.training=this.trainSnap.runs.map(r=>({title:r.title,state:r.observed,step:r.current?.step??null}));
     }catch{this.trainSnap={runs:[],degraded:true};delete this.data.summaries.training;}
     if(op==="training")return this.trainSnap;
   }else if(op==="retry-save"){
     need(this.saveFault,"There are no pending save errors.");
     this.touch();return true;
   }else if(op==="dismiss-recovery")this.recoveredDrafts=[];
   else if(op==="dismiss")this.notice=null;
   else throw Error("Unknown workspace action");
   if(this.pair&&(op==="resize"||op==="scale"||op==="setting"&&x.name==="scale")){
     const result=pairing.fit(this.windows,this.canvas,this.settings.scale,this.pair);
     this.windows=result.windows;this.pair=result.pair;
   }
   this.refreshSummary();this.touch();return true;
 }
 async shutdown(){
   this.enabled=false;
   if(this.immediate)clearImmediate(this.flush);else clearTimeout(this.flush);
   this.flush=null;this.fullPending=false;
   try{
     this.control?.abort();
     for(const t of this.pool.snapshot().filter(t=>!terminal(t)&&!t.parent))this.pool.control(t.id,"cancel");
     if(this.backend)await this.backend.stop();
     if(this.panelJob)await this.panelJob;
     this.captureResults();this.save();
   }catch(error){
     this.enabled=true;this.saveFault="Could not save on exit. Your changes are still in this window.";
     this.version++;this.notify(this.snapshot());throw error;
   }
 }
}
module.exports={Station};
