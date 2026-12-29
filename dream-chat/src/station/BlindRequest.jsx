import React,{useState,useRef} from "react";
const schema="hemlock.clinic.request.v1";
const size=s=>Array.from(s.trim()).length;
const replace=(a,i,v)=>a.map((x,j)=>j===i?v:x);
function Field({title,value,change,rows=2}){
 const n=size(value);
 return <label className="br-prompt">
   <span>{title}<small data-issue={n>0&&(n<15||n>1100)}>{n} / 1,100</small></span>
   <textarea aria-label={title} autoComplete="off" spellCheck={false} rows={rows} value={value}
    onChange={e=>change(e.target.value)} required/>
 </label>;
}
export function BlindRequest({req,operator,running,edited}){
 const [draft,setDraft]=useState({schema,prompt:"",controls:["","",""],holdouts:[""]});
 const [receipt,check]=useState(null),[copied,mark]=useState(false),[saved,save]=useState(false),[pending,wait]=useState(false);
 const serial=useRef(0),all=[draft.prompt,...draft.controls,...draft.holdouts];
 const count=all.filter(s=>size(s)>=15&&size(s)<=1100).length;
 const keys=all.map(s=>s.trim().normalize("NFKC").toLowerCase().replace(/\s+/g," ")).filter(Boolean);
 const duplicate=keys.length!==new Set(keys).size;
 function edit(changes){
   serial.current++;check(null);mark(false);save(false);if(!running)edited?.();
   setDraft(v=>({...v,...changes}));
 }
 async function prepare(e){
   e.preventDefault();if(pending||duplicate||count!==all.length)return;
   const id=serial.current;wait(true);
   try{const r=await req("clinic-request",draft);if(id===serial.current)check(r);}finally{wait(false);}
 }
 async function send(where){
   if(!receipt||pending)return;
   wait(true);const seq=serial.current;
   try{
     if(where==="clipboard"){
       const r=await req("clinic-copy",{request:receipt.request,sha256:receipt.sha256});
       if(seq===serial.current)mark(r?.copied&&r.sha256===receipt.sha256);
     }else{
       // Never include a prompt or raw JSON in an agent-readable notebook.
       const r=await req("tool",{command:"notebook.add",input:{title:"Blind writing review · draft receipt",
         body:"No trial started. Prompts are excluded.\nCalibration prompts 3\nPreservation prompts "+draft.holdouts.length+
           "\nRequest bytes "+receipt.bytes+"\nSHA-256 "+receipt.sha256}});
       if(seq===serial.current)save(!!r?.id);
     }
   }finally{wait(false);}
 }
 return <form className="br-form" onSubmit={prepare}>
  <section className="br-main">
  <h2>Check for runaway repetition</h2>
  <p>Use distinct English writing prompts of 15–1,100 characters. Describe the writing you want. Leave edit settings and file names out.</p>
  <Field title="Writing prompt" rows={3} value={draft.prompt} change={prompt=>edit({prompt})}/>
   {operator&&<p className="op-warning"><b>Diagnose only</b> is selected in the Windows operator. To allow an experiment after a referral, choose repair there. Qwen may over-edit names and refrains. A replay compares {3+draft.holdouts.length} of up to 6 controls. Nothing is installed.</p>}
  <div className="br-block">
   <fieldset><legend>Calibration</legend>
    <p>Give the runner three other writing tasks for calibration.</p>
    {draft.controls.map((s,i)=><Field key={i} title={"Calibration prompt "+(i+1)} value={s} change={v=>edit({controls:replace(draft.controls,i,v)})}/>)}
   </fieldset>
   <fieldset className="br-private"><legend>Private preservation checks</legend>
    <p>Keep these prompts outside Qwen’s context. The separate runner uses them to check for regressions.</p>
    {draft.holdouts.map((s,i)=><div key={i}>
      <Field title={"Preservation prompt "+(i+1)} value={s} change={v=>edit({holdouts:replace(draft.holdouts,i,v)})}/>
      {draft.holdouts.length>1&&<button type="button" className="as-link br-remove" onClick={()=>edit({holdouts:draft.holdouts.filter((_,j)=>j!==i)})}>Remove prompt {i+1}</button>}
    </div>)}
    {draft.holdouts.length<3&&<button type="button" className="br-add" onClick={()=>edit({holdouts:[...draft.holdouts,""]})}>Add preservation prompt</button>}
   </fieldset>
  </div>
  </section>
  <aside className="br-side">
   <strong>Request checklist</strong>
   {operator?<p>Have a request or a result line? <button type="button" className="as-link op-blank" disabled={running||pending} onClick={()=>operator()}>Open Windows operator</button></p>:<p>The Windows operator is unavailable. You can validate the request here and copy the JSON for local review.</p>}
   <p>One main task, three calibration prompts and up to three private checks.</p>
   <progress aria-label="Prompts within length" value={count} max={all.length}/>
   <div className="br-footer">
    <button type="submit" className="primary br-prepare" disabled={pending||duplicate||count!==all.length}>Check request</button>
    <span role="status">{duplicate?"Two prompts are the same. Use distinct tasks.":count+" of "+all.length+" within length"}</span>
  </div>
  {receipt&&<section className="br-checked" aria-live="polite">
     <strong>Checked locally · {receipt.bytes} bytes</strong>
     {operator&&<><p>Choose a scope and review these prompts in the Windows operator. A diagnosis cannot authorize an edit.</p>
     <button type="button" className="primary op-draft" disabled={running||pending} onClick={()=>operator(receipt)}>
       {running?"Operator open":"Review in Windows operator"}</button></>}
     <p>Copy JSON to your local runner when ready. Clipboard history may retain private prompts.</p>
     <div className="br-footer">
       <button type="button" disabled={pending} className="br-copy" onClick={()=>send("clipboard")}>{copied?"Copied JSON":"Copy request JSON"}</button>
       <button type="button" disabled={pending||saved} className="br-receipt" onClick={()=>send("notebook")}>{saved?"Receipt saved":"Save receipt only to Notebook"}</button>
     </div>
     <p><code>SHA-256 {receipt.sha256}</code></p>
     <details><summary>Preview private JSON</summary><pre>{receipt.json}</pre></details>
  </section>}
  <p className="rc-hint">No model starts here. Sending a checked draft includes private prompts. A Notebook receipt saves only counts and a fingerprint.</p>
  </aside>
 </form>;
}
