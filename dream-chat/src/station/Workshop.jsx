import React,{useState,useEffect,useRef} from "react";
import "./workshop.css";

const tools=(req,name,input={},draft="letter")=>req("workshop",{draft,command:"model."+name,input});
async function query(req,name,input={},draft="letter"){
 const r=await tools(req,name,input,draft);
 if(!r?.ok)throw Error(r?.code||"Missing checked evidence");
 return r.value;
}
async function passage(req,source){
 let start=0,text="";
 for(let i=0;i<10;i++){
   const v=await query(req,"bookExcerpt",{source,start});if(v.start!==start)throw Error("Draft offset changed");
   text+=v.text;
   if(v.next===null)return text;
   start=v.next;
 }
 throw Error("Incomplete draft");
}
const views=[["plan","Plan only"],["pilots","Three pilots"],["selection","Picker’s decision"],["review","Verified replay"],["followup","Investigator rows"],["cellar","Cellar preflight"]];
const labels={original:"Original Maple",inactive:"Set aside",active:"Active baseline",trial1:"Pilot 1",trial0:"Pilot 0",trial2:"Pilot 2",null:"Zero added rows",first:"Row 358 only",full:"Selected replay"};
const end=v=>v==="eos"?"Natural end":"Token cap";
const DocIcon=()=> <svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true">
 <rect width="44" height="44" rx="11" fill="#17584a"/><path d="M10 9h22a2 2 0 012 2v22a2 2 0 01-2 2H10z" fill="#fffcef"/>
 <path d="M12 9h3v26h-3z" fill="#c3d8ca"/><path d="M20 15h10m-10 5h10m-10 5h6" stroke="#477364" strokeWidth="1.8" strokeLinecap="round"/>
 <path d="M27 27h4v10l-2-2-2 2z" fill="#e89e45"/></svg>;
export function WorkshopEntry({onClick,disabled}){
 return <button className="lw-open" onClick={onClick} disabled={disabled}><DocIcon/><span><small>Experiment notebook</small>
  <b>Letter workshop</b><span>Read Qwen’s decisions, compare Maple drafts and check a proposed span.</span></span><strong>Open →</strong></button>;
}
const block=(txt,quote)=>{const i=txt.indexOf(quote);return i<0?txt:<>{txt.slice(0,i)}<mark>{quote}</mark>{txt.slice(i+quote.length)}</>};
const initial=["active","full"];
function Side({id,all,set,tag,peer}){
 const x=all[id];const shared=peer&&x.text.startsWith(peer.text)?peer.text.length:0;
 return <article className="lw-paper"><div className="lw-row"><label>{tag}<select className={'lw-'+tag.toLowerCase()} value={id} onChange={e=>set(e.target.value)}>
  {Object.entries(labels).map(([k,t])=><option key={k} value={k}>{t}</option>)}</select></label>
   <small>{x.words} words · {x.emittedIDs} IDs · {end(x.stop)}</small></div>
  <div className="lw-prose">{shared?<>{x.text.slice(0,shared)}<mark>{x.text.slice(shared)}</mark></>:x.text}</div></article>;
}
function Drafts({d}){
 const [[left,right],select]=useState(initial);
 const a=d.all[left],b=d.all[right],change=b.words-a.words;
 const same=a.streamHash===b.streamHash&&a.text===b.text&&a.stop===b.stop;
 return <>
  <div className="lw-request"><b>Writer’s request</b> {d.brief.request}</div>
  <div className="lw-columns"><Side id={left} set={v=>select([v,right])} all={d.all} tag="Before"/>
    <Side id={right} set={v=>select([left,v])} all={d.all} tag="After" peer={a}/></div>
  <div className="lw-bottom"><span>{same?"Identical output":(change>0?"+":"")+change+" words · "+(b.text.startsWith(a.text)?"Added passage highlighted":"Different text")}</span>
    <button onClick={()=>select([right,left])}>Swap</button><button onClick={()=>select(initial)}>Reset pair</button></div>
  <p className="lw-note">The three pilots start from the 62-word active baseline. The 103-word attempt was set aside after one comparison changed.</p>
 </>;
}
function Decisions({d}){
 const b=d.brief;
 return <div className="lw-stack">
 <div className="lw-card"><strong>1 · Diagnosis</strong>
 <p>{block(b.diagnosis.replace(/^\*\*REVISE\*\*\s*/,""),b.quote)}</p>
 <div className="lw-warn">Source mismatch · The quoted words occur in the inactive 103-word text, absent from the active 62-word draft.</div>
 <details><summary>Locate the quote in the inactive draft</summary><div className="lw-prose">{block(d.all.inactive.text,b.quote)}</div></details></div>
 <div className="lw-card"><strong>2 · Qwen requested 1 → 0 → 2</strong><p>{b.planReason}</p>
 <small>The final enrollment was 2. Option 1 had the lowest new norm and the smallest projected minimum lead. Both numerical length forecasts fall below 130.</small></div>
 <div className="lw-card"><strong>3 · Unassisted drafts</strong>
 {d.options.map(o=><details key={o.choice}><summary>{o.choice} · {o.goal.phrase.trim()} · {o.agentForecast.words?.join("–")||"Repetition risk"} predicted · {o.observed.words} words observed</summary>
 <p>{o.agentForecast.literal}</p><p className="lw-prose">{d.all['trial'+o.choice].text}</p></details>)}</div>
 <div className="lw-card"><strong>4 · After reading all three, Qwen chose 0</strong><p>{b.pickReason}</p>
 <small>12 Qwen calls · 4 rejected replies · 1,616 of 2,061 generated IDs in unsuccessful calls. Three hit the limit.</small></div>
 </div>;
}

