import React,{useId,useRef} from "react";
import {Icon} from "../components/Icons.jsx";
import {DraftGuard} from "./DraftGuard.jsx";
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
export function WorkMode({source,select,busy,counts}){
 const badge=key=>counts[key]>0?<span className="has-draft"> · {counts[key]} unsent</span>:null;
 return <div className="lookup-mode" role="group" aria-label="Agent task type">
   <button type="button" title="Alt + 1" aria-keyshortcuts="Alt+1" aria-pressed={!source} disabled={busy} onClick={()=>select("")}>Custom task{badge("custom")}</button>
   {Object.entries(sources).map(([key,item],i)=>
    <button type="button" key={key} title={"Alt + "+(i+2)} aria-keyshortcuts={"Alt+"+(i+2)} data-lookup={key} aria-pressed={source===key} disabled={busy}
      onClick={()=>select(key)}><Icon name="search" size={14}/>{item.tab}{badge(key)}</button>)}
 </div>;
}
export function LookupComposer({source,form,setForm,input,busy,store,s,req,open,full,sent}){
 const {unit,title,scope,hint}=sources[source],notes=source==="readNotes";
 const count=notes?s.notes.length:s.archive.length;
 const description=useId(),focused=form.focused===true;
 const questions=form.questions;
 const multiple=questions.length>1;
 const duplicate=new Set(questions.map(q=>q.trim()).filter(Boolean)).size!==questions.filter(q=>q.trim()).length;
 const active=(multiple||focused)&&(s.mode!=="idle"||s.agentPool.some(t=>!["complete","failed","cancelled"].includes(t.phase)));
 const blocked=busy||full||active||duplicate||questions.some(q=>!q.trim())||!count||s.mode==="panel"||!hasQwen(s);
 const fields=useRef([]);
 const set=(arr,index)=>{
   setForm({...form,questions:arr});
   if(index!==undefined)requestAnimationFrame(()=>fields.current[index]?.focus());
 };
 const remove=index=>set(questions.filter((_,i)=>index!==i),Math.min(index,questions.length-2));
 async function submit(e){
   e.preventDefault();
   if(blocked)return;
   const id=await store.review(form,()=>focused?req("lookup-set",{questions,source,pauseReads:false,focused:true}):
     multiple?req("lookup-set",{questions,source,pauseReads:form.watch}):
     req("start",{mode:"agent",task:questions[0],agent:"qwen4",permissions:[source],lookupGuide:true,
       studyProfile:true,...(form.watch?{pauseReads:true}:{})}));
   if(id)sent(id);
   else input.current?.focus();
 }
 return <form onSubmit={submit} aria-label="Qwen lookup" className="composer quick-lookup">
   <div className="section-line lookup-title"><div><ModelIcon id="qwen4"/><strong>Qwen · {title}</strong></div>
     <small>{count} {unit}{count===1?"":"s"} · Read only</small></div>
   <div className="lookup-access">
     <span id={description+"-label"}>Access</span>
     <div role="radiogroup" aria-labelledby={description+"-label"} aria-describedby={description}>
       {["Standard","Focused"].map((label,i)=><label key={label}>
         <input type="radio" name="lookupScope" value={i?"focused":"standard"} disabled={busy} checked={focused===!!i}
           onChange={()=>setForm({...form,focused:!!i})}/>{label}
       </label>)}
     </div>
   </div>
   <p id={description} role="status">{focused?<>Only {notes?"saved note titles and bodies":"requests and replies from recent threads"} at approval.
     {" "}Up to five matches per search. Qwen can read excerpts and open a match. Large results stop the lookup.</>:
     <>{scope} Workspace summaries are also available. No edits or subagents.</>}</p>
   {multiple&&<p className="question-policy" role="status">These questions use the same saved {unit}s at approval. Each starts fresh. Their replies stay out of one another’s searches. Qwen can share one load.</p>}
   {questions.map((value,i)=><div key={source+i} className="lookup-question">
     {multiple&&<div className="section-line"><label htmlFor={description+"-"+i}>Question {i+1}</label>
       <DraftGuard entry={value&&form} disabled={busy} label={"Remove question "+(i+1)}
         ask={"Remove question "+(i+1)+"?"} keep="Keep question" confirm="Remove question" onAccept={()=>remove(i)}>Remove</DraftGuard></div>}
     <textarea ref={el=>{fields.current[i]=el;if(i===0)input.current=el}} id={description+"-"+i}
       aria-label={"Question "+(multiple?(i+1)+" ":"")+"about "+title.toLowerCase()} aria-describedby={description}
       aria-keyshortcuts="Control+Enter Control+L" readOnly={busy} rows={multiple?2:3} maxLength={1200} dir="auto" placeholder={hint}
       value={value} onChange={e=>set(questions.map((v,j)=>j===i?e.target.value:v))} onKeyDown={e=>{
       if(e.key==="Enter"&&e.ctrlKey&&!e.altKey&&!e.shiftKey&&!e.metaKey&&!e.nativeEvent.isComposing){
         e.preventDefault();if(!blocked)e.currentTarget.form.requestSubmit();
       }
     }}/>
   </div>)}
   {duplicate&&<p role="alert">Use a different question in each box.</p>}
   <div className="section-line question-add">
     {questions.length<3?<button type="button" className="add-question" disabled={busy} onClick={()=>set([...questions,""],questions.length)}>
       <Icon name="plus" size={14}/>Add question</button>:<small>Three questions selected</small>}
     {questions.some(Boolean)&&<DraftGuard entry={form} disabled={busy}
       ask={multiple?"Clear all questions in this lookup?":"Clear this question?"} confirm="Clear text"
       onAccept={()=>{store.drop(form);requestAnimationFrame(()=>input.current?.focus())}}>
       {multiple?"Clear questions":"Clear question"}</DraftGuard>}
     <button type="button" className="as-link" aria-haspopup="dialog" onClick={()=>open(notes?"notebook":"threads",{findSaved:true})}>
       Find {notes?"a note":"a thread"} yourself</button>
   </div>
   <div className="lookup-hint">
     <small>Experimental · Qwen decides whether to search. Check the read record before relying on its reply.</small>
   </div>
   {!focused&&<div className="response-option">
     <label><input type="checkbox" name="lookupPause" disabled={busy} checked={form.watch}
       onChange={e=>setForm({...form,watch:e.target.checked})}/>Pause on repeated reads</label>
     <small>Pause once {multiple?"per question ":""}after the same read or pair of reads returns identical results three times.</small>
   </div>}
   {!hasQwen(s)&&<p role="status">Qwen is unavailable. You can still read or edit your drafts.</p>}
   {!count&&<p role="status">No saved {unit}s yet. {notes?"Save a note":"Finish a task or chat"} before asking Qwen.</p>}
   {active&&<p role="status">Wait for local tasks to finish before starting {multiple?"a question set":"focused lookup"}.</p>}
   {full&&!multiple&&!active&&<p role="status">Three tasks are active. Wait for one to finish before starting a lookup.</p>}
   <div className="section-line">
     <small>{focused?"4 calls per question":"JSON study settings"} · 128 tokens per call · Local GPU</small>
     <button type="submit" className="primary start-lookup" disabled={blocked} aria-haspopup="dialog"
       title="Review access · Ctrl + Enter from the question">{busy?"Waiting…":multiple?"Review "+questions.length+" questions":"Review and start"}<Icon name="send" size={15}/></button>
   </div>
 </form>;
}
