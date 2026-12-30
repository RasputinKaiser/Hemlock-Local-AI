"use strict";
// The interactive desktop may narrow a child roster and pass the original
// user request with explicit permission. Frozen studies bypass this layer.
const {ReviewPool,mutable}=require("./lab_review.cjs");
const {terminal}=require("./lab_agent_pool.cjs");
const {rejectReply}=require("./reject_reply.cjs");
const direct=require("./direct_file.cjs");
const {childBrief}=require("./child_brief.cjs");
const profile=require("./response_profile.cjs");
const guide=require("./lookup_guide.cjs");
const focus=require("./focused_lookup.cjs");
const forecast=require("./edit_forecast.cjs");
const {exact,digest}=require("./desktop_actions.cjs");
const defaults={sameModel:false,shareRequest:false,readOnly:false,quoted:false};
const noWrites=["prepareExperiment","apps","writeNotes","writeFiles","editWeights","selectWeights","proposeVectors","proposeClinic"];
function rules(input,permissions){
 const c=input===undefined?{...defaults}:input;
 if(!exact(c,...Object.keys(defaults))||Object.values(c).some(x=>typeof x!=="boolean"))throw Error("Invalid child settings");
 if(Object.values(c).some(Boolean)&&!permissions.includes("delegate"))throw Error("Enable delegation to change child settings");
 return {...c};
}
function instruction(task,root,messages){
 const r=root.cooperation||defaults;
 if(task.parent){
   const style=r.shareRequest?r.quoted?"both":"brief":r.quoted?"quote":"plain";
   const m=childBrief(messages,style,root.task);
   if(r.readOnly)m[0].content=m[0].content.split("\n").filter(x=>!x.startsWith("physics.run(")).join("\n")+"\nThis subtask has read-only access. Return observations without changing any app, including simulations or window positions.";
   return m;
 }
 const m=structuredClone(messages);
 if(!task.permissions.includes("delegate")||task.children.length)return m;
 if(r.sameModel){
   const old=m[0].content;
   m[0].content=old.replace(/"agent":"[a-z0-9]+","task":"your question"/,'"agent":"'+root.agent+'","task":"your question"')
    .replace(/Available models: [a-z0-9, ]+\./,"Available models: "+root.agent+".");
   if(!m[0].content.includes("Available models: "+root.agent+"."))throw Error("Cannot establish child roster");
 }
 if(r.readOnly)m[0].content+="\nChildren can only inspect or calculate. Any proposed change must be requested by you after the children finish.";
 return m;
}
class DeskPool extends ReviewPool{
 constructor(options){
   super({...options,infer:(agent,messages,limit,id)=>{
     const t=this.jobs.get(id),root=this.jobs.get(t.root);
     this.checkReading(t);
     const request=focus.active(t)?focus.request(t,messages):guide.apply(t,root,instruction(t,root,messages));
     if(t.forecast)forecast.dispatched(t,request);
     return options.infer(agent,request,root.studyProfile?Math.min(128,limit):limit,id);
   }});
   // A comparison is restricted to changes successfully applied by this tree.
   // No search of other notes or jobs, even if the same model asks again.
   this.writtenNotes=new WeakMap();
   this.current=options.current;
 }
 checkReading(t){
   if(t.reading&&!this.current?.(t))throw Error("The saved file changed. Review the latest version again.");
 }
 event(t,phase,detail){
   if(phase==="observed"&&focus.active(t))detail=t.lookupProof.steps.at(-1).name+" · Focused lookup";
   return super.event(t,phase,detail);
 }
 async inferOne(t){
   if(focus.active(t)&&t.turns.length>=4)throw Error("Qwen reached the four-call limit. Review the reads or try a narrower question.");
   const reply=await super.inferOne(t);
   direct.observed(t);
   // Retain the actual turn, but never treat a late answer as current.
   this.checkReading(t);
   return reply;
 }
 run(t){
   // start() calls run synchronously. Reserve the complete group before
   // dispatching the first request. No context is shared by these tasks.
   if(this.reserving){this.reserving.push(t);return;}
   return super.run(t);
 }
 reserveRows(rows,prepare){
   if(this.reserving||this.busy())throw Error("Another review is starting.");
   const planned=[];
   this.reserving=planned;
   try{
     for(const [index,row] of rows.entries()){
       this.start(row);
       prepare(planned[index],row,index);
       planned[index].phase="scheduled";
     }
   }catch(error){
     for(const task of planned)this.jobs.delete(task.id);
     throw error;
   }finally{this.reserving=null;}
   return planned;
 }
 askTogether(rows,prepare){
   const planned=this.reserveRows(rows,prepare);
   // These independent questions target one profile. The existing queue
   // serializes actual model calls and can skip a paused question.
   for(const task of planned){
     this.event(task,"starting","Starting read-only lookup");
     void super.run(task);
   }
   return planned[0].id;
 }
 readTogether(id,{rows,mode}){
   const planned=this.reserveRows(rows,(t,row,index)=>{
     const b=row.attachment||row.fileBinding;
     t.reading={id,index:index+1,total:rows.length,mode,name:b.name,version:b.version,hash:b.hash};
     if(row.attachment)direct.install(t,row.attachment);
     this.checkReading(t);
   });
   // Finish one conversation before switching profiles. The normal
   // per-call queue, release guard, pause and cancellation still apply.
   const proceed=async()=>{
     for(const t of planned){
       if(terminal(t))continue;
       this.event(t,"starting","Starting read-only review");
       await super.run(t);
     }
   };
   proceed().catch(()=>{
     for(const t of planned)if(!terminal(t)){
       t.error="Review interrupted.";
       this.event(t,"failed",t.error);
     }
   });
 }
 decide(ticket,allow,repeat=false){
   const item=this.pending.get(ticket);
   if(item){
     const duplicate=!!this.jobs.get(item.task)?.repeat;
     if(repeat!==(allow&&duplicate))throw Error(duplicate?"Confirm another copy explicitly":"Unexpected repeat approval");
   }
   return super.decide(ticket,allow);
 }
 start(config){
   const cooperation=rules(config.cooperation,config.permissions||[]);
   if(config.mode==="chat"&&Object.values(cooperation).some(Boolean))throw Error("Chat has no delegation");
   const enabled=profile.config(config.mode||"agent",config.studyProfile);
   const watch=require("./read_watch.cjs").enabled(config);
   const guided=guide.enabled(config);
   if(guided&&this.clinicHost)throw Error("Use the interactive desk for Qwen lookup.");
   const id=super.start(config);
   this.jobs.get(id).cooperation=cooperation;
   this.jobs.get(id).studyProfile=enabled;
   if(guided)this.jobs.get(id).lookupProof.guide=guide.version;
   if(watch)this.jobs.get(id).lookupProof.watch=true;
   return id;
 }
 async delegate(t,children){
   if(focus.active(t))throw Error("Focused lookup cannot delegate.");
   const c=t.cooperation||defaults;
   if(Array.isArray(children)&&t.depth===0){
     if(c.sameModel&&children.some(child=>child?.agent!==t.agent))throw Error("This task is limited to the parent's model");
     if(c.readOnly)children=children.map(child=>{
       if(!(exact(child,"agent","task")||exact(child,"agent","task","permissions")))rejectReply(t,"assignment");
       if(Object.hasOwn(child,"permissions")&&(!Array.isArray(child.permissions)||child.permissions.some(p=>noWrites.includes(p))))throw Error("Read-only child cannot request edits");
       return {...child,permissions:child.permissions||t.permissions.filter(p=>p!=="delegate"&&!noWrites.includes(p))};
     });
   }
   return super.delegate(t,children);
 }
 async command(t,a){
   if(focus.active(t))return focus.command(t,a);
   if(exact(a,"final"))rejectReply(t,typeof a.final!=="string"?"finalType":"finalText");
   const readOnly=!!(t.parent&&this.jobs.get(t.root)?.cooperation?.readOnly);
   if(readOnly&&(mutable.has(a?.command)||require("./lab_workspace.cjs").writes.has(a?.command)))rejectReply(t,"childWrite");
   const root=this.jobs.get(t.root);
   const note=a?.command==="notebook.add"&&exact(a,"command","input")&&t.permissions.includes("writeNotes")?digest(a):null;
   const prior=note&&this.writtenNotes.get(root)?.get(note);
   if(prior)t.repeat={copies:prior.copies,last:prior.last};
   let r;
   try{r=await super.command(t,a);}finally{delete t.repeat;}
   if(r.ok&&note){
     if(!this.writtenNotes.has(root))this.writtenNotes.set(root,new Map());
     this.writtenNotes.get(root).set(note,{copies:(prior?.copies||0)+1,last:r.value.id});
   }
   if(r.ok&&readOnly&&a.command==="desktop.list")return {...r,value:{...r.value,
      actions:r.value.actions.filter(k=>!mutable.has(k)),plugins:r.value.plugins.filter(k=>k!=="physics")}};
   if(r.ok&&readOnly&&a.command==="plugins.list")return {...r,value:r.value.filter(p=>p.id!=="physics")};
   return r;
 }
}
module.exports={DeskPool,rules,defaults,instruction};
