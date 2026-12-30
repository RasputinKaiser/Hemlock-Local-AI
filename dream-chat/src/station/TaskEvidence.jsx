import {ReaderButton,ReplyReader} from "./Reader.jsx";
import React,{useState,useRef,useEffect,useLayoutEffect} from "react";
import {Icon} from "../components/Icons.jsx";
import {ModelIcon,models,clock,shortDate,duration} from "./Kit.jsx";
import {taskOutcome} from "./taskOutcome.js";
import {reasonFor} from "./replyFailures.js";
import {FailureNote} from "./FailureNote.jsx";
import {FoundText} from "./FoundText.jsx";
import {checkedHit} from "./searchText.js";
import {ReplyCheck} from "./ReplyCheck.jsx";
import {repeatedAnswer} from "./replyText.js";
import {Comparison,ReviewList,groups} from "./ReviewSet.jsx";
import {SavedQuestions} from "./QuestionSet.jsx";
import {AskQwen} from "./QwenLookup.jsx";
import {ReadEvidence} from "./ReadEvidence.jsx";
import "./evidence.css";

const flags={
 readCycle:"Repeated reads",
 undelivered:"Text missing from follow-up",
 lookupUnknown:"Read record incomplete",
 noLookup:"No tool call",
 quoteMismatch:"Quote differs from source",
 labelConflict:"Report and save disagree",
 inconsistent:"File evidence is incomplete",
 checkSaved:"Check the saved text",
 noAttachment:"No verified attachment call",
 noSourcePage:"No source page in a follow-up",
 failed:"Task failed",
 cancelledAfterChange:"Cancelled after a change",
 unconfirmed:"Session release unconfirmed"
};
const summary=r=>r.file?.saved?"Saved v"+r.file.saved.version:
  r.file?.kind==="edit"?"No save by this task":
  r.file?.kind==="direct"?"Direct review":r.file?"Read-only review":r.changes?r.changes+(r.changes===1?" recorded action":" recorded actions"):
  r.phase==="complete"&&r.lookup?.reads.some(s=>s.replyIsId)?"Replied with ID":
  r.phase==="complete"&&r.lookup?.reads.some(s=>s.matches&&s.seen)&&!r.lookup.bodies?"Search matches only":
  r.phase==="complete"?"Replied":r.phase==="failed"?"Failed":r.phase==="cancelled"?"Cancelled":"In progress";
const coverage={none:"None",partial:"Partial text",complete:"Full text"};
const time=n=>n==null?"Unavailable":duration(n);
const costFields=[["queueMs","In queue"],["verifyMs","Checks"],["loadMs","Model load"],["elapsedMs","Inference"]];

export function Cost({r}){
 const m=r.timing;
 if(!m)return null;
 return <details className="task-cost">
   <summary>Call timing · {m.calls} {m.calls===1?"call":"calls"}{m.wallMs!=null?" · "+time(m.wallMs):""}</summary>
   <dl>{costFields.map(([key,label])=><div key={key}><dt>{label}</dt><dd>{time(m[key])}</dd></div>)}</dl>
   <small>{m.promptTokens??"Unknown"} input tokens · {m.outputTokens??"Unknown"} generated tokens</small>
   <small>Call time includes loading, checks and inference. Queueing, tools and approvals are separate. Timings come from this task’s recorded calls.</small>
 </details>;
}