function Rows({d}){
 const o=d.options.find(x=>x.choice===0);
 return <div className="lw-stack">
  <div className="lw-card"><h2>Which rows mattered?</h2><p>Each arm retained FP32 output row 5499. The parent is frozen. Qwen’s chosen three-token phrase used two new nonzero rows.</p>
   <div className="lw-grid">{d.extra.arms.map(v=><article key={v.arm}>
    <b>{v.newRows.join(" + ")||"Zero added"}</b><strong>{v.words} words</strong>
    <span>{end(v.stop)} · {v.emittedIDs} IDs</span><small>{v.source==="investigator"?"Investigator test":"Original workshop"} · {v.unchangedOfSix}/6 unchanged</small>
    </article>)}</div>
   <p>{d.extra.reading}</p><div className="lw-warn">Row 358 alone produced 37 complete copies of “{d.contrast.cycle.sentence}” followed by a fragment. That is 36 repeats after the first.</div>
   <small>The first-only workshop test had no comparison coverage. The separate investigator replay added six comparison stories. All outputs here concern one reused prompt.</small></div>
   <div className="lw-card"><strong>Predicted span and measured output</strong>
     <p>Requested position {o.goal.targetIndex} · First changed position {o.observed.firstChangedIndex} · {o.observed.laterIncludingEOS} later IDs including EOS · {o.observed.laterExcludingEOS} without EOS</p>
     {o.goal.desiredSpanIDs.map((id,j)=><div key={id} className="lw-line"><b>Position {o.goal.targetIndex+j}</b><span>Wanted {id} · emitted {o.observed.emittedIDsAtRequestedSpan[j]}</span>
       <span>{o.candidate.zeroRows.includes(id)?"Zero vector":"FP32 row"} · projected lead {o.projection.target.projectedLeadBySpanOffset[j].toFixed(3)}</span></div>)}
     <p>Earlier positions checked · {o.projection.earlier.earlierPositionsExamined}. Calibration positions · {o.projection.calibration.calibrationPositionCount}. The projections give no count of changed calibration inputs. Measured replay retained 6/6 comparison stories.</p>
     <small>Only the first baseline gap has a live anchor. The edit effect and later conditional scores were estimated. Matching an ID does not verify a score.</small>
     <details><summary>Source receipts</summary><p>Original study</p><code>{d.proof.report}</code><p>Follow-up</p><code>{d.extra.through}</code></details>
   </div>
 </div>;
}
const rendered=t=>t.replaceAll(" ","·").replaceAll("\t","⇥").replaceAll("\n","↵");
function Preflight({req,setScope}){
 const [draft,setDraft]=useState("cellar"),[data,setData]=useState(null),[state,setState]=useState(null),[answer,setAnswer]=useState(null),[loading,busy]=useState(false);
 const sent=useRef(0);
 useEffect(()=>{
  const n=++sent.current;busy(true);setAnswer(null);setData(null);setState(null);
  tools(req,"boundDraft",{start:draft==="cellar"?179:69,count:8},draft).then(res=>{
    if(n!==sent.current)return;
    if(res?.ok){setData(res.value);const o=res.value.choices[0];setState({targetIndex:o.targetIndex,text:o.text})}
    busy(false);
  });
  return()=>{sent.current++};
 },[req,draft]);
 const change=(p)=>{sent.current++;setAnswer(null);busy(false);setState(p)};
 async function check(){
   const n=++sent.current;busy(true);const r=await tools(req,"spanPreflight",state,draft);
   if(n===sent.current){setAnswer(r||{code:"UNAVAILABLE"});busy(false)}
 }
 const v=answer?.value;
 return <section className="lw-stack">
  <div className="lw-card">
  <div className="lw-row"><h2>Would these IDs change?</h2>
   <select aria-label="Bound draft" className="lw-bound" value={draft} onChange={e=>{const k=e.target.value;setDraft(k);setScope(k==="cellar"?"cellar":"plan")}}>
     <option value="cellar">Cellar · original</option><option value="letter">Letter · active</option></select></div>
   {state&&data?<><div className="lw-ids" aria-label="Observed tokens">{data.cells.map(c=><div key={c.index} data-center={c.index===state.targetIndex}><small>#{c.index}</small><b>{c.id===151645?"EOS":rendered(c.piece)}</b><code>{c.id}</code></div>)}</div>
   <div className="lw-picks">{data.choices.map(o=><button key={o.text} onClick={()=>change({targetIndex:o.targetIndex,text:o.text})}>#{o.targetIndex} · {rendered(o.text)}</button>)}</div>
   <div className="lw-form"><label>Target index<input type="number" aria-label="Target index" min="0" max={data.emittedIDs-1} value={state.targetIndex??""} onChange={e=>change({...state,targetIndex:e.target.value===""?null:Number(e.target.value)})}/></label>
   <label>Literal span<input className="lw-phrase" maxLength="128" value={state.text} onChange={e=>change({...state,text:e.target.value})}/></label>
   <button className="primary lw-check" disabled={loading||state.targetIndex===null||!state.text} onClick={check}>Check IDs</button></div>
   <small>Preview <code>{rendered(state.text)}</code> (· marks a space). Only recorded text and index pairs have verified IDs.</small>
   <div aria-live="polite">{answer&&<div className="lw-answer" data-status={answer.code}>
    <strong>{answer.code==="NO_NEW_CONTENT"?"Blocked · identical token sequence":answer.ok?"Different token sequence":answer.code==="UNBOUND_TEXT"?"Blocked · unknown tokenization":"Blocked · invalid input"}</strong>
    {v?.actualIDs&&<div className="lw-comparison">
      <div><small>Observed</small><code>{v.actualEndsAtEOS&&!v.actualText?"EOS":JSON.stringify(v.actualText)} → [{v.actualIDs.join(", ")}]</code></div>
      <div><small>Proposed</small><code>{JSON.stringify(v.proposalText)} → [{v.proposedIDs.join(", ")}]</code></div>
    </div>}
    {v?.actualIDs&&<p>{v.commonIDs} {v.commonIDs===1?"ID":"IDs"} in common · {v.firstDifferentIndex===null?"No first difference":"First difference at "+v.firstDifferentIndex}</p>}
    <span>{v?.next||"No change or measurement authorized."}</span>
   </div>}</div>
   {data.history&&<p className="lw-note">{data.history}</p>}</>:<p>{loading?"Checking draft…":"This draft is unavailable."}</p>}
  </div>
 </section>;
}

export function Workshop({req,back}){
 const [data,setData]=useState(null),[blocked,setBlocked]=useState(false);
 const [stage,setStage]=useState("Drafts"),[scope,setScope]=useState("pilots");
 const top=useRef(null);
 const show=k=>{setStage(k);setScope(({Drafts:"pilots",Decisions:"selection",Rows:"followup",Preflight:"cellar"})[k]);if(top.current)top.current.closest(".window-body")?.scrollTo(0,0);};
 useEffect(()=>{
  let alive=true;
  async function load(){
    const brief=await query(req,"bookBrief");
    const options=[];for(const choice of brief.agenda.order)options.push(await query(req,"bookOption",{choice}));
    const contrast=await query(req,"bookContrast"),extra=await query(req,"bookInteraction"),proof=await query(req,"bookProof");
    const all={};
    for(const key of Object.keys(labels)){
      if(!alive)return;
      const meta=await query(req,"bookCompare",{left:key,right:key==="active"?"full":"active"});
      all[key]={...meta.left,text:await passage(req,key)};
    }
    if(alive)setData({brief,options,contrast,extra,proof,all});
  }
  load().catch(()=>{if(alive)setBlocked(true)});return()=>{alive=false};
 },[req]);
 return <div ref={top} className="page lw-page">
  <div className="lw-row"><button className="as-link lw-back" onClick={back}>← Model Lab</button>
    <small>Recorded evidence · Read only</small></div>
  <div className="lw-heading"><DocIcon/><h1>Letter workshop</h1><span>{stage==="Preflight"?"Read only · No replay":"Held · 2 checks failed"}</span></div>
  <div className="lw-tabs">{["Drafts","Decisions","Rows","Preflight"].map(k=>
   <button key={k} aria-pressed={stage===k} className={"lw-tab-"+k} onClick={()=>show(k)}>{k}</button>)}</div>
  {stage==="Preflight"?<Preflight req={req} setScope={setScope}/>:data?<><div className="lw-stats">
    <div><b>80 / 130</b><small>Words vs minimum</small></div><div><b>19 / 25</b><small>IDs after span incl. EOS</small></div>
    <div><b>6 / 6</b><small>Stories unchanged</small></div><div><b>2 + 1</b><small>New + carried rows</small></div>
   </div>
   {stage==="Drafts"?<Drafts d={data}/>:stage==="Decisions"?<Decisions d={data}/>:<Rows d={data}/>}</>:blocked?<p role="alert">The pinned study is unavailable. No substitute drafts were loaded.</p>:<p>Checking recorded evidence…</p>}
  <section className="lw-send"><div><strong>Ask a local agent</strong><small>Choose what it can read. No run starts here.</small></div>
     <select value={scope} aria-label="Agent evidence boundary" className="lw-scope" onChange={e=>setScope(e.target.value)}>{views.map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
     <button className="lw-prepare" onClick={()=>req("suggest",{source:"letter-workshop",view:scope})}>Prepare task →</button>
  </section>
 </div>;
}
