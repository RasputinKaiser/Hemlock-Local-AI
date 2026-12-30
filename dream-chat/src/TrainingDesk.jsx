import React,{useEffect,useRef,useState} from "react";
import "./trainingDesk.css";

const integer=new Intl.NumberFormat();
const compact=new Intl.NumberFormat(undefined,{notation:"compact",maximumFractionDigits:2});
const pct=x=>x==null?"—":(x*100).toFixed(1)+"%";
const bits=x=>x==null?"—":x.toFixed(2);
const show=(x,format=integer)=>x==null?"—":format.format(x);
const time=x=>x==null?"—":new Intl.DateTimeFormat(undefined,{hour:"numeric",minute:"2-digit",second:"2-digit"}).format(new Date(x));
const statusText={recent:"Progress recorded",starting:"Waiting for first update",stale:"No recent update",complete:"Completed",stopped:"Stopped",failed:"Interrupted"};
function TrainingSpark({points}) {
 if(points.length<2)return <p className="training-secondary">The training loss line appears after two samples.</p>;
 const y=points.map(p=>p.value);
 const ymin=Math.min(...y), ymax=Math.max(...y), range=Math.max(.02,ymax-ymin);
 const lo=points[0].step, span=Math.max(1,points.at(-1).step-lo);
 const coords=points.map(p=>[6+(p.step-lo)/span*288,7+(ymax-p.value)/range*52]);
 return <figure className="training-spark">
  <svg viewBox="0 0 300 66" preserveAspectRatio="none" role="img" aria-label={"Training loss from "+bits(y[0])+" to "+bits(y.at(-1))+" across the recorded sample"}>
   <path d="M 6 59 H 294" stroke="#3e5348" fill="none"/><polyline points={coords.map(p=>p.join(",")).join(" ")} vectorEffect="non-scaling-stroke" fill="none" stroke="#bce8c7" strokeWidth="2"/>
   <circle cx={coords.at(-1)[0]} cy={coords.at(-1)[1]} r="3" fill="#ddf3d8"/>
  </svg>
  <figcaption><span>Step {show(lo)}</span><span>Step {show(points.at(-1).step)}</span></figcaption>
 </figure>;
}
export function TrainingDesk({api}) {
 const [snapshot,setSnapshot]=useState(null),[offline,setOffline]=useState(false),[active,setActive]=useState(null),[paused,setPaused]=useState(false),[refresh,setRefresh]=useState(0);
 const seq=useRef(0), lastManualRefresh=useRef(0);
 useEffect(()=>{
  if(!api)return;
  if(paused&&lastManualRefresh.current===refresh)return;
  lastManualRefresh.current=refresh;
  let retired=false,inFlight=false,timer;
  async function load(){
   if(retired||inFlight)return;
   if(document.hidden&&!paused&&seq.current>0){timer=setTimeout(load,5000);return;}
   inFlight=true;const visit=++seq.current;
   try{
    const snap=await api.snapshot();
    if(!snap||!Array.isArray(snap.runs))throw Error("Training logs unavailable");
    if(!retired&&visit===seq.current){setSnapshot(snap);setOffline(false);}
   }catch{if(!retired&&visit===seq.current)setOffline(true);}
   finally{inFlight=false;if(!retired&&!paused)timer=setTimeout(load,5000);}
  }
  void load();
  return()=>{retired=true;clearTimeout(timer);};
 },[api,paused,refresh]);
 const chosen=snapshot?.runs.find(x=>x.id===active)||snapshot?.runs[0];
 if(!api)return <p className="training-empty">Training logs are available only on the Windows desk.</p>;
 if(!snapshot)return <p className="training-empty" role="status">{offline?"Couldn’t read the training logs.":"Checking local training logs…"}</p>;
 if(!chosen)return <p className="training-empty">{snapshot.degraded?"The local logs couldn’t be opened.":"No recognized Cedar training logs were found yet."}</p>;
 const {current,latest,base}=chosen;
 const progress=chosen.targetSteps&&current?Math.min(100,100*current.step/chosen.targetSteps):null;
 const rate=current?.seconds>0?current.positions/current.seconds:null;
 const baseIndex=Object.fromEntries((base?.metrics||[]).map(m=>[m.id,m]));
 const python=latest?.metrics.find(m=>m.id==="python");
 const PythonGain=python?.hit!=null&&baseIndex.python?.hit!=null?100*(python.hit-baseIndex.python.hit):null;
 return <div className="training-desk">
  <div className="training-runlist" role="group" aria-label="Training runs">
  {snapshot.runs.map(x=><button type="button" key={x.id} aria-pressed={x.id===chosen.id} onClick={()=>setActive(x.id)}><strong>{x.title}</strong><small>{x.subtitle}</small></button>)}
  </div>
  <section className="training-hero" aria-label="Current training progress">
   <div className="training-kicker"><span className={"training-state is-"+chosen.observed}>{statusText[chosen.observed]||"Status unknown"}</span><span>Local · read-only</span></div>
   <h2>{chosen.title}</h2>
   <p className="training-secondary">{show(chosen.parameters,compact)} parameters · {show(chosen.context)}-token training sequences</p>
   <div className="training-progress"><strong>{show(current?.positions,compact)}<span> token positions</span></strong>{progress!==null&&<span>{progress.toFixed(1)}%</span>}</div>
   {progress!==null&&<progress aria-label="Training progress" max={chosen.targetSteps} value={current.step}/>}
   <div className="training-detail"><span>Step {show(current?.step)} / {show(chosen.targetSteps)}</span><span>Target {show(chosen.targetPositions,compact)}</span></div>
   {python?.hit!=null&&<p className="training-hero-evidence"><span>Held-out Python next-token</span> <strong>{pct(python.hit)}</strong>{PythonGain!==null&&latest.step!==0&&<span className={PythonGain>=0?"training-gain":"training-loss-text"}>{PythonGain>=0?"+":""}{PythonGain.toFixed(1)} pp since start</span>}</p>}
  </section>
  <dl className="training-facts">
   <div><dt>Last reported save</dt><dd>{chosen.saved?"Step "+show(chosen.saved.step):"Not yet reported"}</dd><small>{chosen.saved?.positions!=null?show(chosen.saved.positions,compact)+" token positions":"From the training journal"}</small></div>
   <div><dt>Training rate</dt><dd>{rate===null?"—":show(Math.round(rate))}</dd><small>Token positions/sec · run average</small></div>
   <div><dt>Peak GPU allocation</dt><dd>{current?.allocatedGiB==null?"—":current.allocatedGiB.toFixed(1)+" GiB"}</dd><small>Reported by the trainer</small></div>
  </dl>
  <div className="training-panels">
   <section className="training-panel">
    <h3>Held-out prediction</h3>
    <p className="training-secondary">Lower bits/token is better. Higher top-1 is better.</p>
    {latest?.metrics?.length?<div className="training-table-wrap" tabIndex={0} role="region" aria-label="Held-out scores by corpus"><table>
     <caption className="training-sr">Held-out scores at step {show(latest.step)}</caption>
     <thead><tr><th scope="col">Corpus</th><th scope="col">Bits/token ↓</th><th scope="col">Top-1 ↑</th></tr></thead>
     <tbody>{latest.metrics.map(m=><tr key={m.id}><th scope="row">{m.label}</th><td>{bits(m.bits)}{baseIndex[m.id]&&latest.step!==0&&<small>from {bits(baseIndex[m.id].bits)}</small>}</td><td>{pct(m.hit)}</td></tr>)}</tbody>
    </table></div>:<p className="training-secondary">No held-out scores recorded yet.</p>}
    <p className="training-secondary">Next-token scores, not completed tasks or a Cedar level.</p>
   </section>
   <section className="training-panel">
    <h3>Training loss</h3>
    <strong className="training-loss">{bits(current?.loss)}</strong>
    <TrainingSpark points={chosen.loss}/>
    <p className="training-secondary">Recorded samples; lower generally means a better fit.</p>
   </section>
  </div>
  <div className="training-footer">
    <span>{offline?"Refresh failed. Showing last read.":snapshot.degraded||chosen.partial?"Some log records were incomplete.":paused?"Refresh paused.":"Refreshes every 5 seconds while open."} Log updated {time(chosen.updatedAt)}.</span>
    <div><button type="button" onClick={()=>setPaused(p=>!p)}>{paused?"Follow updates":"Pause updates"}</button><button type="button" onClick={()=>setRefresh(r=>r+1)}>Refresh now</button></div>
  </div>
 </div>;
}
