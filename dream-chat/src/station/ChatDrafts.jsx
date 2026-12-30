import React,{useLayoutEffect,useRef,useState} from "react";
import {ModelIcon,models} from "./Kit.jsx";
import {chatKey} from "./sessionDrafts.js";

export function ChatDrafts({s,rows,store,slot,back,edit}){
 const [pending,ask]=useState(null),[notice,say]=useState("");
 const heading=useRef(null),cancel=useRef(null),discard=useRef(new Map());
 useLayoutEffect(()=>{heading.current?.focus()},[]);
 useLayoutEffect(()=>{if(pending)cancel.current?.focus()},[pending]);
 const close=()=>{
   ask(null);requestAnimationFrame(()=>discard.current.get(pending.key)?.focus());
 };
 function remove(row){
   if(!store.drop(row))return;
   ask(null);say("Draft discarded.");
   heading.current?.focus();
 }
 const active=rows.some(row=>row.busy);
 return <div className="page chat-drafts" onKeyDown={e=>{
   if(e.nativeEvent.isComposing||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
   if(!pending&&(e.target===heading.current||e.target.matches("li .primary"))){
     const buttons=[...e.currentTarget.querySelectorAll("li .primary:not(:disabled)")];
     const at=buttons.indexOf(e.target),last=buttons.length-1;
     const next={Home:0,End:last,ArrowDown:at+1,ArrowUp:at<0?last:at-1}[e.key];
     if(Number.isInteger(next)&&buttons.length){
       e.preventDefault();buttons[(next+buttons.length)%buttons.length].focus();return;
     }
   }
   if(e.key==="Escape"){
     e.preventDefault();e.stopPropagation();if(pending)close();else back();
   }
 }}>
   <div className="page-head">
     <h1 tabIndex={-1} aria-describedby="unsent-help" ref={heading}>Unsent messages</h1>
     <button onClick={back}>Back to chat</button>
   </div>
   <p>Closing Chat keeps these drafts. Quitting or reloading HemlockOS clears them. Models see only what you send.</p>
   <small id="unsent-help">{rows.length>0&&"↑ and ↓ choose a draft. Enter resumes it. "}Esc returns to Chat.</small>
   <div role="status">{notice}</div>
   {!rows.length?<p>No unsent messages.</p>:<ol>
     {rows.map((row,i)=>{
       const inHistory=s.archive.some(t=>t.mode==="chat"&&t.agent===row.agent&&t.thread===row.thread);
       const stale=row.thread&&!inHistory;
       const occupied=stale&&rows.some(d=>d.key===chatKey(row.agent,null));
       const model=models[row.agent],where=stale?"History expired":row.thread?"Follow-up":"New chat";
       const label=stale?"Move to new chat":"Resume";
       const id=model+" draft "+(i+1)+" · "+where;
       return <li key={row.key}>
         <div className="draft-heading"><ModelIcon id={row.agent}/><strong>{model}</strong><small>
           {row.busy?"Waiting for approval":where+(row.key===slot?" · current":"")}</small></div>
         <pre tabIndex={0} dir="auto" aria-label={id}>{row.text}</pre>
         {stale&&<small>{occupied?"Finish or discard the new "+model+" draft before moving this one.":
           "The original conversation left history. You can continue with this text in a fresh chat."}</small>}
         {pending===row?<div className="actions flex" role="group" aria-label={"Discard "+id+"?"}>
            <strong>Discard this draft?</strong>
            <button ref={cancel} onClick={close}>Keep draft</button>
            <button onClick={()=>remove(row)} disabled={row.busy}>Discard draft</button>
         </div>:<div className="actions flex">
           <button className="primary" disabled={active||!!occupied} aria-label={label+" · "+id}
             onClick={()=>edit(row,stale)}>{label}</button>
           <button className="as-link" disabled={row.busy} aria-label={"Discard · "+id}
             ref={el=>{if(el)discard.current.set(row.key,el);else discard.current.delete(row.key)}}
             onClick={()=>ask(row)}>Discard</button>
         </div>}
       </li>;
     })}
   </ol>}
 </div>;
}
