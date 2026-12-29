import React,{useState,useLayoutEffect,useRef} from "react";
import "./story_desk.css";

const name=r=>r.key==="sample"?"Parent sample":r.key+" · "+r.label;
const words=t=>[...new Intl.Segmenter("en",{granularity:"word"}).segment(t)].filter(x=>x.isWordLike).length;
const desc=r=>r.status==="held"?"Replay exact · 5/6 kept":r.status==="untested"?"Pilot only · preservation unknown":"Unchanged model · sampled once";
function Trace({item:r}){
 return <details className="sd-trace">
   <summary>Intent, result & source</summary>
   {r.intent?<><p>At token {r.intent.index}, Qwen proposed “{r.intent.text}”. The first measured change was at {r.first}.</p>
    <p><b>Forecast</b> · {r.forecast}</p>
    {r.status==="held"?<p>The full replay reproduced this story. A comparison changed at token {r.changedAt}, so this edit failed preservation.</p>:
    <p>No full comparison replay. Preservation is unknown.</p>}</>:
    <p>One unedited generation with seed {r.settings.seed}, temperature {r.settings.temperature}, top-k {r.settings.top_k}, top-p {r.settings.top_p} and min-p {r.settings.min_p}. No edited rows. Sampling can produce different results on the next draw.</p>}
   <dl>{[["Story text",r.sha],["Emitted IDs",r.tape],[r.intent?"Pilot source":"Sample source",r.source],["Replay source",r.replay]].filter(x=>x[1]).map(([label,sha])=>
     <React.Fragment key={label}><dt>{label} · SHA-256</dt><dd>{sha}</dd></React.Fragment>)}</dl>
 </details>;
}
function Passage({r,b}){
 const prefix=r.intent?b.prefix:"";
 return <article className="sd-passage">
   <div className="sd-row"><strong>{name(r)}</strong><small>{r.words} words · {r.emitted} IDs · natural end</small></div>
   <div className="sd-sub">{desc(r)}</div>
   <div className="sd-reading" tabIndex={0} aria-label={name(r)+" full story"}>{prefix}{r.intent?<><mark>{r.intent.text}</mark>{r.text.slice(prefix.length+r.intent.text.length)}</>:r.text}</div>
   <Trace item={r}/>
 </article>;
}
export function StoryDesk({done,board:b,req,s}){
 const {stories:{id,catalog,reconsideration:out},submission:sub,record:r}=done;
 const [left,pick]=useState(sub.decision?.choice??1),[right,compare]=useState(3);
 const [state,say]=useState(""),[busy,wait]=useState(false);
 const active=catalog[left],other=catalog[right];
 const doc=s.documents.find(d=>d.name.toLowerCase()===active.name.toLowerCase());
 const current=doc&&doc.story?.sha===active.sha;
 const reserved=!!doc||s.drafts.some(d=>d.id==="artifact"&&d.value?.dirty&&d.value?.name?.toLowerCase()===active.name.toLowerCase());
 function select(i,leftSide){
   say("");
   if(leftSide){if(i===right)compare(left);pick(i)}
   else{if(i===left)pick(right);compare(i)}
 }
 async function run(op){
   if(busy)return;
   wait(true);say("");
   try{
     if(op==="suggest"){
       await req(op,{source:"story",id,key:active.key});
       return;
     }
     const r=await req("draft-review",{op,key:active.key,...(op==="story-save"?{id}:{})});
     if(!r?.ok)say(({DENIED_BY_USER:"Cancelled. Nothing was saved.",WORKSPACE_SAVE_FAILED:"Save failed. The workspace was restored.",FILE_LIMIT:"File limit reached.",VERSION_CONFLICT:"This filename is already in use."})[r?.code]||"Reopen the review before saving.");
     else if(op==="story-save")say("Saved the exact story as v1. Edit your copy in Files.");
   }finally{wait(false)}
 }
 const actor=sub.actor==="operator"?"Your review":sub.actor+" review";
 return <section className="sd" tabIndex={-1} aria-label="Story desk">
  <div className="sd-row"><div className="dr-caption">Mended · Review closed</div>
   <small>{actor} · {sub.decision?sub.decision.choice===null?"Abstained":"Candidate "+sub.decision.choice:"No decision"}</small></div>
  <h2>Keep the story</h2>
  <div className="sd-history">
   <div><span>First</span><div><strong>Now · 149 words</strong><small>5/6 exact · divergence at 159</small></div></div>
   <div><span>Retry</span><div><strong>But · 174 words</strong><small>5/6 exact · divergence at 101</small></div></div>
  </div>
  <p className="sd-summary">Both replays matched their drafts and met the word target. Both edits changed the same comparison story, so neither was promoted. That story already looped to the token cap.</p>

  <details className="sd-iteration">
   <summary>How Qwen reconsidered</summary>
   {sub.decision&&<p>{actor} · {sub.decision.reason}</p>}
   <p>An invalid message left the first selection open. In a fresh selection Qwen picked Now.</p>
   <blockquote>{r.reason}</blockquote>
   <p>Qwen saw the 5/6 result without the comparison text. It chose But for a single retry and expected little impact elsewhere.</p>
   <blockquote>{out.reason}</blockquote>
   <p>The retry missed exact preservation again. This comparison tests identity. It does not establish worse writing. Then has pilot evidence only. No model was activated.</p>
   <dl>{[["Original choice and replay",r.source],["Retry plan",out.plan],["Retry decision",out.decision],["Retry run",out.run]].map(([key,t])=><React.Fragment key={key}><dt>{key} · SHA-256</dt><dd>{t}</dd></React.Fragment>)}</dl>
  </details>
  <div className="sd-choices">
   {["Story to keep","Compare with"].map((label,j)=><label key={label}>{label}
     <select aria-label={label} disabled={busy} value={j?right:left} onChange={e=>select(Number(e.target.value),j===0)}>
       {catalog.map((item,i)=><option key={i} value={i}>{name(item)} · {item.words} words</option>)}
     </select></label>)}
   <button type="button" aria-label="Swap stories" className="sd-swap" disabled={busy} onClick={()=>select(right,true)}>⇄</button>
  </div>
  <div className="sd-actions">
    {current?<button className="primary sd-open" disabled={busy} onClick={()=>run("story-open")}>Open in Files · v{doc.versions.length}</button>:
    <button className="primary sd-save" disabled={busy||reserved} onClick={()=>run("story-save")}>Save “{active.label}” to Files…</button>}
    {active.intent&&!reserved&&<button className="sd-agent" disabled={busy} onClick={()=>run("suggest")}>Prepare writer task →</button>}
    <small>{reserved&&!current?"Name in use · no overwrite":current?"v1 is the measured story":"New text file · no model changes"}</small>
  </div>
  {state&&<p className="sd-state" role="status">{state}</p>}
  <div className="sd-pair">
   <Passage key={active.key} r={active} b={b}/><Passage key={other.key} r={other} b={b}/>
  </div>
  <small className="sd-foot">The parent sample needed no row edit. One sampled ending cannot establish reliability. The writer task receives one pilot only. Saving requires a separate approval.</small>
 </section>;
}

