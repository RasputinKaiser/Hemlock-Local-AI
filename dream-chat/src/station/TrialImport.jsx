import React,{useState} from "react";

export function TrialPaste({busy,occupied,send}){
 const [raw,edit]=useState("");
 const tooBig=raw.length>131072||new TextEncoder().encode(raw).byteLength>131072;
 return <details className="wi-transfer">
   <summary>Import trial JSON · one draft</summary>
   <small>Paste the local share command’s full JSON. This opens an unverified copy in memory. No file lookup, reviewer or model starts here. Clipboard history may retain private text.</small>
   <textarea value={raw} rows={5} aria-label="Trial JSON" spellCheck={false} autoComplete="off"
     placeholder="hemlock.writing.trial.embed.v1" disabled={busy} onChange={e=>edit(e.target.value)}/>
   {tooBig&&<p className="wi-error" role="alert">Paste one complete packet up to 128 KiB.</p>}
   {occupied&&<p role="status">Clear the draft and request below before importing, or keep working on them.</p>}
   <div className="wi-line">
     <button type="button" disabled={busy||!raw} className="as-link" onClick={()=>edit("")}>Clear JSON</button>
     <button type="button" className="primary wi-import-trial" disabled={busy||occupied||tooBig||!raw.trim()}
       onClick={()=>send({op:"paste-trial",packet:raw})}>Inspect unverified copy</button>
   </div>
 </details>;
}

export function TrialOrigin({v}){
 const t=v.trial;
 const [lo,hi]=t.words||[],n=v.evidence.words;
 const range=t.words?(lo+"–"+hi+" requested · "+(n<lo?"below range":n>hi?"above range":"within range")):"No word range supplied";
 return <section className="wi-transfer" aria-label="Unverified local import">
   <div className="wi-line"><strong>{t.role} · Unverified local import</strong>
     <b>{n} English words · {range}</b></div>
   <small>Counted here from this draft. The packet reports {t.stop==="eos"?"an end marker":"a length limit"}. Neither proves the story is complete.</small>
   {v.milestone?.id!==t.initialCheck&&<small>The original checklist is no longer active. These figures still describe the imported draft.</small>}
   <details><summary>Editor’s prediction for the proposal · supplied warning</summary>
     <small>This prediction always concerns the proposal. This single draft cannot establish an intervention’s effect.</small>
     <pre dir="auto">{t.prediction||"No prediction supplied."}</pre>
     <b>Warning from the packet</b>
     <pre dir="auto">{t.warning||"No warning supplied."}</pre>
     <small>Claimed references only. Hemlock has not checked the trial or report. These labels, notes and references stay out of reviewer input.</small>
     <code>Ticket · {t.ticket}</code><code>Report · {t.report}</code>
   </details>
 </section>;
}
