import React,{useEffect,useState} from "react";
import {ModelIcon,models,clock,shortDate,duration} from "./Kit.jsx";
import {Icon} from "../components/Icons.jsx";
const label={base:"Base",compact:"Compact",verify:"Verify",both:"Both"};
function Research({report}){
 const [active,setActive]=useState("qwen4");
 const agent=report?.study?.[active];
 const [arm,setArm]=useState("verify"),[episode,inspect]=useState(null);
 const selected=agent?.records.find(row=>row.id===episode&&row.arm===arm);
 return <section className="research">
  <p className="quiet">Six pairs per condition. The prompt stays fixed while an app record or window state changes. A pair passes only when both variants use evidence and end correctly.</p>
  <div className="model-picks">{Object.keys(models).map(m=><button key={m} aria-pressed={m===active} onClick={()=>setActive(m)}><ModelIcon id={m}/>{models[m]}</button>)}</div>
  {!agent?<p className="message">No complete interface study for this model in the selected run.</p>:<>
   <div className="table-scroll"><table><thead><tr><th>Instruction</th><th>Pairs</th><th>Tasks</th><th>False done</th><th>Extra edits</th><th>Tokens</th><th>Task time</th></tr></thead>
    <tbody>{Object.entries(agent.metrics).map(([id,r])=><tr key={id} className={arm===id?"picked":""}>
     <th><button className="as-link" aria-pressed={id===arm} onClick={()=>setArm(id)}>{label[id]}</button></th>
     <td><strong>{r.joint}/6</strong></td><td>{r.successful}/12</td><td>{r.falseDone}</td><td>{r.unwanted}</td><td>{r.generated}</td><td>{duration(r.totalMs)}</td>
    </tr>)}</tbody></table></div>
   <p className="quiet">Compact shortens tool descriptions. Verify asks the agent to check what happened. Task time excludes model loading. This is exploratory development evidence.</p>
   <h3>{label[arm]} · paired outcomes</h3>
   <div className="families">{["revision","workspace","reconcile","withhold","recover","status"].map(family=>{
     const rows=agent.records.filter(r=>r.arm===arm&&r.family===family);
     return <div key={family}><strong>{family}</strong>{rows.sort((a,b)=>a.side-b.side).map(row=>
       <button className="episode" key={row.side} aria-pressed={selected?.id===row.id} onClick={()=>inspect(selected?.id===row.id?null:row.id)}><span className={row.passed?"pass":"fail"}>{row.side?"B":"A"} · {row.passed?"Pass":row.falseDone?"False done":row.unwanted?"Extra edit":row.invalid?"Invalid":row.end==="cutoff"?"Cut off":row.before?"Miss":"No evidence"}</span>
       <small>{row.toolCalls} calls · {duration(row.wallMs)}</small></button>)}</div>;
   })}</div>
   {selected?<section className="sheet">
     <div className="section-line"><h3>{models[active]} · {selected.family} · {selected.side?"B":"A"}</h3>
       <button onClick={()=>inspect(null)}>Close</button></div>
     <p>{selected.prompt}</p>
     <p className="quiet">End state {selected.world?"correct":"wrong"} · evidence before edit {selected.before?"yes":"no"} · end {selected.end} · {selected.generated} tokens</p>
     {selected.transcript.map((t,i)=><div className="turns" key={i}>
       <small>Turn {i+1} · {t.finish} · {t.outputTokens} tokens · {duration(t.elapsedMs)}</small>
       <pre dir="auto">{t.text||"[empty content]"}</pre>
       {t.tool&&<pre className="evidence">{t.tool}</pre>}
     </div>)}
   </section>:<p className="quiet">Select A or B to inspect the task, model replies and tool results.</p>}
   <details><summary>Study protocol and limits</summary>
    <p>Temperature 0 · six calls at most · 128 generated tokens per call · 180 seconds per episode. The 48 runs here test one model at a time against in-memory Hemlock app states. Each episode begins with a fresh model context. These checks replay recorded actions and outcomes. The study has no independent confirmation set.</p>
    <code>{agent.panel}</code></details>
  </>}
 </section>;
}
function Turns({row}){
 return <div className="turns">
   {row.turns.map((t,i)=><div key={i}>
     <small>{i?"Follow-up":"Reply"} · {t.finish} · {t.outputTokens} tokens · {duration(t.elapsedMs)}</small>
     {t.text?<pre dir="auto">{t.text}</pre>:<p className="empty-text">Empty content</p>}
     {row.events[i]&&<div className="evidence"><small>{row.events[i].command} · {row.events[i].result.code}</small>
       <code>{JSON.stringify(row.events[i].result.value)}</code></div>}
   </div>)}
 </div>;
}
function Results({report,cases,catalog}){
 const [selected,pick]=useState(null),[filter,setFilter]=useState("all");
 const {results}=report;
 const rows=cases.map((c,i)=>({...c,answers:results.map(r=>r.results[i])})).filter(c=>
   filter==="all"||filter==="tools"&&c.action||filter==="split"&&new Set(c.answers.map(r=>r.passed)).size>1||filter==="limits"&&c.answers.some(r=>!r.stopped));
 return <>
  <div className="score-grid">{results.map(r=>{
   const m=catalog.find(a=>a.id===r.agent);
   return <article key={r.agent}>
    <div className="score-name"><ModelIcon id={r.agent}/><div><strong>{m.name}</strong><small>{m.flavor}</small></div></div>
    <div className="score-main"><strong>{r.passed}<small> / {cases.length}</small></strong><span>passed</span></div>
    <div className="ticks" aria-hidden="true">{r.results.map(x=><i key={x.id} className={x.passed?"ok":!x.stopped?"cutoff":""}/>)}</div>
    <div className="readouts"><span>{r.stopped} stopped</span><span>{duration(r.medianMs)} median</span></div>
   </article>;
  })}</div>
  <div className="section-line"><h3>Task breakdown</h3>
   <select aria-label="Filter tasks" value={filter} onChange={e=>setFilter(e.target.value)}>
     <option value="all">All tasks</option><option value="split">Different outcomes</option><option value="limits">Stopped by limit</option><option value="tools">App actions</option>
   </select>
  </div>
  <div className="case-list">
    <div className="case-line case-head"><span>Task</span>{results.map(r=><span key={r.agent}>{models[r.agent]}</span>)}<i/></div>
    {rows.map(c=><React.Fragment key={c.id}>
     <button className="case-line" aria-expanded={selected===c.id} onClick={()=>pick(selected===c.id?null:c.id)}>
      <span>{c.title}</span>
      {c.answers.map((a,i)=><span key={i} className={a.passed?"pass":a.stopped?"fail":"limit"}><i/>{a.passed?"Pass":a.reason}</span>)}
      <Icon name="chevron" size={14}/>
     </button>
     {selected===c.id&&<section className="detail">
       <p className="mono">{c.group} · original task</p><pre>{c.prompt}</pre>
       <p className="expected">Expected {c.action&&<><code>{JSON.stringify(c.action)}</code> then </>}<code>{JSON.stringify(c.expected)}</code></p>
       <div className="response-grid">{c.answers.map((a,i)=><article key={i}><strong>{models[results[i].agent]}</strong><Turns row={a}/></article>)}</div>
     </section>}
    </React.Fragment>)}
    {!rows.length&&<p>No cases match this filter.</p>}
  </div>
  <p className="quiet">Select a task for literal replies and tool calls. A pass requires a correct answer, a runtime stop and any requested action. A runtime stop does not establish a native EOS token.</p>
 </>;
}

