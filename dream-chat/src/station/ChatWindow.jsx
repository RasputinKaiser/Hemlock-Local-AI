import React,{useEffect,useState,useRef} from "react";
import {Icon} from "../components/Icons.jsx";
import {models} from "./Kit.jsx";
import {taskOutcome} from "./taskOutcome.js";
import {FailureNote} from "./FailureNote.jsx";
import {ReplyCheck} from "./ReplyCheck.jsx";
import "./chat.css";

const context={fresh:"Fresh context",previous:"Previous exchange included",partial:"Previous fragment included"};
export function ChatWindow({s,req,open,ModelChoice,live}){
 const {agent,thread}=s.chat;
 const [drafts,write]=useState({}),[busy,setBusy]=useState(false),[choice,choose]=useState(null);
 const editor=useRef(null),log=useRef(null),sending=useRef(false);
 const slot=agent+":"+(thread||"new"),body=drafts[slot]||"";
 const change=text=>write(all=>({...all,[slot]:text}));
 const saved=s.archive.filter(t=>t.mode==="chat"&&t.agent===agent&&t.thread===thread);
 const liveRows=s.agentPool.filter(t=>t.mode==="chat"&&t.agent===agent&&t.thread===thread&&live(t));
 const prev=saved.at(-1);
 const prior=!!prev?.output&&(choice?.id===prev.id?choice.include:prev.phase==="complete");
 const staged=s.catalog.some(m=>m.id===agent&&m.staged);
 const blocked=busy||!!liveRows.length||s.mode==="panel"||!staged;
 useEffect(()=>{
   const box=log.current,latest=box?.querySelector("article:last-of-type");
   if(!latest||!box.checkVisibility())return;
   if(box.scrollHeight>box.clientHeight){
     const delta=latest.getBoundingClientRect().top-box.getBoundingClientRect().top;
     const scale=box.getBoundingClientRect().height/box.offsetHeight;
     box.scrollTop+=delta/scale-5;
   }else if(!box.closest(".window-body")?.contains(document.activeElement)||editor.current!==document.activeElement){
     latest.scrollIntoView({block:"nearest"});
   }
 },[slot,prev?.id,liveRows.length]);
 async function send(e){
   e.preventDefault();
   if(!body.trim()||blocked||sending.current)return;
   sending.current=true;setBusy(true);
   try{
     const id=await req("start",{mode:"chat",agent,task:body,permissions:[],continueId:prev?.id,
       ...(prev?{usePrevious:prior}:{})});
     if(id)write(all=>all[slot]===body?{...all,[slot]:""}:all);
   }finally{sending.current=false;setBusy(false)}
 }
 function revise(){
   if(!prev||body||busy)return;
   change(prev.task);choose({id:prev.id,include:false});
   requestAnimationFrame(()=>{editor.current?.focus();editor.current?.select()});
 }
 return <div className="page chat-page">
  <h1 className="launcher-read">Chat with {models[agent]}</h1>
  <div className="chat-nav">
   <ModelChoice {...{s,agent}} setAgent={id=>{if(id!==agent&&!busy)req("chat",{agent:id})}}/>
   <div className="actions"><button className="as-link" onClick={()=>open("threads")}>History</button>
     <button onClick={()=>req("chat",{agent})} disabled={busy||!thread}>New chat</button></div>
  </div>
  <div ref={log} className="conversation" role="log" tabIndex={0} aria-label="Conversation" aria-relevant="additions">
   {!saved.length&&!liveRows.length&&<div className="empty"><h2>Chat with {models[agent]}</h2><p>{staged?"You’ll review the request before a model starts.":"Choose an available model to start."} Messages stay in this profile.</p></div>}
   {[...saved,...liveRows].map(t=>{
     const r=taskOutcome(t);
     return <article key={t.id}>
      <div className="bubble" dir="auto"><span className="launcher-read">You </span>{t.task}</div>
      <div className="chat-author"><strong>{models[agent]}</strong>
       <small>{t.phase}{r.chatContext?" · "+context[r.chatContext]:""}</small></div>
      {t.output?<pre dir="auto">{t.output}</pre>:live(t)?<p>Waiting for reply…</p>:null}
      {!live(t)&&<FailureNote {...{t,r}} compact/>}
      {!live(t)&&(t.output||t.turns?.length>0)&&<ReplyCheck {...{t,req,open}}/>}
      <div className="chat-actions">
       {t.output&&<button className="as-link" onClick={()=>req("tool",{command:"notebook.add",input:{
        title:t.phase==="complete"?t.task.slice(0,80):"[Fragment] "+t.task.slice(0,68),body:t.output}})}>
         {t.phase==="complete"?"Save to Notebook":"Save fragment to Notebook"}</button>}
       {t.phase==="failed"&&t.id===prev?.id&&!liveRows.length&&!body&&<button disabled={busy} onClick={revise}>Revise question</button>}
       {live(t)&&<button onClick={()=>req("control",{id:t.id,action:"cancel"})}>Cancel</button>}
      </div>
     </article>
   })}
  </div>
  <form className="composer" onSubmit={send}>
   <div className="chat-memory">
    {prev?.output&&!liveRows.length?<label><input type="checkbox" checked={prior} disabled={busy}
     onChange={e=>choose({id:prev.id,include:e.target.checked})}/>
     {prev.phase==="complete"?"Include previous exchange":"Include previous question and partial reply"}</label>:
     <small>{liveRows.length?"Wait for the current reply":staged?"Local chat · fresh context":"Model unavailable on this computer"}</small>}
    <small aria-live="polite">{!liveRows.length&&prev?.output&&(prior?"One exchange":"Fresh context")}</small>
   </div>
   <textarea ref={editor} maxLength={1200} rows={3} value={body} aria-label="Message" aria-keyshortcuts="Control+Enter"
     placeholder="Ask a local model…" onChange={e=>change(e.target.value)}
     onKeyDown={e=>{if(e.ctrlKey&&e.key==="Enter"&&!e.altKey&&!e.shiftKey&&!e.nativeEvent.isComposing)send(e)}}/>
   <div className="section-line"><small>{body.length>=950?body.length+" / 1,200":"Ctrl + Enter to send · no tools"}</small>
    <button className="primary" disabled={blocked||!body.trim()}>{busy?"Waiting…":"Send"} <Icon name="send" size={16}/></button></div>
  </form>
 </div>;
}
