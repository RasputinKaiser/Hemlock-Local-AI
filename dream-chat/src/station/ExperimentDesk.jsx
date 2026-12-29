import React,{useEffect,useRef,useState} from "react";
import {Glyph,models,clock,shortDate} from "./Kit.jsx";
import {Notebook} from "./Utilities.jsx";
import {Requirements,checkMessage} from "./Requirements.jsx";
import "./experiments.css";
import {CaseComparison} from "./CaseComparison.jsx";
const cut=s=>s?.slice(0,12);
const category={file:"Files",memory:"Memory",queue:"Review queue",import:"Unverified import"};
const claims={located:"Supports",counterevidence:"Gap",absent_claim:"Absent",unknown:"Unsure"};
const length={inside:"In range",below:"Below range",above:"Above range",no_explicit_range:"No range"};
const label=r=>r.reviewer.source==="scripted-fixture"?"Scripted fixture":models[r.reviewer.agent];
const method=(data,r)=>data.methods[r.plan.method]?.[0];
const status={
 CASE_PACKET:"Paste the entire JSON response without duplicate fields, markdown or extra lines.",
 CASE_SCOPE:"Use the reviewed original from a closed repair case, with its two original checks.",
 CASE_MISMATCH:"This response doesn’t match the active review. Compare the current request again.",
 CASE_EVIDENCE:"The draft counts or the edit details disagree. Recheck the saved case before comparing.",
 ACTIVE_REVIEW:"A draft is already open. Finish it or clear it in Check a draft first.",
 SOURCE_CHANGED:"This source is no longer current. Select it again.",DECLINED:"Cancelled. No experiment history changed.",
 ALREADY_SHARED:"This result was already sent to one agent this session.",EXPERIMENT_SCOPE:"This request expired. Prepare a new limited result.",
 ARCHIVE_ONLY:"Reopen the source and run a fresh review before sharing it with an agent.",
 REVIEW_UNCONFIRMED:"The session or source cannot be verified. The review remains private.",
 REVIEW_REQUIRED:"Only a completed private agent review can produce this record.",
 SAVE_FAILED:"The workspace could not save this record. Nothing was shared.",
 LINK_MISMATCH:"Check the exact review ID, draft, method, SHA-256 values, control counts and rollback target.",
 LINK_JSON:"Paste a single plain JSON object under 2 KiB. Duplicate keys are invalid.",
 ALREADY_LINKED:"A comparison or advisory task already exists. This record is locked.",
 LIMIT:"The local history is full. Existing records are preserved.",
 BUSY:"Finish the other approval first.",DRAFT_TEXT:"The draft contains unsupported control characters or markup.",
 REQUEST_TEXT:"Check the request. Use 1–1,600 plain text characters."};
export const experimentMessage=k=>status[k]||"This experiment is unavailable. Check the selected version and access.";

function choices(s,v){
 const notes=(ids,kind)=>s.notes.filter(n=>ids.includes(n.id)).map(n=>({kind,key:n.id,title:n.title,text:n.body,revision:1}));
 return [
 ...(v?.trial?[{kind:"import",key:v.id,title:v.trial.role,text:v.text,revision:1}]:[]),
 ...s.documents.map(d=>({kind:"file",key:d.name,title:d.name,text:d.versions.at(-1).text,revision:d.versions.length})),
 ...notes(s.pinned,"memory"),...notes(s.reviewed,"queue")];
}
const pointer=({kind,key,revision})=>({kind,key,revision});
const token=o=>JSON.stringify(pointer(o));

