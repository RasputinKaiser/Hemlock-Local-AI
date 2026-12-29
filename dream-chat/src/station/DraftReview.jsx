import React,{useState,useEffect,useRef} from "react";
import "./draft_review.css";
import {StoryDesk} from "./StoryDesk.jsx";

export function SelectionEntry({onClick,disabled}){
 return <button disabled={disabled} onClick={onClick} className="dr-entry">
  <svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true">
   <rect width="44" height="44" rx="11" fill="#945634"/>
   <path d="M10 12h21v23H10z" fill="#dda982"/><path d="M14 9h20v23H14z" fill="#fff6e5"/>
   <path d="M18 15h12m-12 4h8m-7 6 3 3 7-6" stroke="#945634" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
  <span><small>Blind review · Maple & Qwen</small><b>Draft review</b><span>Compare drafts, close the review and save a story in Files.</span></span><strong>Review →</strong>
 </button>;
}
const sets={mended:"Mended · revised",earlier:"Mended · earlier",letter:"Letter · pilots"};
const join=x=>x.join(", ");
const fmt=x=>Number(x.toFixed(5));
const title=i=>i===null?"Abstain":"Candidate "+i;
const verdict=x=>x===null?"No decision":x.choice===null?"Abstained":title(x.choice);
const excerpt=r=><><mark>{r.phrase}</mark>{r.tail.slice(r.phrase.length)}</>;
function Progress({words}) {
 const width=Math.min(100,words/4);
 return <div className="dr-meter" aria-hidden="true"><span/><i style={{width:width+"%"}}/><b style={{left:width+"%"}}/></div>;
}
function Reading({r,b,tab,onChoose,chosen,ended}){
 const short=130-r.words,over=r.words-200;
 const status=short>0?short+" below":over>0?over+" over":"In range";
 const measured=r.stop==="eos"?"Natural end":"Token cap";
 const target=r.intendedFirst===r.observedFirst&&String(r.observedIDs)===String(r.desiredIDs);
 return <article className={"dr-item"+(chosen?" dr-active":"")}>
  <div className="dr-line"><span className="dr-index">{r.choice}</span><b className="dr-phrase">{r.phrase}</b>
   <span className={short>0||over>0?"dr-bad":"dr-good"}>{status}</span></div>
  <div className="dr-line dr-numbers"><strong>{r.words} <small className="dr-inline">words</small></strong><small>{r.generated} IDs</small></div>
  <Progress words={r.words}/>
  {tab==="read"?<div className="dr-text" data-tail={r.choice}>{excerpt(r)}</div>:<>
   <div className="dr-facts">
     <div><span>First change index</span><b>{r.observedFirst}</b></div>
     <div><span>After span</span><b className={r.afterSpan<25?"dr-bad":""}>{r.afterSpan} IDs</b></div>
     <div><span>Stop</span><b className={r.stop==="eos"?"":"dr-bad"}>{measured}</b></div>
     <div><span>Cycle flags</span><b className={r.cycleFlags.length?"dr-bad":""}>{r.cycleFlags.length||"None"}</b></div>
   </div>
   <div className="dr-caption">Forecast</div><p className="dr-forecast">{r.forecast}</p>
   <div className="dr-caption">Measured continuation</div><div className="dr-preview">{r.tail.length>115?r.tail.slice(0,115).replace(/\s+\S*$/,"")+"…":r.tail}</div>
   <details><summary>Span & row evidence</summary>
     <p>At index {b.startIndex} the requested span was <code className="dr-literal">{JSON.stringify(r.phrase)}</code>.</p>
     <p>Expected IDs [{join(r.desiredIDs)}]. Observed [{join(r.observedIDs)}]. {target?"Span and first change match.":"Span or first change differs."}</p>
     <p>First change intended at {r.intendedFirst}. Observed at {r.observedFirst}.</p>
     <p>Lead requested {fmt(r.requestedLead)}. Minimum projected {fmt(r.projectedMinLead)}. This projection conditions on the planned prefix.</p>
     <p>Rows changed [{join(r.changedRows)}]. Norm {fmt(r.norm)} of 0.60. {b.carried.length?"Carried row "+join(b.carried)+".":""}</p>
     {r.cycleFlags.length>0&&<p>Flagged by {join(r.cycleFlags)}.</p>}
     <div className="dr-caption">Adapter SHA-256</div><code>{r.adapter}</code>
   </details>
  </>}
  {!ended&&<button className="dr-pick" aria-pressed={chosen} onClick={()=>onChoose(r.choice)}>{chosen?"Selected":"Choose "+r.choice}</button>}
 </article>;
}
function After({value:v,board:b}){
 const {record:r,submission:s}=v,pilot=b.options[r.choice];
 const chosen=s.decision?.choice,auth=s.actor==="operator"?"Your review":s.actor+" review";
 const failed=v.outcomes[r.choice].failed;
 return <section className="dr-result" aria-label="Historical decision" tabIndex={-1}>
  <div className="dr-caption">Review closed · Historical evidence</div>
  <h2>{r.preserved<6?"Target met. Preservation failed.":"Comparison stories held. Draft missed the brief."}</h2>
  <div className="dr-status">
    <div><small>{auth}</small><strong>{verdict(s.decision)}</strong>
      <p>{s.decision?.reason||"Review stopped without a nomination."}</p></div>
    <div><small>Recorded Qwen selection</small><strong>{title(r.choice)} · {pilot.phrase}</strong>
      <p>{pilot.words} English words · {pilot.generated} emitted IDs · {pilot.stop==="eos"?"natural end":"token cap"}. Replay matched the pilot exactly.</p></div>
    <div><small>Preservation</small><strong className={r.preserved<6?"dr-bad":""}>{r.preserved}/6 identical</strong>
      <p>{r.changes.length?"One comparison diverged at ID position "+join(r.changes)+".":"All six matched on text, token IDs and stop."} No promotion.</p></div>
  </div>
  {r.operatorNote&&<p className="dr-caution">{r.operatorNote}</p>}
  {typeof chosen==="number"&&chosen!==r.choice&&<p className="dr-caution">The archive did not replay candidate {chosen} across the comparison stories. Its preservation is unknown.</p>}
  {failed.length>0&&<p className="dr-caution">The recorded selection failed {join(failed)}. The assessment below is Qwen’s own explanation.</p>}
  {r.initialAttempt&&<p className="dr-timeline">First selection · Invalid message, no decision <span>→</span> Separate selection · Candidate {r.choice} <span>→</span> Verified replay · Held</p>}
  <details className="dr-reason"><summary>Qwen’s rationale and verification</summary>
    <blockquote>{r.reason}</blockquote>
    <p>Compare this assessment against each measured requirement. A local pilot cannot establish retention or literary quality.</p>
    {r.priorReport&&<><div className="dr-caption">Pilot report</div><code>{r.priorReport}</code></>}
    <div className="dr-caption">Selection and replay record</div><code>{r.source}</code>
    <div className="dr-caption">Final stage</div><code>{r.stage}</code>
  </details>
 </section>;
}
export function DraftReview({s,req,back}){
 const [round,setRound]=useState("mended"),[page,setPage]=useState(null),[tab,setTab]=useState("measure");
 const [picked,pick]=useState(undefined),[note,write]=useState(""),[done,close]=useState(null),[busy,block]=useState(false),[err,warn]=useState("");
 const entry=useRef(null),result=useRef(null),form=useRef(null);
 const jobs=s.agentPool.filter(t=>t.draftReview?.round===round).slice().reverse();
 const active=jobs.some(t=>!["complete","failed","cancelled"].includes(t.phase));
 useEffect(()=>{
   let live=true;
   warn("");close(null);setPage(null);pick(undefined);write("");setTab("measure");
   req("draft-review",{op:"open",round}).then(r=>{
     if(live){if(r?.ok&&r.value.round===round)setPage(r.value);else warn("Could not verify the local draft record.")}
   });
   return ()=>{live=false};
 },[round,req]);
 useEffect(()=>{if(done){result.current?.scrollIntoView({block:"start"});result.current?.querySelector("section")?.focus({preventScroll:true})}},[done]);
 const b=page?.round===round?page.board:null;
 async function prepare(){
   if(done){
     block(true);
     const r=await req("draft-review",{op:"open",round});
     block(false);
     if(!r?.ok||r.value.board.binding!==b.binding){warn("Reopen this set before preparing a new task.");return}
     close(null);setPage(r.value);pick(undefined);write("");warn("");
   }
   await req("suggest",{source:"draft-review",round});
 }
 async function reveal(x){
   warn("");block(true);
   const r=await req("draft-review",x);block(false);
   if(!r?.ok||r.value.round!==round||r.value.binding!==b.binding){warn("The comparison is unavailable. Finish any running review, then reopen the set.");return}
   close(r.value);
 }
 function choose(i){pick(i);requestAnimationFrame(()=>{form.current?.scrollIntoView({block:"nearest"});entry.current?.focus({preventScroll:true})})}
 return <div className="page dr-page">
   <div className="dr-line dr-top"><button className="as-link dr-back" onClick={back}>← Model Lab</button><small>Local archive · No model edits</small>
    <button className="dr-prepare" disabled={!b||busy} onClick={prepare}>Prepare agent task →</button>
   </div>
   <div className="dr-line dr-heading"><h1>Draft review</h1>
    <select aria-label="Pilot set" value={round} disabled={busy} onChange={e=>setRound(e.target.value)}>
     {Object.entries(sets).map(([id,label])=><option key={id} value={id}>{label}</option>)}
    </select>
   </div>
   {err&&<p role="alert" className="dr-bad">{err}</p>}
   {b&&<>
    {jobs.map(j=><div key={j.id} className="dr-line dr-job"><b>{j.agent} · {j.phase}</b><small>{j.draftReview.attempts.length} submitted packets</small>
       <button disabled={active||busy} onClick={()=>reveal({op:"agent",id:j.id})}>Compare this review</button>
    </div>)}
    {done&&!active&&<div ref={result}>{done.stories?<StoryDesk key={done.stories.id} done={done} board={b} req={req} s={s}/>:<After value={done} board={b}/>}</div>}
    <div className="dr-brief">
     <div className="dr-caption">Writing assignment</div><p>{b.prompt}</p>
     <div className="dr-rules"><span>130–200 words total</span><span>25+ IDs after span</span><span>Natural end</span><span>No cycle flags</span></div>
    </div>
    <div className="dr-line dr-tools">
     <div role="group" aria-label="Display"><button className="dr-measure" aria-pressed={tab==="measure"} onClick={()=>setTab("measure")}>Compare</button>
     <button className="dr-read" aria-pressed={tab==="read"} onClick={()=>setTab("read")}>Read drafts</button></div>
     {!done?<button className="as-link dr-stop" disabled={busy||active} onClick={()=>reveal({op:"stop",session:page.session})}>Stop & see history</button>:
     <small>Closed · Decisions are read-only</small>}
    </div>
    <details className="dr-base" open={tab==="read"} key={tab}>
      <summary>Shared opening · {[...new Intl.Segmenter("en",{granularity:"word"}).segment(b.prefix)].filter(x=>x.isWordLike).length} words · Span starts at index {b.startIndex}</summary>
      <p className="dr-text">{b.prefix}</p>
      <details><summary>Original · {b.base.words} total words, {b.base.generated} IDs · {b.base.stop==="limit"?"token cap":"natural end"}</summary><p className="dr-text">{b.base.text.slice(b.prefix.length)}</p></details>
    </details>
    <div className="dr-grid">{b.options.map(r=><Reading key={r.choice} r={r} b={b} tab={tab} ended={!!done} chosen={!done&&picked===r.choice} onChoose={choose}/>)}</div>
    {!done&&<section className="dr-vote" ref={form}>
     <div className="dr-line"><strong>{picked===undefined?"Nominate one or abstain":title(picked)}</strong>
      <button aria-pressed={picked===null} onClick={()=>choose(null)} className="dr-decline">Abstain</button></div>
     <label>Reason for your decision<textarea ref={entry} maxLength={500} rows="2" value={note} onChange={e=>write(e.target.value)} placeholder="Which observed details support your decision?"/></label>
     <div className="dr-line"><small>{active?"A reviewer is still working.":"This records an opinion only. No replay or weight change."}</small>
      <button disabled={busy||active||picked===undefined||!note.trim()} className="primary dr-submit" onClick={()=>reveal({op:"submit",session:page.session,choice:picked,reason:note})}>Record & compare</button>
     </div>
    </section>}
    <p className="dr-foot">Word counts cover the entire draft. ID counts include the end token when present. Indices begin at zero. Detector flags cover five measured patterns. Read each draft for meaning.</p>
    <details className="dr-proof"><summary>Evidence and limits</summary>
      <p>These are archived Maple generations on reused prompts. Qwen proposed changes to FP32 output rows. The original model stayed untouched. Only a later replay could test the six comparison stories.</p>
      <div className="dr-caption">Pilot stage</div><code>{b.stage}</code>
      <div className="dr-caption">Board binding</div><code>{b.binding}</code>
    </details>
   </>}
 </div>
}
