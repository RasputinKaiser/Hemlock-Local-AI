import React,{useEffect,useLayoutEffect,useRef,useState} from "react";
import {models,ModelIcon,clock,shortDate} from "./Kit.jsx";
import {taskOutcome} from "./taskOutcome.js";
import {FailureNote} from "./FailureNote.jsx";
import {attachment,budget} from "./attachment.js";
import {findSpans} from "./fileText.js";
import "./reviews.css";

const ask="Use files.read to read the saved file. Is a repeated phrase intentional? Quote the passage and explain what you would keep or change. Point out any uncertainty.";
const quick="Review the attached draft as text. Is a repeated phrase intentional? Quote one exact passage in double quotes, explain what you would keep or change and flag any uncertainty.";
const saved=doc=>({name:doc.name,version:doc.versions.length});
const closed=t=>["complete","failed","cancelled"].includes(t.phase);
function moveTo(ref){ref.current?.focus();ref.current?.scrollIntoView({block:"nearest"})}

export function ReviewForm({s,doc,req,open,back,initial}){
 const [direct,attach]=useState(initial==="direct");
 const [mode,change]=useState("models"),[custom,write]=useState(null);
 const question=custom??(direct?quick:ask);
 const [readers,setReaders]=useState([]),[docs,setDocs]=useState([]),[structured,configure]=useState(false);
 const [asking,submit]=useState(false),[notice,tell]=useState("");
 const title=useRef(null),button=useRef(null);
 useLayoutEffect(()=>moveTo(title),[]);
 const compare=mode==="models",staged=id=>s.catalog.some(m=>m.id===id&&m.staged);
 const agents=compare?readers:readers.slice(0,1),files=[saved(doc),...(compare?[]:docs)];
 const other=s.documents.filter(d=>d.name!==doc.name);
 const stale=files.find(f=>s.documents.find(d=>d.name===f.name)?.versions.length!==f.version);
 const packets=direct?files.map(f=>({...f,...attachment(question,f.name,f.version,
   s.documents.find(d=>d.name===f.name)?.versions[f.version-1]?.text)})):[];
 const issue=packets.find(f=>f.error);
 const blocked=s.mode!=="idle"||s.agentPool.some(t=>!closed(t));
 const hint=stale?"Select the new version of "+stale.name+" before starting.":
   blocked?"Wait for the current local work to finish.":
   issue?issue.name+" · "+issue.error:
   agents.some(id=>!staged(id))?"A selected model is no longer staged.":
   agents.length<(compare&&!direct?2:1)?compare?direct?"Choose at least one reader.":"Choose two or three staged models.":"Choose one staged model.":
   !compare&&docs.length===0?"Choose at least one additional file.":
   !question.trim()?"Enter a question for the readers.":"";
 const launch=async e=>{
   e.preventDefault();
   if(hint||asking)return;
   submit(true);tell("");
   const reviews=await req("review-set",{agents,files,task:question,studyProfile:!direct&&structured,...(direct?{delivery:"direct"}:{})});
   submit(false);
   if(reviews)open("threads",{reviews});
   else{
     tell("No reviews started. Check the selection or try again.");
     requestAnimationFrame(()=>moveTo(button));
   }
 };
 return <form className="read-form" onSubmit={launch}>
   <button type="button" className="as-link" onClick={back}>All review options</button>
   <h2 ref={title} tabIndex={-1}>{direct?"Read directly":"Compare reviews"}</h2>
   <p className="quiet">Each review starts with the same question and access to one saved file. Readers cannot edit, delegate or see each other’s replies.</p>
   <fieldset disabled={asking}>
     <legend>How should readers get the text?</legend>
     <div className="read-types">
      <label><input type="radio" name="delivery" checked={!direct} onChange={()=>{attach(false);tell("")}}/>File tools</label>
      <label><input type="radio" name="delivery" checked={direct} onChange={()=>{attach(true);tell("")}}/>Attach full text</label>
     </div>
   </fieldset>
   <fieldset disabled={asking}>
     <legend>{direct?"Send to":"What do you want to compare?"}</legend>
     <div className="read-types">
      {["models","files"].map(k=><label key={k}><input type="radio" name="review-mode" value={k} checked={mode===k}
       onChange={()=>{change(k);setReaders([]);tell("")}}/>{k==="models"?direct?"One file, up to three readers":"Readers on one file":"Files with one reader"}</label>)}
     </div>
   </fieldset>
   <div className="read-source"><strong dir="auto">{doc.name}</strong><span>Saved v{doc.versions.length}</span></div>
   {!compare&&<fieldset disabled={asking}>
     <legend>One or two additional files</legend>
     {!other.length?<p className="quiet">Save a second file to compare reviews across drafts.</p>:
      <div className="read-files">{other.map(d=>{
       const match=docs.find(x=>x.name===d.name);
       return <label key={d.name}><input type="checkbox" disabled={!match&&docs.length>=2} checked={!!match}
        onChange={()=>setDocs(match?docs.filter(v=>v!==match):[...docs,saved(d)])}/>
        <span>{d.name} · v{d.versions.length}{match&&match.version!==d.versions.length?" · reselect":""}</span></label>;
      })}</div>}
   </fieldset>}
   <fieldset disabled={asking}>
     <legend>{compare?direct?"Choose one to three readers":"Choose two or three readers":"Choose a reader"}</legend>
     <div className="read-models">{Object.entries(models).map(([id,name])=>
      <label key={id} className={staged(id)?"":"unavailable"}>
       <input name="review-model" type={compare?"checkbox":"radio"} value={id} checked={agents.includes(id)} disabled={!staged(id)}
        onChange={()=>setReaders(compare?agents.includes(id)?agents.filter(x=>x!==id):[...agents,id]:[id])}/>
       <ModelIcon id={id}/><span>{name}{!staged(id)&&<small>Not staged</small>}</span>
      </label>)}</div>
   </fieldset>
   <label className="read-question">{direct?"Your question":"Shared question"}
    <textarea dir="auto" maxLength={1200} rows={4} value={question} disabled={asking} onChange={e=>{write(e.target.value);tell("")}}/>
   </label>
   {direct?<div className="attachment-preview">
    <p>One call per reader and file, up to 192 reply tokens. No tools or prior chat. Reviews run in sequence on the local GPU.</p>
    {packets.map(p=><details key={p.name}>
      <summary>Preview message · {p.name} <span>{p.bytes!=null?p.bytes.toLocaleString("en-US")+" / "+budget.toLocaleString("en-US")+" bytes":"Unavailable"}</span></summary>
      {p.error?<p>{p.error}</p>:<pre dir="auto" tabIndex={0} aria-label={"User message for "+p.name}>{p.content}</pre>}
    </details>)}
   </div>:<>
   <label className="read-json"><input type="checkbox" checked={structured} disabled={asking} onChange={e=>configure(e.target.checked)}/>Use JSON study settings</label>
   <small>{structured?"Up to 128 tokens per call. Maple uses its final-only template.":"Standard settings, up to 192 tokens per call."} Reviews run in sequence on the local GPU, up to eight calls each.</small>
   </>}
   <div role="status" className="read-hint">{notice||hint||"Ready for your confirmation."}</div>
   <button className="primary" ref={button} disabled={!!hint||asking} type="submit">
    {asking?"Waiting for confirmation…":"Review access"}
   </button>
 </form>;
}

