import React,{useId,useLayoutEffect,useRef,useState} from "react";
import {Icon} from "../components/Icons.jsx";
import {checkWindow,readWindow,exampleWindow,maxWindowBytes} from "./editWindow.js";
import {PassageCheck} from "./PassageCheck.jsx";
import maple from "./mapleWindow.json";
import "./editWindow.css";

const sample=exampleWindow();
const sources=[["maple","Maple trace"],["sample","Worked example"],["paste","Your data"]];
const verdict={available:"A strength range fits",blocked:"No strength fits",uncertain:"More evidence needed"};
const status={
  "no-change":"Unedited",early:"Changes too early",short:"Target out of reach",
  uncertain:"Unresolved",preserved:"Preserved",projected:"Target reached","protected-change":"Protected text changes"
};
const help={
  BAD_JSON:"Use one JSON object with unique keys.",INPUT:"Use the hemlock.edit-window.v1 schema with strength and cases.",
  TOO_LARGE:"Keep the packet within 256 KiB.",CASES:"Include 1 to 12 cases.",STRENGTH:"Choose a strength between 0 and 1.",
  CASE:"Include name, length, window and either rows or bounds.",NAME:"Use a unique plain name of 1 to 64 characters.",
  COVERAGE:"Supply every decision once. The total limit is 4,096 decisions.",ORDER:"Number the decisions in order from zero.",
  NO_TARGET:"Give at least one case a target window.",WINDOW:"Use null or [start, end] with a larger end within the trace.",
  BOUNDS:"Use [step, lower, upper] in order. Use null for a threshold beyond 1.",
  ROW:"Each row needs at, known and rest.",RIVAL:"Provide 1 to 32 known [gap, gain] pairs. Give rest one pair or null. Gaps must be nonnegative."
};
const number=String;
const pct=x=>x*100+"%";
const variation=c=>c.firstPossible===null?"No change through "+((c.window?.[1]??c.length)-1)
  :c.firstCertain===null?"Possible from "+c.firstPossible
  :c.firstCertain===c.firstPossible?"First change at "+c.firstCertain
  :"First change between "+c.firstPossible+" and "+c.firstCertain;
function explain(r){
  const {target,protect,range}=r;
  if(range.kind==="available")return <>Choose a strength above <b>{number(range.above)}</b> and below <b>{number(range.below)}</b> to reach every target and keep the protected text.</>;
  if(range.kind==="uncertain")return "The thresholds overlap or are incomplete. More rival scores could narrow the gap.";
  if(target.possible.strength===null)return <><bdi>{r.cases[target.possible.case].name}</bdi> has no reachable target at strengths up to 1.</>;
  return <>The target needs at least <b>{number(target.possible.strength)}</b>. Above <b>{number(protect.certain.strength)}</b>, the edit already affects “<bdi>{r.cases[protect.certain.case].name}</bdi>”.</>;
}

// Read the crossed thresholds as bounds. No step after a first change
// can be treated as a new generation on the edited history.
function Threshold({title,band,direction,amount}){
  const lo=band.possible?.strength,hi=band.certain?.strength;
  const low=lo??1,high=hi??1;
  const text=lo==null?(direction==="left"?"Unchanged through 1":"Out of reach"):
    hi==null?"Uncertain from "+number(lo):lo===hi?"Threshold "+number(lo):number(lo)+" to "+number(hi);
  return <div className="ew-threshold">
    <div><b>{title}</b><span>{text}</span></div>
    <div className="ew-track" aria-hidden="true">
      <i className="ew-allowed" style={direction==="left"?{left:0,width:pct(low)}:{right:0,width:pct(1-high)}}/>
      <i className="ew-maybe" style={{left:pct(low),width:pct(high-low)}}/>
      <i className="ew-needle" style={{left:pct(amount)}}/>
    </div>
  </div>;
}

