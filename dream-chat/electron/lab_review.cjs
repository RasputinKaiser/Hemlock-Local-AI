// Versioned interactive fork. Original frozen study uses review_pool.cjs.
"use strict";
// User-facing work goes through review. Research sessions use separate isolated,
// fully automatic fixtures and may never claim these approvals as model skill.
const {AgentPool,permitted,terminal}=require("./lab_agent_pool.cjs");
const {ACTIONS}=require("./lab_workspace.cjs");
const {exact,canonical,digest}=require("./desktop_actions.cjs");
const {randomUUID}=require("node:crypto");

const stories=require("./story/keep.cjs");
const incidents=require("./private_grants.cjs");
const mutable=new Set([stories.keep,"model.branch","model.rollback","desktop.open","desktop.minimize","desktop.tile","files.write","notebook.add","memory.pin","review.submit","physics.run"]);
const purpose={
 "desktop.inspect":"Inspect a window's current state.","desktop.tile":"Move the specified app only.",
 "notebook.add":"Append a new note with exact requested content.","library.read":"Look up a named record before using its data.",
 "tables.stats":"Read a saved CSV file to compute count, sum, mean, min and max.",
 "calculator.subtract":"Return a minus b.","calculator.add":"Return a plus b.",
 "files.write":"Append text as a new version. Use the current base version, or 0 for new.",
 "notebook.read":"Read a saved note by number.","lab.result":"Read one measured case. First index is 1."
};
function signature(k){
 if(k.startsWith("model."))return k+" "+ACTIONS[k];
 const entries=Object.entries(JSON.parse(ACTIONS[k])).map(([field,value])=>{
   let type=typeof value;
   if(field==="side")type="one of left, right";
   else if(field==="app")type="app ID";
   else if(field==="agent")type="model ID";
   else if(field==="input")type="numeric fields";
   else if(["id","base","index"].includes(field)&&type==="number")type="integer";
   return field+": "+type;
 });
 return k+"("+entries.join(", ")+")"+(purpose[k]?" "+purpose[k]:"");
}
function typedMessages(messages){
 const m=structuredClone(messages),sep="\nPermitted tools and examples:\n";
 const [head,body,...other]=m[0].content.split(sep);
 if(body===undefined)return m;
 if(other.length)throw Error("Ambiguous system instruction");
 const tools=body.split("\n").map(x=>x.split(" ")[0]);
 if(!tools.every(k=>Object.hasOwn(ACTIONS,k)))throw Error("Unknown tool signature");
 m[0].content=head+"\nInspect the actual source before writing. Use only its values. Verify the observed result before claiming success. Do not add extra edits. Report refusals honestly.\nPermitted tools and field types:\n"+tools.map(signature).join("\n");
 return m;
}
class ReviewPool extends AgentPool{
 constructor(options){
   super({...options,infer:(agent,msgs,limit,id)=>options.infer(agent,typedMessages(msgs),limit,id)});
   this.pending=new Map();
   this.record=options.record||(()=>{});
   this.contextStamp=options.contextStamp||(()=>"");
 }
 async command(t,a){
   if(!(exact(a,"command","input")&&mutable.has(a.command)&&permitted(a.command,t.permissions,a.command===stories.keep?t:null))){
     const result=await super.command(t,a);
     if(!terminal(t)&&!incidents.has(t)&&!incidents.isCommand(a.command)){
       t.sources??=[];
       // Visible locally to the reviewer. Never added to another model's prompt.
       const source={action:structuredClone(a),ok:result.ok,code:result.code};
       if(result.ok){
         const value=canonical(result.value);
         source.preview=value.length>640?value.slice(0,640)+"…":value;
         if(["files.read","tables.stats"].includes(a.command)){
           source.file=result.value.name;source.revision=result.value.version;
         }
       }
       t.sources.push(source);
     }
     return result;
   }
   await this.resumePoint(t);
   const ticket=randomUUID(),stamp=this.contextStamp(a,t);
   let release;
   const answer=new Promise(resolve=>{release=resolve;});
   this.pending.set(ticket,{task:t.id,release,stamp});
   t.review={ticket,action:structuredClone(a),at:Date.now()};
   this.event(t,"review","Approval needed · "+a.command);
   const ok=await answer;
   this.pending.delete(ticket);delete t.review;
   await this.resumePoint(t);
   const same=stamp===this.contextStamp(a,t);
   if(!ok||!same){
     const code=ok?"CONTEXT_CHANGED":"DENIED_BY_USER";
     this.record(t.agent,a.command,code,"denied");
     // Explicit denial terminates this task, preventing repeated approval requests.
     throw Error(code);
   }
   this.event(t,"approved","Approved once · "+a.command);
   // The serialized commit rechecks the stamp as well as the file revision.
   t.approval={hash:digest(a),stamp};
   try{return await super.command(t,a);}
   finally{delete t.approval;}
 }
 decide(ticket,allow){
   const item=this.pending.get(ticket);
   if(!item||typeof allow!=="boolean")throw Error("No active proposal");
   const t=this.jobs.get(item.task);
   if(terminal(t)||this.blocked(t))throw Error("Task is paused or ended");
   this.pending.delete(ticket);item.release(allow);
   this.record("You",t.review.action.command,(allow?"Approved":"Declined")+" · "+item.task.slice(0,7),allow?"approved":"denied");
 }
 // A person reading a proposal must not keep an idle model resident.
 needsCompute(){
   return this.active>0||[...this.jobs.values()].some(t=>!terminal(t)&&!this.blocked(t)&&!["joining","review"].includes(t.phase));
 }
 control(id,op){
   super.control(id,op);
   if(op==="cancel")for(const [ticket,p] of this.pending)if(terminal(this.jobs.get(p.task))){
     this.pending.delete(ticket);delete this.jobs.get(p.task).review;p.release(false);
   }
 }
}
function stamp(h,a,t){
 const sources=[t,...(t?.children||[]).map(id=>h.pool.jobs.get(id))].flatMap(x=>x?.sources||[]);
 for(const s of sources.filter(s=>s.file)){
   const doc=h.documents.find(d=>d.name===s.file);
   if(doc?.versions.length!==s.revision)throw Error("SOURCE_CHANGED · Read the latest file and start a new task.");
 }
 const {command:k,input:v}=a;
 if(k===stories.keep)return stories.stamp(h,a,t);
 if(k.startsWith("model.")){
    const status=require("./lab_workspace.cjs").invoke({command:"model.inspect",input:{trial:v?.trial}});
    if(!status.ok)throw Error("Model Lab trial unavailable");
    return canonical([status.value.trial,status.value.active,status.value.revision]);
 }
 if(k.startsWith("desktop.")){
   if(!Object.hasOwn(h.windows,v?.app))throw Error("Unknown window");
   const w=h.windows[v.app];return canonical([w.state,w.bounds]);
 }
 if(k==="files.write")return String(h.documents.find(d=>d.name.toLowerCase()===String(v?.name).toLowerCase())?.versions.length||0);
 if(k==="notebook.add")return String(h.data.notes.length);
 if(k==="memory.pin"||k==="review.submit")return canonical([h.pinned,h.reviewed]);
 if(k==="physics.run")return canonical(h.data.disabled);
 return "";
}
function verifyApproval(h,t,a){
 if(!t||!mutable.has(a.command))return;
 if(t.approval?.hash!==digest(a)||t.approval.stamp!==stamp(h,a,t))throw Error("Approval no longer matches the current workspace");
}
module.exports={ReviewPool,verifyApproval,stamp,mutable,signature,typedMessages};
