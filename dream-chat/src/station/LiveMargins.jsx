import React,{useEffect,useState} from 'react';
import {englishWords} from './word_counts.js';
import './liveMargins.css';
const number=x=>x==null?'Omitted':(x>0?'+':'')+x.toFixed(3).replace('-','−');
const prog=t=>t.id===151645?'EOS':t.piece?.trim()||'#'+t.id;
const rank=(table,t)=>{const i=table.findIndex(x=>x[0]===t);return i<0?'—':String(i+1)};
const name=t=>t===151645?'EOS':String(t);
const press=(i,pos,set)=> <button key={i} aria-pressed={pos===i} onClick={()=>set(i)}>#{i}</button>;
export function LiveMargins({req,arm,choose}){
 const [pos,set]=useState(48),[data,save]=useState(null),[fail,error]=useState(false);
 const supported=['original','opened'].includes(arm);
 useEffect(()=>{
   let active=true;error(false);
   const handle=supported?setTimeout(async()=>{
    try{
     const meta=data?.meta||await req("tool",{command:"model.marginSummary",input:{}});
     if(!active)return;
     const x=await req("tool",{command:"model.margins",input:{arm,position:pos}});
     if(!meta||!x||x.position!==pos||x.arm!==arm)throw Error();
     if(!active)return;
     const wide=pos<=48?await req('tool',{command:'model.marginWide',input:{position:pos}}):null;
     if(active)save({meta,x,wide});
    }catch{if(active)error(true)}
   },65):null;
   return ()=>{active=false;clearTimeout(handle)};
 },[pos,arm]);
 if(!supported)return <div className="ev-box"><b>No logged ranks for this replay</b><p>Only Original and I finally opened have native probability tables. An observed token alone cannot establish its lead.</p>
 <button onClick={()=>choose("opened")}>Inspect the logged edit</button></div>;
 if(fail)return <div role="alert">No verified evidence for this position.</div>;
 if(!data)return <p role="status">Checking the logged observations…</p>;
 const {x,meta,wide}=data,s=meta.arms[arm],live=prog(x.emitted),other=prog(x.runnerUp);
 const pending=x.position!==pos,terminal=x.position===74&&arm==='opened',onset=x.position===48;
 const message=terminal?'EOS ended the draft. The batch diagnostic favored “ It”.':onset?
  (arm==='opened'?'The intended ID won with less room than projected.':'The original top 12 alone cannot resolve the shift.'):
   x.agrees?'Both tables chose the same token.':'The live and diagnostic winners differ.';
 const detail=terminal?'Both use the same edited prefix here. The original story has already diverged.':onset?
  'Both drafts had identical earlier tokens. The requested margin was +0.800. A missing rank cannot be replaced by zero.':
  x.sharedPrefix?'Both drafts still share a prefix. Scores below describe this arm.':'Read this as free continuation. The other arm has a different history.';
 const hasRank=t=>x.batch.find(v=>v[0]===t);
 return <div className="lm-evidence">
  <div className="lm-select">
   <label>Position <strong>{pos}</strong><span>of {s.tableCount-1}</span>
    <input aria-label="Generated position" type="range" min="0" max={s.tableCount-1} value={pos} onChange={e=>set(Number(e.target.value))}/></label>
   <div><button disabled={!pos} aria-label="Previous token" onClick={()=>set(pos-1)}>←</button>
    <button onClick={()=>set(48)}>48 · Change</button><button onClick={()=>set(74)}>{arm==='opened'?'74 · EOS':'74 · Later'}</button>
    <button disabled={pos===s.tableCount-1} aria-label="Next token" onClick={()=>set(pos+1)}>→</button></div>
  </div>
  <section key={x.position} aria-busy={pending} className="lm-body">
  <div className="lm-strip" data-mismatch={!x.agrees} aria-live="polite">
   <div className="lm-intro"><span className="ev-kicker">{x.phase} · {x.agrees?'same winner':'rank reversal'}</span>
    <b>{message}</b><p>{detail}</p></div>
   <div className="lm-gap"><span>Live lead</span><b>{number(x.liveGap)}</b><small>log probability</small></div>
   <div className="lm-gap"><span>Batch estimate</span><b>{number(x.batchGapOnLivePair)}</b><small>same pair · logits</small></div>
  </div>
  {wide&&<div className="lm-wide"><div><span className="ev-kicker">Separate diagnostic · top 512 · clipped at 49</span>
   <b>ID 5499 · rank {wide.original?.rank??'omitted'} → {wide.opened?.rank??'omitted'} · shift {number(wide.measuredShift)}</b>
    <p>{wide.projectedShift!==null?'Projected shift '+number(wide.projectedShift)+'. ':''}Paired ranks available at {wide.pairedEarlier} of 48 earlier positions. Neither clipped output establishes an ending.</p></div>
    <details><summary>How this was measured</summary><p>Lead against ID {wide.reference} · {number(wide.original?.gap)} to {number(wide.opened?.gap)}. The narrow tables are unchanged. {wide.noneditedPairs.toLocaleString('en')} comparisons of other tokens had maximum relative drift {wide.maxOtherDrift.toExponential(2)}.</p>
    <code>{wide.source}</code></details></div>}
  <div className="lm-grid">
   <article className="ev-box"><div className="ev-kicker">Actual order · position {x.position}</div>
    <h3>{live} over {other}</h3>
    <table><thead><tr><th>ID</th><th>Live rank</th><th>Batch rank</th></tr></thead>
    <tbody>{[x.emitted,x.runnerUp,...(![x.emitted.id,x.runnerUp.id].includes(x.batchWinner.id)?[x.batchWinner]:[])].map(t=>
      <tr key={t.id}><td>{t.id}</td><td>{rank(x.live,t.id)}</td><td>{rank(x.batch,t.id)}</td></tr>)}</tbody></table>
   </article>
   <article className="ev-box"><div className="ev-kicker">Free generation · same passage</div>
    <h3>{s.aligned} of {s.tableCount} winners agree</h3>
    <p>Inspect a difference</p><div className="lm-jumps">{s.different.map(i=>press(i,pos,set))}</div>
    <p>Replay with logging off, on and off again reproduced every ID. The diagnostic used the observed prefix.</p>
   </article>
  </div>
  <details className="lm-ranks"><summary>Top 12 live and top 6 batch · omitted ranks marked —</summary>
   <table><thead><tr><th>Token</th><th>ID</th><th>Live log p</th><th>Batch logit</th></tr></thead>
    <tbody>{x.live.map(([id,n,word])=><tr key={id}><td><code>{id===151645?'EOS':JSON.stringify(word)}</code></td>
      <td>{id}</td><td>{number(n)}</td><td>{hasRank(id)?number(hasRank(id)[1]):'—'}</td></tr>)}
    {x.batch.filter(([id])=>!x.live.some(r=>r[0]===id)).map(([id,n])=><tr key={id}><td>—</td><td>{name(id)}</td><td>—</td><td>{number(n)}</td></tr>)}</tbody>
   </table><p>Subtract scores within one column. The live and batch raw scores have different normalizations. Ranks begin at 1. A dash means that ID is outside the recorded ranks.</p>
  </details>
  <details><summary>Scope and receipt fingerprints</summary>
   <p>Positions 0–47 share prior output. At 48 the first change follows the same prefix. Positions 49 onward diverge. This is one recorded case, separate from preservation checks or a new experiment.</p>
   <dl className="ev-pins">{[['Readout',meta.readout],['Protocol',meta.protocol],['Live run',s.artifact],['Batch',s.batchSource]].map(([k,v])=><div key={k}><dt>{k}</dt><dd><code>{v}</code></dd></div>)}</dl>
  </details>
  </section>
 </div>;
}
export function HumanHandoff({entry}){
 const [min,lower]=useState(""),[max,upper]=useState("");
 const {row:r,intake:i,checks:c}=entry;
 const has=!!r.edited;
 const set=!!(min||max),valid=/^[1-9]\d{0,4}$/.test(min)&&/^[1-9]\d{0,4}$/.test(max)&&+min<=+max;
 const measure=a=>{
   const n=englishWords(a.text);
   if(!valid)return n+' words';
   return n<+min?(+min-n)+' short':n>+max?(n-+max)+' over':'In range';
 };
 const line={result:i.result,sha:i.sha,status:i.status,transaction:i.transaction,reportSha:i.reportSha};
 return <section className="lm-private" aria-label="Local handoff">
  <div className="lm-status"><strong>{has?'Quarantined candidate':'Original retained'}</strong>
   <span>{has?(c.blocks.length?'Held · inspect only':'Independent review needed'):'No adapter'}</span></div>
  <p>{has?'The candidate is an isolated adapter. No installation occurred. Verify the same intake in the Windows operator and choose Review copy to save a private ZIP with the adapter, checks and rollback steps.':
    'No edited replay is linked. A vote or a proposal cannot establish that a patch exists.'}</p>
  <div className="lm-budget">
    <label>Minimum words<input value={min} inputMode="numeric" maxLength={5} placeholder="Optional" onChange={e=>lower(e.target.value)}/></label>
    <label>Maximum words<input value={max} inputMode="numeric" maxLength={5} placeholder="Optional" onChange={e=>upper(e.target.value)}/></label>
    <div role="status">{set&&!valid?'Set both limits in order.':<>Original · {measure(r.original)}{has&&<><br/>Replay · {measure(r.edited)}</>}</>}</div>
  </div>
  <small>Use explicit limits from the brief. These figures never change the runner’s decision.</small>
  <details><summary>Local case key and recovery steps</summary>
   <p>This reference contains no writing. Use the original result line when verifying. Sharing an agent session is a separate host decision.</p>
   <code>{JSON.stringify(line)}</code>
   {has&&<><p>Adapter SHA-256</p><code>{r.candidate.sha256}</code></>}
   <p>Keep the original unchanged. After a separately approved trial, close that isolated process and verify the base alone with zero adapters. Recheck the original IDs. If they differ, stop.</p>
  </details>
 </section>;
}
