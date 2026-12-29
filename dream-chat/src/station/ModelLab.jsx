import React,{useState,useRef} from "react";
import {ModelIcon} from "./Kit.jsx";
import "./model_lab.css";
import {SelectionEntry,DraftReview} from "./DraftReview.jsx";
import {Workshop,WorkshopEntry} from "./Workshop.jsx";
import {Incident,IncidentEntry} from "./Incident.jsx";
import {WritingReview} from "./WritingReview.jsx";
import {EnvelopeEntry,EnvelopeReview} from "./EnvelopeReview.jsx";
import {RepairClinic} from "./RepairClinic.jsx";
import {VectorPractice} from "./VectorPractice.jsx";

const cut=x=>x==="base"?"Original":x?.slice(0,8);
const option=c=>cut(c.id)+" · "+c.mode+" × "+c.strength+(c.tested?"":" · untested");
function Outcomes({label,m}){
 if(!m)return <section><small>{label}</small><p>No matching native run</p></section>;
 return <section><small>{label}</small><strong>{m.fullWins}<span> / {m.fullTotal}</span></strong>
 <div>Correct first tokens</div>
 <p>{m.eosCount} early ends · {m.advanceWins+m.retainWins}/16 restricted</p></section>;
}
export function ModelLab({s,req,open}){
 const [practice,setPractice]=useState(false);
 const [book,setBook]=useState(false),[choose,showChoice]=useState(false);
 const [envelope,setEnvelope]=useState(false);
 const [incident,showIncident]=useState(false);
 const [writing,setWriting]=useState(false);
 const [clinic,setClinic]=useState(false);
 const [meta,setMeta]=useState(null),[trial,setTrial]=useState(""),[draft,setDraft]=useState(""),[state,setState]=useState(null);
 const [current,setCurrent]=useState("base"),[analysis,setAnalysis]=useState(null),[actual,setActual]=useState(null),[parent,setParent]=useState(null);
 const [widget,setWidget]=useState(false),[intent,setIntent]=useState("Advance the scene while keeping intentional refrains.");
 const [strategy,setStrategy]=useState("target"),[strength,setStrength]=useState(1),[caseId,setCaseId]=useState("m4-1-advance");
 const [prediction,setPrediction]=useState([6,6]),[texts,setTexts]=useState(null),[busy,setBusy]=useState(false);
 const chain=useRef(0);
 const [telemetry,setTelemetry]=useState(null);
 const [goal,setGoal]=useState("all"),[depth,setDepth]=useState(2);
 const [opportunity,setOpportunity]=useState(null),[divergence,setDivergence]=useState(null);
 const call=(cmd,input={})=>req("tool",{command:"model."+cmd,input});
 const fresh=s.modelLab?.trial;
 const [inspection,setInspection]=useState("idle");
 const inspect=()=>run(async()=>{
    setInspection("loading");
    let value;
    try{value=await call("inspect");}catch{value=null;}
    const valid=value?.weight==="output.weight"&&Array.isArray(value.shape)&&value.shape.length===2&&
      value.shape[0]===151936&&value.shape[1]===2048&&typeof value.preserved==="string"&&
      typeof value.parentSha256==="string"&&/^[a-f0-9]{64}$/i.test(value.parentSha256);
    setInspection(valid?"ready":"unavailable");
    setMeta(valid?value:null);setWidget(valid);
 });
 async function view(t,id){
    const stamp=++chain.current;
    const detail=await call("inspect",{trial:t});if(!detail||stamp!==chain.current)return;
    const candidate=id??detail.active;
    const observed=await call("observe",{trial:t,id:candidate});
    const pilot=await call("evidence",{trial:t,id:candidate});
    const base=candidate==="base"?pilot:await call("evidence",{trial:t,id:"base"});
    if(!observed||!pilot||!base||stamp!==chain.current)return;
    setDivergence(null);setOpportunity(null);setTelemetry(null);setTrial(t);setState(detail);setCurrent(candidate);setAnalysis(observed);setActual(pilot);setParent(base);setTexts(null);
    const first=observed.rows.find(x=>!x.correct)||observed.rows[0];setCaseId(first.id);
 }
 async function run(fn){if(busy)return;setBusy(true);try{await fn();}finally{setBusy(false);}}
 const create=()=>run(async()=>{const t=await call("begin");if(t)await view(t.trial);});
 const use=()=>run(async()=>{const t=await call("branch",{trial,id:current});if(t)await view(trial);});
 const undo=()=>run(async()=>{const t=await call("rollback",{trial});if(t)await view(trial);});
 async function propose(){
   const focus=strategy==="case";
   const d=await call(focus?"revise":"propose",{trial,parent:state.active,...(focus?{case:caseId}:{mode:strategy}),strength,
     intent,prediction:{advanceWins:prediction[0],retainWins:prediction[1]}});
   if(!d)return;
   const r=await call("test",{trial,id:d.id});if(r)await view(trial,d.id);
 }
 async function prose(name){
   setDivergence(null);setTexts(null);
   const base=await call("read",{trial,id:"base",case:name});
   const right=current==="base"?base:await call("read",{trial,id:current,case:name});
   if(base&&right){
     setTexts([base.case,right.case]);
     if(current!=="base")setDivergence(await call("divergence",{trial,id:current,case:name}));
   }
 }
 const candidate=state?.candidates.find(x=>x.id===current);
 const columns=analysis?.rows||[];
 const origin=state?.candidates.find(c=>c.id===state.active);
 const trialAvailable=trial&&state&&analysis;
 if(incident)return <Incident s={s} req={req} back={()=>showIncident(false)}/>;
 if(choose)return <DraftReview s={s} req={req} back={()=>showChoice(false)}/>;
 if(book)return <Workshop req={req} back={()=>setBook(false)}/>;
 if(clinic)return <RepairClinic operatorReady={s.operatorReady} initial={clinic} req={req} back={()=>setClinic(false)}/>;
 if(envelope)return <EnvelopeReview req={req} back={()=>setEnvelope(false)}/>;
 if(writing)return <WritingReview req={req} back={()=>setWriting(false)}/>;
 if(practice)return <VectorPractice s={s} req={req} back={()=>setPractice(false)}/>;
 return <div className="page model-lab" aria-busy={busy}>
   <div className="section-line"><span className="micro">Local experiments · Maple Preview</span>
    <div className="actions"><button className="open-practice" disabled={busy} onClick={()=>setPractice(true)}>Vector practice</button>
    <button className="as-link" onClick={()=>open("crew")}>Agents ↗</button></div></div>
   <div className="page-head op-heading"><h1>Model Lab</h1><div className="actions">
       {meta?<button disabled={busy} className="begin-trial" onClick={create}>New row trial</button>:
         <button disabled={busy} className="begin-inspection" onClick={inspect}>{inspection==="loading"?"Checking…":"Check ledger for row trials"}</button>}
       <button disabled={busy} className="primary open-experiment" onClick={()=>setClinic("request")}>Prepare blind request</button>
     </div></div>
   <IncidentEntry disabled={busy} onClick={()=>showIncident(true)}/>
   <SelectionEntry disabled={busy} onClick={()=>showChoice(true)}/>
   <WorkshopEntry disabled={busy} onClick={()=>setBook(true)}/>
   <EnvelopeEntry disabled={busy} onClick={()=>setEnvelope(true)}/>
   <small style={{display:"block",marginTop:16}}>{s.operatorReady?"The Windows operator asks for approval before Maple or Qwen can run.":"Explore the recorded studies or prepare a blind request here. Running it requires the separate Windows operator."}</small>
   <section className="rc-tools" aria-label="Writing and repair">
     <button className="open-inbox" onClick={()=>setClinic("inbox")} disabled={busy}>
       <b>Review inbox</b><span>Check an exported report</span>
     </button>
     <button className="open-clinic" onClick={()=>setClinic("results")} disabled={busy}>
       <b>Repair study</b><span>Pinned Qwen study and requests</span>
     </button>
     <button className="open-writing" onClick={()=>setWriting(true)} disabled={busy}>
       <b>Compare writing</b><span>Check eight recorded passages</span>
     </button>
     <button className="open-inspector" onClick={()=>req("writing-inspector")} disabled={busy}>
       <b>Writing inspector</b><span>Paste and compare your own text</span>
     </button>
   </section>
   <div className="ml-meta"><ModelIcon id="maple"/><div><b>Maple · FP16 output head</b>
    <p role="status">{meta?"Two editable rows · 2,048 values each · Original remains pinned":
      inspection==="loading"?"Checking local model ledger…":inspection==="unavailable"?
      "Ledger unavailable. Check the local Python runtime and pinned package. Draft review still works.":
      "The optional ledger uses local Python. Draft review works without it."}</p></div>
    <button className="as-link" disabled={busy} onClick={meta?()=>setWidget(!widget):inspect}>{meta?(widget?"Hide":"Inspect"):inspection==="unavailable"?"Retry":"Inspect ledger"}</button></div>
   {widget&&meta&&<section className="ml-info"><b>{meta.weight} · {meta.shape.join(" × ")}</b>
    <p>{meta.preserved} are read-only. Liquid 3 and Qwen edits are unavailable here.</p>
    <code>{meta.parentSha256}</code><p>Change up to two FP16 rows per branch. Evaluate fixed prefixes with the full vocabulary. A matching native run is needed to show observed outputs.</p></section>}
   {fresh&&fresh!==trial&&<button className="open-recent-model" disabled={busy} onClick={()=>run(()=>view(fresh))}>Open latest activity · {cut(fresh)}</button>}
   <details className="ml-load"><summary>Open a local agent trial</summary>
    <label>Trial ID<input type="text" value={draft} placeholder="24-character ID" onChange={e=>setDraft(e.target.value.trim())}/></label>
    <button disabled={busy||!/^[a-f0-9]{24}$/.test(draft)} onClick={()=>run(()=>view(draft))}>Open trial</button></details>
   {!trialAvailable?<section className="ml-start"><h2>Test a change before using it</h2>
     <p>Start with the agent’s decision after one or two identical sentences. The same sentence can be an error or a requested refrain.</p>
     <p>Check the next token against all 151,936 options. Then compare actual writing where the exact edit has been run.</p>
     <p>These are local trial copies. No training or deployment occurs here.</p></section>:<>
   <div className="section-line"><code title={trial}>{trial}</code><button className="as-link" disabled={busy} onClick={()=>run(()=>view(trial))}>Refresh</button></div>
   <div className="ml-picker"><label>Review branch<select value={current} disabled={busy} onChange={e=>{const v=e.target.value;run(()=>view(trial,v));}}>
     <option value="base">Original</option>{state.candidates.filter(x=>x.tested).map(c=><option key={c.id} value={c.id}>{option(c)}</option>)}</select></label>
     <button className="switch-branch" disabled={busy||current===state.active} onClick={use}>Set active</button>
     <button className="rollback" disabled={busy||!state.undoDepth} onClick={undo}>Undo</button>
   </div>
   <div className="ml-runline" data-active={state.active} data-view={current}><b>Active · {cut(state.active)}</b><span>{state.budget} of 12 edits left</span></div>
   <div className="ml-compare"><Outcomes label="Original · native" m={parent?.nativeMetrics}/>
    <Outcomes label="Preview · fixed inputs" m={analysis.metrics}/>
    <Outcomes label="Matching native run" m={actual?.nativeMetrics}/></div>
   {candidate&&<p className="ml-purpose"><b>{candidate.intent||"No intent recorded"}</b>
     {candidate.prediction&&<> Expected {candidate.prediction.advanceWins}/8 advances and {candidate.prediction.retainWins}/8 refrains. </>}
     Preview gives {analysis.metrics.advanceWins}/8 and {analysis.metrics.retainWins}/8 in the restricted comparison.</p>}
   <p className="quiet">The restricted check compares two next tokens. A model can prefer the right one and still end its response.</p>

   <section className="ml-search">
     <div className="ml-meta"><b>What can these two rows change?</b><span className="micro">Original · preview</span></div>
     <div className="ml-query">
       <label>Goal<select aria-label="Preview goal" disabled={busy} value={goal} onChange={e=>{setGoal(e.target.value);setOpportunity(null);}}>
         <option value="all">All prefixes</option><option value="advance">Advance the story</option>
         <option value="retain">Keep a refrain</option>{columns.map(x=><option key={x.id}>{x.id}</option>)}
       </select></label>
       <label>Search depth<select aria-label="Preview depth" disabled={busy} value={depth} onChange={e=>{setDepth(+e.target.value);setOpportunity(null);}}>
         <option value="1">One edit</option><option value="2">Up to two edits</option></select></label>
       <button className="preview-opportunity" disabled={busy} onClick={()=>run(async()=>setOpportunity(await call("opportunity",{trial,goal,depth})))}>Check potential</button>
     </div>
     {opportunity&&<div className="ml-opportunity" aria-live="polite">
       <strong>{opportunity.correctOriginal} → {opportunity.bestObservedPreview} of {opportunity.denominator} correct first tokens</strong>
       <p>{opportunity.pathsChecked.toLocaleString()} paths checked. {Object.keys(opportunity.fixed).length} cases blocked by an uneditable token. The theoretical ceiling is {opportunity.upperBound}.</p>
       <p>{opportunity.suggested?"Preview path from original · "+opportunity.suggested.path.join(" → "):"No improvement found for this goal."}</p>
       <small>Uses known answers on development inputs. No branch created. Writing quality is untested.</small>
     </div>}
   </section>
   <fieldset className="ml-builder" disabled={busy||!state.budget||origin?.depth===2}>
     <legend>New edit from {cut(state.active)}</legend>
     <label className="ml-wide">Intended effect<input value={intent} maxLength={300} onChange={e=>setIntent(e.target.value)}/></label>
     <label>Direction<select value={strategy} onChange={e=>setStrategy(e.target.value)}>
      <option value="target">Advance vs refrain</option><option value="sham">Matched sham</option><option value="reverse">Reverse sign</option>
      <option value="case">One observed case</option></select></label>
     <label>Strength<select value={strength} onChange={e=>setStrength(+e.target.value)}>{[1,.5,.25].map(v=><option key={v} value={v}>{v}×</option>)}</select></label>
     {strategy==="case"&&<label className="ml-wide">Case to correct<select value={caseId} onChange={e=>setCaseId(e.target.value)}>
      {columns.map(x=><option value={x.id} key={x.id}>{x.id} · {x.repeat}</option>)}</select></label>}
     {["Expected advances","Expected refrains"].map((name,i)=><label key={i}>{name} out of 8<select value={prediction[i]} onChange={e=>{
      const a=[...prediction];a[i]=Number(e.target.value);setPrediction(a);}}>{Array.from({length:9},(_,i)=><option key={i}>{i}</option>)}</select></label>)}
     <button className="primary propose-edit" disabled={!intent.trim()} onClick={()=>run(propose)}>Write &amp; test copy</button>
   </fieldset>
   {origin?.depth===2&&<p>Two edits composed. Undo or select the original to start another branch.</p>}
   <section className="ml-xray"><button disabled={busy} onClick={()=>run(async()=>setTelemetry(await call("xray",{trial,id:current})))}>Inspect token competition</button>
     {telemetry&&<div><p><b>Fixed deficits {telemetry.blocked.length}</b> · Gains {telemetry.gained.length} · Regressions {telemetry.lost.length} vs parent</p>
       <p>Two choices can hide {telemetry.pairOnly.length} full-vocabulary misses. A fixed deficit means this edit cannot fix the case.</p>
       <div className="ml-scroll"><table><thead><tr>{["Case","Expected","Preview","Native","Fixed deficit","Margin shift"].map(x=><th key={x}>{x}</th>)}</tr></thead>
       <tbody>{telemetry.rows.map(x=><tr key={x[0]}>{[0,1,3,10,9,6].map(j=><td key={j}>{x[j]===151645?"Stop":x[j]??"—"}</td>)}</tr>)}</tbody></table></div>
     </div>}
   </section>
   <details className="ml-rows"><summary>16 activation checks · {analysis.metrics.changedRows} changed rows</summary>
    <p>Cosine compares the same text under opposite instructions. A positive margin favors the intended token over its paired alternative.</p>
    {columns.map(x=><button disabled={busy} key={x.id} onClick={()=>{setCaseId(x.id);setStrategy("case");}}>
      <span><b>{x.id}</b> {x.repeat}</span><span>{x.fullCorrect?"Hit":x.first===151645?"Ended":"Miss"} · {x.margin.toFixed(2)} · {x.pairedCosine.toFixed(4)}</span></button>)}
   </details>
   {actual?.measured?<section className="ml-native"><h3>Native writing · {actual.measuredArm}</h3><p>{actual.regime}{actual.measuredAt?' · '+actual.measuredAt.slice(0,19).replace('T',' ')+' UTC':''}</p>
    <div className="actions">{actual.prose.map(x=><button key={x.id} disabled={busy} onClick={()=>run(()=>prose(x.id))}>{x.id} · {x.stop==="eos"?"stopped":"limit"}</button>)}</div>
    {divergence&&<div className="ml-divergence" aria-live="polite" data-kind={divergence.kind}>
      <b>{divergence.kind==="same"?"All "+divergence.sharedTokens+" generated tokens match":
        divergence.sharedTokens+" matching tokens before "+(divergence.kind==="length"?"one output ends":"the first difference")}</b>
      {divergence.kind==="token"&&<p>Original ID {divergence.original.firstDifferentId} → branch ID {divergence.edited.firstDifferentId}. {divergence.touchesEditedRow?"One of the two edited rows appears here.":"Neither ID is an edited row."}</p>}
      <small>Recorded greedy outputs. This comparison cannot establish the cause or which story reads better.</small>
    </div>}
    {texts&&<><p>{texts[0].prompt}</p><div className="ml-texts">{texts.map((x,i)=><section key={i}>
      <b>{i?"Reviewed branch":"Original"} · {x.words} words · {x.stop}</b><p>{x.text}</p></section>)}</div></>}
    <details><summary>Receipt and row hashes</summary><pre>{JSON.stringify({receipt:actual.receiptSha256,artifact:actual.childSha256,rows:actual.rows},null,2)}</pre></details></section>:
   <p className="quiet">These exact bytes have no native writing run. Only the fixed-input preview is available.</p>}
   </>}
 </div>;
}
