import React,{useState,useRef,useEffect} from "react";
import "./requirements.css";

const faults={
 EXTRA_TEXT:"Only a single JSON response is accepted. Additional prose or code blocks cannot be used.",
 CHECK_CHANGED:"The check no longer matches this selection. Prepare a fresh review.",
 CHECK_EVIDENCE:"Some evidence is missing or invalid. Check the marked requirements.",
 CHECK_OPTIONS:"Choose your requirements again.",
 CHECK_EXISTS:"This draft already has a requirement check. Clear that check to replace it.",
 CHECK_EXPIRED:"This check is no longer current. Open the draft again.",
 REQUIREMENTS:"Give one to four distinct requirements, up to 500 characters each. Remove hidden controls and template markers.",
 WORD_RANGE:"Enter both word limits as integers from 0 to 12,000, with the smaller one first.",
 REFRAIN:"Use one complete sentence with final punctuation and no extra spaces around it. Enter a count from 1 to 32.",
 INCOMPLETE_REVIEW:"The reviewer did not finish the reply. No assessment was accepted.",
 REPLY_JSON:"The reply was not a single JSON object.",
 REPLY_SHAPE:"The reply did not use the requirements command.",
 CRITIQUE:"A critique of 1 to 800 characters is required.",
 EVIDENCE_KEYS:"Evidence must use only the listed requirement numbers.",
 DUPLICATE_KEY:"The reply supplied a field twice.",
 REQUEST:"Check the writing request.",
 DRAFT_FINISH:"Select one known ending status or leave it unknown.",
 SOURCE_CHANGED:"The saved file changed. Return to the latest draft.",
 ACTIVE_REVIEW:"Finish or cancel the active task first."
};
const problems={
 CLAIM_SHAPE:"The model must give one claim per requirement. Support and gaps need one quote. Missing and uncertain claims take none.",
 NOT_FOUND:"The quoted text does not occur in this version.",
 AMBIGUOUS:"This text appears more than once. Select the exact occurrence in the draft.",
 OFFSETS:"The positions are outside the draft.",
 SLICE_MISMATCH:"The text does not match the stated positions.",
 SPAN_FORMAT:"Use a nonempty quote of up to 500 characters.",
 SPAN_LIST:"Use one to three quotes or state absent or unknown.",
 DUPLICATE_SPAN:"The same location was cited twice.",
 BAD_OCCURRENCE:"This occurrence doesn't exist."
};
const names={maple:"Maple",liquid3:"Liquid 3",qwen4:"Qwen"};
const states={located:"Quote found",missing:"No response",invalid:"Check evidence",absent_claim:"Reported absent",unknown:"Reviewer unsure"};
const endings={unknown:"Unknown",stop:"Natural stop reported",length:"Length cap reported",interrupted:"Interrupted"};
const label=(m)=>m.source==="manual"?"Manual review":m.source==="scripted-fixture"?"Scripted fixture":
 m.source==="desktop-session"?(names[m.agent]||"Local agent")+" · local session":"No reviewer";