export function groups(s){
 const items=new Map();
 for(const t of [...s.agentPool,...s.archive]){
   if(!t.reading)continue;
   const {reading}=taskOutcome(t);
   if(!reading)continue;
   if(!items.has(reading.id))items.set(reading.id,new Map());
   items.get(reading.id).set(t.id,t);
 }
 return [...items.entries()].map(([id,list])=>{
   const rows=[...list.values()].sort((a,b)=>a.reading.index-b.reading.index);
   const first=rows[0],{total,mode}=first.reading;
   const done=rows.filter(closed).length;
   const at=Math.max(...rows.map(t=>t.ended||t.created));
   return {rows,id,total,mode,at,direct:first.reading.delivery==="direct",task:first.task,done,running:rows.length-done,
     title:mode==="models"?first.reading.name+" · v"+first.reading.version:models[first.agent]+" · "+total+" files"};
 }).sort((a,b)=>b.at-a.at);
}

export function ReviewList({sets,choose}){
 return <div className="review-index">
   {sets.length?sets.map(g=><button key={g.id} onClick={()=>choose(g.id)}>
     <strong>{g.title}</strong><span>{g.task}</span>
     <small>{g.direct?"Attached · ":""}{shortDate(g.at)} · {clock(g.at)} · {g.done} of {g.total} ended{g.running?" · active":""}{g.rows.length<g.total?" · incomplete history":""}</small>
   </button>):<p className="quiet">Choose a saved file in Files, then Agent review and Compare reviews.</p>}
 </div>;
}

