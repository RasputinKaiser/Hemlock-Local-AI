"use strict";
// The interactive desktop may narrow a child roster and pass the original
// user request with explicit permission. Frozen studies bypass this layer.
const {ReviewPool,mutable}=require("./lab_review.cjs");
const {childBrief}=require("./child_brief.cjs");
const profile=require("./response_profile.cjs");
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
     return options.infer(agent,instruction(t,root,messages),root.studyProfile?Math.min(128,limit):limit,id);
   }});
   // A comparison is restricted to changes successfully applied by this tree.
   // No search of other notes or jobs, even if the same model asks again.
   this.writtenNotes=new WeakMap();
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
   const id=super.start(config);
   this.jobs.get(id).cooperation=cooperation;
   this.jobs.get(id).studyProfile=enabled;
   return id;
 }
 async delegate(t,children){
   const c=t.cooperation||defaults;
   if(Array.isArray(children)&&t.depth===0){
     if(c.sameModel&&children.some(child=>child?.agent!==t.agent))throw Error("This task is limited to the parent's model");
     if(c.readOnly)children=children.map(child=>{
       if(!(exact(child,"agent","task")||exact(child,"agent","task","permissions")))throw Error("Invalid assignment");
       if(Object.hasOwn(child,"permissions")&&(!Array.isArray(child.permissions)||child.permissions.some(p=>noWrites.includes(p))))throw Error("Read-only child cannot request edits");
       return {...child,permissions:child.permissions||t.permissions.filter(p=>p!=="delegate"&&!noWrites.includes(p))};
     });
   }
   return super.delegate(t,children);
 }
 async command(t,a){
   if(exact(a,"final")){
      if(typeof a.final!=="string")throw Error("The model's final answer needs quoted text. The host did not convert it.");
      throw Error("The model's final text was empty or too long.");
   }
   const readOnly=!!(t.parent&&this.jobs.get(t.root)?.cooperation?.readOnly);
   if(readOnly&&(mutable.has(a?.command)||require("./lab_workspace.cjs").writes.has(a?.command)))throw Error("Child edits are disabled for this task");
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
