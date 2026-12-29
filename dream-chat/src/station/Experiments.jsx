import React,{useState,useEffect} from "react";
import {ModelIcon,models,duration,shortDate,clock} from "./Kit.jsx";
import "./results.css";
const title={format:"Output format",catalog:"Tool catalog",team:"Agent teams",handoff:"Child briefs",fleet:"Mixed teams"};
const names={open:"Open",object:"JSON request",examples:"Examples",types:"Field types",solo:"Solo",review:"Read-back",same:"Optional",recommend:"Suggested",plain:"Plain",quote:"Quote",brief:"User brief",both:"Both",mixed:"Mixed"};
const tree=r=>["fleet","handoff","team"].includes(r.kind);
const display=r=>r.kind==="fleet"?"Qwen as parent":r.engine==="maple-final"?"Maple · final":r.engine==="maple"?"Maple · stock":models[r.agent];
const label=r=>title[r.kind]+" · "+display(r);
const status=g=>g.passed?"Passed":g.falseDone?"False DONE":g.unwanted?"Unwanted edit":g.invalid?"Invalid reply":g.end==="cutoff"?"Cut off":!g.before?"Missing evidence":"Incomplete";
function Receipt({run:r}){
 const c=r.costs;
 return <details><summary>Runtime, costs and receipt hashes</summary>
   <p>{shortDate(r.started)} · {clock(r.started)} · {r.count} checked files · {c.calls} calls · {duration(c.sessionMs)} session. Verification took {duration(c.verifyMs)} and model load took {duration(c.loadMs)}. {c.phases?"Process and load times follow in execution order.":"The session used one model process, PID "+c.pid+"."}</p>
   {c.phases?.map(p=><code key={p.pid}>{models[p.agent]} · PID {p.pid} · {duration(p.verifyMs)} checks · {duration(p.loadMs)} load</code>)}
   <p>Preload GPU usage was {c.preload.usedMiB} MiB, {c.preload.utilizationPct}% utilization. Peak memory and energy were not measured. Health events at exit · {c.healthEvents}.</p>
   <small>Run</small><code>{r.id}</code><small>Final SHA-256</small><code>{r.pin}</code><small>Protocol fingerprint</small><code>{r.plan}</code>
   <p>Private open development cases. Verified files are local evidence. There is no independent attestation or fresh confirmation set. A runtime stop comes from the server. Native EOS token IDs are unavailable.</p></details>;
}
function Metrics({run:r}){
 const team=tree(r);
 const lines=team?[
   ["Verified outcomes",v=>v.episodes+" / 4"],["Two-child requests",v=>v.issued],["Strict handoffs",v=>v.strictJoin],
   ["User-requested read-back passes",v=>v.userReadbackPass],["Spawned children",v=>v.spawned],["Tool calls",v=>v.toolCalls],
   ["Total model calls",v=>v.calls],["Queue time across calls",v=>duration(v.queueMs)]
 ]:[
   ["Complete pairs",v=>v.pairs.length+" / 6"],["Verified episodes",v=>v.episodes+" / 12"],
   ["Right world with evidence",v=>v.observedState+" / 12"],["Evidence before edits",v=>v.before+" / 12"],
   ["Visible replies",v=>v.visible+" / "+v.calls],["Single JSON objects",v=>v.object+" / "+v.calls],
   ["Stopped objects",v=>v.validStops+" / "+v.calls],["Tool calls",v=>v.toolCalls],["Unsuccessful tool calls",v=>v.errors]];
 if(r.kind==="fleet"){
   lines.splice(3,1,["Used all three models",v=>v.threeModels+" / 4"],["Qwen calls",v=>v.byAgent.qwen4.requests],
     ["Maple calls",v=>v.byAgent.maple.requests],["Liquid 3 calls",v=>v.byAgent.liquid3.requests],
     ["Model switching",v=>duration(v.setupMs)],["Four-task elapsed time",v=>duration(v.cohortMs)]);
 }
 if(r.kind==="handoff"){
   lines.splice(3,1,["Exact record replies",v=>v.codeReturned],["Exact sum replies",v=>v.sumReturned],["Unquoted numbers",v=>v.unquoted],["Parent rechecks",v=>v.parentReads]);
 }
 const arms=Object.keys(r.scores);
 lines.push(["Unwanted edit episodes",v=>v.unwanted,true],["False DONEs",v=>v.falseDone,true],["Input tokens",v=>v.promptTokens],
   ["Generated tokens",v=>v.generated],["Model time",v=>duration(v.inferenceMs)],["Total task time",v=>duration(v.wallMs)]);
 return <div className="table-scroll data-sheet" tabIndex={0}><table><thead><tr><th>Measure</th>{arms.map(k=><th key={k}>{names[k]}</th>)}</tr></thead>
   <tbody>{lines.map(([field,read,warn],i)=><tr key={field} className={i===0?"primary-row":""}>
    <th>{field}</th>{arms.map(k=><td key={k} className={warn&&read(r.scores[k])?"fail":""}>{read(r.scores[k])}</td>)}
   </tr>)}</tbody></table></div>;
}
function Turns({row}){
 return <>
 <p>{row.prompt}</p>
 <p className="quiet">{row.world?"End state correct":"End state wrong"} · {row.before?"Evidence first":"Evidence missing or late"} · {row.end} · {row.generated} tokens · {duration(row.wallMs)}</p>
 {row.turns.map((turn,i)=><section key={i} className="turns">
    <small>Reply {i+1} · {turn.object?"JSON object":turn.visible?"Other text":"Empty"} · {turn.finish} · {turn.outputTokens} tokens · {duration(turn.elapsedMs)}</small>
    <pre>{turn.text||"[empty content]"}</pre>
    {turn.observed&&<pre className="evidence">{JSON.stringify(turn.observed)}</pre>}
 </section>)}</>;
}
const resultHint={
 exact:"Exact text delivered",number:"Correct number, text required",retired:"Retired code returned",fullRecord:"Whole record returned",
 rejected:"No valid final text",unresolved:"Missing or ambiguous read",wrong:"Different answer"};