function Setup({s,data,v,open,invoke,busy}){
 const possible=choices(s,v);
 const [selected,setSelected]=useState(()=>data.selection?token(data.selection.source):"");
 const proposal=data.selection?.plan;
 const [question,setQuestion]=useState(""),[intention,goal]=useState(proposal?.intention||"coverage");
 const [strategy,plan]=useState(proposal?.method||"memory"),[forecast,predict]=useState(proposal?.forecast||"");
 const o=possible.find(x=>token(x)===selected);
 const imported=o?.kind==="import",request=imported?v.request:question;
 if(v&&!v.trial)return <div className="ex-alert"><b>Another draft is open</b>
   <p>Close the draft in Model Lab → Check a draft before starting a separate experiment. Its private results are still there.</p>
   <button onClick={()=>open("weights")}>Go to Model Lab</button></div>;
 if(!possible.length)return <section className="ex-empty">
   <h2>Choose one piece of writing</h2>
   <p>Save a draft in Files, pin a note to Memory, or paste an exported trial into Model Lab → Check a draft. You decide what a reviewer sees.</p>
   <div className="actions">{["artifact","memory","notebook","weights"].map(id=><button key={id} onClick={()=>open(id)}><Glyph id={id} size={22}/>{s.apps[id]}</button>)}</div>
 </section>;
 return <form className="ex-setup" onSubmit={e=>{
  e.preventDefault();
  if(o&&forecast&&request.trim())invoke("begin",{source:pointer(o),request,plan:{method:strategy,intention,forecast}});
 }}>
  <section>
   <div className="ex-step"><span>1</span><strong>Choose the source</strong></div>
   {proposal&&<div className="ex-method">Proposed by {label({reviewer:data.selection.originator})}. If you change the source or plan, it will be recorded as your own.</div>}
   <label>Saved version<select required aria-label="Experiment source" value={selected} onChange={e=>setSelected(e.target.value)}>
     <option value="">Choose a draft or note</option>
     {possible.map(x=><option key={token(x)} value={token(x)}>{category[x.kind]} · {x.title} · {x.kind==="file"?"v"+x.revision:x.kind==="import"?"active":"№ "+x.key}</option>)}
   </select></label>
   {selected&&!o&&<p className="ex-caution">The selected version has changed. Choose a current source.</p>}
   {o&&<details className="ex-literal"><summary>Preview exact text · {o.text.length} characters</summary><pre>{o.text}</pre></details>}
   {imported?<><p className="ex-caution">One pasted arm. Its authorship, stop and reported result are unverified. Clearing the import ends access.</p>
     <div className="ex-literal"><b>Writing request</b><p>{request}</p></div></>:
   <label>Original assignment<textarea aria-label="Experiment assignment" rows={4} maxLength={1600} placeholder="What should the draft accomplish?" required value={question} onChange={e=>setQuestion(e.target.value)}/></label>}
   <small>The private reviewer sees this request, draft, requirements and measurements. Method and forecast remain outside that review.</small>
   <details><summary>Ask a parent agent to propose a plan</summary>
    <p>In Agents, choose <b>Propose one experiment</b> and either <b>Read files</b> or <b>Read notes</b>. These allow reading that collection. For a single private source, set the plan here yourself.</p>
    <small>The parent can propose a method and forecast. It cannot start a review. Adopt its plan here only after it finishes.</small>
    <button type="button" className="as-link" onClick={()=>open("crew")}>Open Agents →</button>
   </details>
  </section>
  <section>
   <div className="ex-step"><span>2</span><strong>Record a prediction</strong></div>
   <label>Intention<select aria-label="Experiment intention" value={intention} onChange={e=>goal(e.target.value)}>
    {Object.entries(data.intentions).map(([id,name])=><option key={id} value={id}>{name}</option>)}
   </select></label>
   <label>Expected review<select required aria-label="Forecast" value={forecast} onChange={e=>predict(e.target.value)}>
     <option value="">Choose a forecast</option>
     {Object.entries(data.forecasts).map(([id,name])=><option key={id} value={id}>{name}</option>)}
   </select></label>
   <fieldset><legend>Method to investigate</legend>
    <div className="ex-pills">{Object.entries(data.methods).map(([k,[text]])=><button key={k} type="button" aria-pressed={k===strategy} onClick={()=>plan(k)}>{text}</button>)}</div>
    <div className="ex-method" role="status">{data.methods[strategy][1]}</div>
   </fieldset>
  </section>
   <div className="ex-row ex-advance"><small>Forecast locked for this review. No model runs until you approve a separate agent task.</small>
    <button className="primary ex-begin" disabled={busy||!o||!request.trim()||!forecast}>Prepare review →</button></div>
 </form>;
}

