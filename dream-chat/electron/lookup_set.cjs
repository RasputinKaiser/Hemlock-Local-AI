"use strict";
// One source approved once. The source view belongs to these actual job
// objects only. Never put a saved answer or a snapshot into the task DTO.
const {randomBytes}=require("node:crypto");
const {exact}=require("./desktop_actions.cjs");
const {terminal}=require("./lab_agent_pool.cjs");
const guide=require("./lookup_guide.cjs");
const focus=require("./focused_lookup.cjs");
const {isDeepStrictEqual}=require("node:util");
const sessions=new WeakMap();
const need=(ok,msg)=>{if(!ok)throw Error(msg)};
const available=h=>h.enabled&&!h.control&&!h.backend&&!h.draining&&h.mode==="idle"&&!h.pool.busy();
const clear=s=>typeof s==="string"&&s.isWellFormed()&&s.trim().length&&s.length<=1200&&
   !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/u.test(s);
function plan(h,x){
 const compact=exact(x,"questions","source","pauseReads","focused")&&x.focused===true&&x.pauseReads===false;
 need((compact||exact(x,"questions","source","pauseReads"))&&["readNotes","readThreads"].includes(x.source)&&
    typeof x.pauseReads==="boolean"&&Array.isArray(x.questions)&&(compact?[1,2,3]:[2,3]).includes(x.questions.length)&&
    Array.from(x.questions).every(clear)&&new Set(x.questions.map(q=>q.trim())).size===x.questions.length,
    compact?"Enter one to three different questions of up to 1,200 characters each.":"Enter two or three different questions for one source. Each can use up to 1,200 characters.");
 need(x.questions.length<=h.pool.limits.roots&&h.catalog.some(m=>m.id==="qwen4"&&m.staged===true),
    "This set needs Qwen and enough free tasks.");
 const notes=x.source==="readNotes";
 const saved=compact?focus.collection(h,notes):structuredClone(notes?{notes:h.data.notes,pinned:h.pinned,reviewed:h.reviewed}:{archive:h.archive});
 const items=compact?saved.length:notes?saved.notes.length:saved.archive.length;
 need(items>0&&items<=(notes?100:40),"Choose a source with saved material.");
 const rows=x.questions.map(task=>({task,agent:"qwen4",mode:"agent",studyProfile:true,
    lookupGuide:true,permissions:[x.source],pauseReads:x.pauseReads}));
 return {saved,rows,items};
}
function describe(x,n){
 if(x.focused===true){
   const notes=x.source==="readNotes";
   return ["Focused lookup · experimental · local GPU",
     "Qwen can search "+n+(notes?" saved notes (title and body).":" recent threads (request and reply)."),
     "Only this saved snapshot is available. No workspace summaries, changes or subagents.",
     "Each search returns up to five matches with short excerpts when they fit. Qwen can open a numbered match. Large results stop the task.",
     "Qwen may answer without searching. Check what it read before relying on the answer.",
     "JSON study settings · up to four calls per question and 128 generated tokens per call. No automatic retries.",
     ...(x.questions.length>1?["Separate conversations can share one model load. New replies are excluded."]:[]),
     ...x.questions.map((q,i)=>"\nQuestion "+(i+1)+" of "+x.questions.length+"\n"+q)].join("\n");
 }
 return ["Uses guarded local GPU time. Qwen may share one load across these questions.",
   guide.describe(x.source),
   "Each question starts a separate conversation with the same "+n+(x.source==="readNotes"?" saved notes.":" saved threads.")+
     " New answers in this set stay outside the search. Standard workspace status can change.",
   "JSON study settings · up to eight calls per question and 128 generated tokens per call. No automatic retries.",
   ...(x.pauseReads?["Each question can pause once on repeated reads. Resuming can require a new load."]:[]),
   ...x.questions.map((q,i)=>"\nQuestion "+(i+1)+" of "+x.questions.length+"\n"+q)].join("\n");
}
async function start(h,input){
 need(!h.approving&&available(h),"Wait for current work and approvals to finish before starting a question set.");
 const x=structuredClone(input),first=plan(h,x);
 h.approving=true;
 try{
   if(await h.confirm(first.rows.length===1?"Start focused lookup?":"Ask Qwen "+first.rows.length+" questions?",describe(x,first.items))!==true||!h.enabled)return null;
   need(available(h),"A task started during approval. Review the set again.");
   const next=plan(h,x);
   need(isDeepStrictEqual(first,next),"The saved source changed. Review the questions and access again.");
   const id=randomBytes(16).toString("hex");
   const job=h.pool.askTogether(next.rows,(t,row,i)=>{
     need(t.lookupProof?.guide===guide.version&&guide.enabled(row),"Unconfirmed lookup settings.");
     if(next.rows.length>1)t.lookupProof.set={id,index:i+1,total:next.rows.length,items:next.items};
     if(x.focused===true)focus.bind(t,next.saved);
     else sessions.set(t,{saved:next.saved,source:x.source});
   });
   h.record("You","lookup.started",next.rows.length===1?"One focused lookup":next.rows.length+" separate questions");
   h.touch();return job;
 }finally{h.approving=false}
}
function view(h,t){
 need(!t||!focus.active(t),"Focused lookup cannot use workspace tools.");
 if(!t?.lookupProof?.set&&!sessions.has(t))return h;
 const scope=sessions.get(t);
 need(scope&&t.lookupProof?.set&&t.lookupProof.guide===guide.version&&t.agent==="qwen4"&&t.studyProfile===true&&
   !t.parent&&t.permissions.length===1&&t.permissions[0]===scope.source&&!terminal(t),"Question source unavailable.");
 // Preserve the existing permission checks and event ledger. Only the
 // approved data source is pinned. Status and app summaries stay current.
 const {archive,notes,pinned,reviewed}=scope.saved;
 const host=Object.create(h);
 Object.assign(host,{archive:archive||[],pinned:pinned||[],reviewed:reviewed||[],data:{...h.data,notes:notes||[]}});
 return host;
}
function release(t){sessions.delete(t);focus.release(t)}
function stop(h,x){
 need(exact(x,"id")&&typeof x.id==="string"&&/^[0-9a-f]{32}$/.test(x.id),"Select a question set.");
 const tasks=[...h.pool.jobs.values()].filter(t=>t.lookupProof?.set?.id===x.id&&(sessions.has(t)||focus.active(t))&&!terminal(t));
 need(tasks.length,"This question set has ended.");
 for(const t of tasks)h.pool.control(t.id,"cancel");
 h.record("You","lookup.cancelled",tasks.length+" remaining questions");
 h.touch();return tasks.length;
}
module.exports={start,stop,view,release};