const message=k=>faults[k]||"Review unavailable. Check this draft and the selected reviewer.";
export const checkMessage=k=>faults[k];
const digest=v=>v.slice(0,12);
function Setup({v,send,busy}){
 const [must,edit]=useState([""]),[low,lo]=useState(""),[high,hi]=useState("");
 const [sentence,line]=useState(""),[times,count]=useState(""),[draftFinish,finish]=useState("unknown");
 function submit(e){
   e.preventDefault();
   const options={must,draftFinish};
   if(low!==""||high!=="")options.words=[Number(low),Number(high)];
   if(sentence||times!=="")options.refrain={sentence,times:Number(times)};
   send({op:"requirements",id:v.id,options});
 }
 return <form className="ms-form" onSubmit={submit}>
   <div className="wi-line"><strong>What needs to be here?</strong><small>{must.length} / 4 requirements</small></div>
   <p>Give one concrete fact or action per line. You can cite the draft yourself or ask a local reviewer.</p>
   {must.map((value,i)=><div className="ms-row" key={i}>
    <label><span>{i+1}</span><textarea required rows={2} maxLength={500} aria-label={"Requirement "+(i+1)} value={value}
      placeholder={i===0?"For example, explain where visitors meet.":"Add a separate requirement."}
      onChange={e=>edit(must.map((x,j)=>i===j?e.target.value:x))}/></label>
    {must.length>1&&<button type="button" aria-label={"Remove requirement "+(i+1)} onClick={()=>edit(must.filter((_,j)=>j!==i))}>×</button>}
   </div>)}
   {must.length<4&&<button className="as-link ms-add" type="button" onClick={()=>edit([...must,""])}>+ Add requirement</button>}
   <div className="ms-fields">
     <label>Draft ending<select aria-label="Draft ending" value={draftFinish} onChange={e=>finish(e.target.value)}>
       {Object.entries(endings).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
     <label>Min words<input type="number" min={0} max={12000} step={1} required={high!==""} value={low} onChange={e=>lo(e.target.value)} placeholder="Optional"/></label>
     <label>Max words<input type="number" min={0} max={12000} step={1} required={low!==""} value={high} onChange={e=>hi(e.target.value)} placeholder="Optional"/></label>
   </div>
   <details><summary>Intentional refrain · optional</summary>
     <label>Exact sentence<textarea rows={2} maxLength={400} required={times!==""} value={sentence} onChange={e=>line(e.target.value)}/></label>
     <label>Expected occurrences<input type="number" min={1} max={32} step={1} required={!!sentence} value={times} onChange={e=>count(e.target.value)}/></label>
   </details>
   <details><summary>Read this draft · {v.evidence.words} English words</summary><pre className="ms-source">{v.text}</pre></details>
   <div className="wi-line"><small>Private to this workspace session. No model call.</small>
    <button className="primary ms-bind" disabled={busy||must.some(s=>!s.trim())}>Bind to this draft</button></div>
 </form>;
}
function Measures({m,jump}){
 const {words,length,range,draftFinish,scope,refrain}=m.observations;
 return <div className="ms-measure">
   <div className="wi-line"><strong>{words} English words</strong>
   <span data-warn={!!range&&length!=="inside"}>{range?({above:"Above",below:"Below",inside:"Within"})[length]+" "+range.join("–"):"No word range supplied"}</span></div>
   <small>{endings[draftFinish]} · {scope}</small>
   {refrain&&<div className="ms-refrain"><b data-warn={!refrain.exactCount}>Exact sentence · {refrain.observed} of {refrain.times} requested</b>
    <p>{refrain.sentence}</p>
    {refrain.first32.map(([start,end],i)=><button key={start} type="button" onClick={()=>jump({start,end})}>View {i+1}</button>)}
    <small>English sentence boundaries. Case and punctuation matter. Count does not establish intent.{refrain.omitted>0?" First 32 locations shown.":""}</small>
   </div>}
 </div>;
}
function Draft({value,span,select,anchor}){
 const ref=useRef(null);
 function selected(){
   if(!select)return;
   const s=window.getSelection();
   if(!s||!s.rangeCount||s.isCollapsed||!ref.current)return;
   const r=s.getRangeAt(0);
   if(!ref.current.contains(r.startContainer)||!ref.current.contains(r.endContainer))return;
   const preceding=r.cloneRange();preceding.selectNodeContents(ref.current);preceding.setEnd(r.startContainer,r.startOffset);
   const start=preceding.toString().length,quote=r.toString(),end=start+quote.length;
   if(quote.trim()&&value.slice(start,end)===quote)select({start,end,quote});
 }
 useEffect(()=>{if(span)ref.current?.querySelector("mark")?.scrollIntoView({block:"nearest"})},[span]);
 return <div ref={anchor} className="ms-literal"><div className="wi-line"><b>Selected draft</b>
   {span&&<small>UTF-16 [{span.start}, {span.end})</small>}</div>
   <pre ref={ref} tabIndex={0} className="ms-source" aria-label="Selected draft" onMouseUp={selected} onKeyUp={selected} onTouchEnd={selected}>{span?
     <>{value.slice(0,span.start)}<mark>{value.slice(span.start,span.end)}</mark>{value.slice(span.end)}</>:value}</pre></div>;
}
function RowProblems({row}){
 return row?.status==="missing"?<small className="ms-warning">Choose a response for this requirement.</small>:
 row?.problems?.map((p,i)=><small className="ms-warning" key={i}>{p.span?"Quote "+p.span+" · ":""}{problems[p.error]||"Check this quote."}</small>);
}
const modelReading={located:"Model claims support",counterevidence:"Model reports a gap",absent_claim:"Model reports absence",unknown:"Model is unsure",missing:"Missing model response",invalid:"Quote or claim rejected"};
function Findings({result,jump}){
 const fromModel=result.schema==="hemlock.writing.milestones.directional1";
 return <div className="ms-findings">
   {result.rows.map(r=><section className="ms-card" key={r.id}>
    <div className="wi-line"><strong>{r.id}. {r.requirement}</strong>{fromModel?<span className="ms-claim">{modelReading[r.status]}</span>:<span data-state={r.status}>{states[r.status]}</span>}</div>
    {r.spans.map(q=><button className="ms-quote" key={q.start+"."+q.end} onClick={()=>jump(q)}>
     {q.match==="word-apostrophe"&&<span className="ms-spelling">
       <small>Model quotation · apostrophe style differs</small><code>{q.submittedQuote}</code>
       <small>Exact text in this draft</small><code>{q.quote}</code>
     </span>}
     <span>{q.before}<mark>{q.quote}</mark>{q.after}</span>
     <small>Show in draft · [{q.start}, {q.end})</small></button>)}
    {r.status==="absent_claim"&&<small>Absence is a reviewer claim. Check the passage for other wording.</small>}
    <RowProblems row={r}/>
   </section>)}
   {result.critique!=null&&<div className="ms-critique"><b>Critique</b><p>{result.critique}</p></div>}
 </div>;
}

function Manual({v,m,selected,reset,send,busy,jump}){
 const [rows,set]=useState(()=>m.requirements.map(()=>({kind:"",quotes:[]})));
 const [critique,write]=useState("");
 function change(i,patch){set(rows.map((r,j)=>i===j?{...r,...patch}:r))}
 function insert(i,quote){
   const retained=rows[i].quotes.filter(q=>q.quote.trim());
   change(i,{kind:"cite",quotes:[...retained,quote]});
   if(Object.hasOwn(quote,'start'))reset();
 }
 function submit(e){
   e.preventDefault();
   const evidence=Object.fromEntries(rows.map((r,i)=>[i+1,r.kind==="cite"?r.quotes:r.kind]));
   const reply=JSON.stringify({command:"writing.milestones",input:{evidence,critique}});
   send({op:"manual",id:v.id,check:m.id,reply});
 }
 const valid=rows.every(r=>r.kind&&
     (r.kind!=="cite"||r.quotes.length&&r.quotes.every(q=>q.quote.trim())));
 return <form className="ms-manual" onSubmit={submit}>
   <div className="ms-tip">{selected?<><b>Selection · {selected.quote.length} characters</b>
      <span>{selected.quote.length<=500?"Attach to a requirement below.":"Select 500 characters or fewer."}</span>
      <button type="button" className="as-link" onClick={reset}>Clear selection</button></>:
      <small>Select words in the draft above and attach them below, or paste an exact quote for a unique match.</small>}</div>
   {rows.map(({kind,quotes},i)=><section className="ms-card" key={i}>
     <strong>{i+1}. {m.requirements[i].requirement}</strong>
     <div className="wi-line">
      <select aria-label={"Evidence "+(i+1)} required value={kind} onChange={e=>{
        const next=e.target.value;change(i,{kind:next,quotes:next==="cite"&&!quotes.length?[{quote:""}]:quotes});
      }}>
       <option value="">Choose evidence…</option><option value="cite">Cite text</option>
       <option value="absent">Absent</option><option value="unknown">Unsure</option>
      </select>
      <button className="ms-attach" type="button" onClick={()=>insert(i,selected)}
       disabled={!selected||selected.quote.length>500||quotes.filter(q=>q.quote.trim()).length>=3}>Attach selection</button>
     </div>
     {kind==="cite"&&<>
       {quotes.map((q,n)=><div key={n} className="ms-span">
        {q.start==null?<div className="ms-pasted"><textarea rows={2} aria-label={"Quote "+(i+1)+"."+(n+1)} maxLength={500}
          placeholder="Paste exact text, including original punctuation" required value={q.quote}
          onChange={e=>change(i,{quotes:quotes.map((item,k)=>k===n?{quote:e.target.value}:item)})}/>
          <label>Occurrence for repeated text
           <input type="number" min={1} step={1} max={12000} aria-label={"Occurrence "+(i+1)+"."+(n+1)}
             placeholder="Optional" value={q.occurrence??""}
             onChange={e=>change(i,{quotes:quotes.map((item,k)=>k!==n?item:e.target.value===""?{quote:q.quote}:{...q,occurrence:Number(e.target.value)})})}/>
          </label></div>:
          <button type="button" className="ms-quote" onClick={()=>jump(q)}>
           <span>{q.quote}</span><small>[{q.start}, {q.end})</small></button>}
         <button type="button" aria-label={"Remove quote "+(i+1)+"."+(n+1)} onClick={()=>change(i,{quotes:quotes.filter((_,k)=>k!==n),kind:quotes.length===1?"":kind})}>×</button>
       </div>)}
       {quotes.length<3&&<button type="button" className="as-link" onClick={()=>insert(i,{quote:""})}>+ Another quote</button>}
     </>}
     <RowProblems row={m.partial?.rows[i]}/>
   </section>)}
   <label>Critique<textarea rows={3} aria-label="Critique" required maxLength={800} value={critique} onChange={e=>write(e.target.value)}
     placeholder="Explain which details the draft covers, misses or leaves uncertain."/></label>
   <div className="wi-line"><small>Only verifies locations. Your judgment remains yours.</small>
    <button className="primary ms-submit" disabled={busy||!valid||!critique.trim()}>Check my evidence</button></div>
 </form>;
}
function Bound({v,m,send,req,busy}){
 const [manual,toggle]=useState(!!m.partial&&m.state==="ready");
 const [selection,pick]=useState(null),[span,highlight]=useState(null);
 const [disconnect,confirm]=useState(false),[offered,offer]=useState(false);
 const target=useRef(null);
 const jump=q=>{highlight({...q});target.current?.scrollIntoView({block:"nearest"})};
 const ready=m.state==="ready",wait=["running","verifying"].includes(m.state);
 const result=m.result||(m.state==="failed"?m.partial:null);
 async function suggest(){
   const ok=await req("suggest",{source:"milestones",id:v.id,check:m.id});
   if(ok!==false)offer(true);
 }
 return <section className="ms-bound">
   <div className="wi-line">
    <strong>{m.requirements.length} {m.requirements.length===1?"requirement":"requirements"} · {label(m)}</strong>
    {!wait&&!disconnect&&<button className="as-link ms-reset" disabled={busy} onClick={()=>confirm(true)}>Replace check…</button>}
   </div>
   {disconnect&&<div className="ms-tip">
    <span>Discard this checklist, its evidence and the private result? Your draft and loop review stay here.</span>
    <button disabled={busy} onClick={()=>confirm(false)}>Keep</button>
    <button disabled={busy} onClick={()=>send({op:"forget-check",id:v.id,check:m.id})}>Discard check</button>
   </div>}
   {m.state==="reviewed"&&<small role="status">Review ready · Locations checked. Read the evidence before judging coverage.</small>}
   <Measures m={m} jump={jump}/>
   {ready&&<div className="ms-choices">
    <button className="ms-own" aria-pressed={manual} onClick={()=>toggle(true)}>Review myself</button>
    <button className="ms-local" disabled={busy||!!m.fault||v.state==="running"} onClick={suggest}>Prepare agent review →</button>
    <small>{m.fault?"Finish your manual review or replace the check for a fresh review.":
      offered?"Choose a reviewer in Agents. A local run needs its own approval.":
      "One local reply requires approval. The 4,096-token context must fit the prompt and up to 192 generated tokens. Long reviews may fail or stop early. No edits or file access."}</small>
   </div>}
   {wait&&<p role="status">{m.state==="running"?"Review in progress. Pause or cancel in Agents.":"Checking the local session release before showing the result."}</p>}
   {m.fault&&<p role="alert" className="wi-error">{message(m.fault)} · {m.fault}</p>}
   {m.state==="cancelled"&&<p className="wi-error">Cancelled. No reviewer result was accepted.</p>}
   {m.state==="unconfirmed"&&<p className="wi-error">Local session release could not be verified. The reply is withheld.</p>}
   {m.state==="failed"&&<p className="wi-error">{m.partial?"Partial evidence only. The review was rejected.":"No accepted review. Check the task in Agents."}</p>}
   {!result&&!(manual&&ready)&&<ol className="ms-list">{m.requirements.map(r=><li key={r.id}>{r.requirement}</li>)}</ol>}
   <Draft value={v.text} span={span} anchor={target} select={manual&&ready?pick:null}/>
   {manual&&ready&&<Manual v={v} m={m} selected={selection} reset={()=>pick(null)} send={send} busy={busy} jump={jump}/>}
   {result&&<><p className="ms-tip">Highlights show the exact location of a quote. Check its meaning and nearby words before relying on it.</p>
     {m.modelCheckSha256&&<p>Support, gaps and absences are model claims. The check establishes where each quote appears. You decide whether it fits.</p>}
     <Findings result={result} jump={jump}/></>}
   <details className="ms-binding"><summary>Source and verification · {digest(m.checkSha256)}</summary>
    <p>{label(m)}{m.reviewTokens!=null?" · "+m.reviewTokens+" generated tokens":""}. A hash ties the evidence to this draft. It does not prove who wrote the review.</p>
    <code>Draft · {m.textSha256}{"\n"}Incident · {m.incidentSha256}{"\n"}Check · {m.checkSha256}</code>
    {m.modelCheckSha256&&<code>Model packet · {m.schema}{"\n"}Messages · {m.messagesSha256}{"\n"}Separate manual check · {m.manualCheckSha256}</code>}
    {m.result&&<code>Receipt · {m.result.receiptSha256}</code>}
    {m.reply&&<><b>Literal reply</b><pre>{m.reply}</pre></>}
    <small>Checklist and response stay in this workspace session. No automatic decision, correction or promotion.</small>
   </details>
 </section>;
}
export function Requirements({v,send,req,busy}){
 if(v.state==="stale")return <p role="alert" className="wi-error">File changed. This requirement check is unavailable. Inspect the latest version.</p>;
 return v.milestone?<Bound key={v.milestone.id} v={v} m={v.milestone} send={send} req={req} busy={busy}/>:<Setup key={v.id} v={v} send={send} busy={busy}/>;
}