function Review({v,data,req,busy,invoke,send,showRecord}){
 const d=data.draft,m=v?.milestone;
 const running=["running","verifying"].includes(m?.state)||v?.state==="running";
 if(v?.id!==d.id)return <p role="status">Reading selected version…</p>;
 const stale=d.stale||v.state==="stale";
 return <section className="wi-page ex-review">
  <div className="ex-row">
   <div><span className="ex-label">{category[d.origin.kind]} · revision {d.origin.revision}</span><h2>{d.title}</h2></div>
   <button className="ex-close" disabled={busy||running} onClick={()=>send({op:"clear",id:v.id})}>Close private review</button>
  </div>
  <details><summary>{method(data,d)} · {data.intentions[d.plan.intention]} · {data.forecasts[d.plan.forecast]}</summary>
   <p>{v.request}</p><code>SHA-256 · {d.origin.draft}</code>
   <small>Draft and quotes stay in this review. Closing it clears them from the review session. For a pasted trial, close also revokes sharing.</small>
  </details>
  {stale?<p className="ex-alert">The source changed or left the queue. Close this review and select a new version.</p>:
   <>
    {d.record?<div className="ex-row ex-saved"><b>Limited record saved</b><button className="primary" onClick={()=>showRecord(d.record)}>Open record →</button></div>:
     m?.state==="reviewed"&&(m.source==="manual"?<p className="ex-caution">Your manual review remains here. A shareable record needs an independently authorized agent review.</p>:
     <div className="ex-row ex-saved">
       <div><strong>Keep the claims without the text?</strong><small>Store the plan, IDs, word count and claim categories. No one else sees them yet.</small></div>
       <button className="primary ex-keep" disabled={busy} onClick={()=>invoke("keep",{id:v.id,check:m.id})}>Review & keep…</button>
     </div>)}
    <Requirements v={v} req={req} send={send} busy={busy||!!d.record}/>
   </>}
 </section>;
}

function Outcome({item}){
 const a=item.advice;
 if(!a)return null;
 const state=a.status==="complete"?"Returned":a.status==="verifying"?"Checking release":a.status;
 return <section className="ex-outcome" aria-live="polite">
   <div className="ex-row"><strong>Next step · {a.source==="scripted-fixture"?"Scripted fixture":models[a.agent]}</strong><small>{state}</small></div>
   {a.result?<><h2>{({leave:"Leave unchanged",compare:"Compare alternatives",inspect:"Inspect the evidence",hold:"Hold for judgment"})[a.result.next]}</h2>
    <p dir="auto">{a.result.reason}</p><small>Recommendation only. No action was executed.</small>
    <details><summary>Which summary did the agent see?</summary><code>Task · {a.job}{"\n"}Summary · {a.result.sharedDigest}{"\n"}Release · {a.release?.hash||"No live release"}</code></details></>:
    <p>{["failed","cancelled","stale","unconfirmed"].includes(a.status)?"No recommendation was accepted. The private material stays out of agent history.":"Review the task in Agents. A response is withheld until session release."}</p>}
 </section>;
}