export function Evidence({r}){
 const p=r.file;
 if(!p&&!r.flags.includes("inconsistent"))return null;
 if(!p)return <p className="proof-alert">File evidence is incomplete. Check the host actions and saved versions.</p>;
 if(p.kind==="direct")return <div role="group" aria-label="Attached file evidence" className="file-proof">
   <strong>Direct review · v{p.source.version}</strong>
   {p.source.inPrompt==="complete"?<p>One message included the full file and question ({p.source.bytes.toLocaleString("en-US")} UTF-8 bytes).</p>:
    <p className="proof-alert">No call with a verified attachment and response was recorded.</p>}
   <small>No tools or prior chat. Check the reply against the saved text.</small>
 </div>;
 const title=summary(r);
 return <div role="group" aria-label="Selected file evidence" className="file-proof">
   <div className="file-outcome">
     <strong>{title}</strong>
     {p.label&&<span>Reply label <b>{p.label}</b></span>}
   </div>
   {p.conflict&&<p className="proof-alert"><Icon name="warning" size={17}/>
     <span>{p.saved?"The reply starts with KEEP. This task saved a new version.":"The reply starts with EDIT. This task saved no new version."}</span>
   </p>}
   <table role="table"><caption>Text from files.read</caption>
    <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Version</th><th role="columnheader" scope="col">Tool returned</th><th role="columnheader" scope="col">In a later call</th></tr></thead>
    <tbody role="rowgroup">{[p.source,p.saved].filter(Boolean).map(v=>
      <tr role="row" key={v.version}><th role="rowheader" scope="row">{v===p.source?"Source":"Saved"} v{v.version}</th>
       <td role="cell"><span aria-hidden="true">Tool returned</span>{coverage[v.returned]}</td>
       <td role="cell"><span aria-hidden="true">In a later call</span>{coverage[v.inPrompt]}</td></tr>)}</tbody>
   </table>
   {r.flags.includes("checkSaved")&&<p className="proof-alert">This task saved a change. A later call covering the full revision is missing.</p>}
   {r.flags.includes("noSourcePage")&&<p className="proof-alert">No source page from files.read appeared in a later call.</p>}
   <small>“In a later call” counts text sent in a request that received a reply. It does not measure comprehension.</small>
 </div>;
}