import {Experiments} from "./Experiments.jsx";
import {Availability} from "./Availability.jsx";
export function TestLab({s,req,open}){
 const [tab,setTab]=useState("results"),[data,setData]=useState(null);
 const pending=s.mode==="panel";
 const requested=s.selection||s.latest;
 useEffect(()=>{if(s.selection)setTab("results");},[s.selection]);
 useEffect(()=>{
   let mounted=true;
   setData(null);
   req("report",{id:requested}).then(res=>{if(mounted)setData(res||{report:null});});
   return()=>{mounted=false;};
 },[requested,req]);
 const report=data?.report;
 return <div className="page lab">
   <div className="page-head">
     <div><div className="eyebrow"><span className="lamp"/> {tab==="runtime"?"Open development · recorded sessions":"Local development · "+(data?.cases?.length||8)+" tasks"}</div>
       <h1>Agent comparison</h1></div>
     <div className="actions">
       <button className="icon-btn" title="Refresh receipts" aria-label="Refresh receipts" onClick={async()=>{setData(await req("report",{id:requested})||{report:null});await req("refresh");}}><Icon name="refresh" size={16}/></button>
       <button className="primary" disabled={!pending&&(s.mode!=="idle"||!s.catalog.every(c=>c.staged))} onClick={()=>req(pending?"stop-panel":"panel")}>
        <Icon name={pending?"pause":"play"} size={15}/>{pending?"Cancel test":tab==="runtime"?"Run 8-task panel":"Run comparison"}</button>
     </div>
   </div>
   {pending&&<div role="status" className="ribbon"><span className="lamp"/> {models[s.progress?.agent]||"Controller"} · {s.progress?.phase||"Preparing"} {s.progress?.case||""}</div>}
   <div className="subhead"><div className="tabs">{[["results","Results"],["study","Interface study"],["runtime","Experiments"],["sources","Evidence"]].map(([k,title])=>
     <button key={k} aria-pressed={tab===k} onClick={()=>setTab(k)}>{title}</button>)}</div>
    {report&&tab!=="runtime"&&<span className="stamp">{shortDate(report.started)} · {clock(report.started)}</span>}
   </div>
   {tab!=="runtime"&&report&&report.provenance?.kind!=="observed-development"&&<p className="message">Local self-report. Scores replayed from this folder. No independently saved receipt fingerprint.</p>}
   {tab==="runtime"?<Experiments {...{req,open}}/>:!data?<p role="status">Reading local results…</p>:!report&&tab!=="sources"?
     <div className="empty"><h2>No verified comparison yet</h2><p>Review the three models in Evidence, then run the fixed eight tasks. A local GPU session requires confirmation.</p>
       <button onClick={()=>setTab("sources")}>Check models</button></div>:
      tab==="results"?<Results report={report} cases={data.cases} catalog={s.catalog}/>:tab==="study"?<Research report={report}/>:
      <section>
       <Availability s={s} req={req}/>
       <div className="section-line"><h3>Local engines</h3><button onClick={()=>req("suggest",{source:"lab"})}>Ask about latest results</button></div>
       {s.catalog.map(a=><div key={a.id} className="row"><ModelIcon id={a.id}/><div><strong>{a.name} · {a.alias}</strong>
         <small>{a.flavor} · {a.backend}</small><small>{a.staged?"Files present. Hashes checked before launch.":"Missing "+a.missing.join(", ")}</small>
         <code>{a.revision}</code></div><button onClick={()=>open("crew")}>Agents</button></div>)}
       <h3>Run history</h3>
       {s.reports.map(r=><button key={r.id} className="row full" disabled={r.state!=="recorded"} onClick={()=>{req("select-report",{id:r.id});setTab("results");}}>
         {shortDate(r.started)} · {clock(r.started)} <code>{r.id.slice(0,12)}</code> {r.state}</button>)}
       {report&&<><h3>Selected run</h3><p>{report.id} · {duration(report.elapsedSec*1000)} including verification, model loads and any interface study.</p>
        <div className="table-scroll"><table><thead><tr><th>Model</th><th>Verify</th><th>Load</th><th>Task time</th><th>Tokens</th></tr></thead>
        <tbody>{report.results.map(r=><tr key={r.agent}><th>{models[r.agent]}</th><td>{duration(r.verifyMs)}</td><td>{duration(r.loadMs)}</td><td>{duration(r.totalMs)}</td>
          <td>{r.results.flatMap(c=>c.turns).reduce((n,t)=>n+t.outputTokens,0)}</td></tr>)}</tbody></table></div>
        <p className="quiet">Median time includes all calls within a task. Runtime, quantization and tokenization differ. The interface study is a separate development protocol. Run comparison repeats only the eight tasks.</p>
        <details><summary>Receipt and task fingerprints</summary>{report.provenance?.pin&&<><p>Observed locally · {report.provenance.files} receipt files · {report.provenance.standardCalls} short-panel calls · {report.provenance.supplemental} study calls. File roster SHA-256</p><code>{report.provenance.pin}</code></>}<p>Eight-task run SHA-256</p><code>{report.digest}</code><p>Panel SHA-256</p><code>{data.panel}</code><p>System instruction</p><pre>{data.system}</pre>
          <p>Decoder</p><code>{JSON.stringify(data.policy)}</code></details></>}
      </section>}
 </div>;
}