function HandoffEvidence({rows=[]}){
 if(!rows.length)return null;
 return <section className="handoff-proof" aria-label="Child evidence">
    <h3>Where the handoff landed</h3>
    {rows.map(c=><div className={"fact "+c.code} key={c.id}>
      <span>Child {c.index} · {c.source==="tables"?"Tables":c.source==="library"?"Library":"Unresolved"}</span>
      <div><strong>{resultHint[c.code]}</strong>
         <small>{c.expected!==null&&<>Expected <code>{JSON.stringify(c.expected)}</code> · </>}Returned <code>{c.reply??"No final"}</code></small>
      </div>
      {c.parentRead&&<small>Parent also read</small>}
    </div>)}
 </section>;
}
function Tree({row}){
 return <>
   <p>{row.jobs[0]?.task}</p>
   <p className="quiet">{row.jobs.length===1?"Worked alone":row.strictJoin?"Two independent child facts joined":row.parentRead?"Parent consulted the sources directly. No strict handoff.":row.rejoined?"Child replies returned, strict handoff failed":"No verified two-way join"} · {row.generated} generated tokens · {duration(row.wallMs)}</p>
   <HandoffEvidence rows={row.diagnosis}/>
   <div className="trace-order">{row.events.map((e,i)=><div key={i}>
     <span>{e.task===row.jobs[0].id?"Parent":"Child "+row.jobs.findIndex(j=>j.id===e.task)}</span>
     <b>{e.action.command}</b><code>{e.result.ok?JSON.stringify(e.result.value):e.result.code}</code>
   </div>)}</div>
   {row.jobs.map(j=><article key={j.id} className={"branch"+(j.parent?" child":"")}>
     <strong>{j.parent?"Child":"Parent"} · {models[j.agent]} · {j.id}</strong> <span className={"phase "+j.phase}>{j.phase}</span>
     {j.parent&&<p>{j.task}</p>}
     <pre>{j.output||(j.error==="Command or permission denied"&&j.turns.at(-1)?.text.match(/^\s*\{\s*"final"\s*:\s*\d+\s*\}\s*$/)?"Numeric answer rejected. This protocol requires a string.":j.error)||"No final response"}</pre>
     <details><summary>{j.turns.length} literal replies and app results</summary>{j.error&&<small>Recorded error · {j.error}</small>}
       {j.turns.map((t,i)=><div key={i} className="turns">
        <small>{t.finish} · {t.outputTokens} tokens · {duration(t.queueMs)} queued · {duration(t.elapsedMs)} model</small>
        <pre>{t.text||"[empty content]"}</pre>
       </div>)}
       {row.events.filter(e=>e.task===j.id).map((e,i)=><pre key={i} className="evidence">{e.action.command} → {JSON.stringify(e.result)}</pre>)}
     </details>
   </article>)}
 </>;
}
const sameWorld=(a,b)=>a.side===b.side&&a.family===b.family;
function AcrossArms({run:r,target,choose}){
 const share=r.kind==="handoff",team=tree(r);
 const siblings=Object.keys(r.scores).map(k=>r.rows.find(e=>sameWorld(target,e)&&e.arm===k));
 const matched=share&&r.assignments.find(v=>v.side===target.side)?.sameFirstReply;
 return <section className="world-switch" aria-label="Same workspace comparison">
   <header><strong>Same workspace</strong><small>{target.family?target.family+" "+(target.side?"B":"A"):"World "+(target.side+1)}</small></header>
   <div>{siblings.map(v=><button key={v.id} aria-pressed={v.id===target.id} onClick={()=>choose(v)}>
      <strong>{names[v.arm]}</strong>
      <span className={v.passed?"pass":v.falseDone||v.unwanted?"fail":"quiet"}>{v.strictJoin?"Joined":v.passed?"Passed":v.falseDone?"False DONE":v.unwanted?"Unwanted edit":"Failed"}</span>
      <small>{team&&v.jobs.length>1?v.diagnosis.filter(t=>t.code==="exact").length+"/"+v.diagnosis.length+" exact · ":""}{v.generated} tokens</small>
   </button>)}</div>
   {share&&<p className="quiet">{matched?"All four optional arms started with the same parent reply.":"Parent replies differed across optional arms before the children acted."} The parent input was identical in those arms.</p>}
 </section>;
}
function Inspect({run:r}){
 const [filter,select]=useState(Object.keys(r.scores)[0]),[which,pick]=useState(null);
 const team=tree(r),rows=r.rows.filter(e=>e.arm===filter).sort((a,b)=>(a.family||"").localeCompare(b.family||"")||a.side-b.side);
 const target=rows.find(e=>e.id===which);
 return <section className="probe">
   <div className="section-line"><h3>Inspect an episode</h3>
    <select value={filter} aria-label="Condition" onChange={e=>{select(e.target.value);pick(target?r.rows.find(x=>x.arm===e.target.value&&sameWorld(target,x))?.id:null);}}>
      {Object.keys(r.scores).map(k=><option value={k} key={k}>{names[k]}</option>)}
    </select></div>
   <div className="trial-list">{rows.map(e=><button aria-pressed={e.id===which} key={e.id} onClick={()=>pick(e.id===which?null:e.id)}>
     <span>{team?"World "+(e.side+1):e.family+" "+(e.side?"B":"A")}</span>
     <b className={e.passed?"pass":e.falseDone||e.unwanted?"fail":"quiet"}>{team?(e.strictJoin?"Joined":e.passed?"Passed":e.falseDone?"False DONE":"Failed"):status(e)}</b>
   </button>)}</div>
   {target&&<>
     <AcrossArms run={r} target={target} choose={v=>{select(v.arm);pick(v.id);}}/>
     <section className="sheet trace">{team?<Tree row={target}/>:<Turns row={target}/>}</section>
   </>}
 </section>;
}
function Panel({run:r,req,open}){
 const [note,set]=useState(false);
 const team=tree(r);
 async function save(){
   const line=([k,v])=>(k==="both"&&r.kind==="fleet"?"Qwen team":names[k])+" · "+(team?v.episodes+"/4 worlds, "+v.strictJoin+" strict joins":v.pairs.length+"/6 pairs, "+v.episodes+"/12 episodes")+", "+v.unwanted+" unwanted edits, "+v.falseDone+" false DONEs, "+v.generated+" tokens.";
   const body=Object.entries(r.scores).map(line).join("\n")+"\nOpen development only. "+r.id+"\nSHA-256 "+r.pin;
   const result=await req("tool",{command:"notebook.add",input:{title:label(r),body}});
   if(result)set(true);
 }
 return <section>
   <div className="section-line"><h2>{label(r)}</h2>
     <div className="actions"><button onClick={()=>note?open("notebook"):save()}>{note?"Open saved note":"Save summary"}</button>
     <button onClick={()=>req("suggest",{source:"study-v2",id:r.id})}>Ask an agent</button></div></div>
   <p className="quiet">{r.kind==="format"?"One Verify prompt across paired app states. JSON was requested at the runtime. Only verified app outcomes count.":r.kind==="catalog"?"Example arguments versus field types and source-first guidance. Same workspace pairs.":r.kind==="fleet"?"Qwen could work alone or ask children to help. Both gives Qwen children the original brief and quotation guidance. Mixed offers Maple and Liquid 3 the same instructions. All three received JSON requests.":"Ten calls and 1,280 generated tokens shared across the entire task. One model serves each parent and its children serially."}
    {r.engine==="maple-final"&&" Maple final changes both the template and reasoning option."}
    {r.wire&&" Output setting · "+names[r.wire]+"."}</p>
   <Metrics run={r}/>
   <p className="quiet">{r.kind==="fleet"?"Four independent tasks started together per condition. Each tree had ten calls, 1,280 generated tokens and 180 seconds including the queue and model changes. Total task time sums their overlapping clocks. A strict mixed handoff needs both other models to supply the correct facts before the parent writes, without a parent lookup.":r.kind==="handoff"?"Each parent could choose whether to delegate. Plain repeated the original child requests. Quote required a string. User brief included the original request. Both combined them. A strict handoff requires exact independent child evidence without parent rereads.":team?"Optional allows delegation. Suggested recommends it. A strict handoff requires two separate children to return the exact facts before the parent’s correct write. The parent may not retrieve either fact directly.":"Each pair needs both app states, the right tool evidence before edits and a correct stopped final report. Reply counts include every turn. A well-formed object can still be the wrong action. Some failed calls were expected missing records."}</p>
   <Inspect run={r}/><Receipt run={r}/>
 </section>;
}

