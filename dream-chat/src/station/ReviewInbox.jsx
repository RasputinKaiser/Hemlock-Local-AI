import React,{useState,useRef,useEffect} from "react";
import "./review_inbox.css";
import "./intake.css";
import {lengthLabel} from "./word_counts.js";

// Read only the operator's separately pasted line. Never resolve its path.
const terminal=/^\{"report":"runs\/review-([a-f0-9]{12})\/review\.json","result":"transaction-[a-f0-9]{12}","sha":"([a-f0-9]{64})","status":"(Hold|Needs independent prose review|No authorized edit)"\}$/;
function parse(raw){
 const t=raw.trim();
 if(/^[a-f0-9]{64}$/i.test(t))return {sha:t.toLowerCase()};
 const m=t.match(terminal);
 return m?{sha:m[2],status:m[3],id:m[1]}:null;
}
const brief=s=>s.length<=62?s:s.slice(0,59)+"…";
function Guide({draft}){
 return <details className="ri-guide"><summary>Operator guide · diagnosis, optional replay and review</summary>
   <ol>
     <li><button type="button" className="as-link" onClick={draft}>Prepare a blind request</button>. In the Windows operator, leave <b>Diagnose only</b> selected for a single read-only judgment. A referral cannot start an editor in that scope.</li>
     <li>Only if you want a separate editing experiment, choose <b>Review &amp; allow repair</b> before checking. Review your prompts, scope and compute window. Confirm once there. No action on this page authorizes a model.</li>
     <li>Qwen sees the brief and Maple’s draft. LEAVE and invalid decisions always stop. With prior repair approval, REFER opens a fresh editor context. That editor can decline or request one replay. No changes are installed.</li>
     <li>Select <b>Return to inbox</b>. For later access, save the final intake line and use <b>Verify a result</b> in the Windows operator. It checks the receipt and any linked transaction without running models.</li>
   </ol>
   <p>For an older standalone report, choose its exact <code>review.json</code> and paste its separate SHA-256 from the runner. This checks file integrity only. A standalone report cannot establish that a screen took place.</p>
 </details>;
}
const statusLabels={
 "forecast miss":"First token forecast missed",
 "control changed":"A control changed",
 "ending incomplete":"The ending is incomplete",
 "cycle remains":"Repetition in replay",
 "no strong initial mechanical cycle":"No strong cycle in the original"
};
function Literal({checks}){
 if(!checks.literal.length)return null;
 return <div className="ri-literal">
   {checks.literal.map((x,i)=><div key={i}>
    <span>Exact sentence copies</span><q>{x.text}</q>
    <b>Original {x.before}{x.after!==null&&<> &nbsp;&rarr;&nbsp; Replay {x.after}</>}</b>
   </div>)}
   <small>Counted from complete sentences, including intentional copies. The most frequent repeat in each passage is shown.</small>
 </div>;
}
function Proposals({rows,replay}){
 const content=<div className="ti-proposals">{rows.map(x=><div key={x.attempt} data-rejected={x.status!=="projected"}>
   <span>Proposal {x.attempt} · Token {x.index}</span>
   <strong>{x.over?"Over budget":x.status==="projected"?"Projected":"Inconsistent"} · Norm {x.norm.toFixed(3)} / 0.600</strong>
   <span className="ti-prefix">{x.words===null?"Exact earlier word count unavailable.":x.words+" English words before this token if the prefix stays fixed."}</span>
 </div>)}</div>;
 return replay?<details className="ti-attempts"><summary>Proposal budget and earlier text</summary>{content}</details>:content;
}
import {HumanHandoff} from "./LiveMargins.jsx";
import {NativeReview} from "./NativeReview.jsx";
function ScreenReview({entry}){
 const {intake:i,row:r,checks:c}=entry;
 const editor=i.status==="reviewed",replay=i.edited,blocked=c.blocks.length>0;
 const changed=r.controls.filter(q=>!q.identical);
 const verdict=i.status==="leave"?"Leave unchanged":i.status==="invalid"?"Screen stopped":i.status==="referred"?"Referral only":
    !replay?({abstain:"Editor abstained",reject:"Editor declined"}[r.decision]||"No valid editor decision"):blocked?"Hold replay":"Independent review needed";
 const intervention=!editor?"No editor ran":!replay?"No replay":r.observed.firstDifference===null?"Same token sequence":"First token change at "+r.observed.firstDifference;
 const why=i.status==="leave"?"Qwen did not refer this draft. Read it for missed loops. Other writing issues were outside this check.":
   i.status==="invalid"?"No valid completed vote. A visible label alone cannot authorize a change.":
   i.status==="referred"?"Diagnosis only. A referral carries no permission to edit.":
   !replay?(r.reason||"No valid replay commitment was received."):
   blocked?"One or more checks failed. Keep the original.":"Mechanical checks cleared. Read for pacing, meaning and intentional repetition before drawing conclusions.";
 return <section className="ti-review" aria-label="Screen and outcome">
   <div className="ti-summary" data-alert={blocked||i.status==="invalid"}>
     <div><span className="micro">{i.mode==="diagnose"?"Diagnose only":"Review & allow repair"}</span><h3>{verdict}</h3><p>{editor&&!replay&&r.reason&&<b>Editor’s reason · </b>}{why}</p></div>
     <div className="ti-evidence">
       <span>Intervention <strong>{intervention}</strong></span>
       <span>Writing benefit <strong>{!replay?"Unmeasured":blocked?"Not established":"Awaiting a reader"}</strong></span>
       <span>Installation <strong>None</strong></span>
     </div>
   </div>
   {entry.operator&&<NativeReview key={i.sha} entry={entry}/>}
   <div className="ti-brief"><b>Writing request</b><span>{r.request}</span></div>
   <div className="ti-screen">
     <div><span className="micro">Qwen screen</span><b>{i.vote}</b></div>
     {i.rationale?<blockquote>{i.rationale}</blockquote>:<em>Empty screen response</em>}
   </div>
   <div className="ti-measures" aria-label="Independent length checks">
     <div><b>Original</b><span>{lengthLabel(r.original)}</span></div>
     {r.edited&&<div><b>Replay</b><span>{lengthLabel(r.edited)}</span></div>}
     <small>A vote covers looping only. Check the brief independently. English counts use word-like segments of the visible text.</small>
   </div>
   {!!i.proposals.length&&<Proposals rows={i.proposals} replay={replay}/>}
   {replay&&blocked&&<ul className="ri-blocks ti-blocks" aria-label="Replay blockers">{c.blocks.flatMap(k=>
      k==="control changed"?changed.map(x=><li key={x.name}>{x.name} changed{x.firstDifference===null?" in text or stop":" at token "+x.firstDifference}</li>):
      [<li key={k}>{k==="ending incomplete"&&r.edited.stop==="limit"?"Replay hit the token limit":k==="cycle remains"?"Cycle remains":statusLabels[k]}</li>])}</ul>}
   {entry.operator&&<HumanHandoff key={i.sha} entry={entry}/>}
   <details className="ti-id"><summary>Local receipt · {i.result}</summary>
      <dl>{[["Intake SHA-256",i.sha],["Request",entry.data.sourcePins.request],["Contract",entry.data.sourcePins.contract],
          ["Transaction",i.transaction],["Report SHA-256",i.reportSha],["Transfer SHA-256",entry.data.reviewSha256]]
        .filter(([,x])=>x).map(([k,x])=><div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl>
      <p className="rc-hint">The screen saw the request and draft only. The operator checked the local result chain. A digest does not establish authorship or writing quality.</p>
   </details>
 </section>;
}
function Compare({entry}){
 const {row:r,checks:c}=entry;
 const before=r.original,after=r.edited;
 const controls=r.controls.slice(0,3),held=r.controls.slice(3);
 function line(title,list){return <span>{title} <b>{list.filter(x=>x.identical).length} / {list.length}</b> unchanged</span>;}
 if(entry.intake&&!entry.data.hasEditor)return <Literal checks={c}/>;
 if(!after)return <><div className="ri-check"><b>Original only</b><span>{r.calls.length} recorded attempt{r.calls.length===1?"":"s"}</span>
   <span>{r.calls.filter(x=>!x.reply.ok).length} refused</span><span>Replay and preservation unmeasured</span></div><Literal checks={c}/></>;
 const labels=["Passage","Runner words","Ending","Largest flag group","Similar groups"];
 return <>
   <div className="ri-check">
    <b>{c.firstMatched?"First change matched":"Forecast missed"}</b>
    {line("Calibration",controls)}{line("Private checks",held)}
   </div>
   {!entry.intake&&c.blocks.length>0&&<ul className="ri-blocks" aria-label="Reasons to hold">{c.blocks.map(k=><li key={k}>{statusLabels[k]}</li>)}</ul>}
   <Literal checks={c}/>
   <details className="ri-score"><summary>Reported repetition and endings · {c.before.words} → {c.after.words} words</summary>
     <div className="rc-scroll"><table>
       <thead><tr>{labels.map(l=><th key={l}>{l}</th>)}</tr></thead>
       <tbody>{[[before,c.before,"Original"],[after,c.after,"Replay"]].map(([p,s,title])=>
          <tr key={title}><th scope="row">{title}</th><td>{s.words}</td><td>{p.stop==="limit"?"Limit":s.complete?"EOS and punctuation":"EOS without punctuation"}</td><td>{s.longestRun}</td><td>{s.similar}</td></tr>)}</tbody>
     </table></div>
     <p className="rc-hint">A flag group counts related warnings. It may differ from the number of verbatim sentences. The report supplies the flags and controls. A reader still needs to check the brief.</p>
   </details>
 </>;
}

export function ReviewInbox({ReviewCase,draft,native,received,operator,running}){
 const [file,choose]=useState(null),[raw,enter]=useState(""),[error,warn]=useState(""),[busy,pending]=useState(false);
 const [list,save]=useState([]),[which,open]=useState("");
 const epoch=useRef(0),root=useRef(null),picker=useRef(null);
 const current=list.find(x=>x.data.reviewSha256===which);
 const parsed=parse(raw);
 useEffect(()=>()=>{epoch.current++;},[]);
 function reset(to=""){
    ++epoch.current;choose(null);enter("");warn("");pending(false);open(to);
    if(picker.current)picker.current.value="";
    const area=root.current?.closest(".window-body");if(area)area.scrollTop=0;
 }
 useEffect(()=>{
    if(!native?.accepted)return;
    const pin=native.data.reviewSha256;
    const entry={...native,data:{...native.data,local:true,operator:true}};
    save(xs=>[entry,...xs.filter(x=>x.data.reviewSha256!==pin)].slice(0,6));
    reset(pin);received();
 },[native]);
 function select(e){
    const one=e.target.files?.[0];++epoch.current;choose(null);warn("");e.target.value="";
    if(!one)return;
    if(!/\.json$/i.test(one.name)||one.size<2||one.size>524288){warn("Choose one JSON report between 2 bytes and 512 KiB.");return;}
    choose(one);
 }
 async function submit(e){
    e.preventDefault();if(!file||!parsed||busy)return;
    const id=++epoch.current;
    pending(true);warn("");
    try{
       const bytes=await file.arrayBuffer();if(id!==epoch.current)return;
       if(bytes.byteLength!==file.size)throw Error();
       const r=await window.hemlockOS.request("clinic-inbox",{bytes,sha256:parsed.sha});
       if(id!==epoch.current)return;
       if(!r?.ok||!r.value)throw Error();
       if(!r.value.accepted){warn(r.value.reason);return;}
       if(r.value.data.reviewSha256!==parsed.sha)throw Error();
       if(parsed.status&&parsed.status!==r.value.status){warn("The terminal status differs from the report. Check the original command result.");return;}
       const entry={...r.value,data:{...r.value.data,local:true}};
       save(xs=>[entry,...xs.filter(x=>x.data.reviewSha256!==parsed.sha)].slice(0,6));reset(parsed.sha);
    }catch{if(id===epoch.current)warn("The file could not be checked. Select the original local JSON again.");}
    finally{if(id===epoch.current)pending(false);}
 }
 return <section ref={root} className="ri-panel" aria-label="Local review inbox">
   <div className="ri-head">
     <h2>{current?.intake?"Writing review":current?"Local report":"Open a local result"}</h2>
     {!!list.length&&<div className="ri-session">
       <select aria-label="Recent reports in this view" value={which} onChange={e=>reset(e.target.value)} disabled={busy}>
          <option value="">Choose another report…</option>
          {list.map(x=><option key={x.data.reviewSha256} value={x.data.reviewSha256}>{x.intake?x.intake.vote+" · "+x.intake.result.slice(-6):x.row.id.slice(0,8)} · {brief(x.row.request)}</option>)}
       </select>
       {current&&<button className="ri-next" onClick={()=>reset()}>Open another</button>}
       {current&&<button className="ri-forget" onClick={()=>{save(list.filter(x=>x!==current));reset();}}>Forget</button>}
       {(list.length>1||!current)&&<button className="as-link ri-clear" onClick={()=>{save([]);reset();}}>Clear all</button>}
     </div>}
   </div>
   {!current?<>{operator&&<div className="ti-open">
     <div><strong>Have a final intake line?</strong><p>Open the operator and select Verify a result. For a trial JSON copy, use Model Lab → Check a draft. Neither inspection starts a model.</p></div>
     <button className="primary op-inbox" disabled={running} onClick={()=>operator()}>Open Windows operator</button>
   </div>}<div className="ri-start">
     <form onSubmit={submit}>
       <div className="ri-select">
         <b>Standalone v2 review.json</b>
         <div className="ri-file">
           <button type="button" onClick={()=>picker.current?.click()} disabled={busy}>{file?"Change file":"Choose file"}</button>
           <span aria-live="polite">{file?file.name+" · "+file.size.toLocaleString("en-US")+" bytes":"One local JSON file, up to 512 KiB"}</span>
         </div>
         <input ref={picker} type="file" aria-label="Completed report" accept=".json,application/json" hidden disabled={busy} onChange={select}/>
       </div>
       <label>Expected report SHA-256
         <input className="ri-sha" aria-label="Expected report SHA-256" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={320}
           value={raw} placeholder="Paste the final terminal line or its 64-digit sha"
           onChange={e=>{enter(e.target.value);warn("");}} disabled={busy}/>
       </label>
       <p className="rc-hint">{raw&&!parsed?"Use exactly 64 hex digits or the final v2 JSON line.":parsed?.id?"Read terminal result for review-"+parsed.id+". No path is opened.":"Use the completed run’s sha. The earlier request fingerprint identifies a different file."}</p>
       {!!error&&<p role="alert" className="ri-error">{error}</p>}
       <button className="primary ri-open" disabled={!file||!parsed||busy}>{busy?"Checking…":"Check and open"}</button>
       {(raw||file||busy)&&<button className="as-link ri-reset" type="button" onClick={()=>reset()}>Reset</button>}
     </form>
     <aside>
        <strong>Private to this view</strong>
        <p>Standalone files show the editor report alone, without a verified diagnosis.</p>
        <p>Check the file against the operator’s digest. A match identifies the bytes. It cannot authenticate the machine or author.</p>
        <p>Reports stay in memory while Repair study is open. Nothing goes to agents, Notebook or a model.</p>
        <button className="as-link" onClick={draft}>Start a blind request →</button>
     </aside>
   </div></>:<>
      {current.operator&&<div className="op-proof">{current.offlineFixture?"Offline QA handoff · No model ran in this desktop session.":"Windows operator · Local receipt chain checked · Read only"}</div>}
      {current.intake?<ScreenReview entry={current}/>:<div className="ri-bound" role="status">
        <b>SHA-256 matched</b><code>{current.data.reviewSha256}</code>
        <span>{current.operator?(current.offlineFixture?"Simulated transfer":"Local receipts checked"):"Source unverified"} · read only</span>
      </div>}
      <Compare entry={current}/>
      <div className="ri-links">
        <button className="as-link ri-jump" onClick={()=>{
          const el=root.current?.querySelector(".ri-content .rc-pair");
          el?.scrollIntoView({block:"center"});el?.querySelector(".rc-text")?.focus({preventScroll:true});
        }}>{current.row.edited?"Compare passages":"Read original"} &darr;</button>
        {current.row.calls.length>0&&<button className="as-link ri-log" onClick={()=>{
          const el=root.current?.querySelector(".ri-content .rc-calls");if(!el)return;
          el.open=true;el.scrollIntoView({block:"center"});el.querySelector("summary")?.focus({preventScroll:true});
        }}>Inspect calls &darr;</button>}
      </div>
      <div className="ri-content"><ReviewCase key={current.data.reviewSha256} data={current.data} row={current.row}/></div>
   </>}
   {!!list.length&&<p className="rc-hint">Up to six reports stay in this view. Leaving Repair study clears them. Forgetting a report never changes its file.</p>}
   <Guide draft={draft}/>
 </section>;
}
