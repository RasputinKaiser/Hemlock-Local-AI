"use strict";
// A user-approved set of separate, read-only root tasks. The model never
// receives the roster, the other files, another reader's output or a group ID.
const {randomBytes}=require("node:crypto");
const {canonical,exact}=require("./desktop_actions.cjs");
const files=require("./file_tools.cjs");
const direct=require("./direct_file.cjs");
const {terminal}=require("./lab_agent_pool.cjs");
const profile=require("./response_profile.cjs");
const models=require("./lab_models.json");
const need=(ok,message)=>{if(!ok)throw Error(message)};
const available=h=>h.enabled&&!h.control&&!h.backend&&!h.draining&&h.mode==="idle"&&!h.pool.busy();
function plan(h,x){
 const attach=x?.delivery==="direct";
 need((attach?exact(x,"agents","files","task","studyProfile","delivery")&&!x.studyProfile:
   exact(x,"agents","files","task","studyProfile"))&&typeof x.studyProfile==="boolean"&&
   typeof x.task==="string"&&x.task.trim().length&&x.task.length<=1200&&
   !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/u.test(x.task),
   "Enter a clear question of up to 1,200 characters.");
 const {agents,files:docs,task,studyProfile}=x;
 need(Array.isArray(agents)&&Array.isArray(docs)&&
   ((agents.length===1&&[2,3].includes(docs.length))||(docs.length===1&&(attach?[1,2,3]:[2,3]).includes(agents.length))),
   attach?"Choose up to three readers for one attachment or one reader for up to three files.":
   "Choose two or three readers for one file, or two or three files for one reader.");
 need(new Set(agents).size===agents.length&&agents.every(a=>typeof a==="string"&&Object.hasOwn(models,a)&&
   h.catalog.some(m=>m.id===a&&m.staged===true)),"Choose distinct staged models.");
 need(docs.every(d=>exact(d,"name","version")&&typeof d.name==="string"&&Number.isSafeInteger(d.version)&&d.version>0)&&
   new Set(docs.map(d=>d.name.toLowerCase())).size===docs.length,"Choose different saved files.");
 const mode=docs.length===1?"models":"files";
 const rows=agents.flatMap(agent=>docs.map(d=>{
   const config={agent,task,mode:"agent",permissions:["oneFile"],history:[],studyProfile};
   const fileBinding=files.bind(h,{...config,fileFocus:{kind:"review",name:d.name,version:d.version}});
   if(attach)return {agent,task,mode:"chat",permissions:[],history:[],studyProfile:false,
     attachment:direct.prepare(h,fileBinding,task,agent)};
   return {...config,fileBinding};
 }));
 need(rows.length<=h.pool.limits.roots,"This desktop cannot reserve all the reviews.");
 return {rows,mode};
}
const describe=({rows})=>{
 const {studyProfile,task,attachment}=rows[0];
 if(attachment)return [
   "Guarded local GPU time. Each reader gets the entire listed file in one message with your question.",
   ...rows.map(({agent,attachment:b},i)=>(i+1)+". "+models[agent].name+" · "+b.name+" · v"+b.version+" · "+b.bytes+" bytes including question"),
   "One fresh call per review, up to 192 generated tokens. No tools, changes, delegation or chat history.",
   "\nQuestion for each review",task
 ].join("\n");
 return [
   "Guarded local GPU time. Each reader may inspect only its listed version. No editing, delegation or shared conversations.",
   ...rows.map(({agent,fileBinding:b},i)=>(i+1)+". "+models[agent].name+" · "+b.name+" · v"+b.version),
   "Up to eight calls per review. You can cancel a review or stop the set.",
   studyProfile?profile.text:"Standard output settings. Up to 192 generated tokens per call.",
   "\nQuestion for each review",task
 ].join("\n");
};
async function start(h,input){
 need(!h.approving&&available(h),"Another local task or approval is active. Try again when it finishes.");
 const x=structuredClone(input),before=plan(h,x);
 h.approving=true;
 try{
   const allow=await h.confirm(before.rows.length===1?"Start a direct file review?":
     "Start "+before.rows.length+" local reviews?",describe(before));
   if(allow!==true||!h.enabled)return null;
   need(available(h),"Local work started during approval. Review the selection again.");
   const current=plan(h,x);
   need(canonical(before)===canonical(current),"A selected file changed during approval. Review the latest versions.");
   const id=randomBytes(16).toString("hex");
   h.pool.readTogether(id,current);
   h.record("You","review.started",before.rows.length+" read-only reviews");
   h.touch();return id;
 }finally{h.approving=false;}
}
function stop(h,x){
 need(exact(x,"id")&&typeof x.id==="string"&&/^[a-f0-9]{32}$/.test(x.id),"Choose a review set.");
 const rows=[...h.pool.jobs.values()].filter(t=>t.reading?.id===x.id&&!terminal(t));
 need(rows.length,"No remaining reviews in that set.");
 for(const t of rows)h.pool.control(t.id,"cancel");
 h.record("You","review.cancelled",rows.length+" remaining reviews");h.touch();
 return rows.length;
}
module.exports={start,stop};
