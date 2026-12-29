import React,{useRef,useState,useEffect} from 'react';
import {acceptPacket,compareAt,firstChanged,maxPacket,parseStamp,snippet,sharedCoverage} from './caseMargins.js';
import './caseMargins.css';

const fmt=n=>n===null?'Unknown':(n>0?'+':'')+n.toFixed(3).replace('-','−');
const id=n=>n===151645?'EOS':String(n);
function Controls({rows}){
 if(!rows.length)return null;
 return <div className="cm-controls">{['Calibration','Preservation'].map((label,i)=>{
   const xs=i?rows.slice(3):rows.slice(0,3);
   return <span key={label}><b>{label}</b> {xs.filter(c=>c.identical).length}/{xs.length} unchanged</span>
 })}<small>Prior checks · no new controls</small></div>;
}
function Coverage({data,token,set}){
 const stats=sharedCoverage(data,token);
 if(!stats?.n)return null;
 const {n,both,missingBoth,ranks}=stats;
 return <details className="cm-method cm-coverage">
   <summary>Earlier paired scores for ID {token} · {both} of {n} visible</summary>
   <p>{missingBoth===n?'This token was outside both top 12 lists throughout the earlier prefix.':
    missingBoth+' positions omit this token in both lists. At '+(n-both-missingBoth)+' it appears on just one side.'}
    {' '}Matching winners cannot rule out a score change.</p>
   <div className="cm-history"><table aria-label="Reported ranks at earlier shared positions">
    <thead><tr><th>Position</th><th>Original rank</th><th>Replay rank</th></tr></thead>
    <tbody>{ranks.map(({position,a,b})=><tr key={position}><td><button type="button" className="as-link" aria-label={'Inspect position '+position} onClick={()=>set(position)}>#{position}</button></td>
    <td>{a??'Omitted'}</td><td>{b??'Omitted'}</td></tr>)}</tbody>
   </table></div>
 </details>;
}
function Column({side,arm,pos,focus,pair}){
 const hit=side?.rows[pos];
 const title=arm==='original'?'Original':'Replay';
 if(!hit)return <div className="cm-column cm-no"><b>{title}</b><p>{!side?'No verified recording attached.':'This draft ended before this position.'}</p></div>;
 const text=snippet(side,pos),winner=hit.top[0],matched=pair[arm];
 const visible=s=>s.replace(/\n/g,'↵').replace(/\r/g,'␍').replace(/\t/g,'⇥');
 const selected=visible(text.active).replace(/^ +$/,s=>'·'.repeat(s.length));
 const rank=hit.top.find(x=>x.id===focus)?.rank;
 return <article className="cm-column" data-arm={arm}>
   <header><b>{title}</b><span>{side.rows.length} IDs · {side.stop==='eos'?'EOS':'limit reached'}</span></header>
   <p className="cm-context">{visible(text.before)}<mark>{selected}</mark>{visible(text.after)}</p>
   {text.split&&<small>The highlighted character spans multiple tokens.</small>}
   <div className="cm-digits"><span>Winner <b>{id(winner.id)}</b></span><span>Lead over #2 <b>{fmt(hit.lead)}</b></span></div>
   {focus!==undefined&&<p className="cm-rankline">Proposed ID {focus} <strong>{rank?'rank '+rank:'outside top 12'}</strong></p>}
   {matched&&<div className="cm-foot"><span>{id(pair.first)} − {id(pair.second)}</span><b>{fmt(matched.gap)}</b></div>}
   <details>
    <summary>Inspect all 12 ranks</summary>
    <table aria-label={title+' top 12'}>
     <thead><tr><th>Rank</th><th>Token ID</th><th>Log probability</th></tr></thead>
     <tbody>{hit.top.map(c=><tr key={c.rank} data-focus={c.id===focus}><td>{c.rank}</td><td>{id(c.id)}</td><td>{c.value.toFixed(5)}</td></tr>)}</tbody>
    </table>
   </details>
 </article>;
}
export function MarginView({data,entry,remove}){
 const d=data.first,target=data.target;
 const cap=Math.max(data.original.rows.length,data.replay?.rows.length||0)-1;
 const [pos,set]=useState(d!==null&&d<=cap?d:target!==null&&target<=cap?target:0);
 return <MarginBody data={data} entry={entry} pos={pos} set={set} remove={remove}/>;
}
export function MarginBody({data,entry,pos,set,remove}){
 const candidate=entry.row.candidate;
 const d=data.first,target=data.target;
 const cap=Math.max(data.original.rows.length,data.replay?.rows.length||0)-1;
 const pair=compareAt(data,pos,candidate);
 const early=d!==null&&target!==null&&d<target;
 const moved=d!==null&&data.replay?.rows[d]?.top[0].id===candidate?.token;
 const jump=(n,label)=>n!==null&&n<=cap?<button aria-pressed={pos===n} onClick={()=>set(n)} type="button">{label} · {n}</button>:null;
 return <div className="cm-loaded">
  <div className="cm-nav">
    {jump(d,'First change')}{d!==target&&jump(target,'Target')}
    <div>
      <button type="button" aria-label="Previous position" disabled={!pos} onClick={()=>set(pos-1)}>←</button>
      <span>Position <b>{pos}</b> / {cap}</span>
      <button type="button" aria-label="Next position" disabled={pos===cap} onClick={()=>set(pos+1)}>→</button>
    </div>
  </div>
  <input type="range" aria-label="Generated token position" min="0" max={cap} value={pos} onChange={e=>set(Number(e.target.value))}/>
  <div className="cm-alert" data-warning={pair.delta===null} role="status">
   <div>
    <strong>{pair.same===false?'Different histories':pair.same?'Same earlier IDs':'Single recording'}</strong>
    <p>{pair.reason||'Replay minus original for the pair below. Both scores use the same earlier IDs.'}</p>
   </div>
   <div><small>Pair shift · nats</small><b>{pair.delta===null?'Unavailable':fmt(pair.delta)}</b></div>
  </div>
  {candidate&&pos===target&&<p className="cm-note">The projection used the original prefix to forecast <b>{candidate.projectedBefore} → {candidate.projectedAfter}</b>. {early?'The replay had already changed at position '+d+'.':''}</p>}
  {early&&moved&&pos===d&&<p className="cm-note">The proposed token won <b>{target-d} positions early</b>. Compare its rank across both drafts before judging the intended change.</p>}
  <div className="cm-cols">
   <Column arm="original" side={data.original} focus={candidate?.token} pos={pos} pair={pair}/>
   {!!entry.row.edited&&<Column arm="replay" side={data.replay} focus={candidate?.token} pos={pos} pair={pair}/>}
  </div>
  <small className="cm-symbols">↵ line break · ⇥ tab · a centered dot marks a space-only selection</small>
  <Coverage data={data} token={candidate?.token} set={set}/>
  <details className="cm-method">
    <summary>Measurement and receipt IDs</summary>
    <p>Zero-based generated IDs. Each position uses the 12 highest logged probabilities before sampling. A lead compares the winner to the runner-up. Pair gaps subtract the second ID’s log probability from the first. A token outside the list has no exact recorded rank or score.</p>
    <p>For each attached recording, the host checked two plain passes around one logged pass, the earlier receipt, every emitted ID, the visible writing and the ending. A limit stop means the model used all 448 IDs without a natural ending. Short diagnostic runs do not qualify.</p>
    <p>The file matches the supplied digest and this verified intake. Trust the operator’s export line independently. A match cannot prove authorship, better writing or how the edit will affect other cases.</p>
    <dl>{[['Export',data.sha],['Original',data.original.seal],['Replay',data.replay?.seal]].filter(v=>v[1]).map(([name,k])=><div key={name}><dt>{name}</dt><dd>{k}</dd></div>)}</dl>
  </details>
  <button type="button" className="as-link" onClick={remove}>Detach private recording</button>
 </div>;
}
export function NativeReview({entry}){
 const row=entry.row;
 const first=firstChanged(row),target=row.candidate?.index??null;
 const [data,store]=useState(null),[file,choose]=useState(null),[stamp,paste]=useState('');
 const [open,show]=useState(false),[busy,wait]=useState(false),[reason,warn]=useState('');
 const picker=useRef(null),epoch=useRef(0);
 useEffect(()=>()=>{epoch.current++},[]);
 const early=target!==null&&first!==null&&first<target;
 function reset(){
   epoch.current++;choose(null);paste('');warn('');store(null);wait(false);show(false);
 }
 function select(e){
   ++epoch.current;
   const item=e.target.files?.[0];e.target.value='';choose(null);warn('');
   if(!item)return;
   if(item.size>maxPacket||item.size<128||!item.name.toLowerCase().endsWith('.json')){
     warn('Choose a desktop export under 512 KiB.');return;
   }
   choose(item);
 }
 async function load(e){
   e.preventDefault();
   if(!file||busy||!parseStamp(stamp))return;
   const call=++epoch.current;
   warn('');wait(true);
   try{
     const bytes=await file.arrayBuffer();
     if(bytes.byteLength!==file.size)throw Error('The file size changed. Select it again.');
     const accepted=await acceptPacket(entry,file.name,bytes,stamp);
     if(call===epoch.current){choose(null);paste('');store(accepted)}
   }catch(e){
     if(call===epoch.current)warn(e.constructor===Error?e.message:'Unable to validate this desktop export. Check the file and digest.');
   }finally{if(call===epoch.current)wait(false)}
 }
 return <section className="cm-card" aria-label="Native token evidence">
   <header className="cm-head">
    <div><span className="micro">Decoder evidence · {data?'recording attached':'receipt'}</span>
    <h3>{early?'The change came '+(target-first)+' positions early':!row.edited?'Original token evidence':
       first===null?'No token changed':first===target?'The first change was at the target':'The change came after the target'}</h3></div>
    {row.edited&&<div className="cm-markers"><span>First change <b>{first??'None'}</b></span><span>Target <b>{target}</b></span></div>}
   </header>
   <Controls rows={row.controls}/>
   {data?<MarginView entry={entry} data={data} remove={reset}/>:<>
     {early&&<p className="cm-note">{first===0?'Only the first position has the same input.':'Only positions 0 through '+first+' have matching earlier IDs.'} At {target}, the two drafts already have different histories.</p>}
     {!open?<button className="cm-attach" type="button" onClick={()=>show(true)}>Compare recorded margins</button>:
     <form className="cm-load" onSubmit={load}>
       <strong>Attach the private score file</strong>
       <p>Use the operator’s local desktop export for this result. Scores stay in this view. No file path goes to an agent.</p>
       <div className="cm-choose">
        <input type="file" hidden ref={picker} disabled={busy} onChange={select} accept=".json,application/json" aria-label="Private margin file"/>
        <button type="button" disabled={busy} onClick={()=>picker.current?.click()}>{file?'Change file':'Choose JSON'}</button>
        <span>{file?file.name:'No recording selected'}</span>
       </div>
       <label>Export line or SHA-256
        <input placeholder="Paste the separate desktop export result" spellCheck={false} autoComplete="off" disabled={busy}
         value={stamp} maxLength="300" onChange={e=>{paste(e.target.value);warn('')}}/>
       </label>
       {stamp&&!parseStamp(stamp)&&<small>Use the complete final line or its 64-digit file digest.</small>}
       {reason&&<p className="cm-warning" role="alert">{reason}</p>}
       <div className="cm-actions"><button className="cm-attach" disabled={!file||!parseStamp(stamp)||busy}>{busy?'Checking…':'Check and compare'}</button>
         <button className="as-link" type="button" onClick={reset}>Cancel</button></div>
       <small>Without separately recorded scores, the verified receipt shows the winners only. Recording requires a separate operator decision.</small>
     </form>}
   </>}
 </section>;
}
