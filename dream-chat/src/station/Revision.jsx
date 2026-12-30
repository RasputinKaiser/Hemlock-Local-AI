import React,{useId,useMemo,useState} from "react";
import {changedSpan} from "./fileText.js";
import {literalCounts,repeatImpact,validWatch} from "./changeImpact.js";
import {clock,shortDate,models} from "./Kit.jsx";
import "./revision.css";

const literal = value => value.replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,
  c => "\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
const trimAt = (text,start,end) => text.slice(start,end).replace(/^[\udc00-\udfff]|[\ud800-\udbff]$/g,"");
function RepeatImpact({before,after,print,verified}){
 const result=useMemo(()=>repeatImpact(before,after),[before,after]);
 const {lostGroups}=result;
 const changes=result.changes.filter(row=>!(verified&&row.after>0&&row.sentence===verified.phrase&&
   row.before===verified.before&&row.after===verified.after));
 const [phrase,type]=useState(""),[expanded,expand]=useState(false);
 const help=useId(),watch=validWatch(phrase)?literalCounts(before,after,phrase):null;
 return <div className="rev-impact">
    {changes.length>0&&<div className={lostGroups?"rev-risk":"rev-copies"}>
      <strong role={lostGroups?"alert":undefined}>{lostGroups?
       lostGroups===1?"All copies of a repeated sentence disappear":lostGroups+" repeated sentences disappear":
       "Repeated sentences change"}</strong>
      <ul>{changes.slice(0,expanded?changes.length:3).map((r,i)=>
        <li key={i}><span dir="auto">{print(r.sentence)}</span>
          <b>{r.before} <span aria-hidden="true">→</span><span className="rev-for-speech">copies become</span> {r.after}</b>
        </li>)}</ul>
      {changes.length>3&&<button className="as-link" type="button" aria-expanded={expanded}
         onClick={()=>expand(!expanded)}>{expanded?"Show fewer":"Show all "+changes.length+" changes"}</button>}
      <small>Estimated English sentence boundaries. Match an exact phrase below to check wording.</small>
    </div>}
    <details className="rev-watch">
      <summary>Count a phrase in both versions</summary>
      <label>Exact phrase<input value={phrase} onChange={e=>type(e.target.value)} maxLength={320} aria-describedby={help} spellCheck="false"/></label>
      <output>{watch?"Before "+watch.before+" · After "+watch.after:"Enter a phrase to compare counts"}</output>
      <small id={help}>Counts include punctuation, spaces and capital letters. Overlapping matches count once. This check stays on screen.</small>
    </details>
 </div>;
}
export function ChangeView({before,after,left="Saved",right="Proposed",review=false,verified=null}){
 const [showAll,more]=useState(false);
 const {start,line,added,removed}=useMemo(()=>changedSpan(before,after),[before,after]);
 const front=before.slice(0,start),back=before.slice(start+removed.length);
 const trim=front.length>95||back.length>95;
 const pre=!showAll&&front.length>95?"…"+trimAt(front,-95):front;
 const post=!showAll&&back.length>95?trimAt(back,0,95)+"…":back;
 const print=review?literal:x=>x;
 if(line===null)return <p className="rev-match" role="status">These texts are identical.</p>;
 return <section className="revision" aria-label="Text comparison">
   <div className="rev-summary"><strong>First change on line {line}</strong>
    {trim&&<button type="button" className="as-link" aria-expanded={showAll} onClick={()=>more(x=>!x)}>{showAll?"Shorten context":"Show full text"}</button>}</div>
   <RepeatImpact {...{before,after,print,verified}}/>
   <div className="rev-pair">
    <div className="rev-before"><div><strong>{left}</strong><small>{removed.length?removed.length+" removed":"Insertion point"}</small></div>
     <pre dir={review?"ltr":"auto"} tabIndex={0} aria-label={left+" text"}>{print(pre)}{removed?<del>{print(removed)}</del>:<i aria-hidden="true"/>}{print(post)}</pre></div>
    <div className="rev-after"><div><strong>{right}</strong><small>{added.length?added.length+" added":"Deletion point"}</small></div>
     <pre dir={review?"ltr":"auto"} tabIndex={0} aria-label={right+" text"}>{print(pre)}{added?<ins>{print(added)}</ins>:<i aria-hidden="true"/>}{print(post)}</pre></div>
   </div>
   <small>One span from the first to last difference. Counts are UTF-16 units.{review?" Control characters are shown as codes.":""}</small>
 </section>;
}
const stamp=v=>(models[v.source]||v.source||"Local")+" · "+shortDate(v.at)+" "+clock(v.at);
export function RevisionDesk({doc,entry,restore,blocked}){
 const versions=doc.versions,n=versions.length;
 const draft=entry.dirty||entry.base!==n;
 const [base,pick]=useState(draft?n:Math.max(1,n-1)),[target,choose]=useState(draft?"draft":String(n));
 const from=versions[base-1],to=target==="draft"?entry:versions[Number(target)-1];
 const label=target==="draft"?(entry.dirty?"Your draft":"Open v"+entry.base):"v"+target;
 const id=useId();
 if(!from||!to)return <p role="status">The available versions changed. Reopen the comparison.</p>;
 const options=versions.map((v,i)=><option key={i} value={i+1}>v{i+1} · {stamp(v)}</option>).reverse();
 return <section className="revision-desk" aria-label="Saved versions">
   <div className="rev-select">
    <label>Earlier version<select aria-label="Compare from" value={base} onChange={e=>pick(Number(e.target.value))}>{options}</select></label>
    <label>Compare with<select aria-label="Compare with" value={target} onChange={e=>choose(e.target.value)}>
     {draft&&<option value="draft">{entry.dirty?"Your draft":"Open v"+entry.base}</option>}{options}
    </select></label>
   </div>
   <ChangeView before={from.text} after={to.text} left={"v"+base} right={label}/>
   <div className="rev-restore">
     <button type="button" disabled={blocked||base===n&&entry.text===from.text} aria-describedby={id}
       onClick={()=>restore({base:n,name:doc.name,text:from.text,dirty:true})}>Use v{base} as draft</button>
     <small id={id}>Review before saving. A save adds v{n+1} and keeps the originals.</small>
   </div>
   <details><summary>Read saved v{base}</summary><pre dir="auto" tabIndex={0}>{from.text}</pre></details>
 </section>;
}
