import React,{useId,useRef} from "react";
import {Icon} from "../components/Icons.jsx";
import {ModelIcon} from "./Kit.jsx";
import "./qwenLookup.css";

export const sources={
 readNotes:{tab:"Search notes",unit:"note",title:"Saved notes",hint:"Ask about a name, a date or a phrase in a saved note…",
   scope:"Qwen can read saved notes, pins and the review queue. Unsaved drafts stay private."},
 readThreads:{tab:"Search threads",unit:"thread",title:"Thread history",hint:"Ask about a request or reply in your recent threads…",
   scope:"Qwen can read the requests and visible replies in up to 40 recent threads. This includes earlier chats."}
};
export const hasQwen=s=>s.catalog.some(m=>m.id==="qwen4"&&m.staged);
export function AskQwen({s,open,source}){
 if(!hasQwen(s))return null;
 return <button type="button" className="ask-saved" aria-label={"Ask Qwen about "+sources[source].title.toLowerCase()} onClick={()=>open("crew",{lookup:source})}>
   <ModelIcon id="qwen4"/>Ask Qwen
 </button>;
}
export function WorkMode({source,select,busy}){
 return <div className="lookup-mode" role="group" aria-label="Agent task type">
   <button type="button" aria-pressed={!source} disabled={busy} onClick={()=>select("")}>Custom task</button>
   {Object.entries(sources).map(([key,item])=>
    <button type="button" key={key} data-lookup={key} aria-pressed={source===key} disabled={busy}
      onClick={()=>select(key)}><Icon name="search" size={14}/>{item.tab}</button>)}
 </div>;
}
export function LookupComposer({source,form,setForm,input,busy,setBusy,s,req,open,full,sent}){
 const {unit,title,scope,hint}=sources[source],notes=source==="readNotes";
 const count=notes?s.notes.length:s.archive.length;
 const description=useId(),sending=useRef(false);
 const task=form.question,blocked=busy||full||!task.trim()||!count||s.mode==="panel"||!hasQwen(s);
 async function submit(e){
   e.preventDefault();
   if(blocked||sending.current)return;
   sending.current=true;
   setBusy(true);
   try{
     const id=await req("start",{mode:"agent",task,agent:"qwen4",permissions:[source],lookupGuide:true,
       studyProfile:true,...(form.watch?{pauseReads:true}:{})});
     if(id)sent(id,source,form);
     else input.current?.focus();
   }finally{sending.current=false;setBusy(false)}
 }
 return <form onSubmit={submit} aria-label="Qwen lookup" className="composer quick-lookup">
   <div className="section-line lookup-title"><div><ModelIcon id="qwen4"/><strong>Qwen · {title}</strong></div>
     <small>{count} {unit}{count===1?"":"s"} · Read only</small></div>
   <p id={description}>{scope} Workspace summaries are also available. No edits or subagents.</p>
   <textarea ref={input} key={source} aria-label={"Question about "+title.toLowerCase()} aria-describedby={description}
     aria-keyshortcuts="Control+Enter" readOnly={busy} rows={3} maxLength={1200} dir="auto" placeholder={hint}
     value={task} onChange={e=>setForm({...form,question:e.target.value})} onKeyDown={e=>{
       if(e.key==="Enter"&&e.ctrlKey&&!e.altKey&&!e.shiftKey&&!e.metaKey&&!e.nativeEvent.isComposing){
         e.preventDefault();if(!blocked)e.currentTarget.form.requestSubmit();
       }
     }}/>
   <div className="lookup-hint">
     <small>Experimental · Qwen decides whether to search. Check the read record before relying on its reply.</small>
     <button type="button" className="as-link" aria-haspopup="dialog" onClick={()=>open(notes?"notebook":"threads",{findSaved:true})}>
       Find {notes?"a note":"a thread"} yourself</button>
   </div>
   <div className="response-option">
     <label><input type="checkbox" name="lookupPause" disabled={busy} checked={form.watch}
       onChange={e=>setForm({...form,watch:e.target.checked})}/>Pause on repeated reads</label>
     <small>Pause once after the same read or pair of reads returns identical results three times.</small>
   </div>
   {!count&&<p role="status">No saved {unit}s yet. {notes?"Save a note":"Finish a task or chat"} before asking Qwen.</p>}
   {full&&<p role="status">Three tasks are active. Wait for one to finish before starting a lookup.</p>}
   <div className="section-line">
     <small>JSON study settings · 128 tokens per call · Local GPU</small>
     <button type="submit" className="primary start-lookup" disabled={blocked} aria-haspopup="dialog"
       title="Review access · Ctrl + Enter from the question">{busy?"Waiting…":"Review and start"}<Icon name="send" size={15}/></button>
   </div>
 </form>;
}
