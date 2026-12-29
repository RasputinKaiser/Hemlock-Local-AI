import React,{useState,useRef,useEffect,useLayoutEffect} from "react";
import {lengthLabel} from "./word_counts.js";
import {ModelIcon} from "./Kit.jsx";
import "./repair_clinic.css";
import "./operator.css";
import {ReviewInbox} from "./ReviewInbox.jsx";
import {BlindRequest} from "./BlindRequest.jsx";

function Setup({req}){
 const [scope,setScope]=useState("read"),[children,setChildren]=useState("none");
 const [plan,setPlan]=useState(null),[missing,fail]=useState(false),[saved,mark]=useState({});
 const current=scope===plan?.scope&&children===plan?.children?plan:null;
 useEffect(()=>{
   let alive=true;fail(false);setPlan(null);
   req("clinic-plan",{scope,children}).then(p=>{if(alive){if(p?.planSha256)setPlan(p);else fail(true);}});
   return ()=>{alive=false;};
 },[scope,children]);
 async function save(){
    if(!current||saved[current.planSha256])return;
    const id=current.planSha256;
    mark(x=>({...x,[id]:"busy"}));
    const n=await req("tool",{command:"notebook.add",input:{title:"Qwen and Maple · study plan",
      body:"Prepared plan only. No inference, replay, deployment or authorization.\n\n"+JSON.stringify(current,null,2)}});
    mark(x=>({...x,[id]:n?.id||null}));
 }
 return <section className="rc-setup">
   <h2>Prepare a local trial</h2>
   <p>Choose what Qwen may do after its first report. This desktop can save a plan. A separate host must bind a single experiment and approve any compute.</p>
   <div className="rc-choice">
    <label>Qwen access<select aria-label="Clinic access" value={scope} onChange={e=>setScope(e.target.value)}>
     <option value="read">Inspect evidence</option>
     <option value="proposal">Inspect, propose and decide</option>
    </select></label>
    <label>Subagents<select value={children} aria-label="Clinic children" onChange={e=>setChildren(e.target.value)}>
     <option value="none">No delegation</option>
     <option value="read">Up to two read-only agents</option>
    </select></label>
   </div>
   {current?<div className="rc-permissions" aria-live="polite">
    <strong>{current.commands.length} permitted commands</strong>
    <div className="rc-chips">{current.commands.map(k=><code key={k} data-write={["model.propose","model.decide"].includes(k)}>{k}</code>)}</div>
    <p>{scope==="proposal"?"Qwen can propose a bounded change and request a replay, abstain or reject. A replay request does not authorize a launch.":"Qwen can read only the assigned experiment. It cannot submit a change or a decision."}</p>
    {children==="read"&&<p className="rc-child">Children inherit inspection only. Their calls share the parent budget.</p>}
    <details><summary>Plan and fingerprint</summary><pre>{JSON.stringify(current,null,2)}</pre></details>
    <button disabled={!!saved[current.planSha256]} className="rc-save" onClick={save}>
      {saved[current.planSha256]==="busy"?"Saving…":saved[current.planSha256]?"Plan saved in Notebook":"Save plan to Notebook"}
    </button>
   </div>:<p role="status">{missing?"The host could not prepare the plan.":"Checking permissions…"}</p>}
   <div className="rc-boundary">
    <strong>What qualifies as evidence</strong>
    <ol>
     <li>Record the model’s diagnosis before revealing the available tools.</li>
     <li>Keep its proposed change, prediction and observed result separate.</li>
     <li>Require matched generated passages for any claim about improved writing.</li>
    </ol>
   </div>
 </section>;
}