function Limits({cases}){
 return <details className="ew-limits">
   <summary>Which draft limits the edit?</summary>
   <p>As you raise the strength from zero, a later step may change before an earlier one.</p>
   {cases.map(c=>{
     const p=c.protect,t=c.target,a=c.inIsolation;
     return <div key={c.name}>
       <strong><bdi>{c.name}</bdi></strong>
       {a&&<span>{a.kind==="available"?"This draft alone fits above "+number(a.above)+" and below "+number(a.below)+".":a.kind==="blocked"?"Even this draft alone rules out the edit.":"This draft alone is unresolved."}</span>}
       {p.possible?<span>Step {p.possible.at} could change at a strength of {number(p.possible.strength)} or more.</span>
           :<span>{c.window?.[0]===0?"No earlier steps to preserve.":"Protected steps hold through strength 1."}</span>}
       {p.certain&&<span>Above {number(p.certain.strength)}, a rival leads at step {p.certain.at} on the original draft.</span>}
       {t&&<span>{t.possible?"The target needs at least "+number(t.possible.strength)+".":"The target is out of reach."}</span>}
     </div>;
   })}
 </details>;
}
function Packet({title,value}){
 const area=useRef(null);
 const id=useId();
 return <div className="ew-packet">
   <div><label htmlFor={id}>{title}</label><button type="button" onClick={()=>{area.current.focus();area.current.select()}} aria-label={"Select "+title}>Select all</button></div>
   <textarea id={id} ref={area} value={JSON.stringify(value)} readOnly rows={3} spellCheck={false}/>
 </div>;
}
function Forecast({r,plan}){
 return <>
   {r&&<>
   <section className="ew-guide" aria-label="Strength limits">
     <Threshold title="Keep protected text" band={r.protect} direction="left" amount={r.strength}/>
     <Threshold title="Reach every target" band={r.target} direction="right" amount={r.strength}/>
     <div className="ew-legend" aria-hidden="true">
       <span>0</span><span><i className="ew-allowed"/>Fits</span><span><i className="ew-maybe"/>Uncertain</span><span><i className="ew-key"/>Selected strength</span><span>1</span>
     </div>
   </section>
   <section className="ew-effects" aria-label="Projected first changes">
     <div className="ew-sub"><h3>First changes</h3><span>{r.steps.toLocaleString("en-US")} decisions · Steps start at 0</span></div>
     <ul>
       {r.cases.map(c=><li key={c.name}>
         <div><bdi>{c.name}</bdi><small>{c.window?"Target "+(c.window[0]===c.window[1]-1?c.window[0]:c.window[0]+"–"+(c.window[1]-1)):"Protect all "+c.length}</small></div>
         <div><b data-status={c.status}>{status[c.status]}</b><small>{variation(c)}</small></div>
       </li>)}
     </ul>
   </section>
   <Limits cases={r.cases}/>
   </>}
   <PassageCheck key={plan===sample?"example":plan===maple?"maple":"paste"}
      hidden={!r} plan={{...plan,strength:r?.strength??plan.strength}}/>
   {r&&<details className="ew-exchange">
     <summary>Input and report for agents</summary>
     <p>Use the input with <code>scripts/check-edit-window.cjs</code>. Select either packet and press Ctrl+C. The report includes the limiting case and step.</p>
     <Packet title="Input JSON" value={{...plan,strength:r.strength}}/>
     <Packet title="Report JSON" value={r}/>
   </details>}
 </>;
}
function Problem({error}){
 return <p className="ew-problem" role="alert">
   {error.case!=null&&"Case "+(error.case+1)+(error.at!=null?", step "+error.at:"")+". "}
   {help[error.code]||"Check the packet and try again."}
 </p>;
}