function Record({data,item,back,busy,invoke,req}){
 const {r,valid,session,attached,handout,advice}=item;
 const [packet,paste]=useState(""),[out,exported]=useState(null);
 const agree=item.observed===r.plan.forecast;
 const [handoff,offered]=useState(false);
 const x=attached?.data;
 return <section className="ex-record">
   <div className="ex-row"><button className="as-link" onClick={back}>← All records</button>
    <span className="ex-label">{category[r.origin.kind]} · v{r.origin.revision} · {cut(r.sha256)}</span></div>
   <h2>{data.intentions[r.plan.intention]}</h2>
   <p className="quiet">{r.originator?"Plan by "+label({reviewer:r.originator})+" · ":""}{method(data,r)} · {label(r)} · {r.words} English words · {length[r.length]}</p>
   {!valid?<div className="ex-alert">Access ended. A source changed, left its collection, or was revoked. The saved categories remain for audit.</div>:
    !session&&<div className="ex-caution">Reopened local history. A new private review is required before further agent access.</div>}
   <div className="ex-side"><div><span>Predicted review</span><b>{data.forecasts[r.plan.forecast]}</b></div>
    <div><span>Reviewer claims</span><b>{data.forecasts[item.observed]}</b></div></div>
   <div className="ex-tags">{r.claims.map((c,i)=><span key={i} data-claim={c}>№ {i+1} · {claims[c]}</span>)}</div>
   <small>{agree?"Forecast matched the claims.":"The reviewer differed from the forecast."} A located quote can still be wrong. No change to a model was measured by this review.</small>
   {valid&&session&&r.origin.kind==="import"&&r.plan.method==="direct"&&r.plan.intention==="repeat"&&data.draft?.record===r.sha256&&
       <CaseComparison review={r.sha256} busy={busy} invoke={invoke}/>}
   {x?<section className="ex-linked"><div className="ex-row"><strong>Reported effect · {x.effect}</strong><span className="ex-flag">Unverified import</span></div>
     <p>{x.total===null?"No control counts supplied.":x.identical+" of "+x.total+" controls reported identical."} No installation requested.</p>
     <details><summary>Artifact and rollback references</summary>
       <code>Base · {x.base}{"\n"}Artifact · {x.artifact}{"\n"}Report · {x.report}{"\n"}Rollback target · {x.revertTo}</code>
       <small>The original is named as the rollback target. No artifact has been opened or activated. For a separate test, ask its owner to verify these hashes.</small>
     </details>
   </section>:<p className="ex-none">No permanent link saved.</p>}
   {advice?<Outcome item={item}/>:valid&&session&&<section className="ex-invite">
     <div className="ex-row"><div><strong>Ask another agent about this result</strong>
      <small>One turn. Only the summary below is shared after a separate approval. No text, filenames, task history or weights.</small></div>
      <button className="primary ex-share" disabled={busy} onClick={async()=>{
        if(await req("suggest",{source:"experiment",review:r.sha256}))offered(true);
      }}>Prepare handoff →</button></div>
     {handoff&&<p>In Agents, use the suggested task and select a local reviewer. Return here for the recommendation.</p>}
     <details className="ex-disclosure"><summary>Preview exact data shared</summary><pre>{JSON.stringify(handout,null,2)}</pre></details>
   </section>}
   {valid&&<details className="ex-bridge">
     <summary>Attach a separate, unverified comparison</summary>
     <p>Copy the request by hand. The hashes can identify this text if someone already has a copy. Keep it local.</p>
     {!out?<button disabled={busy} onClick={async()=>exported(await invoke("export",{review:r.sha256}))}>Show request JSON</button>:
       <textarea aria-label="Local comparison request" readOnly rows={5} value={JSON.stringify(out)} onFocus={e=>e.target.select()}/>}
     {!attached&&!advice&&<><label>Paste one comparison summary<textarea className="ex-packet" aria-label="Unverified comparison" rows={4}
       spellCheck={false} value={packet} maxLength={2048} onChange={e=>paste(e.target.value)} placeholder="hemlock.experiment.link.v1 JSON"/></label>
       <small>Once you link a comparison or share this record, it is locked. No paths, raw drafts or instructions are accepted.</small>
       <button className="ex-attach" disabled={busy||!packet.trim()} onClick={()=>invoke("link",{review:r.sha256,packet})}>Review link…</button></>}
   </details>}
   <details><summary>Local identity and provenance</summary>
    <p>{data.methods[r.plan.method][1]}</p>
    <pre>{JSON.stringify(r,null,2)}</pre>
    <small>The local record digest checks consistency. It is not an external signature.</small>
   </details>
   {valid&&<button className="as-link ex-revoke" disabled={busy} onClick={()=>invoke("revoke",{review:r.sha256})}>Revoke future access…</button>}
 </section>;
}

function Pending({data,invoke,busy}){
 const p=data.pending;
 if(!p)return null;
 const ready=p.status==="ready";
 return <aside className="ex-invite ex-pending">
  <div className="ex-row"><strong>{ready?label({reviewer:p.originator}):models[p.agent]} · proposed experiment</strong>
  <button className="as-link" disabled={busy} onClick={()=>invoke("dismiss",{id:p.id})}>Dismiss</button></div>
  {ready?<><p>{category[p.source.kind]} · {p.source.key} · v{p.source.revision} · {data.methods[p.plan.method][0]}</p>
   <small>{data.intentions[p.plan.intention]} · {data.forecasts[p.plan.forecast]}</small>
   <div className="ex-row"><small>Review the plan first. Adopting it sends nothing to a model.</small>
    <button className="ex-adopt" disabled={busy||!!data.draft} onClick={()=>invoke("adopt",{id:p.id})}>Use this plan</button></div></>:
    <p role="status">{({stale:"Source changed. This plan is unavailable.",failed:"Parent task failed.",unconfirmed:"Could not verify the local release.",cancelled:"Parent task cancelled."})[p.status]||"Waiting for the parent task and its session release."}</p>}
 </aside>;
}

