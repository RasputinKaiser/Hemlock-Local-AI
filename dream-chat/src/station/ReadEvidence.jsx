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
 const expired=v?.expired??0;
 if(!Number.isSafeInteger(expired)||expired<0||expired>0&&
   (bound!==40||s.excerpts===undefined||expired>=v.items||v.items+v.appended-expired!==40))return false;
 if(v?.field!=="search"||typeof v.term!=="string"||!v.term.trim()||v.term.length>140||
    ![v.from,v.until,v.items,v.appended].every(n=>Number.isSafeInteger(n)&&n>=0)||
    v.items+v.appended-expired>bound||v.until>v.items||v.until-v.from<s.matches)return false;
 return s.coverage==="empty"?v.items===0:
   v.until>v.from&&s.coverage===(v.from===0&&v.until===v.items?"all":"partial");
}
function SearchCheck({value:v,notes,count,locate,busy,call,answer}){
 const records=notes?"notes":"threads";
 const span=v.items===0?"No saved "+records+" to search.":
   v.items===1?"Searched the only saved "+(notes?"note.":"thread."):
   (notes?"Notes ":"Threads ")+(v.from+1)+"–"+v.until+" of "+v.items+" · newest first.";
 const term=JSON.stringify(v.term).replace(/[\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g,
   c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
 return <div className="search-check">
  <strong>Search phrase</strong>
  <code dir="auto">{term}</code>
  <small>{v.expired?"Original search · ":""}{span} {v.appended>0&&<>Excluded {v.appended} newer {v.appended===1?"item":"items"}. </>}
    Case ignored.</small>
  {!!v.expired&&<small>Rechecked {v.items-v.expired} of {v.items} original threads. The oldest {v.expired===1?"thread has":v.expired+" threads have"} expired.
    {" "}{count?"Every displayed match was still available.":"The expired text can’t be checked for matches."}</small>}
  {v.matches?.map(m=>m.excerpt&&<Passage key={m.hit}
    title={"Excerpt "+m.hit+" · "+({title:"Note title",body:"Note text",task:"Request",output:"Reply"})[m.field]}
    text={m.excerpt} answer={answer}/>)}
  {count>0&&<div className="actions flex">
   {Array.from({length:count},(_,i)=>{
     const label=count===1?(notes?"Open note":"Open thread"):"Open match "+(i+1);
     return <button type="button" key={i} aria-disabled={busy} onClick={()=>locate(i+1)}
       aria-label={label+(count>1?(notes?" in Notebook":" in Threads"):"")+" · search result from call "+call}>{label}</button>;
   })}
  </div>}
 </div>;
}
const comparison={same:"Same tool response",changed:"Tool response changed",unknown:"Tool response comparison unavailable"};
function ReturnNote({step}){
 const {call,result}=step.again;
 return <small className="read-comparison" data-result={result}>Same request as call {call}. {comparison[result]}.</small>;
}
function ReadStep({step:s,id,req,answer,open,paired}){
 const [found,show]=useState(null);
 const [busy,setBusy]=useState(false);
 const anchor=useId(),trigger=useRef(null);
 const notes=s.name==="notebook.search";
 const kind=s.field==="note"?"Open note":names[s.name]||(s.field==="task"?"Read saved request":s.field==="output"?"Read saved reply":"Read thread passage");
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
     const matches=search?sameSearch(v,s)&&(s.excerpts===undefined||
       Array.isArray(v.matches)&&v.matches.length===s.matches&&v.matches.every((m,i)=>m.hit===i+1&&
        (notes?["title","body"]:["task","output"]).includes(m.field)&&
        (s.excerpts?typeof m.excerpt==="string"&&m.excerpt.length>0:m.excerpt===undefined))):
       v?.field===s.field&&(s.field==="note"?typeof v.title==="string"&&typeof v.text==="string"&&v.title.length+v.text.length===s.units:preview?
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
    <div className="read-label"><strong>{kind}{s.hit?" · match "+s.hit:""}</strong> · {state}
      {!!s.excerpts&&<small>{s.excerpts===1?"1 excerpt":s.excerpts+" excerpts"} returned</small>}
      <small>{s.seen?"Included in call "+(s.call+1):"No later call verified"}</small>
      {s.again&&!paired&&<ReturnNote step={s}/>}
      {s.replyIsId&&<small>The agent’s whole reply equals one of the result IDs.</small>}
    </div>
    {canCheck&&<button type="button" ref={trigger} aria-expanded={!!found} aria-controls={anchor} aria-disabled={busy}
      aria-label={label+(found===false?" · "+noun:"")+" from call "+s.call} onClick={inspect}>{label}</button>}
   </div>
   {canCheck&&<div className="read-check" id={anchor}>
     <div role="status">{busy?"Checking saved text…":found?
       search?found.expired?"Only the remaining threads could be rechecked.":"Rechecked against the original items.":preview?"Preview matched when checked.":"Matched the saved text at offset "+found.offset:
       found===false?search?"The original search can’t be checked. Saved items may have changed.":"Passage unavailable or changed. No comparison shown.":""}</div>
     {found&&(search?<SearchCheck value={found} notes={notes} count={s.matches} call={s.call} locate={locate} busy={busy} answer={answer}/>:
       s.field==="note"?<div className="passage-preview">
         <Passage title="Note title" text={found.title} answer={answer}/>
         <Passage title="Note text" text={found.text} answer={answer}/>
       </div>:preview?<div className="passage-preview">
       <Passage title={"Saved request · call "+s.call} text={found.request} answer={answer}/>
       {found.reply?<Passage title={"Saved reply preview · call "+s.call} text={found.reply} answer={answer}/>:
         <small>No reply text was included.</small>}
       {found.more&&<small>The saved reply continues beyond the first 1,000 UTF-16 units. This tool returned only the preview.</small>}
     </div>:<Passage title={"Saved passage from call "+s.call} text={found.text} answer={answer}/>)}
     {found&&(!search||!!s.excerpts)&&answer&&<small>This compares the exact wording only. A match can be a coincidence, and a paraphrase can be right.</small>}
   </div>}
 </li>;
}
export function CycleNotice({r,t}){
 const c=r.lookup?.cycle;
 if(!c){
   const last=r.lookup?.reads?.at(-1);
   return last?.again&&r.phase==="pending"&&t.turns?.length===last.call?
     <div className="read-return-live" role="status">Call {last.call} · <ReturnNote step={last}/></div>:null;
 }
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
function ReadList({t,r,req,open}){
 const {reads}=r.lookup,anchor=useId(),menu=useRef(null);
 const [which,select]=useState(0);
 const returns=reads.filter(s=>s.again),active=returns.find(s=>s.call===which);
 const visible=active?reads.filter(s=>s.call===active.call||s.call===active.again.call):reads;
 return <>
   {returns.length>0&&<div className="read-revisits">
     <label>Compare repeated requests
       <select ref={menu} value={active?.call||0} aria-controls={anchor} onChange={e=>select(Number(e.target.value))}>
         <option value={0}>All reads ({reads.length})</option>
         {returns.map(s=><option key={s.call} value={s.call}>Calls {s.again.call} and {s.call}</option>)}
       </select>
     </label>
     <small role="status" aria-atomic="true">{active?
       "Showing calls "+active.again.call+" and "+active.call+". "+comparison[active.again.result]+".":
       returns.length+(returns.length===1?" repeat":" repeats")+". Compare each with its most recent exact match."}</small>
     {active&&<button type="button" onClick={()=>{select(0);menu.current?.focus()}}>Show all reads</button>}
   </div>}
   <ol id={anchor}>{visible.map(s=><ReadStep key={s.call} step={s} paired={!!active} id={t.id} req={req} open={open}
      answer={r.phase==="complete"&&s.seen?t.output:null}/>)}</ol>
 </>;
}
function ForecastCases({query}){
 return <details>
   <summary>Inspect calculation for call {query.call}</summary>
   {query.range.kind==="available"&&<p>Shared range above {query.range.above} and below {query.range.below}.</p>}
   {query.cases.map(c=><div key={c.name}>
      <b>{c.name}</b>
      <span>{c.window?"Target steps "+c.window[0]+"–"+(c.window[1]-1):"Protect the entire draft"}</span>
      <span>{c.firstPossible===null?"No change in the checked steps":
        c.firstCertain===null?"A change is possible from step "+c.firstPossible:
        c.firstCertain===c.firstPossible?"First change at step "+c.firstCertain:
        "First change between steps "+c.firstPossible+" and "+c.firstCertain}</span>
      {c.protectBy&&<span>Above {c.protectBy.strength}, a rival leads at step {c.protectBy.at}.</span>}
      {c.targetFrom&&<span>Target needs at least {c.targetFrom.strength}.</span>}
   </div>)}
   <p>All steps start at 0 and use the original wording. Later scores do not predict a rewritten draft.</p>
 </details>;
}
function ForecastEvidence({proof}){
 if(proof.invalid)return <p className="proof-alert">The saved forecast could not be verified. Check the built-in example again.</p>;
 const delivered=proof.steps.filter(row=>row.seen).length;
 const verdict={blocked:"No strength fits",uncertain:"Unresolved",available:"A strength range fits"};
 const state={early:"earlier text changes","protected-change":"protected text changes",short:"target out of reach",projected:"target reached",uncertain:"uncertain","no-change":"unedited"};
 return <div className="read-forecast" role="group" aria-label="Edit forecast evidence">
    <strong>{delivered===0?"No confirmed forecast in a later call":delivered===1?"One forecast returned to the agent":delivered+" forecasts returned to the agent"}</strong>
    {proof.steps.length>0&&<ul>{proof.steps.map(q=><li key={q.call}>
      <span>Call {q.call} · {q.trace==="maple"?"Maple":"Fictional example"} · Strength {q.strength}</span>
      <span>{verdict[q.kind]} · {state[q.status]}</span>
      <small>{q.seen?"Included in call "+(q.call+1):"No following reply confirmed delivery"}</small>
      <ForecastCases query={q}/>
    </li>)}</ul>}
    <p>Check the answer against the forecast. No weights changed and no new draft was generated.</p>
 </div>;
}
export function ReadEvidence({t,r,req,open}){
 if(t.forecast)return <ForecastEvidence proof={t.forecast}/>;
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
   {p.guide&&<small>{p.guide==="qwen-focused-v1"?"Focused lookup":"Qwen lookup"} · {p.notes?"Notes":"History"} · experimental</small>}
   <div className="read-heading"><Icon name={none?"warning":"search"} size={17}/><strong>{label}</strong></div>
   {p.reads.length>0&&<ReadList key={t.id} {...{t,r,req,open}}/>}
   <small>{why}</small>
   {p.delivered===0&&<div className="read-help">
    {p.notes&&<button type="button" aria-haspopup="dialog" onClick={()=>open("notebook",{findSaved:true})}>Find a note</button>}
    {p.threads&&<button type="button" aria-haspopup="dialog" onClick={()=>open("threads",{findSaved:true})}>Find a thread</button>}
   </div>}
 </div>;
}