export function EditWindow({back,req}){
 const [source,choose]=useState("maple"),[amount,setAmount]=useState(String(maple.strength));
 const [draft,setDraft]=useState(""),[custom,setCustom]=useState(null),[problem,setProblem]=useState(null);
 const home=useRef(null),summary=useRef(null),editor=useRef(null),jump=useRef(false);
 const id=useId(),errId=id+"-error";
 const plan=source==="maple"?maple:source==="sample"?sample:custom;
 const n=Number(amount),valid=amount!==""&&n>=0&&n<=1;
 const result=plan&&valid?checkWindow({...plan,strength:n}):null;
 const conservative=(result?.protect.possible?.strength??0)/2;
 const change=raw=>{setDraft(raw);setCustom(null);setProblem(null)};
 const select=code=>{
   if(code===source)return;
   choose(code);
   setAmount(String((code==="maple"?maple:code==="sample"?sample:custom)?.strength??0));
 };
 function analyze(e){
    e.preventDefault();
    const out=readWindow(draft);
    if(!out.ok){setProblem(out);setCustom(null);editor.current.focus();return;}
    setProblem(null);jump.current=true;
    setCustom(JSON.parse(draft.replace(/^\ufeff/,"")));setAmount(String(out.strength));
 }
 useLayoutEffect(()=>{
   home.current?.focus({preventScroll:true});
   home.current?.closest(".window-body")?.scrollTo(0,0);
 },[]);
 useLayoutEffect(()=>{
   if(!jump.current||!summary.current)return;
   summary.current.focus({preventScroll:true});summary.current.scrollIntoView({block:"start"});
   jump.current=false;
 },[custom]);
 return <div className="page ew-page">
   <div className="ew-head">
     <button ref={home} onClick={back} className="ew-back"><Icon name="chevronLeft" size={15}/> Model Lab</button>
     <span>Local forecast · No weight changes</span>
   </div>
   <h1>Check edit strength</h1>
   <p>Can one edit reach the intended passage while leaving earlier words and other drafts alone?</p>
   <div role="group" aria-label="Trace source" className="ew-sources">
     {sources.map(([key,label])=><button key={key} aria-pressed={source===key} onClick={()=>select(key)}>{label}</button>)}
   </div>
   {source==="paste"?
     <form className="ew-entry" onSubmit={analyze}>
       <label htmlFor={id}>Decision data in JSON</label>
       <p id={id+"-hint"}>Use one proposed edit for every case. Up to 256 KiB. Closing this tool clears the input.</p>
       <textarea ref={editor} id={id} maxLength={maxWindowBytes+1} value={draft} rows={5}
         aria-describedby={id+"-hint"+(problem?" "+errId:"")} aria-invalid={!!problem} spellCheck={false}
         onChange={e=>change(e.target.value)}
         onKeyDown={e=>{
           if((e.ctrlKey||e.metaKey)&&e.key==="Enter"&&!e.nativeEvent.isComposing)analyze(e);
         }}/>
       <div id={errId}>{problem&&<Problem error={problem}/>}</div>
       <div className="ew-actions">
         <button className="primary" type="submit" aria-keyshortcuts="Control+Enter">Check data</button>
         {!draft&&<button type="button" onClick={()=>{change(JSON.stringify(sample,null,2));editor.current.focus()}}>Fill example</button>}
         <span>Ctrl+Enter to check</span>
       </div>
     </form>
     :<p className="ew-context">{source==="maple"?"Recorded Maple decisions · One proposed edit across three drafts":"Fictional decisions · A change to Draft must preserve the chorus"}</p>}
   {plan&&<section className="ew-report" aria-label="Forecast">
     <div className="ew-verdict" data-kind={result?.range.kind}>
       <h2 ref={summary} tabIndex={-1}>{result?verdict[result.range.kind]:"Check the strength"}</h2>
       <p>{result?explain(result):"Enter a value from 0 to 1 to see a fresh projection."}</p>
     </div>
     <div className="ew-controls">
       <label htmlFor={id+"-range"}>Strength</label>
       <input id={id+"-range"} type="range" min="0" max="1" step="any" value={valid?n:plan.strength}
         onChange={e=>setAmount(e.target.value)}/>
       <input type="number" aria-label="Exact strength" min="0" max="1" step="any" aria-invalid={!valid}
         aria-describedby={id+"-reading"} value={amount} onChange={e=>setAmount(e.target.value)}/>
       <button className="ew-reset" onClick={()=>setAmount(String(plan.strength))}>Reset</button>
     </div>
     <div className="ew-current">
       <span id={id+"-reading"} role="status" aria-atomic="true">{result?
          status[result.status]+" at "+number(n):"Use a number from 0 to 1."}</span>
       {result?.range.kind==="blocked"&&conservative>0&&
         <button onClick={()=>setAmount(String(conservative))} title="Try half the first possible protected change">Test half the limit</button>}
       {result?.range.kind==="available"&&<button onClick={()=>setAmount(String(result.range.midpoint))}>Try midpoint</button>}
     </div>
     <Forecast r={result} plan={plan}/>
     {result&&source!=="paste"&&<div className="ew-ask">
       <button className="ew-prepare" onClick={()=>req("suggest",{source:"edit-window",trace:source,strength:n})}>Prepare agent check <Icon name="chevronRight" size={15}/></button>
       <span>Review the request in Agents. Only the two built-in examples are available.</span>
     </div>}
   </section>}
   <details className="ew-notes">
     <summary>How to read this forecast</summary>
     <p>Strength 0 keeps the original scores. Strength 1 applies the full proposed change to those scores. The first change is the earliest step at which a rival token would overtake the original choice.</p>
     <p>Each bar runs from 0 to 1. The values show when a change becomes possible and when a known rival takes the lead. Both solid regions must overlap for a range to fit. Ties and missing rival scores can leave the answer uncertain.</p>
     <p>Each draft follows its original text up to the first change. A new generation could take a different path from there. Reaching a target says nothing about how well the result reads.</p>
     <p>{source==="maple"?"These rounded limits come from one proposed change to Maple’s output weights. The two refrains test for side effects. The original writing stays private.":source==="sample"?"These six decisions are an invented example.":"The tool checks structure and thresholds. It cannot verify where your data came from or whether every case describes the same edit."}</p>
   </details>
   {source==="paste"&&<details className="ew-notes">
     <summary>Data format</summary>
     <p>Set <code>schema</code> to <code>hemlock.edit-window.v1</code>. Include <code>strength</code> from 0 to 1 and up to 12 <code>cases</code>. Supply a unique <code>name</code>, a decision count in <code>length</code> and a <code>window</code> such as [2,4] for steps 2 and 3. Use null to protect the whole case.</p>
     <p>For every step supply <code>rows</code> with <code>at</code>, <code>known</code> pairs of [score gap, relative gain] and <code>rest</code> as [smallest unseen gap, largest unseen gain]. Only use null for rest when every rival is covered.</p>
     <p>Alternatively give <code>bounds</code> as [step, lower threshold, upper threshold] for each decision. Null places a threshold above 1. Start at step 0 and include every decision, even those after the target.</p>
   </details>}
 </div>;
}