// Display one bounded, exact changed region between the first and current texts.
// Keep common prefix/suffix outside the mark. No normalized or reconstructed text.
function Changed({a,b}){
 const mark=useRef(null);
 useLayoutEffect(()=>{
    const m=mark.current,box=m.parentNode;
    box.scrollTop+=m.getBoundingClientRect().top-box.getBoundingClientRect().top-box.clientHeight/2+12;
 },[]);
 const x=a.match(/\s+|\S+/gu)||[],y=b.match(/\s+|\S+/gu)||[];
 let p=0,q=0;
 while(p<x.length&&p<y.length&&x[p]===y[p])p++;
 while(p+q<x.length&&p+q<y.length&&x[x.length-q-1]===y[y.length-q-1])q++;
 return <div className="sd-reading" tabIndex={0}>{x.slice(0,p).join("")}<mark ref={mark}>{x.slice(p,x.length-q).join("")}</mark>{q?x.slice(-q).join(""):""}</div>;
}
export function StoryOrigin({doc,entry}){
 const r=doc.story,v=doc.versions[0].text,local=entry.text;
 const [show,toggle]=useState(false);
 if(!r)return <p role="alert">Story origin unavailable. Check version history before using this text.</p>;
 return <div className="sd-origin">
   <div className="sd-row"><strong>Mended · {r.label}</strong><small>{desc(r)}</small></div>
   <div className="sd-row"><span>Source v1 · {r.words} words · {r.emitted} IDs</span>
     {v===local?<small>Matches original text</small>:<button type="button" className="sd-diff" aria-expanded={show} onClick={()=>toggle(!show)}>{show?"Hide comparison":"Compare to v1"}</button>}
   </div>
   {v!==local&&<small>{entry.dirty?"Current draft":"v"+entry.base} · {words(local)} words · Your changes have no model evaluation.</small>}
   <Trace item={r}/>
   {show&&v!==local&&<div className="sd-edits">
    <small>Highlight spans the first change through the last. Scroll to read the full text.</small>
    <strong>Source · v1</strong><Changed a={v} b={local}/>
    <strong>{entry.dirty?"Your draft":"Saved · v"+entry.base}</strong><Changed a={local} b={v}/>
   </div>}
 </div>;
}