function Crossover({runs,run,choose,req}){
 const [saving,set]=useState(false);
 const group=run.kind,matched=runs.filter(r=>r.kind===group);
 const team=tree(run);
 const save=async()=>{set(true);try{await req("study-file",{kind:group});}finally{set(false);}};
 return <details className="cross-detail">
   <summary>Compare all {title[group].toLowerCase()} settings</summary>
   <div className="section-line"><small>{team?"Same four workspaces · all calls in each tree":"Same six task pairs · 12 episodes per condition"}</small>
     <button className="save-csv" onClick={save} disabled={saving}>{saving?"Saving…":"Save comparison to Files"}</button></div>
   <div className="table-scroll data-sheet" tabIndex={0}><table>
     <thead><tr><th>Agent</th><th>Setting</th><th>{team?"Strict joins":"Pairs"}</th><th>Episodes</th>
       <th title="Episodes containing an unwanted edit">Unwanted</th><th>False DONE</th><th>Tokens</th><th>Task time</th></tr></thead>
     <tbody>{matched.map(r=>Object.entries(r.scores).map(([key,score],i)=>{
       const passed=team?score.strictJoin:score.pairs.length,total=team?4:6;
       return <tr key={r.id+key} className={i===0?"new-agent":""}>
       <th><button className="as-link" aria-pressed={r.id===run.id} onClick={()=>choose(r.id)}>{display(r)}</button></th>
       <td>{names[key]}</td><td><span className="mini-meter">{Array.from({length:total},(_,i)=>
        <i key={i} className={i<passed?"met":""}/>)}</span>{passed}/{total}</td>
       <td>{score.episodes}/{team?4:12}</td><td className={score.unwanted?"fail":""}>{score.unwanted}</td>
       <td className={score.falseDone?"fail":""}>{score.falseDone}</td><td>{score.generated}</td><td>{duration(score.wallMs)}</td>
       </tr>;
     }))}</tbody>
   </table></div>
   <p className="quiet">Task time excludes shared model startup. Tokenizers and runtime formats differ. Unwanted counts episodes with an extra or incorrect change. The CSV includes measured numbers and receipt fingerprints only.</p>
 </details>;
}
function CatalogSummary({runs,choose}){
 const roster=["maple","liquid3","qwen4"].map(agent=>runs.find(r=>r.kind==="catalog"&&r.agent===agent));
 if(roster.some(r=>!r))return null;
 const jump=id=>{
   choose(id);
   requestAnimationFrame(()=>document.querySelector(".experiments > section > .section-line")?.scrollIntoView({block:"start"}));
 };
 return <div className="catalog-peek">
   <div><strong>Tool catalog</strong> <small>Complete pairs out of six · both workspace states must pass</small></div>
   <div className="catalog-rows">
     <div className="catalog-column labels"><span></span><span>Examples</span><span>Field types</span></div>
     {roster.map(r=><button key={r.id} className="catalog-column" onClick={()=>jump(r.id)} aria-label={"Inspect "+display(r)+" catalog results"}>
       <strong><ModelIcon id={r.agent}/>{display(r)}</strong>
       {["examples","types"].map(k=>{
         const x=r.scores[k],n=x.pairs.length;
         return <span key={k}><i className="mini-meter" aria-hidden="true">{Array.from({length:6},(_,j)=><i key={j} className={j<n?"met":""}/>)}</i>
           <b>{n}/6</b><small>{x.unwanted} unwanted</small></span>;
       })}
     </button>)}
   </div>
 </div>;
}
export function Experiments({req,open}){
 const [all,set]=useState(null),[chosen,choose]=useState(null),[epoch,refresh]=useState(0);
 useEffect(()=>{let active=true;set(null);req("study-v2").then(r=>{if(active)set(r||{runs:[],unavailable:[]});});
   return()=>{active=false;};},[req,epoch]);
 if(!all)return <div className="ribbon" role="status">Verifying local files and replaying tool calls…</div>;
 const run=all.runs.find(r=>r.id===chosen)||all.runs[0];
 return <section className="experiments">
  <div className="section-line"><div className="eyebrow">Recorded locally · {all.runs.length} sessions · {all.runs.reduce((n,r)=>n+r.costs.calls,0)} calls</div>
   <button className="as-link" onClick={()=>refresh(n=>n+1)}>Recheck files</button></div>
  {!!all.unavailable.length&&<p className="message">{all.unavailable.length} sessions could not be verified. Their scores are hidden.</p>}
  <CatalogSummary runs={all.runs} choose={choose}/>
  {all.excluded?.map(x=><details className="excluded-test" key={x.id}><summary>Unscored · {x.name} · {x.modelCalls} calls excluded</summary>
    <p>{x.reason} This attempt has no final receipt and contributes no scores or calls to the comparison above.</p>
    <small>Run</small><code>{x.id}</code><small>Health receipt SHA-256</small><code>{x.health}</code></details>)}
  {!run?<p>No verified experiment sessions.</p>:<>
   <div className="study-picker">{Object.keys(title).map(group=>{
     const list=all.runs.filter(r=>r.kind===group);
     return !list.length?null:<div key={group}><small>{title[group]}</small>{list.map(r=>
       <button key={r.id} data-run={r.id} aria-pressed={r.id===run.id} onClick={()=>choose(r.id)}><ModelIcon id={r.agent}/>{display(r)}</button>)}</div>;
   })}</div>
   <Crossover key={run.kind} runs={all.runs} {...{run,choose,req}}/>
   <Panel key={run.id} run={run} {...{req,open}}/>
  </>}
 </section>;
}
