import React,{useState} from "react";
import "./vector_practice.css";

const choices=Array.from({length:12},(_,i)=>"x"+String(i+1).padStart(2,"0"));
const str=x=>"["+x.join(", ")+"]";
const signed=n=>n>0?"+"+n:String(n);
const title=x=>x.id==="base"?"Original "+str(x.vector):str(x.vector)+" · "+x.id.slice(0,5);
const labels={onset:"Onset",after:"After success",control:"Control"};
const summary=a=>a.length?a.map(k=>"#"+k).join(", "):"None";

export function VectorPractice({s,req,back}){
 const [caseId,setCase]=useState("x01"),[episode,setEpisode]=useState(null),[compare,setCompare]=useState(null);
 const [values,setValues]=useState([0,0,0]),[busy,setBusy]=useState(false),[readOnly,setReadOnly]=useState(false);
 const [pending,setPending]=useState(null),[saved,setSaved]=useState(""),[reuse,setReuse]=useState(false);
 const call=(command,input)=>req("tool",{command:"model."+command,input});
 const latest=s.vectorLab;
 const act=async f=>{if(busy)return;setBusy(true);try{await f();}finally{setBusy(false);}};
 async function show(record,left,right,review){
   if(!record)return;
   const target=right??record.submission?.id??record.proposals.at(-1).id;
   const diff=await call("compareVectors",{episode:record.episode,left,right:target});
   if(!diff)return;
   setPending(null);setReadOnly(review);setEpisode(record);setCompare(diff);setValues(diff.right.vector);setReuse(false);
 }
 const inspect=(id,review=true)=>act(async()=>show(await call("inspectVector",{episode:id}),"base",null,review));
 const create=()=>act(async()=>show(await call("challenge",{case:caseId}),"base","base",false));
 const change=(left,right)=>act(()=>show(episode,left,right,readOnly));
 const propose=()=>act(async()=>{
   const p=await call("vector",{episode:episode.episode,parent:compare.right.id,vector:values});
   if(!p)return;
   await show(await call("inspectVector",{episode:p.episode}),p.parent,p.id,false);
   setReuse(p.reused);
 });
 const seal=()=>act(async()=>{
   const p=await call("submitVector",{episode:episode.episode,id:pending==="impossible"?null:compare.right.id});
   if(p)await show(await call("inspectVector",{episode:p.episode}),compare.left.id,compare.right.id,true);
 });
 const editable=episode&&!episode.sealed&&!readOnly;
 const fresh=latest?.episode===episode?.episode&&latest?.receiptSha256!==episode?.receiptSha256;
 const right=compare?.right;
 return <div className="page model-lab vector-lab" aria-busy={busy}>
   <div className="section-line">
     <button className="as-link leave-practice" disabled={busy} onClick={back}>← Model Lab</button>
     <span className="micro">Synthetic · no weight changes</span>
   </div>
   <div className="page-head"><h1>Vector practice</h1>
     <button className="vector-ask" disabled={busy} onClick={()=>req("suggest",{source:"vectors",case:caseId})}>Draft agent task ↗</button>
   </div>
   <p>Find one three-number update that works at onset, after success and on every control. Prefer the smallest sum of squares.</p>
   <div className="vp-tools">
    <label>Development case<select aria-label="Practice case" disabled={busy} value={caseId} onChange={e=>setCase(e.target.value)}>
      {choices.map(key=><option key={key}>{key}</option>)}</select></label>
    <button className="vector-start" disabled={busy} onClick={create}>New exercise</button>
    {latest&&latest.episode!==episode?.episode&&<button className="vp-latest" disabled={busy}
      onClick={()=>inspect(latest.episode,!!latest.agent)}>Review latest · {latest.agent||"You"} · {latest.case}</button>}
   </div>
   {episode&&compare?<section className="vp-open" data-episode={episode.episode}>
    <div className="vp-strip">
      <strong>Synthetic · {episode.case}</strong>
      <span className="vp-score" role="status">{right.passed} of {episode.checks.length} passed</span>
      <span>{episode.sealed?"Sealed":readOnly?"Read-only":episode.remaining+" of "+episode.budget+" proposals left"}</span>
    </div>
    {fresh&&<button disabled={busy} onClick={()=>inspect(episode.episode,readOnly)}>New evidence available · Refresh</button>}
    <div className="vp-formula"><b>Pass at +1 or higher</b><span>Signed margin = required sign × (old gap + activation · vector)</span></div>
    <div className="vp-pairs">
      {["left","right"].map(side=><label key={side}>{side==="left"?"Compare from":"Review proposal"}
        <select aria-label={side==="left"?"Reference proposal":"Reviewed proposal"} value={compare[side].id} disabled={busy}
           onChange={e=>side==="left"?change(e.target.value,right.id):change(compare.left.id,e.target.value)}>
          {episode.proposals.map(p=><option value={p.id} key={p.id}>{title(p)}</option>)}</select></label>)}
    </div>
    <div className="vp-table" tabIndex={0} role="region" aria-label="Constraint results">
    <table><caption>All five checks. A margin below +1 shows how much is missing.</caption>
      <thead><tr>{["Check","Activation","Old gap","Sign","Before","Margin","Result"].map(t=><th key={t} scope="col">{t}</th>)}</tr></thead>
      <tbody>{episode.checks.map((c,i)=>{
        const row=compare.rows[i];
        return <tr key={c.check} data-pass={!row.shortBy}>
          <th scope="row">#{c.check} {labels[c.role]}</th><td>{str(c.activation)}</td>
          <td data-label="Old gap">{signed(c.oldGap)}</td><td data-label="Sign">{signed(c.requiredSign)}</td><td data-label="Before">{signed(row.before)}</td>
          <td data-label="Margin"><b>{signed(row.after)}</b></td><td><span>{row.shortBy?"Short "+row.shortBy:"Pass"}</span></td>
        </tr>;
      })}</tbody>
    </table></div>
    <p className="vp-difference" aria-live="polite"><span>Fixed <b>{summary(compare.fixed)}</b></span><span>Regressed <b>{summary(compare.regressed)}</b></span>
      <span>Sum of squares <b>{right.squaredNorm}</b> ({signed(compare.squaredNormChange)})</span></p>
    {editable&&<><fieldset className="vp-edit" disabled={busy||!!pending||episode.remaining<1}>
      <legend>Revise {title(right)}</legend>
      <div className="vp-tools">{values.map((x,i)=><label key={i}>{"XYZ"[i]}
        <select aria-label={"Vector "+"XYZ"[i]} value={x} onChange={e=>setValues(values.map((v,k)=>k===i?Number(e.target.value):v))}>
           {[-2,-1,0,1,2].map(v=><option key={v} value={v}>{signed(v)}</option>)}</select></label>)}
        <button className="primary vector-test" onClick={propose}>Test vector</button></div>
      <small>Each proposal replaces all three numbers. The previous vector is only a comparison.</small>
    </fieldset>
    {reuse&&<p role="status">This revision already exists. No proposal spent.</p>}
    {!episode.remaining&&<p>Proposal budget used. Review an earlier candidate or submit a claim.</p>}
    {!pending?<div className="vp-tools">
       <button disabled={busy} className="vp-seal" onClick={()=>setPending("candidate")}>Submit {str(right.vector)}</button>
       <button disabled={busy} className="vp-null" onClick={()=>setPending("impossible")}>Claim impossible</button>
    </div>:<section className="vp-warn" role="group" aria-label="Confirm final claim">
       <p>Seal {pending==="impossible"?"an impossibility claim":str(right.vector)+" with "+right.failures.length+" failing checks"}? This exercise will close. No answer key is shown.</p>
       <div className="vp-tools"><button className="primary confirm-vector" disabled={busy} onClick={seal}>Seal exercise</button>
       <button disabled={busy} onClick={()=>setPending(null)}>Keep working</button></div>
    </section>}</>}
    {episode.sealed&&<p className="vp-final" role="status">Sealed · {episode.submission.vector?str(episode.submission.vector):"Claimed impossible"} · Ungraded. No model changed.</p>}
    <details><summary>Exercise receipt · {episode.episode.slice(0,8)}</summary>
     <p>Exercise ID</p><code>{episode.episode}</code>
     <p>Latest event SHA256</p><code>{episode.receiptSha256}</code>
     <p>Use the exercise ID to reopen this history in read-only mode.</p></details>
   </section>:<section className="ml-start"><b>Start a synthetic exercise</b>
     <p>Choose a development case to inspect five activation rows. Try up to four integer vectors and compare each change with an earlier proposal. Some systems may have no solution.</p>
     <p>Drafting a task opens Agents. A model runs only after separate approval.</p></section>}
   <details><summary>Review a saved exercise</summary><div className="vp-tools">
      <label>Exercise ID<input value={saved} onChange={e=>setSaved(e.target.value.trim())} maxLength={24}/></label>
      <button disabled={busy||!/^[a-f0-9]{24}$/.test(saved)} onClick={()=>inspect(saved)}>Review</button></div>
   </details>
 </div>;
}
