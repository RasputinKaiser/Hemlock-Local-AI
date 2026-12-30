import React,{useId,useState} from "react";
import {Icon} from "../components/Icons.jsx";
import "./readEvidence.css";

const names={
 "notebook.list":"List notes","notebook.read":"Read note","notebook.search":"Search notes",
 "threads.list":"List threads","threads.search":"Search threads","threads.read":"Read thread preview"
};
function Passage({title,text,answer}){
 const at=answer?text.indexOf(answer):-1;
 return <div className="passage-part">
   <strong>{title}</strong>
   {answer&&<small>{at<0?"No exact match for the agent’s reply":"Exact reply text found · first occurrence highlighted"}</small>}
   <pre dir="auto" tabIndex={0} aria-label={title}>{at<0?text:
    <>{text.slice(0,at)}<mark>{answer}</mark>{text.slice(at+answer.length)}</>}</pre>
 </div>;
}
function ReadStep({step:s,id,req,answer}){
 const [found,show]=useState(null);
 const [busy,setBusy]=useState(false);
 const anchor=useId();
 const kind=names[s.name]||(s.field==="task"?"Read saved request":s.field==="output"?"Read saved reply":"Read thread passage");
 const preview=s.field==="preview";
 const state=s.status==="failed"?"Tool failed":s.status==="preview"?"Truncated result":
   s.matches!=null?s.matches+(s.matches===1?" match":" matches")+" on this page":
   preview?s.replyUnits?s.replyUnits.toLocaleString()+" UTF-16 units in reply":"Request only":
   s.units?s.units.toLocaleString()+" UTF-16 units":"List returned";
 const inspect=async()=>{
   if(busy)return;
   if(found){show(null);return}
   setBusy(true);
   try{
     const v=await req("lookup-source",{id,call:s.call},{inline:true});
     const matches=v?.field===s.field&&(preview?
       typeof v.request==="string"&&typeof v.reply==="string"&&v.request.length===s.requestUnits&&
       v.reply.length===s.replyUnits&&typeof v.more==="boolean":typeof v.text==="string"&&v.text.length===s.units);
     show(matches?v:false);
   }catch{show(false)}
   finally{setBusy(false)}
 };
 const label=found?preview?"Hide preview":"Hide passage":found===false?"Check again":preview?"Check preview":"Check passage";
 return <li>
   <div className="read-line">
    <span className="read-number" aria-label={"Call "+s.call} role="img">{s.call}</span>
    <div className="read-label"><strong>{kind}</strong> · {state}
      <small>{s.seen?"Included in call "+(s.call+1):"No later call verified"}</small>
      {s.replyIsId&&<small>The agent’s whole reply equals one of the result IDs.</small>}
    </div>
    {s.hasSource&&<button type="button" aria-expanded={!!found} aria-controls={anchor} aria-disabled={busy}
      aria-label={label+" from call "+s.call} onClick={inspect}>{label}</button>}
   </div>
   {s.hasSource&&<div className="read-check" id={anchor}>
     <div role="status">{busy?"Checking saved text…":found?
       preview?"Preview matched when checked.":"Matched the saved text at offset "+found.offset:
       found===false?"Passage unavailable or changed. No comparison shown.":""}</div>
     {found&&(preview?<div className="passage-preview">
       <Passage title={"Saved request · call "+s.call} text={found.request} answer={answer}/>
       {found.reply?<Passage title={"Saved reply preview · call "+s.call} text={found.reply} answer={answer}/>:
         <small>No reply text was included.</small>}
       {found.more&&<small>The saved reply continues beyond the first 1,000 UTF-16 units. This tool returned only the preview.</small>}
     </div>:<Passage title={"Saved passage from call "+s.call} text={found.text} answer={answer}/>)}
     {found&&answer&&<small>This compares the exact wording only. A match can be a coincidence, and a paraphrase can be right.</small>}
   </div>}
 </li>;
}
export function CycleNotice({r,t}){
 const c=r.lookup?.cycle;
 if(!c)return null;
 const paused=r.phase==="pending"&&t.paused&&!t.inheritedPause&&c.paused&&t.turns?.length===c.last;
 return <div className="read-cycle" role="status">
   <strong><Icon name={paused?"pause":"warning"} size={18}/>{paused?"Paused after repeated reads":"Same "+(c.tools.length===2?"two reads":"read")+" three times"}</strong>
   <span>Calls {c.first}–{c.last} · <code>{c.tools.map((name,i)=>{
     const [app,verb]=name.split(".");
     return <React.Fragment key={i}>{i>0?" → ":""}{app}.<wbr/>{verb}</React.Fragment>;
   })}</code></span>
   <span>The arguments and tool results matched each time.{paused?" Resume to continue without another automatic pause, or cancel.":c.paused?" The task paused once.":""}</span>
 </div>;
}

export function ReadEvidence({t,r,req,open}){
 const p=r.lookup;
 if(!p)return r.flags.includes("lookupUnknown")?
   <p className="proof-alert">Read record incomplete. Check the raw replies and original sources.</p>:null;
 const none=r.flags.includes("noLookup");
 const indexOnly=!p.bodies&&p.reads.some(s=>s.matches&&s.seen);
 const why=indexOnly?"Search gave the agent a location. No separate text page came back from that source.":
   none?"The agent replied without calling a tool. Check the source before relying on its answer.":
   p.reads.length?"A later call counts only if it returned a response. Check the answer against the original text.":
   p.delegations?"No direct lookup here. Check the subagents’ own records.":"No note or thread lookup was recorded for this task.";
 const label=none?"No tool call":
   p.bodies===1?p.delivered?"Source text included":"Source text returned only":
   p.bodies?p.delivered+" of "+p.bodies+" text results included":
   indexOnly?"Search matches without a text page":p.reads.length?"No text page returned":"Read record";
 return <div role="group" aria-label="Note and thread reads" className={"read-proof"+(none?" read-empty":"")}>
   <CycleNotice r={r} t={t}/>
   {p.guide&&<small>Qwen lookup · {p.notes?"Notes":"History"} · experimental</small>}
   <div className="read-heading"><Icon name={none?"warning":"search"} size={17}/><strong>{label}</strong></div>
   {p.reads.length>0&&<ol>{p.reads.map(s=><ReadStep key={s.call} step={s} id={t.id} req={req}
      answer={r.phase==="complete"&&s.seen?t.output:null}/>)}</ol>}
   <small>{why}</small>
   {p.delivered===0&&<div className="read-help">
    {p.notes&&<button type="button" aria-haspopup="dialog" onClick={()=>open("notebook",{findSaved:true})}>Find a note</button>}
    {p.threads&&<button type="button" aria-haspopup="dialog" onClick={()=>open("threads",{findSaved:true})}>Find a thread</button>}
   </div>}
 </div>;
}
