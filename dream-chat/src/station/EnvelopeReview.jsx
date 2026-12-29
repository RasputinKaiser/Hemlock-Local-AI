import React,{useEffect,useState,useRef} from "react";
import "./envelope.css";
import {LiveMargins} from "./LiveMargins.jsx";

function Letter({size=43}){
 return <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
  <rect width="48" height="48" rx="13" fill="#dceaf3"/>
  <path d="M6 16L24 5 42 16v20a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill="#3e6690"/>
  <path d="M11 10h26v22H11z" fill="#fffdf6"/>
  <path d="M16 16h16m-16 4h10" stroke="#7e98b1" strokeWidth="2"/>
  <path d="M6 16l18 11 18-11v20a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill="#72a2cb"/>
  <path d="M7 38l17-13 17 13" fill="#507da9"/>
  <circle cx="24" cy="27" r="3.8" fill="#f9c069"/>
 </svg>;
}
export function EnvelopeEntry({onClick,disabled}){
 return <button className="ev-launch" disabled={disabled} onClick={onClick}>
  <Letter/><span><span className="ev-kicker">Recorded case · Qwen 4 &amp; Maple</span>
   <b>The blue envelope</b><small>Compare drafts and inspect live token margins against the forecast.</small></span>
  <span className="ev-launch-arrow">Open study <span aria-hidden="true">→</span></span>
 </button>;
}
const reason={
 original:["A three-sentence cycle runs to the token limit.","The narrator leaves the envelope on the counter. A day and a color change, then the sequence starts again."],
 first:["Fewer literal repeats, a longer chain of similar sentences.","Only the first proposed token matched. The calendar rotated and the last 25 complete sentences used the same filler."],
 thursday:["All five older checks missed a 47-sentence pattern.","The planned phrase appeared. The final sentence has punctuation but ends without a color or object."],
 opened:["The envelope opens. The draft ends 68 words short.","The scene advances and reaches a natural stop. The six unchanged comparison stories do not establish transfer."]
};
const plural=(n,a)=>n+' '+a+(n===1?'':'s');
const change=x=>x===null?'—':x;
const range=v=>v.shortBy?v.shortBy+' short':v.overBy?v.overBy+' over':'In range';
const stop=v=>v.endId?'natural stop':'token limit';
const norm=n=>n.toFixed(5);
const label=(id,arms)=>arms[id].summary.label;
function Marked({row}){
 const {text,scan,trace}=row;
 const p=scan.span;
 const phrase=trace&&(trace.fullHit?trace.phrase.trim():trace.phrase.trim().split(' ')[0]);
 const i=phrase?text.indexOf(phrase):-1;
 const cuts=[...new Set([0,text.length,...(p?[p.start,p.end]:[]),...(i<0?[]:[i,i+phrase.length])])].sort((a,b)=>a-b);
 return <>{cuts.slice(0,-1).map((a,k)=>{
  const v=text.slice(a,cuts[k+1]);
  if(i>=0&&a>=i&&a<i+phrase.length)return <mark className="ev-found" key={k}>{v}</mark>;
  if(p&&a>=p.start&&a<p.end)return <mark key={k}>{v}</mark>;
  return <React.Fragment key={k}>{v}</React.Fragment>;
 })}</>;
}
function Reading({row}){
 const x=row.summary;
 return <article className="ev-sheet" data-reading={x.arm}>
  <header><b>{x.label}</b><span>{x.words} words · {x.emitted} IDs</span></header>
  <div className="ev-prose" tabIndex={0} aria-label={x.label+" passage"}><Marked row={row}/></div>
  <footer><span>{stop(x)}</span><span>{x.patternSentences?x.patternSentences+' patterned sentences':'No varying frame detected'}</span></footer>
 </article>;
}
function Frame({row}){
 const {scan:s,summary:x}=row,b=s.span;
 return <article className="ev-box ev-frame" data-frame={x.arm}>
  <h3>{x.label}</h3>
  <p><b>{x.exactRepeats}</b> exact repeats · <b>{x.oldAlerts.length}/5</b> older checks flagged</p>
  <div className="ev-ruler" role="img" aria-label={x.patternSentences+' of '+s.completeSentences+' complete sentences inside the longest changing pattern'}>
   {Array.from({length:s.completeSentences},(_,i)=><i key={i} data-in={!!b&&i>=b.firstSentence-1&&i<b.lastSentence}/>)}
  </div>
  {b?<><strong>{b.sentences} of {s.completeSentences} complete sentences</strong>
   <p>{b.cycles} cycles × {plural(b.sentencesPerCycle,'sentence')} · {b.englishWords} words</p>
   <ol className="ev-frames">{b.frames.map((f,j)=><li key={j}><code>{f.frame}</code>
    {f.slots.map((slot,i)=><p key={i}>Slot {i+1} · {slot.distinct} distinct {slot.finalValue===''?'values, including an empty ending':'values'}
     {slot.period?' · period '+slot.period:''}{slot.finalSame>1?' · last '+slot.finalSame+' all “'+slot.finalValue+'”':''}</p>)}</li>)}</ol>
   <details><summary>Source · sentences {b.firstSentence}–{b.lastSentence}</summary>
    <p>UTF-16 offsets [{b.start}, {b.end})</p><div className="ev-source" tabIndex={0}>{b.text}</div></details>
  </>:<><strong>No repeating frame across {s.completeSentences} sentences</strong>
    <p>Short, exact or semantic loops can go undetected. Check the passage itself.</p></>}
  {s.fragment&&<p>The unfinished tail was excluded.</p>}
 </article>;
}
function Numbers({title,ids}){
 return <div className="ev-kv"><dt>{title}</dt><dd><code>{ids?.length?ids.join('  ·  '):'None'}</code></dd></div>;
}
function Forecast({row,design}){
 const {summary:x,trace:t}=row;
 return <div className="ev-flow">
  {t?<div className="ev-pair">
   <article className="ev-box"><div className="ev-kicker">Qwen’s forecast · choice {t.choice}</div>
    <blockquote>{t.forecast}</blockquote><p>Requested phrase <b>“{t.phrase.trim()}”</b> at generated position {t.requested} after {t.priorEnglishWords} English words.</p>
    <details><summary>Original selection rationale</summary><p>{t.selection}</p>
     <p>Generated token positions start at zero. Vocabulary IDs and English word counts are separate.</p></details>
   </article>
   <article className="ev-box"><div className="ev-kicker">Measured on Maple</div>
    <h3>{t.fullHit?'The entire phrase appeared':'Only the first ID matched'}</h3>
    <dl><Numbers title="Original IDs" ids={t.previous}/><Numbers title="Predicted" ids={t.expected}/><Numbers title="Observed" ids={t.observed}/>
     <Numbers title="Nonzero rows" ids={x.nonzeroRows}/></dl>
    <p>{t.retained?'ID 358 was already present. The change starts at 48. Row 8930 was zero even though that ID followed 5499.':
      x.arm==='first'?'This probe applied just the first weight row. Its second generated ID differed from the proposal.':'The two forecast IDs won. The rest of the passage still cycled.'}</p>
   </article>
  </div>:<article className="ev-box"><h3>Unchanged reference</h3><p>The recorded zero-delta runs reproduced the original text and IDs. Qwen assessed this draft once before authoring the three alternatives.</p></article>}
  <article className="ev-box"><h3>One diagnosis · three proposals · two selections</h3>
   <p>The second selection reused Qwen’s proposals with corrected prefix alignment. It did not produce an independent diagnosis.</p>
   <div className="ev-options"><b>Proposed text</b><b>First selection</b><b>Revisited</b>
    {design.proposals.map(o=><React.Fragment key={o.choice}><span>{o.choice} · {o.text.trim()}</span>
     <span>{o.choice===1?'Selected':'First ID unchanged'}</span>
     <span>{o.choice===0?'Selected':o.choice===1?'Already offered':'Available'}</span></React.Fragment>)}
   </div>
   <details><summary>Read Qwen’s original assessment</summary><p className="ev-quote">{design.diagnosis}</p>
    <p>Qwen estimated 14 cycles. The independent frame check counts 13 complete three-sentence cycles.</p></details>
  </article>
 </div>;
}
function Evidence({doc,row}){
 const {summary:x,trace:t,proof:p}=row;
 return <div className="ev-flow">
  <div className="ev-pair">
   <article className="ev-box"><h3>What changed</h3>
    <dl><Numbers title="Listed rows" ids={p.rows}/><Numbers title="Nonzero rows" ids={p.nonzeroRows}/>
     <div className="ev-kv"><dt>Applied norm</dt><dd>{norm(p.norm)} / 0.60</dd></div>
     <div className="ev-kv"><dt>First changed position</dt><dd>{change(x.firstChange)}</dd></div>
     <div className="ev-kv"><dt>Emitted IDs</dt><dd>{x.emitted}{x.endId?' incl. EOS 151645':''}</dd></div></dl>
    <p>{t?'The adapter factors were matched to the stored projection. ': 'No weight row changed. '}This is a recorded adapter, separate from Model Lab’s editable trial rows.</p>
   </article>
   <article className="ev-box"><h3>{x.controls===null?'No comparison replay':x.controls+' of 6 stories unchanged'}</h3>
    {row.controls.length>0&&<div className="ev-controls">{row.controls.map(c=><span key={c.name}>✓ {c.name}</span>)}</div>}
    <p>{!row.controls.length?'The one-row probe only recorded the target passage.':'Three calibration stories and three preservation stories matched. Their text is private.'}</p>
    <p>The original prompt was reused. No new task family was tested. No candidate was promoted.</p>
   </article>
  </div>
  <article className="ev-box"><h3>Local receipt fingerprints</h3><p>{doc.model}</p>
   <dl className="ev-pins">{[['Studio v1',doc.sources[0]],['Studio v2',doc.sources[1]],['Native run',p.receipt],['Target',p.targetSha256],['Adapter',p.sha256],['Factor audit',doc.rowProof],['Frame reader',doc.patternSource]].map(([k,v])=><div key={k}><dt>{k}</dt><dd><code>{v}</code></dd></div>)}</dl>
   <details><summary>All emitted IDs · {x.emitted}</summary><code>{row.tokens.join(' ')}</code></details>
  </article>
 </div>;
}
export function EnvelopeReview({back,req}){
 const [doc,setDoc]=useState(null),[error,setError]=useState(false),[right,setRight]=useState("opened");
 const [left,setLeft]=useState("original"),[tab,setTab]=useState("Passages"),[retry,setRetry]=useState(0);
 const root=useRef(null);
 useEffect(()=>{
  let live=true;setError(false);
  root.current.closest('.window-body')?.scrollTo(0,0);
  req("tool",{command:"model.studio",input:{}}).then(v=>{if(live){setDoc(v);setError(!v)}});
  return ()=>{live=false};
 },[retry]);
 function choose(id){if(id===left)setLeft(right);setRight(id)}
 const row=doc?.arms[right],ref=doc?.arms[left],x=row?.summary;
 const isPair=tab==="Passages"||tab==="Patterns";
 return <div className="page ev-page" ref={root}>
  <div className="ev-bar"><button className="as-link ev-back" onClick={back}>← Model Lab</button>
    <span>Recorded study · Read only</span>
    <button className="ev-review" disabled={!doc} onClick={()=>req("suggest",{source:"studio",arm:right,reference:left})}>Draft agent review ↗</button></div>
  <div className="ev-head"><Letter/><div><h1>The blue envelope</h1>
   <span>1 prompt · 3 proposals from Qwen4 · Maple Preview replays</span></div><strong>No promotion</strong></div>
  {error?<div role="alert" className="ev-box"><b>Local evidence unavailable</b>
    <p>The saved study could not be verified. No draft was loaded.</p><button onClick={()=>setRetry(x=>x+1)}>Check again</button></div>:!doc?<p role="status">Checking the recorded study…</p>:<>
   <div className="ev-switch" role="group" aria-label="Active draft">
    {Object.values(doc.arms).map(({summary:s})=><button key={s.arm} data-arm={s.arm} onClick={()=>choose(s.arm)} aria-pressed={s.arm===right}>
     <b>{s.label}</b><small>{s.words} words · {s.emitted} IDs</small>
    </button>)}
   </div>
   {tab!=="Margins"&&<div className="ev-finding" data-tone={right} aria-live="polite"><div><b>{reason[right][0]}</b><p>{reason[right][1]}</p></div>
    <span><b>{range(x)}</b>Goal 130–200</span></div>}
   <div className="ev-nav">
    <div role="group" aria-label="Evidence view">{["Passages","Forecast","Patterns","Evidence","Margins"].map(v=>
     <button key={v} aria-pressed={tab===v} onClick={()=>setTab(v)}>{v}</button>)}</div>
    {isPair&&<label>Compare with <select aria-label="Reference draft" value={left} onChange={e=>setLeft(e.target.value)}>
     {Object.keys(doc.arms).filter(v=>v!==right).map(id=><option key={id} value={id}>{label(id,doc.arms)}</option>)}
    </select></label>}
   </div>
   <section className="ev-content" key={left+right+tab} aria-label={tab+' for '+x.label}>
   {tab==="Passages"?<>
     <div className="ev-pair ev-reading"><Reading row={ref}/><Reading row={row}/></div>
     <div className="ev-legend"><span><i/>Recurring frame</span><span><i/>Proposed wording reached</span><span>IDs include EOS when emitted</span></div>
     <details className="ev-request"><summary>Original writing request</summary><p>{doc.request}</p></details>
    </>:tab==="Forecast"?<Forecast row={row} design={doc.design}/>:tab==="Patterns"?<>
     <div className="ev-pair ev-reading"><Frame row={ref}/><Frame row={row}/></div>
     <p className="ev-note">Bars count complete sentences. Amber shows the longest varying frame. Intentional refrains, lists and new actions can share a frame. Read for meaning before deciding.</p>
    </>:tab==="Margins"?<LiveMargins req={req} arm={right} choose={choose}/>:<Evidence doc={doc} row={row}/>}
   </section>
  </>}
 </div>;
}
