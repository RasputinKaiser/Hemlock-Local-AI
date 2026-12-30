import React,{useEffect,useState} from "react";
import {TrainingDesk} from "../TrainingDesk.jsx";
import {useMemo} from "react";

const fixed=x=>x==null?"—":x.toFixed(3);
export function Cedar({req}){
 const [tab,select]=useState("desk"),[depth,loop]=useState(2),[report,load]=useState(null),[index,pick]=useState(0);
 const api=useMemo(()=>({snapshot:()=>req("training")}),[req]);
 useEffect(()=>{
   if(tab!=="archive")return;
   let active=true;req("archive").then(r=>{if(active)load(r||{available:false});});
   return()=>{active=false;};
 },[tab,req]);
 const arms=report?.available?report.entries.map(e=>e.arms[depth-1]):null;
 return <div className="page">
   <div className="page-head"><div><div className="eyebrow">Read only</div><h1>Cedar</h1></div><span className="stamp">Training and evaluation</span></div>
   <div className="tabs"><button aria-pressed={tab==="desk"} onClick={()=>select("desk")}>Training Desk</button>
   <button aria-pressed={tab==="archive"} onClick={()=>select("archive")}>Checkpoint history</button></div>
   {tab==="desk"?<section className="training training-inset"><TrainingDesk api={api}/></section>:!report?<p>Checking receipts…</p>:
   !report.available?<div className="message">Comparison unavailable. A local checkpoint receipt is missing, incompatible or changed.</div>:<>
     <div className="section-line"><h2>Cedar-3 · CPU archive</h2>
       <select value={depth} aria-label="Loop cap" onChange={e=>loop(Number(e.target.value))}><option value={1}>One loop</option><option value={2}>Two loops</option></select></div>
     <p>Two checkpoints on six open prompts. Each generation reached the {report.cap}-token limit. No answer ended with EOS.</p>
     <div className="archive-stats">{arms.map(a=><div key={a.step} className="sheet">
       <strong>Step {a.step.toLocaleString()}</strong><small>{a.seen.toLocaleString()} tokens seen</small>
       <h2>{a.hits} / {a.eligible} exact and stopped</h2><small>{a.passes} executed loop passes across six generations</small>
     </div>)}</div>
     <h3>Reference loss · nats per token</h3>
     <div className="table-scroll" tabIndex={0} role="region" aria-label="Reference loss by prompt"><table><thead><tr><th>Prompt</th><th>Step 1,500</th><th>Step 3,200</th><th>Change</th></tr></thead>
       <tbody>{arms[0].rows.map((row,i)=>{
         const newer=arms[1].rows[i].nats,delta=newer==null?null:newer-row.nats;
         return <tr key={row.id} className={i===index?"picked":""}>
            <td><button className="as-link" onClick={()=>pick(i)} aria-pressed={index===i}>{row.id}</button></td>
            <td>{fixed(row.nats)}</td><td>{fixed(newer)}</td><td>{delta>0?"+":""}{fixed(delta)}</td>
         </tr>;
       })}</tbody>
     </table></div>
     <p className="quiet">Lower is better on the supplied continuation. EOS is excluded. The play sample has no scored loss. These single examples cannot establish general skill.</p>
     <section className="sheet"><strong>{arms[0].rows[index].id} · exact saved output</strong>
       <pre>{arms[0].rows[index].prompt}</pre>
       {arms.map(a=><div key={a.step}><small>Step {a.step} · {a.rows[index].stop}</small><pre>{JSON.stringify(a.rows[index].text)}</pre>
         <code>{a.rows[index].ids.join(" ")}</code></div>)}
     </section>
     <details><summary>Archive provenance</summary><p>{report.model} · {report.params.toLocaleString()} parameters · seed {report.seed}</p>
      <p>Matching tokenizer, code, panel, loop policy and software. Replayed receipt checks only. No weights were opened.</p>
      {report.entries.map(e=><p key={e.step}>Step {e.step} manifest<br/><code>{e.manifest}</code></p>)}
      <p>Limits include {report.unsupported.join(", ")}.</p>
     </details>
   </>}
 </div>;
}