function ReviewedSource({t,r,req}){
 const [page,show]=useState(null),[select,choose]=useState(null);
 const [busy,checking]=useState(false),[failed,fail]=useState(false);
 const passage=useRef(null);
 const q=r.quotes;
 useLayoutEffect(()=>{
   if(select?.focus)moveTo(passage);
   else if(select)passage.current?.scrollIntoView({block:"nearest"});
 },[select]);
 const verify=async e=>{
   if(e.target!==e.currentTarget||!e.currentTarget.open||page||busy)return;
   checking(true);fail(false);
   const result=await req("review-source",{id:t.id});
   checking(false);
   if(result?.name===t.reading.name&&result.version===t.reading.version)show(result);
   else fail(true);
 };
 const spans=React.useMemo(()=>page?.hits.map(p=>findSpans(page.body,t.output.slice(p.start,p.end))),[page,t.output]);
 const active=spans?.[select?.line],total=active?.length??0;
 const {start,end}=active?.[select?.index]??{};
 const step=(n,focus=false)=>choose({...select,index:(select.index+n+total)%total,focus});
 return <>
   {q?.checked>0&&<small className={q.checked===q.matched?"":"read-caution"}>
     Exact quote matches · {q.matched} of {q.checked} checked
   </small>}
   {q?.incomplete&&<small className="read-caution">Some quotation marks could not be checked</small>}
   <details className="quoted-source" onToggle={verify}>
    <summary>Check source v{t.reading.version}</summary>
    {busy&&<p role="status">Checking saved version…</p>}
    {failed&&<p role="alert">Source unavailable. Close and reopen to retry.</p>}
    {page&&<>
      {t.phase==="complete"&&r.file?.source.inPrompt==="complete"?
       <small>Literal matches only. A model can quote the right sentence and draw the wrong conclusion.</small>:
       <small>Original source only. This review has no completed, full-text check.</small>}
      {q&&!page.hits.length&&<small>No complete quoted passage to compare.</small>}
      {q&&page.hits.map(({start:a,end:b,at},i)=>{
        const phrase=t.output.slice(a,b);
        return at===null?<p key={a} className="read-caution">Quote {i+1} · No exact match for <q dir="auto">{phrase}</q></p>:
          <button key={a} aria-pressed={select?.line===i} onClick={()=>choose({line:i,index:0,focus:true})}>
           Locate quote {i+1} · <q dir="auto">{phrase}</q> · {spans[i].length} {spans[i].length===1?"match":"matches"}
          </button>;
      })}
      {total>1&&<div className="quote-nav" role="group" aria-label="Exact matches">
       <span role="status">Match {select.index+1} of {total}</span>
       <button onClick={()=>step(-1)}>Previous</button>
       <button onClick={()=>step(1)}>Next</button>
       <small>Use ← and → on the highlighted passage. Overlapping matches count.</small>
      </div>}
      <pre tabIndex={0} dir="auto" aria-label={page.name+" version "+page.version}>{start==null?page.body:
        <>{page.body.slice(0,start)}<mark tabIndex={-1} ref={passage}
         onKeyDown={e=>{
           if(total>1&&["ArrowLeft","ArrowRight"].includes(e.key)&&!e.metaKey&&!e.altKey&&!e.ctrlKey&&!e.shiftKey){
             e.preventDefault();step(e.key==="ArrowLeft"?-1:1,true);
           }
         }}>{page.body.slice(start,end)}</mark>{page.body.slice(end)}</>}
      </pre>
      {r.file?.kind==="direct"&&r.file.source.inPrompt==="complete"&&<details>
       <summary>Full user message</summary>
       <pre tabIndex={0} aria-label="Reviewed user message" dir="auto">{attachment(t.task,page.name,page.version,page.body).content}</pre>
      </details>}
    </>}
   </details>
 </>;
}