function Record({t,r,open,req,Effects,inSet=false,hit,questions}){
 const [expanded,set]=useState(false);
 const row=useRef(null),anchor=useRef(null),visited=useRef(null),question=useRef(null);
 useLayoutEffect(()=>{
   if(!hit||visited.current===hit||!row.current)return;
   row.current.open=true;
   if(!expanded){set(true);return;}
   if(hit.field==="task"&&question.current)question.current.open=true;
   const node=anchor.current;
   if(node){visited.current=hit;node.focus({preventScroll:true});node.scrollIntoView({block:"center"})}
 },[hit,expanded]);
 const who=models[t.agent]||"Unknown model";
 const label=(t.task||"Untitled task").trim();
 const status=r.failure?reasonFor(r.failure.code).title:r.flags.length?flags[r.flags[0]]:summary(r);
 return <details ref={row} className="thread-row" onToggle={e=>{if(e.currentTarget===e.target)set(e.currentTarget.open)}}>
   <summary>
     <ModelIcon id={t.agent}/>
     <span className="thread-title"><strong dir="auto">{label.slice(0,90)}{label.length>90?"…":""}</strong>
       <small>{r.lookup?.set&&"Question "+r.lookup.set.index+" of "+r.lookup.set.total+" · "}{who} · {t.parent?"Subagent":t.mode==="direct"?"Direct review":t.mode==="chat"?"Chat":"Task"} · {shortDate(t.ended)} · {clock(t.ended)}</small>
       {inSet&&r.lookup?.set&&t.output&&<span dir="auto" className="set-snippet">{t.output}</span>}</span>
     <span className={r.flags.length?"thread-state caution":"thread-state"}>{status}</span>
     <Icon name="chevronRight" size={15}/>
   </summary>
   {expanded&&<div className="task-detail">
     <small>{t.id.slice(0,7)}{t.parent?" · child of "+t.parent.slice(0,7):""} · {t.phase}{r.fixture?" · Scripted control":""}{t.studyProfile?" · JSON study settings":""}</small>
     {r.chatContext&&<small>Chat input · {{fresh:"Fresh context",previous:"One previous exchange",partial:"Previous question and partial reply"}[r.chatContext]}</small>}
     <Evidence r={r}/>
     <ReadEvidence {...{t,r,req,open}}/>
     {r.lookup?.set&&!inSet&&questions&&<button className="question-link" onClick={e=>questions(t.lookupProof.set.id,e.currentTarget)}>View question set</button>}
     {!!t.effects?.some(e=>e.file)&&!t.fileProof&&<p className="quiet">This older task has no prompt coverage record.</p>}
     <Effects items={t.effects} open={open}/>
     {r.reading&&!inSet&&<button className="as-link" onClick={()=>open("threads",{reviews:r.reading.id})}>Compare review set</button>}
     {t.output&&<><div className="reader-heading"><strong>{who}’s {t.phase==="complete"?"reply":"incomplete reply"}</strong>
       <ReplyReader task={t} who={who} kind="Threads" selection={hit?.field==="output"?hit:null}/></div>
       <pre className="answer" dir="auto"><FoundText row={t} field="output" hit={hit} anchor={anchor}/></pre></>}
     <FailureNote {...{t,r}}/>
     {(t.output||t.turns?.length>0)&&<ReplyCheck {...{t,req,open}}/>}
     {!t.output&&!t.error&&<p>No response recorded.</p>}
     {t.mode==="chat"&&t.thread&&<button onClick={()=>req("chat",{agent:t.agent,thread:t.thread})}>Open conversation</button>}
     <details ref={question}><summary>{t.mode==="direct"?"Review question":"Original request"}</summary>
       <ReaderButton source="Threads · Request" title="Original request" text={t.task} selection={hit?.field==="task"?hit:null}/>
       <pre dir="auto"><FoundText row={t} field="task" hit={hit} anchor={anchor}/></pre></details>
     <Cost r={r}/>
     {t.sessions?.map(v=><details key={v.id}>
       <summary className={v.status==="unconfirmed"?"fail":""}>{v.status==="released"?"Session health checked":v.status==="pending"?"Awaiting release":"Session unconfirmed"}</summary>
       <code>{v.id}</code>{v.hash&&<code>SHA-256 {v.hash}</code>}
     </details>)}
     {t.turns?.length>0&&<details><summary>Raw replies · {t.turns.length}</summary>
       {t.turns.map((turn,i)=><div key={i}><small>Reply {i+1} · {turn.finish}</small><pre dir="auto">{turn.text||"[empty content]"}</pre></div>)}
     </details>}
   </div>}
 </details>;
}
const filters={
 all:["All results",()=>true],
 review:["Needs attention",(_,r)=>r.flags.length>0],
 format:["Reply format",(_,r)=>["shape","finalType","finalText","syntax","duplicate","complexity"].includes(r.failure?.code)],
 tools:["Tool access",(_,r)=>["scope","unknownTool","delegate","assignment","childWrite"].includes(r.failure?.code)],
 cut:["Incomplete replies",(_,r)=>["limit","interrupted","turns","empty"].includes(r.failure?.code)],
 files:["File work",(t,r)=>r.file||t.effects?.some(e=>e.file)],
 revisits:["Revisited requests",(_,r)=>r.lookup?.reads.some(s=>s.again)],
 guided:["Qwen lookups",(_,r)=>!!r.lookup?.guide],
 cycles:["Repeated reads",(_,r)=>!!r.lookup?.cycle],
 reads:["Note and thread reads",(_,r)=>!!r.lookup||r.flags.includes("lookupUnknown")],
 changes:["Recorded actions",(_,r)=>r.changes>0],
 echoes:["Doubled answers",t=>!!repeatedAnswer(t)],
 chat:["Chats",t=>t.mode==="chat"],
 child:["Subagents",t=>!!t.parent]
};
export function History({s,open,req,Effects,jump,consumed}){
 const [setsOnly,toggle]=useState(false),[id,chooseSet]=useState(null);
 const [questions,setQuestions]=useState(null);
 const returnTo=useRef(null),restoreFocus=useRef(false);
 useEffect(()=>{
   if(jump?.reviews){
     setQuestions(null);toggle(true);chooseSet(jump.reviews);consumed(jump);
   }
 },[jump,consumed]);
 useLayoutEffect(()=>{
   if(!id&&!questions&&restoreFocus.current){
     const target=returnTo.current?.isConnected?returnTo.current:search.current;
     target?.focus();restoreFocus.current=false;
   }
 },[id,questions]);
 const sets=groups(s);
 const back=()=>{restoreFocus.current=true;chooseSet(null);toggle(true)};

 const [query,setQuery]=useState(""),[filter,select]=useState("all"),[model,choose]=useState("all");
 const search=useRef(null);
 const [place,mark]=useState(null),[notice,tell]=useState("");
 useEffect(()=>{
   if(!jump?.record)return;
   consumed(jump);
   const rows=s.archive.filter(t=>t.id===jump.record);
   const valid=rows.length===1&&jump.hit&&checkedHit(rows[0],jump.hit);
   setQuestions(null);chooseSet(null);toggle(false);choose("all");select("all");
   setQuery(valid?jump.hit.match:"");mark(valid?jump:null);
   tell(valid?"":"This result is no longer in history. Search again.");
 },[jump,consumed,s.archive]);
 const openQuestions=(key,button)=>{returnTo.current=button;setQuestions(key)};
 if(id)return <Comparison key={id} {...{id,sets,open,req,back,Record,Effects,s}}/>;
 const records=s.archive.map(t=>({t,r:taskOutcome(t)})).reverse();
 const term=query.toLowerCase().trim();
 const matched=records.filter(({t,r})=>(model==="all"||t.agent===model)&&filters[filter][1](t,r)&&
   [t.id,t.task,t.output,models[t.agent],t.error,r.failure?.code,reasonFor(r.failure?.code)?.title,...(t.effects||[]).map(e=>e.file)].some(v=>v?.toLowerCase().includes(term)));
 const filtered=filter!=="all"||term!==""||model!=="all";
 return <>
   {questions&&<SavedQuestions id={questions} back={()=>{restoreFocus.current=true;setQuestions(null)}} {...{Record,Effects,s,req,open}}/>}
   <div className="page task-history" hidden={!!questions}>
   <div className="page-head"><h1>Threads</h1><div className="actions flex"><AskQwen s={s} open={open} source="readThreads"/><button onClick={()=>open("crew")}><Icon name="plus" size={15}/>New task</button></div></div>
   <div className="history-modes" role="group" aria-label="Thread view">
    <button aria-pressed={!setsOnly} onClick={()=>toggle(false)}>All threads</button>
    <button ref={returnTo} aria-pressed={setsOnly} onClick={()=>toggle(true)}>Review sets · {sets.length}</button>
   </div>
   {setsOnly?<ReviewList sets={sets} choose={chooseSet}/>:<>
   <div className="history-search" role="search" aria-label="Thread history">
     <input ref={search} type="search" aria-label="Search threads" value={query} placeholder="Search tasks, replies and IDs" onChange={e=>{mark(null);tell("");setQuery(e.target.value)}}/>
     <select aria-label="Filter by model" value={model} onChange={e=>choose(e.target.value)}>
       <option value="all">All models</option>{Object.entries(models).map(([id,name])=><option key={id} value={id}>{name}</option>)}
     </select>
     <select aria-label="Filter by outcome" value={filter} onChange={e=>select(e.target.value)}>
       {Object.entries(filters).map(([key,[label]])=><option key={key} value={key}>{label}</option>)}
     </select>
     <button disabled={!filtered} onClick={()=>{mark(null);tell("");setQuery("");choose("all");select("all");search.current?.focus()}}>Reset</button>
   </div>
   <p className="quiet" role="status">Showing {matched.length} of {records.length} · Up to 40 recent tasks and chats</p>
   {notice&&<p role="alert">{notice}</p>}
   {matched.map(({t,r})=><Record key={t.id} {...{t,r,open,req,Effects}} questions={openQuestions} hit={place?.record===t.id?place.hit:null}/>)}
   {!matched.length&&(records.length?<p>No matching results. Try another filter or reset the search.</p>:<p>Finished tasks and chats appear here. Open Agents to follow active work.</p>)}
   </>}
 </div>
 </>;
}