export function Experiments({s,req,open}){
 const [data,set]=useState(null),[v,active]=useState(null),[tab,choose]=useState("review"),[key,show]=useState("");
 const [busy,pause]=useState(false),[error,warn]=useState("");
 const seq=useRef(0),choice=useRef(null),top=useRef(null),working=useRef(false);
 const [failed,fail]=useState(false);
 function switchTo(k){choose(k);warn("");top.current?.scrollIntoView({block:"nearest"})}
 function record(id){show(id);switchTo("records")}
 async function refresh(){
    const revision=++seq.current;
    const a=await req("experiment",{op:"view"});
    const b=await req("writing-incident",{op:"current"});
    if(revision!==seq.current)return;
    if(!a||!b?.ok){set(null);active(null);fail(true);return}
    fail(false);
    if(a.selection?.key&&choice.current!==a.selection.key){
      choice.current=a.selection.key;switchTo("review");
    }
    set(a);active(b.value);
 }
 useEffect(()=>{void refresh();return()=>{seq.current++}},[s.version,req]);
 async function invoke(op,x){
   if(working.current)return null;
   working.current=true;pause(true);warn("");
   try{
     const r=await req("experiment",{op,...x},{inline:op.startsWith("case-")});
     if(r?.review&&op==="keep")record(r.review);
     if(op!=="export"&&!op.startsWith("case-"))await refresh();
     return r;
   }finally{working.current=false;pause(false)}
 }
 async function send(x){
   if(working.current)return;
   working.current=true;pause(true);warn("");
   try{
    const r=await req("writing-incident",x);
    if(!r?.ok)warn(checkMessage(r?.code)||experimentMessage(r?.code));
    await refresh();
   }finally{working.current=false;pause(false)}
 }
 const items=data?.records||[],selected=items.find(i=>i.r.sha256===key);
 return <div className="page ex-desk">
   <div ref={top} className="ex-title">
     <div><h1>Experiments</h1><span className="ex-context">Private workspace · Training off</span></div>
     <button className="as-link" onClick={()=>open("weights")}>Model Lab ↗</button>
   </div>
   <nav aria-label="Experiments">
     <button aria-pressed={tab==="review"} onClick={()=>switchTo("review")}>{data?.draft?"Private review":"New review"}</button>
     <button aria-pressed={tab==="records"} onClick={()=>record("")}>Records · {items.length}</button>
     <button aria-pressed={tab==="queue"} onClick={()=>switchTo("queue")}>Review queue · {s.reviewed.length}</button>
   </nav>
   {error&&<div role="alert" className="ex-alert">{error}</div>}
   {data?.pending&&<Pending {...{data,invoke,busy}}/>}
   {tab==="queue"?<Notebook {...{s,req,open}} id="dream"/>:
    !data&&failed?<div className="ex-alert" role="alert"><p>The selected source could not be read. Your saved records are unchanged.</p><button onClick={()=>{fail(false);void refresh()}}>Reload workspace</button></div>:
    !data?<p role="status">Reading the selected workspace…</p>:
    tab==="review"?data.draft?<Review {...{data,v,req,busy,invoke,send}} showRecord={record}/>:
      <Setup key={data.selection?.key||"manual"} {...{s,data,v,open,invoke,busy}}/>:
    selected?<Record key={key} item={selected} {...{data,busy,invoke,req}} back={()=>record("")}/>:
    !items.length?<section className="ex-empty"><h2>No saved results yet</h2><p>Keep a limited result after an approved private review. Unfinished and manual reviews stay out of this history.</p>
     <button onClick={()=>switchTo("review")}>Open review</button></section>:
    <div className="ex-list">{items.map(({r,valid,attached,advice})=><button key={r.sha256} onClick={()=>record(r.sha256)}>
      <Glyph id={r.origin.kind==="file"?"artifact":r.origin.kind==="memory"?"memory":"dream"} size={34}/>
      <span><strong>{data.intentions[r.plan.intention]}</strong><small>{method(data,r)} · {label(r)} · v{r.origin.revision} · {cut(r.sha256)}</small></span>
      <span><b>{!valid?"Access ended":advice?"Advice · "+advice.status:attached?"Linked · unverified":"Review saved"}</b>
       <small>{shortDate(r.at)} · {clock(r.at)}</small></span></button>)}</div>}
 </div>;
}
