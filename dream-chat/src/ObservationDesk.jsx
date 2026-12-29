import React,{useEffect,useRef,useState} from "react";
import "./observationDesk.css";
const when=x=>!x?"Time not recorded":Number.isNaN(Date.parse(x))?"Time not recorded":new Intl.DateTimeFormat(undefined,{dateStyle:"short",timeStyle:"medium"}).format(new Date(x));
const count=x=>Number.isFinite(x)?new Intl.NumberFormat().format(x):"Not recorded";
const names={overview:"Run summary",transcript:"Verbatim transcripts",journal:"Recorded telemetry",scratch:"Scratchpad"};
function Scratchpad({thread}){
 const key=thread?"hemlock-scratchpad-v1:"+thread:null;
 const [status,setStatus]=useState("");
 const [text,setText]=useState(()=>{try{return key?localStorage.getItem(key)||"":"";}catch{return "";}});
 const limit=16000;
 return <div><h3>Scratchpad</h3><p>Write working notes for this thread. These notes stay local and are not added to prompts or training. This isn’t a record of internal model reasoning.</p>{key?<><label htmlFor="observation-scratchpad">Assumptions, decisions, and next steps</label><textarea id="observation-scratchpad" value={text} maxLength={limit} rows={7} onChange={event=>{const next=event.target.value;setText(next);try{localStorage.setItem(key,next);setStatus("Saved locally.");}catch{setStatus("Could not save. Copy these notes before closing the window.");}}}/><small role="status">{status||"Notes save as you type."} {count(text.length)} / {count(limit)} characters</small></>:<p>Select a project thread to save notes.</p>}</div>;
}
const tone=x=>typeof x==="string"?x.replaceAll("_"," "):"not recorded";
export function ObservationDesk({ctx}) {
 const [view,setView]=useState("overview"),[visible,setVisible]=useState(20);
 const [pages,setPages]=useState([]),[cursor,setCursor]=useState(null),[fetched,setFetched]=useState(false),[pending,setPending]=useState(false),[error,setError]=useState(""),[skipped,setSkipped]=useState(0);
 const callBusy=useRef(false);
 const [follow,setFollow]=useState(false);
 const messages=(ctx.messages||[]).filter(row=>(row.role==="user"||row.role==="assistant")&&row.kind!=="host-footnote"&&typeof row.content==="string");
 const lastModel=[...messages].reverse().find(row=>row.role==="assistant");
 const usage=lastModel?.telemetry?.usage||{};
 const active=Boolean(ctx.commandBusy||ctx.isThinking||ctx.isDreaming||ctx.liveStream);
 const latest=ctx.events?.at(-1);
 const eventApi=window.mapleDesktop?.observability?.events;
 async function load(fresh){
   if(callBusy.current||!eventApi)return;
   callBusy.current=true;setPending(true);setError("");
   try{
    const value=await eventApi({before:fresh?null:cursor});
    setPages(prev=>fresh?value.items:[...prev,...value.items]);
    setCursor(value.before);setSkipped(n=>fresh?value.skipped:n+value.skipped);setFetched(true);
   }catch{setError("Couldn’t read the local event journal. Try again.");}
   finally{callBusy.current=false;setPending(false);}
 }
 useEffect(()=>{
   if(!follow||view!=="journal")return;
   const timer=setInterval(()=>void load(true),3000);
   return ()=>clearInterval(timer);
 },[follow,view,eventApi]);
 function select(tab){setView(tab);if(tab==="journal"&&!fetched)void load(true);}
 return <section className="observation-desk" aria-label="Session monitor">
   <div role="group" className="observation-switch" aria-label="Monitor view">{Object.entries(names).map(([id,label])=><button type="button" key={id} aria-pressed={view===id} onClick={()=>select(id)}>{label}</button>)}</div>
   {view==="overview"&&<div>
    <h3>Run summary <small>From recorded state</small></h3>
    <dl className="observation-summary">
      <div><dt>Run state</dt><dd>{active?"Working":tone(ctx.task?.status||"idle")}</dd></div>
      <div><dt>Conversation</dt><dd>{count(messages.length)} messages in this thread view</dd></div>
      <div><dt>Latest event</dt><dd>{latest?.type||"None recorded"}</dd></div>
      <div><dt>Model</dt><dd dir="auto">{lastModel?.model||"Not recorded"}</dd></div>
      <div><dt>Last input tokens</dt><dd>{count(usage.prompt_tokens??lastModel?.telemetry?.promptTokens)}</dd></div>
      <div><dt>Last output tokens</dt><dd>{count(usage.completion_tokens??lastModel?.telemetry?.completionTokens)}</dd></div>
    </dl>
    <p>Summaries describe the recorded run. Messages and receipts stay separate.</p>
   </div>}
   {view==="transcript"&&<div>
    <h3>Verbatim transcripts</h3><p>Visible user and model text, in order. Host summaries and internal reasoning are not copied into this view.</p>
    {!messages.length&&<p>No messages in the current conversation.</p>}
    {messages.slice(-visible).map((m,i)=><article className="observation-record" key={m.id||i}>
      <header><strong>{m.role==="user"?"You":"Model"}</strong><time>{when(m.createdAt)}</time>{(m.streaming||m.partial)&&<small>{m.streaming?"Streaming":"Interrupted"}</small>}</header>
      <pre dir="auto">{m.content}</pre>
    </article>)}
    {visible<messages.length&&<button type="button" onClick={()=>setVisible(n=>n+20)}>Show earlier messages</button>}
   </div>}
   {view==="scratch"&&<Scratchpad key={ctx.activeThreadId||"no-thread"} thread={ctx.activeThreadId}/>}
   {view==="journal"&&<div aria-busy={pending}>
    <h3>Recorded telemetry</h3><p>Current local session journal. Expand any entry to inspect its recorded fields. Sensitive fields are masked; large previews may be capped. No data is sent anywhere.</p>
    {!eventApi&&<p>Available in the desktop app.</p>}
    {eventApi&&<div className="observation-switch"><button type="button" disabled={pending} onClick={()=>load(true)}>{pending?"Reading journal…":"Refresh latest events"}</button><button type="button" aria-pressed={follow} onClick={()=>{setFollow(x=>!x);if(!follow)void load(true);}}>{follow?"Pause live refresh":"Follow live"}</button></div>}
    {error&&<p role="status">{error}</p>}
    {skipped>0&&<p>{count(skipped)} unreadable entries skipped.</p>}
    {fetched&&!pending&&!pages.length&&<p>No recorded events on this page.</p>}
    {pages.map(({lineOffset,event})=><details className="observation-record" key={lineOffset}><summary>
      <strong>{event.type}</strong> <span>{tone(event.status)}</span> <time>{when(event.createdAt)}</time>
    </summary><pre>{JSON.stringify(event,null,2)}</pre></details>)}
    {cursor!==null&&<button type="button" disabled={pending} onClick={()=>{setFollow(false);void load(false);}}>Load older events</button>}
   </div>}
 </section>;
}
