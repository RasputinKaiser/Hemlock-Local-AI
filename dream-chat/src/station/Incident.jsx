import React,{useEffect,useState,useRef} from "react";
import "./incident.css";
import {TrialPaste,TrialOrigin} from "./TrialImport.jsx";
import {Requirements,checkMessage} from "./Requirements.jsx";
import "./requirements.css";
const labels={clear:"No material loop",intentional:"Purposeful repetition",uncertain:"Uncertain",repair:"Possible unintended loop",decline:"Reviewer declined"};
const dispositions={investigate:"Investigate privately",leave:"Leave unchanged",hold:"Hold for judgment"};
const messages={
 TRIAL_JSON:"Paste one complete JSON object up to 128 KiB, without duplicate keys or formatting fences.",
 TRIAL_FIELDS:"Unsupported packet. Use the local share command for a single draft with no installation.",
 TRIAL_NOTES:"The prediction and warning must be plain text up to 4,096 characters each.",
 TRIAL_SLOT:"Clear the active review before importing another draft.",
 REQUEST_TEXT:"Enter a plain writing request up to 1,600 characters. Remove template markers or hidden controls.",
 DRAFT_TEXT:"Use plain prose up to 12,000 characters. Remove template markers or hidden controls.",
 SENTENCE_COUNT:"Use a passage with at least one word and at most 320 sentence segments.",
 SOURCE_CHANGED:"The saved version changed. Review the latest version again.",
 ACTIVE_REVIEW:"Finish or cancel the private task first.",
 INPUT_MISMATCH:"Different incident or missing natural end.",
 RESULT_MISMATCH:"The reply and decision digest disagree. Check the original return packet.",
 DENIED_BY_USER:"Cancelled. No decision saved.",
 WORKSPACE_SAVE_FAILED:"Decision was not saved. Check local storage before retrying."
};
const cut=s=>s?.slice(0,12);
export function IncidentEntry({onClick,disabled}){
 return <button className="wi-entry" disabled={disabled} onClick={onClick}>
   <svg width="42" height="42" viewBox="0 0 42 42" aria-hidden="true" fill="none">
     <rect width="42" height="42" rx="10" fill="#1b6253"/>
     <path d="M9.5 11h23M9.5 17h17M9.5 23h8M9.5 29h8" stroke="#f0f9ef" strokeWidth="2" strokeLinecap="round"/>
     <circle cx="26" cy="25" r="5.5" stroke="#f7ca8d" strokeWidth="2.7"/>
     <path d="M30 29l4 4" stroke="#f7ca8d" strokeWidth="2.7" strokeLinecap="round"/>
   </svg>
   <span><small>New writing · private</small><b>Check a draft</b><span>Paste prose, use Files or import trial JSON. Check repetition and required details.</span></span>
   <strong>Open →</strong></button>;
}
function Evidence({v}){
 const [focus,mark]=useState([]),pane=useRef(null);
 const [run,selectRun]=useState(null);
 const phraseRuns=v.phraseRuns||[];
 useEffect(()=>{
   const tape=pane.current,first=tape?.querySelector(".wi-first");
   if(!run||!first)return;
   first.scrollIntoView({block:"nearest"});
   const top=first.getBoundingClientRect().top-tape.getBoundingClientRect().top;
   tape.scrollTop+=top-Math.round(tape.clientHeight/3);
 },[run]);
 const {text,evidence:e}=v,cited=v.result?.sentences||[];
 const ids=focus.length?focus:cited,repeated=new Set(e.groups.flatMap(g=>g.ids));
 function go(a){
   selectRun(null);mark(a);pane.current?.querySelector('[data-n="'+a[0]+'"]')?.scrollIntoView({block:"nearest"});
 }
 return <div className="wi-evidence">
   <div className="wi-cards" data-phrases={phraseRuns.length>0}>
    <div><small>English words</small><b>{e.words}</b></div>
    <div><small>Complete sentences</small><b>{e.completeSentences}</b></div>
    <div><small>Sentence repeats</small><b>{e.normalizedRepeats}</b></div>
    {phraseRuns.length>0&&<div><small>Most copies shown</small><b>{Math.max(...phraseRuns.map(p=>p.copies))} copies</b></div>}
   </div>
   <div className="wi-columns">
    <div><div className="wi-line"><b>Numbered draft</b><small>From 1</small></div>
     <div className="wi-tape" ref={pane} tabIndex={0} aria-label="Numbered draft">
      {e.rows.map(r=><p key={r.id} data-n={r.id} data-repeat={repeated.has(r.id)} data-focus={ids.includes(r.id)} title={"UTF-16 ["+r.start+", "+r.end+")"}>
       <span>{r.id}</span><span dir="auto">{run?.sentence===r.id?<>
        {text.slice(r.start,run.start)}<mark className="wi-first">{text.slice(run.start,run.repeatStart)}</mark><mark className="wi-copies">{text.slice(run.repeatStart,run.end)}</mark>{text.slice(run.end,r.end)}
       </>:text.slice(r.start,r.end)}</span></p>)}
     </div>
     <details><summary>Literal source and offsets</summary><pre>{text}</pre>
      <code>{e.rows.map(r=>r.id+" ["+r.start+", "+r.end+")"+(r.complete?"":" fragment")).join("\n")}</code></details>
    </div>
    <div className="wi-notes">
     <div className="wi-line"><b>What repeats</b>{focus.length>0&&<button className="as-link" onClick={()=>{mark([]);selectRun(null)}}>Reset</button>}</div>
     {v.phraseRuns==null&&<p role="status">Phrase checking is unavailable for this passage.</p>}
     {e.groups.length===0&&!e.frame&&phraseRuns.length===0&&<p>No matching complete sentences or sustained frames. Other problems may still need review.</p>}
     {phraseRuns.map(p=>{
       const first=text.slice(p.start,p.repeatStart).trim().replace(/[^\p{L}\p{N}]+$/u,"");
       const preview=Array.from(first);
       return <button key={"phrase-"+p.start} className="wi-group wi-phrase" aria-pressed={run?.start===p.start}
           onClick={()=>{mark([p.sentence]);selectRun({...p})}}>
         <b>Phrase × {p.copies} · {e.rows[p.sentence-1].complete?"Sentence":"Fragment"} {p.sentence}</b>
         <span dir="auto">“{preview.length>64?preview.slice(0,63).join("")+"…":first}”</span>
         <small>{p.width} {p.width===1?"word":"words"} per copy. {run?.start===p.start?"First copy underlined. Later copies shaded.":"Show these words in the draft"}</small>
       </button>
     })}
     {phraseRuns.length>0&&<small>Each segment shows the run covering the most words. Counts include the first copy.</small>}
     {e.groups.map(g=><button key={g.ids[0]} className="wi-group" onClick={()=>go(g.ids)}>
      <b>Sentences {g.ids.slice(0,7).join(", ")}{g.ids.length>7?"…":""}</b>
      <span>{g.adjacent} adjacent · {g.later} later · longest run {g.longestRun}</span>
      <small>{g.literalCopiesAfterFirst} exact {g.literalCopiesAfterFirst===1?"copy":"copies"} · {g.normalizedVariants} {g.normalizedVariants===1?"variant":"variants"} · {g.completeAfterLast} complete after</small>
     </button>)}
     {e.frame&&<button className="wi-group" onClick={()=>go(e.rows.filter(r=>r.id>=e.frame.from&&r.id<=e.frame.to).map(r=>r.id))}>
       <b>Varying frame · {e.frame.from}–{e.frame.to}</b><span>{e.frame.cycles} cycles of {e.frame.width} sentences</span>
       <small>{e.frame.templates.join(" / ")}</small></button>}
     {e.lastFragment&&<p>The final segment ends without punctuation.</p>}
     <small>Matches ignore case and punctuation. Check the brief for an intentional refrain.</small>
     {e.tooWideForFrames>0&&<small>{e.tooWideForFrames} long sentences excluded from frame matching.</small>}
     {cited.length>0&&<button className="as-link" onClick={()=>go(cited)}>Show cited sentences · {cited.join(", ")}</button>}
    </div>
   </div>
 </div>;
}
export function Incident({s,req,back}){
 const [request,write]=useState(""),[text,edit]=useState(""),[file,pick]=useState("");
 const [packet,packetIn]=useState(""),[v,set]=useState(null),[err,warn]=useState(""),[busy,block]=useState(false);
 const [history,log]=useState([]),[choose,select]=useState("");
 const [section,sectionAt]=useState(null);
 const [notice,note]=useState(""),[unavailable,lock]=useState(false),[attempt,recheck]=useState(0);
 const [loading,pending]=useState(true),sending=useRef(false);
 const requirements=section===null?!!v?.milestone:section==="requirements";
 const call=x=>req("writing-incident",x);
 const doc=s.documents.find(d=>d.name===file),fileText=doc?.versions.at(-1).text;
 function reset(message=""){
   sectionAt(null);set(null);edit("");write("");pick("");packetIn("");select("");warn("");lock(false);note(message);
 }
 useEffect(()=>{
   let live=true;
   if(!v){
     pending(true);
     call({op:"current"}).then(r=>{
       if(!live)return;
       lock(!r?.ok);pending(false);
       if(r?.ok)set(r.value);
     });
     call({op:"history"}).then(r=>{if(live&&r?.ok)log(r.value)});
   }
   return()=>{live=false}
 },[req,attempt]);
 useEffect(()=>{
   if(!v||busy)return;
   let live=true;
   call({op:"status",id:v.id}).then(r=>{
     if(!live)return;
     if(r?.code==="INCIDENT_EXPIRED"){
       reset("This review was cleared elsewhere. Start a new check or reopen Model Lab to see the current review.");
       return;
     }
     if(!r?.ok||r.value?.id!==v.id){lock(true);return}
     set(z=>z?.id===v.id?{...z,...r.value}:z);lock(false);
   });
   return()=>{live=false}
 },[s.version,v?.id,busy,attempt,req]);
 async function send(data){
   if(sending.current||unavailable||loading)return;
   sending.current=true;block(true);warn("");note("");
   try{
    const r=await call(data);
    if(!r?.ok){
      if(data.op==="manual"&&r?.code==="CHECK_EVIDENCE"){
        const current=await call({op:"status",id:data.id});
        if(current?.ok)set(old=>old?.id===data.id?{...old,...current.value}:old);
        else warn("Check expired. Inspect the selected draft again.");
      }else warn(messages[r?.code]||checkMessage(r?.code)||"Unavailable. Check the exact draft and packet.");
      return
    }
    if(data.op==="clear"){reset();return}
    if(data.op==="record")log(h=>[r.value.handoff,...h]);
    set(old=>({...old,...r.value}));packetIn("");
   }finally{sending.current=false;block(false)}
 }
 const current=v?.result,draft=file?(fileText||""):text;
 const longRequest=request.length>1600,longDraft=draft.length>12000;
 if(loading||unavailable)return <div className="page wi-page">
   <button className="as-link" onClick={back}>← Model Lab</button><h1>Check a draft</h1>
   {loading?<p role="status">Checking the private workspace…</p>:<><p role="alert">The workspace couldn’t verify this review. Draft details are hidden.</p>
     <button onClick={()=>recheck(n=>n+1)}>Check status again</button></>}
  </div>;
 return <div className="page wi-page">
  <div className="wi-line"><button className="as-link" onClick={back}>← Model Lab</button>
   <small>Private review · No edits</small>{v&&<button className="wi-clear" disabled={busy||v.state==="running"||v.milestone?.state==="running"} onClick={()=>send({op:"clear",id:v.id})}>Clear & start over</button>}</div>
  <h1>Check a draft</h1>
  {notice&&<p className="wi-notice" role="status">{notice}</p>}
  {err&&<p className="wi-error" role="alert">{err}</p>}
  {!v?<><TrialPaste busy={busy} occupied={!!(request||file||text)} send={send}/>
  <form className="wi-new" onSubmit={e=>{e.preventDefault();if(!longRequest&&!longDraft)send(file?{op:"file",request,name:file,version:doc?.versions.length}:{op:"prepare",request,text})}}>
    <label>Writing request<textarea required aria-label="Writing request" aria-invalid={longRequest} aria-describedby={longRequest?"wi-brief-limit":undefined} disabled={busy} value={request} rows={3} onChange={e=>write(e.target.value)} placeholder="What should the passage do? Include any requested refrain."/></label>
    {longRequest&&<p className="wi-error" id="wi-brief-limit" role="alert">Shorten your request by {request.length-1600} characters. The limit is 1,600.</p>}
    <label>Draft source<select disabled={busy} aria-label="Draft source" value={file} onChange={e=>pick(e.target.value)}>
     <option value="">Paste text</option>
     {s.documents.map(d=><option key={d.name} value={d.name}>{d.name} · saved v{d.versions.length}</option>)}
    </select></label>
    <label>Draft<textarea required aria-label="Draft text" value={draft} readOnly={!!file} disabled={busy} aria-invalid={longDraft} aria-describedby={longDraft?"wi-text-limit":undefined} rows={8} onChange={e=>edit(e.target.value)} placeholder="Enter the exact passage. Use the saved version for Files."/></label>
    {longDraft&&<p className="wi-error" id="wi-text-limit" role="alert">This draft exceeds 12,000 characters by {draft.length-12000}. {file?"Select a shorter file or paste an excerpt.":"Trim the draft to continue."}</p>}
    <div className="wi-line"><small>English · up to 12,000 characters · No model call</small>
     <button className="primary wi-scan" disabled={busy||longRequest||longDraft||!request.trim()||!draft.trim()}>Inspect locally</button></div>
  </form></>:<>
   {v.trial&&<TrialOrigin v={v}/>}
   {v.trial&&v.milestone?.state==="ready"&&<button className="ex-trial" type="button" disabled={busy} onClick={()=>req("experiment",{op:"select",source:{kind:"import",key:v.id,revision:1}})}>Set a forecast in Experiments →</button>}
   <div className="wi-brief">
    <div className="wi-line"><small>{v.doc?v.doc+" · saved v"+v.rev:v.trial?"Imported writing request":"Pasted draft"} · {cut(v.incidentSha256)}</small><b>{v.state==="ready"?"No decision":v.state}</b></div>
    <p dir="auto">{v.request}</p>
   </div>
   <div aria-label="Private draft reviews" role="group" className="ms-nav">
     <button className="ms-loops" aria-pressed={!requirements} onClick={()=>{warn("");sectionAt("loop")}}>Repetition</button>
     <button className="ms-tab" aria-pressed={requirements} onClick={()=>{warn("");sectionAt("requirements")}}>Requirements {v.milestone&&"· "+v.milestone.requirements.length}</button>
   </div>
   <div className="ms-panel" hidden={!requirements}><Requirements v={v} busy={busy} req={req} send={send}/></div>
   <div className="ms-panel" hidden={requirements}>
   {v.state==="ready"&&<div className="wi-line wi-prepare">
    <small>Share only this request, draft and observations with one local reviewer.</small>
    <button className="primary wi-ask" disabled={busy||v.milestone?.state==="running"} onClick={()=>req("suggest",{source:"incident",id:v.id})}>Prepare review →</button></div>}
   {v.state==="stale"&&<p className="wi-error">File changed. Clear and review the latest version.</p>}
   {["running","verifying"].includes(v.state)&&<p>Waiting for the reviewer and local session checks. Use Agents to manage the task.</p>}
   {["cancelled","unconfirmed","failed"].includes(v.state)&&<p>No qualified assessment. {v.fault||"Check the task in Agents."}</p>}
   {current&&<section className="wi-verdict"><div className="wi-line"><strong>{labels[current.decision]}</strong>
    <small>{v.source==="external-reply"?"External reply · identity unverified":v.source==="scripted-fixture"?"Scripted test":v.agent+" · local session"}</small></div>
    <p>{current.reason}</p><details><summary>Literal response and binding</summary><pre>{v.reply}</pre>
    <code>Decision SHA-256 · {current.decisionSha256}</code></details></section>}
   <Evidence key={v.id} v={v}/>

   {v.state==="ready"&&<details className="wi-transfer"><summary>Verify a local CLI reply</summary>
    <small>Matches the exact incident and response. Origin is unverified.</small><code>Incident SHA-256 · {v.incidentSha256}</code>
    <textarea aria-label="Return packet" placeholder="Paste a hemlock.writing.return.v1 packet" value={packet} rows={4} onChange={e=>packetIn(e.target.value)}/>
    <button className="wi-check" disabled={!packet.trim()||busy} onClick={()=>send({op:"import",id:v.id,packet})}>Check packet</button>
   </details>}
   {current&&<section className="wi-transfer">
     <strong>Private decision</strong>
     {v.handoff?<p className="wi-saved" role="status">{dispositions[v.handoff.disposition]} · Receipt {cut(v.handoff.sha256)}</p>:<div className="wi-line">
      <select aria-label="Private decision" value={choose} onChange={e=>select(e.target.value)}><option value="">Choose an outcome…</option>
       {Object.entries(dispositions).filter(([d])=>d!=="investigate"||current.decision==="repair").map(([d,label])=><option key={d} value={d}>{label}</option>)}</select>
      <button className="primary wi-record" disabled={!choose||busy} onClick={()=>send({op:"record",id:v.id,disposition:choose,decisionSha256:current.decisionSha256})}>Save decision…</button>
     </div>}
     <small>Save only decision metadata and hashes locally. No automated repair, handoff to another agent or model change.</small>
   </section>}
   </div>
  </>}
  {!!history.length&&!requirements&&<details className="wi-transfer wi-history"><summary>Decision history · {history.length}</summary>
   {history.map(row=><details key={row.sha256}><summary>{new Date(row.at).toLocaleDateString()} · {dispositions[row.disposition]} · {cut(row.incidentSha256)}</summary>
    <pre>{JSON.stringify(row,null,2)}</pre></details>)}</details>}
 </div>;
}