const source={complete:"Full text in a later call",partial:"Partial text in a later call",none:"No text from files.read in a later call"};
const state=t=>t.phase==="scheduled"?"Waiting for previous review":t.phase==="complete"?"Replied":
 t.phase==="cancelled"?"Cancelled":t.phase==="failed"?"Failed":t.phase==="paused"?"Paused":"Running";
export function Comparison({id,sets,open,req,back,Record,Effects,s}){
 const g=sets.find(v=>v.id===id),heading=useRef(null);
 const [stopping,stop]=useState(false),[wait,setWait]=useState(true);
 useLayoutEffect(()=>moveTo(heading),[id]);
 useEffect(()=>{
   const timer=setTimeout(()=>setWait(false),1500);
   return ()=>clearTimeout(timer);
 },[id]);
 const cancel=async()=>{stop(true);await req("stop-reviews",{id});stop(false);moveTo(heading)};
 return <div className="page comparison">
   <button className="as-link" onClick={back}>All review sets</button>
   <div className="page-head">
     <h1 tabIndex={-1} ref={heading}>{g?.title||"Compare reviews"}</h1>
     {g?.running>0&&<button disabled={stopping} onClick={cancel}>Stop remaining reviews</button>}
   </div>
   {!g&&<p role="status">{wait?"Loading reviews…":"No record remains in the local task history."}</p>}
   {g&&<>
     <p role="status" className="read-status">{g.rows.filter(t=>t.output&&t.phase==="complete").length} of {g.total} completed
       {g.direct&&" · Direct review"}
       {g.running>0&&" · "+g.running+" active"}
       {g.rows.some(t=>t.phase==="failed")&&" · "+g.rows.filter(t=>t.phase==="failed").length+" failed"}
       {g.rows.some(t=>t.phase==="cancelled")&&" · "+g.rows.filter(t=>t.phase==="cancelled").length+" cancelled"}
       {g.rows.length<g.total?" · "+(g.total-g.rows.length)+" missing from history":""}
       {g.rows.some(t=>t.fixture)?" · Scripted control":""}</p>
     <p className="shared-question" dir="auto">{g.task}</p>
     <div className="read-columns">{g.rows.map(t=>{
       const r=taskOutcome(t),doc=s.documents.find(d=>d.name===t.reading.name);
       const current=doc?.versions.length===t.reading.version;
       const name=models[t.agent],subject=g.mode==="models"?name:t.reading.name;
       return <article className="read-response" key={t.id} aria-label={subject}>
         <div className="read-who"><ModelIcon id={t.agent}/><h2>{subject}</h2></div>
         <small>{state(t)} · {t.turns.length} {t.turns.length===1?"call":"calls"}{g.mode==="files"?" · v"+t.reading.version:""}</small>
         {t.output&&t.phase==="complete"&&<p dir="auto">{t.output}</p>}
         <FailureNote {...{t,r}} compact/>
         {closed(t)&&!t.error&&!t.output&&<p>No reply recorded.</p>}
         {t.phase==="paused"&&<button onClick={()=>req("control",{id:t.id,action:"resume"})}>Resume {name}</button>}
         <div className="read-bottom">
          {closed(t)&&<small className={r.file?.source.inPrompt==="complete"?"":"read-caution"}>
            {r.file?.kind==="direct"?r.file.source.inPrompt==="complete"?"Full text in the initial call":"No verified attachment call":
             source[r.file?.source.inPrompt]||"Coverage unavailable"}
          </small>}
          {r.session==="unconfirmed"&&<small className="read-caution">Release not verified</small>}
          {closed(t)&&<ReviewedSource {...{t,r,req}}/>}
          {!current&&<small className="read-caution">Saved file has changed</small>}
          <button className="as-link" disabled={!doc} onClick={()=>open("artifact",{name:t.reading.name})}>
           {current?"Open source":"Open latest"}</button>
         </div>
       </article>;
     })}</div>
     <small>{g.direct?"Direct reviews attach one saved draft. No file tools are available.":"Coverage counts text from files.read sent to a later call."} Check the source before editing.</small>
     {g.running>0&&<button className="as-link" onClick={()=>open("crew")}>Manage individual reviews</button>}
     {g.done>0&&<section className="review-logs">
       <h2>Task evidence</h2>
       {g.rows.filter(closed).map(t=><Record inSet key={t.id} t={t} r={taskOutcome(t)} {...{open,req,Effects}}/>)}
     </section>}
   </>}
 </div>;
}
