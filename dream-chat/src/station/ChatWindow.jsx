import {ReplyReader} from "./Reader.jsx";
import React,{useEffect,useState,useRef,useLayoutEffect,useSyncExternalStore} from "react";
import {Icon} from "../components/Icons.jsx";
import {models} from "./Kit.jsx";
import {taskOutcome} from "./taskOutcome.js";
import {FailureNote} from "./FailureNote.jsx";
import {ReplyCheck} from "./ReplyCheck.jsx";
import {chatKey} from "./sessionDrafts.js";
import {ChatDrafts} from "./ChatDrafts.jsx";
import "./chat.css";

const context={fresh:"Fresh context",previous:"Previous exchange included",partial:"Previous fragment included"};
export function ChatWindow({s,req,open,ModelChoice,live,chatDrafts:store,jump,consumed}){
 const {agent,thread}=s.chat;
 const rows=useSyncExternalStore(store.subscribe,store.snapshot);
 const [show,browse]=useState(false),[choices,setChoices]=useState({}),[target,restore]=useState(null);
 const editor=useRef(null),log=useRef(null),link=useRef(null);
 const slot=chatKey(agent,thread),draft=rows.find(d=>d.key===slot),body=draft?.text||"";
 const busy=rows.some(d=>d.busy);
 const previousSlot=useRef(slot);
 useLayoutEffect(()=>{
   if(previousSlot.current!==slot){previousSlot.current=slot;browse(false)}
 },[slot]);
 useLayoutEffect(()=>{
   if(jump?.unsent){consumed(jump);restore(null);browse(true)}
   if(jump?.compose){consumed(jump);restore(slot)}
 },[jump,consumed,slot]);
 useLayoutEffect(()=>{
   if(!target||s.focus!=="chat")return;
   if(target===slot||target==="back"){
     browse(false);
     if(show)return;
     const node=target==="back"&&link.current||editor.current;
     node?.focus({preventScroll:true});
     if(node&&node===editor.current){
       const form=node.form,box=form.closest(".window-body");
       (form.offsetHeight<=box.clientHeight-20?form:node).scrollIntoView({block:"center"});
     }else node?.scrollIntoView({block:"nearest"});
     restore(null);
   }
 },[target,s.focus,show,slot]);
 const edit=async(row,stale)=>{
   if(busy)return;
   const item=stale?store.fresh(row):row;
   if(!item)return;
   if(item.key!==slot&&!await req("chat",{agent:item.agent,thread:item.thread}))return;
   restore(item.key);
 };
 const saved=s.archive.filter(t=>t.mode==="chat"&&t.agent===agent&&t.thread===thread);
 const liveRows=s.agentPool.filter(t=>t.mode==="chat"&&t.agent===agent&&t.thread===thread&&live(t));
 const prev=saved.at(-1);
 const choice=choices[slot];
 // Never opt a recovered draft into a newer exchange, or into one the
 // user excluded before closing the window. Confirm it again here.
 const prior=!!prev?.output&&(choice?.id===prev.id?choice.include:!draft&&prev.phase==="complete");
 const choose=include=>setChoices(prevChoices=>({...prevChoices,[slot]:{id:prev?.id,include}}));
 function change(text){
   if(busy)return;
   if(text){
     if(!draft||prev?.id!==choice?.id)choose(prior);
     store.put(slot,{agent,thread,text},draft);
   }else store.drop(draft);
 }
 const staged=s.catalog.some(m=>m.id===agent&&m.staged);
 const expired=!!thread&&!prev&&!liveRows.length;
 const blocked=busy||expired||!!liveRows.length||s.mode==="panel"||!staged;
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
 },[slot,prev?.id,liveRows.length,show]);
 async function send(e){
   e.preventDefault();
   if(!body.trim()||blocked)return;
   await store.review(draft,()=>req("start",{mode:"chat",agent,task:body,permissions:[],continueId:prev?.id,
     ...(prev?{usePrevious:prior}:{})}));
 }
 function revise(){
   if(!prev||body||busy)return;
   change(prev.task);choose(false);
   requestAnimationFrame(()=>{editor.current?.focus();editor.current?.select()});
 }
 if(show)return <ChatDrafts {...{s,rows,store,slot,edit}} back={()=>restore("back")}/>;
 return <div className="page chat-page">
  <h1 className="launcher-read">Chat with {models[agent]}</h1>
  <div className="chat-nav">
   <ModelChoice {...{s,agent}} setAgent={id=>{if(id!==agent&&!busy)req("chat",{agent:id})}}/>
   <div className="actions">
     {rows.length>0&&<button ref={link} className="unsent-link" aria-keyshortcuts="Control+Shift+M" title="Unsent messages · Ctrl + Shift + M" onClick={()=>browse(true)}>Unsent ({rows.length})</button>}
     <button className="as-link" onClick={()=>open("threads")}>History</button>
     <button onClick={()=>req("chat",{agent})} disabled={busy||!thread}>New chat</button></div>
  </div>
  <div ref={log} className="conversation" role="log" tabIndex={0} aria-label="Conversation" aria-relevant="additions">
   {!saved.length&&!liveRows.length&&<div className="empty"><h2>Chat with {models[agent]}</h2><p>{staged?"You’ll review the request before a model starts.":"Choose an available model to start."} Sent messages stay in this profile.</p></div>}
   {[...saved,...liveRows].map(t=>{
     const r=taskOutcome(t);
     return <article key={t.id}>
      <div className="bubble" dir="auto"><span className="launcher-read">You </span>{t.task}</div>
      <div className="chat-author"><strong>{models[agent]}</strong>
       <small>{t.phase}{r.chatContext?" · "+context[r.chatContext]:""}</small>
       {t.output&&!live(t)&&<ReplyReader task={t} who={models[agent]} kind="Chat"/>}</div>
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
   {expired&&<p className="past-chat" role="status">
     This conversation left history. {draft?<button type="button" onClick={()=>browse(true)}>Review unsent message</button>:
        <button type="button" disabled={busy} onClick={()=>req("chat",{agent})}>Start a fresh chat</button>}
   </p>}
   <div className="chat-memory">
    {prev?.output&&!liveRows.length?<label><input type="checkbox" checked={prior} disabled={busy}
     onChange={e=>choose(e.target.checked)}/>
     {prev.phase==="complete"?"Include previous exchange":"Include previous question and partial reply"}</label>:
     <small>{liveRows.length?"Wait for the current reply":expired?"History unavailable":staged?"Local chat · fresh context":"Model unavailable on this computer"}</small>}
    <small aria-live="polite">{!liveRows.length&&prev?.output&&(prior?"One exchange":"Fresh context")}</small>
   </div>
   <textarea ref={editor} readOnly={busy||expired} dir="auto" maxLength={1200} rows={3} value={body} aria-label="Message" aria-keyshortcuts="Control+Enter Control+L"
     placeholder="Ask a local model…" onChange={e=>change(e.target.value)}
     onKeyDown={e=>{if(e.ctrlKey&&e.key==="Enter"&&!e.altKey&&!e.shiftKey&&!e.metaKey&&!e.nativeEvent.isComposing)send(e)}}/>
   <div className="section-line"><small>{body.length>=950?body.length+" / 1,200":"Ctrl + Enter to send · no tools"}</small>
    <button className="primary" disabled={blocked||!body.trim()}>{busy?"Waiting…":"Send"} <Icon name="send" size={16}/></button></div>
  </form>
 </div>;
}
