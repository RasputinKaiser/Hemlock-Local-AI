import React,{useId,useRef,useState} from "react";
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
const matchText=n=>n+(n===1?" match":" matches");
function searchSummary(s){
 if(s.coverage==="empty")return "Collection was empty";
 if(s.coverage==="all")return matchText(s.matches)+" · full search";
 return matchText(s.matches)+" on this page"+(s.coverage==="partial"?" · partial search":"");
}
function sameSearch(v,s){
 const bound=s.name==="notebook.search"?100:40;
 if(v?.field!=="search"||typeof v.term!=="string"||!v.term.trim()||v.term.length>140||
    ![v.from,v.until,v.items,v.appended].every(n=>Number.isSafeInteger(n)&&n>=0)||
    v.items+v.appended>bound||v.until>v.items||v.until-v.from<s.matches)return false;
 return s.coverage==="empty"?v.items===0:
   v.until>v.from&&s.coverage===(v.from===0&&v.until===v.items?"all":"partial");
}
function SearchCheck({value:v,notes,count,locate,busy,call}){
 const records=notes?"notes":"threads";
 const span=v.items===0?"No saved "+records+" to search.":
   v.items===1?"Searched the only saved "+(notes?"note.":"thread."):
   (notes?"Notes ":"Threads ")+(v.from+1)+"–"+v.until+" of "+v.items+" · newest first.";
 const term=JSON.stringify(v.term).replace(/[\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g,
   c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
 return <div className="search-check">
  <strong>Search phrase</strong>
  <code dir="auto">{term}</code>
  <small>{span} {v.appended>0&&<>Excluded {v.appended} newer {v.appended===1?"item":"items"}. </>}
    Case ignored.</small>
  {count>0&&<div className="actions flex">
   {Array.from({length:count},(_,i)=>{
     const label=count===1?(notes?"Open note":"Open thread"):"Open match "+(i+1);
     return <button type="button" key={i} aria-disabled={busy} onClick={()=>locate(i+1)}
       aria-label={label+(count>1?(notes?" in Notebook":" in Threads"):"")+" · search result from call "+call}>{label}</button>;
   })}
  </div>}
 </div>;
}
function ReadStep({step:s,id,req,answer,open}){
 const [found,show]=useState(null);
 const [busy,setBusy]=useState(false);
 const anchor=useId(),trigger=useRef(null);
 const notes=s.name==="notebook.search";
 const kind=names[s.name]||(s.field==="task"?"Read saved request":s.field==="output"?"Read saved reply":"Read thread passage");
 const preview=s.field==="preview",search=!!s.coverage,canCheck=search||s.hasSource;
 const state=s.status==="failed"?"Tool failed":s.status==="preview"?"Truncated result":
   s.matches!=null?searchSummary(s):
   preview?s.replyUnits?s.replyUnits.toLocaleString()+" UTF-16 units in reply":"Request only":
   s.units?s.units.toLocaleString()+" UTF-16 units":"List returned";
 const inspect=async()=>{
   if(busy)return;
   if(found){show(null);return}
   setBusy(true);
   try{
     const v=await req("lookup-source",{id,call:s.call,...(search?{kind:"search"}:{})},{inline:true});
     const matches=search?sameSearch(v,s):v?.field===s.field&&(preview?
       typeof v.request==="string"&&typeof v.reply==="string"&&v.request.length===s.requestUnits&&
       v.reply.length===s.replyUnits&&typeof v.more==="boolean":typeof v.text==="string"&&v.text.length===s.units);
     show(matches?v:false);
   }catch{show(false)}
   finally{setBusy(false)}
 };
 const locate=async match=>{
   if(busy)return;
   setBusy(true);
   try{
     const target=await req("lookup-source",{id,call:s.call,kind:"search",match},{inline:true});
     if(!target?.id||!target.hit)throw Error("No matching item");
     const jump=notes?{note:target.id}:{record:target.id};
     await open(notes?"notebook":"threads",{...jump,hit:target.hit});
   }catch{show(false);trigger.current?.focus()}
   finally{setBusy(false)}
 };
 const noun=search?"search":preview?"preview":"passage";
 const label=found?"Hide "+noun:found===false?"Check again":"Check "+noun;
 return <li>
   <div className="read-line">
    <span className="read-number" aria-label={"Call "+s.call} role="img">{s.call}</span>
    <div className="read-label"><strong>{kind}</strong> · {state}
      <small>{s.seen?"Included in call "+(s.call+1):"No later call verified"}</small>
      {s.replyIsId&&<small>The agent’s whole reply equals one of the result IDs.</small>}
    </div>
    {canCheck&&<button type="button" ref={trigger} aria-expanded={!!found} aria-controls={anchor} aria-disabled={busy}
      aria-label={label+(found===false?" · "+noun:"")+" from call "+s.call} onClick={inspect}>{label}</button>}
   </div>
   {canCheck&&<div className="read-check" id={anchor}>
     <div role="status">{busy?"Checking saved text…":found?
       search?"Rechecked against the original items.":preview?"Preview matched when checked.":"Matched the saved text at offset "+found.offset:
       found===false?search?"The original search can’t be checked. Saved items may have changed.":"Passage unavailable or changed. No comparison shown.":""}</div>
     {found&&(search?<SearchCheck value={found} notes={notes} count={s.matches} call={s.call} locate={locate} busy={busy}/>:preview?<div className="passage-preview">
       <Passage title={"Saved request · call "+s.call} text={found.request} answer={answer}/>
       {found.reply?<Passage title={"Saved reply preview · call "+s.call} text={found.reply} answer={answer}/>:
         <small>No reply text was included.</small>}
       {found.more&&<small>The saved reply continues beyond the first 1,000 UTF-16 units. This tool returned only the preview.</small>}
     </div>:<Passage title={"Saved passage from call "+s.call} text={found.text} answer={answer}/>)}
     {found&&!search&&answer&&<small>This compares the exact wording only. A match can be a coincidence, and a paraphrase can be right.</small>}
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

export function onlyEmptySearches(p){
 return !p.other&&!p.delegations&&p.reads.length>0&&p.reads.every(s=>s.seen&&s.coverage==="all"&&s.matches===0);
}
export function ReadEvidence({t,r,req,open}){
 const p=r.lookup;
 if(!p)return r.flags.includes("lookupUnknown")?
   <p className="proof-alert">Read record incomplete. Check the raw replies and original sources.</p>:null;
 const none=r.flags.includes("noLookup");
 const indexOnly=!p.bodies&&p.reads.some(s=>s.matches&&s.seen);
 const noHits=onlyEmptySearches(p);
 const why=noHits?"Check the phrase. Different wording may still find a match.":indexOnly?"Search gave the agent a location. No separate text page came back from that source.":
   none?"The agent replied without calling a tool. Check the source before relying on its answer.":
   p.reads.length?"A later call counts only if it returned a response. Check the answer against the original text.":
   p.delegations?"No direct lookup here. Check the subagents’ own records.":"No note or thread lookup was recorded for this task.";
 const label=none?"No tool call":noHits?"No matching items":
   p.bodies===1?p.delivered?"Source text included":"Source text returned only":
   p.bodies?p.delivered+" of "+p.bodies+" text results included":
   indexOnly?"Search matches without a text page":p.reads.length?"No text page returned":"Read record";
 return <div role="group" aria-label="Note and thread reads" className={"read-proof"+(none?" read-empty":"")}>
   <CycleNotice r={r} t={t}/>
   {p.guide&&<small>Qwen lookup · {p.notes?"Notes":"History"} · experimental</small>}
   <div className="read-heading"><Icon name={none?"warning":"search"} size={17}/><strong>{label}</strong></div>
   {p.reads.length>0&&<ol>{p.reads.map(s=><ReadStep key={t.id+":"+s.call} step={s} id={t.id} req={req} open={open}
      answer={r.phase==="complete"&&s.seen?t.output:null}/>)}</ol>}
   <small>{why}</small>
   {p.delivered===0&&<div className="read-help">
    {p.notes&&<button type="button" aria-haspopup="dialog" onClick={()=>open("notebook",{findSaved:true})}>Find a note</button>}
    {p.threads&&<button type="button" aria-haspopup="dialog" onClick={()=>open("threads",{findSaved:true})}>Find a thread</button>}
   </div>}
 </div>;
}