const pretty=x=>typeof x==="string"?x:JSON.stringify(x,null,2);
const cut=(s,n=80)=>s.length>n?s.slice(0,n)+"…":s;
function Passage({sample,title,at,on,cycle}){
 const box=useRef(null);
 useLayoutEffect(()=>{
   const el=box.current;if(!el)return;
   const mark=el.querySelector("mark");
   el.scrollTop=on==="end"?el.scrollHeight:on==="split"&&mark?el.scrollTop+mark.getBoundingClientRect().top-el.getBoundingClientRect().top-36:0;
 },[sample,at,on,cycle]);
 if(!sample)return <section className="rc-sample rc-empty"><strong>{title}</strong><p>No generated passage in this record.</p></section>;
 const text=Array.from(sample.text),focus=at!==null&&at<text.length;
 return <section className="rc-sample">
   <header><strong>{title}</strong><span>{lengthLabel(sample)}</span></header>
   <div className="rc-text" tabIndex={0} role="region" aria-label={title+" passage"} ref={box}>{focus?
      <>{text.slice(0,at).join("")}<mark>{text.slice(at,at+16).join("")}</mark>{text.slice(at+16).join("")}</>:sample.text||"Empty response"}</div>
 </section>;
}
const prediction=x=>x===true?"matched":x===false?"missed":"no ID";
function ReviewCase({data,row}){
 const local=data.local===true;
 const screenOnly=data.screened&&!data.hasEditor;
 const [focus,jump]=useState(row.edited?"split":"start");
 const [cycle,bump]=useState(0);
 const {original,edited,candidate,observed,controls}=row;
 const changed=observed?.firstDifference;
 const covered=controls.filter(c=>c.identical).length;
 const count=Math.max(original?.tokens.length||0,edited?.tokens.length||0);
 const [where,setWhere]=useState(candidate?.index<count?candidate.index:changed??0);
 const denied=row.calls.map((e,i)=>({...e,i})).filter(e=>!e.reply.ok);
 const [fault,inspectFault]=useState(null);
 const failed=denied.find(e=>e.i===fault);
 const position=Math.max(0,Math.min(count-1,Number(where)||0));
 const start=Math.max(0,position-3),end=Math.min(count,position+4);
 const indices=Array.from({length:end-start},(_,i)=>i+start);
 return <>
   {!data.screened&&<div className="rc-result" role="status"><strong>{pretty(row.verdict)||"No verified verdict"}</strong><span>{row.caveat}</span></div>}
   {!data.screened&&<p className="rc-prompt">{row.request}</p>}
   {!!denied.length&&<div className="rc-denied">
     <strong>{denied.length} of {row.calls.length} calls refused</strong>
     <p>{denied.map(v=><button key={v.i} aria-pressed={fault===v.i} onClick={()=>inspectFault(v.i===fault?null:v.i)}>#{v.i+1} {v.command} / {v.reply.code}</button>)}</p>
     {failed?<div className="rc-failure" role="status">
       <strong>Rejected input {failed.i+1}</strong>
       {failed.command==="No parsed command"&&failed.input===null?<p>No parsed command was recorded. Raw generation is absent from this report.</p>:<pre>{pretty(failed.input)}</pre>}
       {failed.reply.code==="INVALID_REQUEST"?"The exact command name or envelope was refused. No corrected command was executed.":"No action credit for this call. See the recorded reply below."}
     </div>:"Choose a call to inspect the rejected input. No refused action receives credit."}
   </div>}
   {!screenOnly&&<div className="rc-track">
     <section><b>{data.screened?"Editor’s independent diagnosis":"Initial diagnosis"}</b><p>{row.diagnosis||"No report recorded."}</p></section>
     <section><b>Proposed change</b>{candidate?<><p>{candidate.prediction}</p>
       <small>Index {candidate.index} · ID {candidate.token} · shift {candidate.shift} · protect {candidate.protect}</small></>:<p>{data.screened?"No candidate was authorized for replay.":"No recorded candidate."}</p>}</section>
     <section><b>Decision</b><p>{row.decision||"No decision recorded"}</p><small>{row.reason}</small></section>
   </div>}
   {row.binding&&<p className="rc-hint">Accepted proposals {row.binding.acceptedProposals}. Proposal #{row.binding.proposalCall} and replay decision #{row.binding.decisionCall}. Norm {candidate.norm}.</p>}
   {candidate&&<div className="rc-observed">
     <div><b>Projected</b><span>{pretty(candidate.projectedBefore)} → {pretty(candidate.projectedAfter)}</span></div>
     <div><b>Generated IDs</b><span>{!observed?"No matched replay":changed===null?"All IDs match":"Split at "+changed+" · "+(observed.originalID??"end")+" → "+(observed.editedID??"end")}</span></div>
     <div><b>Controls unchanged</b><span>{controls.length?covered+" of "+controls.length:"Unmeasured"}</span></div>
   </div>}
   {observed&&<div className="rc-at">
     <div className="rc-forecast">
       <span data-pass={String(observed.forecast.before)}>Original forecast {prediction(observed.forecast.before)}</span>
       <span data-pass={String(observed.forecast.after)}>Replay forecast {prediction(observed.forecast.after)}</span>
     </div>
     <strong>At index {observed.position.index}</strong> / {observed.position.originalID??"end"} to {observed.position.editedID??"end"}. {({
       at:"The first changed ID is at the proposed position.",
       before:"An earlier ID changed first. The two histories already differ here.",
       after:"Both generated the same ID here. The first change came later.",
       same:"Every generated ID matches the original.",
       outside:"At least one output ended before this position."
     })[observed.position.relation]} {!observed.forecast.sameHistory&&"The forecast and replay lack a matched prefix at this position."}
   </div>}
   <div className="rc-jumps">
    {[["start","Opening"],["split","First text change"],["end","Ending"]].map(([k,s])=>
      <button key={k} disabled={k==="split"&&observed?.firstTextDifference==null} aria-pressed={focus===k}
        onClick={()=>{jump(k);bump(n=>n+1);}}>{s}</button>)}
   </div>
   <div className={"rc-pair"+(data.screened&&!edited?" ti-single":"")}>
      <Passage sample={original} cycle={cycle} title="Original" at={observed?.firstTextDifference??null} on={focus}/>
      {(!data.screened||edited)&&<Passage sample={edited} cycle={cycle} title="Replay" at={observed?.firstTextDifference??null} on={focus}/>}
   </div>
   <p className="rc-hint">{edited?"The highlight starts at the first changed character.":"Original only. No replay or preservation outcome was observed."} Token positions start at zero.</p>
   {count>0&&<details className="rc-token">
     <summary>Inspect generated IDs</summary>
     <div className="rc-jumps">
       <label>Token index<input aria-label="Generated token index" type="number" min="0" max={count-1} step="1" value={where}
        onChange={e=>setWhere(e.target.value===""?"":Math.max(0,Math.min(count-1,Math.trunc(Number(e.target.value)||0))))}/></label>
       {candidate&&<button disabled={candidate.index>=count} onClick={()=>setWhere(candidate.index)}>Proposal</button>}
       {changed!=null&&<button onClick={()=>setWhere(changed)}>First ID change</button>}
     </div>
     <div className="rc-scroll"><table><thead><tr><th>Index</th>{indices.map(i=><th key={i} data-at={i===position}>{i}</th>)}</tr></thead>
     <tbody>{[["Original",original],["Replay",edited]].filter(([,s])=>s||!data.screened).map(([k,s])=><tr key={k}><th>{k}</th>
       {indices.map(i=><td key={i} data-at={i===position}>{s?.tokens[i]??"—"}</td>)}</tr>)}</tbody></table></div>
   </details>}
   {!!controls.length&&<details><summary>Controls · {covered} of {controls.length} unchanged</summary>
     {controls.map((v,i)=><div className="rc-control" key={i}><b>{v.name}</b><span>{v.identical?"Unchanged":v.firstDifference===null?"Changed text or stop with matching IDs":"First ID change at "+v.firstDifference}</span></div>)}
   </details>}
   {!screenOnly&&<details className="rc-calls"><summary>Agent calls · {row.calls.length} recorded</summary>
     {row.calls.map((v,i)=><details key={i}><summary>{i+1} · {v.command} · {v.reply.code}</summary>
       {!v.reply.ok&&v.reply.code==="INVALID_REQUEST"&&<p>Unrecognized command or envelope. The exact request was rejected before the trial handler ran.</p>}
       <b>Input</b><pre>{pretty(v.input)}</pre><b>Reply</b><pre>{pretty(v.reply)}</pre></details>)}
   </details>}
   <details><summary>Provenance and limits</summary><p>{data.label}</p><p>{data.scope}</p>
    <pre>{pretty({actor:data.actor,transport:data.transport,reviewSha256:data.reviewSha256,candidate,sourcePins:data.sourcePins})}</pre>
    {data.operator?<p>Native handoff. Check the transaction and source receipts when reviewing provenance. A local check cannot authenticate authorship or certify writing quality.</p>:local?<p>Only the selected bytes and internal relationships were checked. No signer, machine or source receipts were authenticated. No deployment is authorized.</p>:<p>Each displayed result comes from a pinned offline export. Matching the file verifies its identity. It does not repeat the experiment or authorize deployment.</p>}
   </details>
 </>;
}
function Results({data,prepare}){
 const [which,choose]=useState(0);
 if(!data)return <p role="status">Checking local evidence…</p>;
 if(data.status!=="verified")return <section className="rc-pending">
    <strong>{data.status==="pending"?"Awaiting a verified trial":"Evidence unavailable"}</strong>
    <p>{data.status==="pending"?"This copy has no reviewed Qwen trial. Archived Maple writing is available separately.":"The local evidence failed verification. No findings are shown."}</p>
    <button onClick={prepare}>Prepare a trial</button>
 </section>;
 const row=data.cases[which];
 const counts=[
     ["Records",data.cases.length],["Proposals on file",data.cases.filter(c=>c.candidate).length],
     ["Valid decisions",data.cases.filter(c=>c.calls.some(x=>x.command==="model.decide"&&x.reply.ok)).length],
     ["Generated pairs",data.cases.filter(c=>c.observed).length]
 ];
 return <section className="rc-results" aria-label="Verified study results">
    <div className="rc-coverage" aria-label="Study coverage">
      {counts.map(([label,n])=><div key={label}><strong>{n}</strong><span>{label}</span></div>)}
    </div>
    <label>Recorded case<select aria-label="Clinic case" value={which} onChange={e=>choose(Number(e.target.value))}>
     {data.cases.map((v,i)=><option key={v.id} value={i}>{v.id} · {cut(v.request)}</option>)}</select></label>
    <ReviewCase key={row.id} data={data} row={row}/>
 </section>;
}
export function RepairClinic({req,back,initial="results",operatorReady=false}){
 const [page,go]=useState(initial),[evidence,admit]=useState(null);
 const root=useRef(null),opening=useRef(false);
 const [native,loadNative]=useState(null),[status,say]=useState(""),[busy,setBusy]=useState(false);
 async function operator(receipt){
   if(opening.current)return;
   opening.current=true;setBusy(true);say("Windows operator open. Review and confirm only in that window.");
   try{
     const input=receipt?{request:receipt.request}:{};
     const r=await window.hemlockOS.request("clinic-operator",input);
     if(!r?.ok){say(r?.reason||"The native operator is unavailable.");return;}
     if(!r.value.review){say(r.value.opened?"The operator closed without returning a report.":"Opening cancelled.");return;}
     loadNative({...r.value.review,operator:true,offlineFixture:r.value.offlineFixture});go("inbox");say("");
   }catch{say("The native session closed without a result. Existing receipts stay on this PC.");}
   finally{setBusy(false);opening.current=false;}
 }
 useLayoutEffect(()=>{const box=root.current?.closest(".window-body");if(box)box.scrollTop=0;},[page]);
 useEffect(()=>{
    let live=true;
    req("clinic-review",{}).then(d=>{if(live)admit(d||{status:"unavailable"});});
    return ()=>{live=false;};
 },[]);
 return <div ref={root} className="page model-lab rc-page">
  <div className="rc-breadcrumb"><button className="as-link leave-clinic" disabled={busy} onClick={back}>← Model Lab</button><span className="micro">Isolated research</span></div>
  <header className="rc-top">
   <div><h1>Repair study</h1><p>Qwen reviewing Maple</p></div>
   <div className="rc-duo"><ModelIcon id="qwen4"/><span aria-hidden="true">→</span><ModelIcon id="maple"/></div>
  </header>
  <nav className="rc-tabs" aria-label="Repair study">
    <button className="rc-inbox" aria-pressed={page==="inbox"} onClick={()=>go("inbox")}>Inbox</button>
    <button className="rc-evidence" aria-pressed={page==="results"} onClick={()=>go("results")}>Pinned study</button>
    <button className="rc-request" aria-pressed={page==="request"} onClick={()=>go("request")}>Blind request</button>
    <button className="rc-plan" aria-pressed={page==="setup"} onClick={()=>go("setup")}>Run setup</button>
  </nav>
  {status&&<p role="status" className="op-status">{status}</p>}
  <div hidden={page!=="inbox"}><ReviewInbox ReviewCase={ReviewCase} draft={()=>go("request")}
    native={native} received={()=>loadNative(null)} operator={operatorReady?operator:null} running={busy}/></div>
  <div hidden={page!=="results"}><Results data={evidence} prepare={()=>go("setup")}/></div>
  <div hidden={page!=="request"}><BlindRequest req={req} operator={operatorReady?operator:null} running={busy} edited={()=>say("")}/></div>
  {page==="setup"&&<Setup req={req}/>}
 </div>;
}
