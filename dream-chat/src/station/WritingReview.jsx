import React,{useState,useEffect,useLayoutEffect,useRef} from "react";
import "./writing_review.css";

const name={original:"Original",start:"Start",protected:"Protected",ranking:"Ranking"};
const pass={oar:"Lake crossing",tins:"Shop at closing"};

function asNote(p){
 const d=p.divergence;
 function line(s){
   return [name[s.arm]+" • "+s.words+" words, "+s.flags+" flagged repeats, "+(s.stop==="eos"?"natural end":"token cap"),
    "“"+s.quote+"”","AI reading • "+s.reading,"Source "+s.rawSha256].join("\n");
 }
 return {title:"Maple • "+p.title+" • "+name[p.adapter],
   body:[p.scope,p.instruction,line(p.original),line(p.edited),p.reason,
     d.sharedTokens+" shared generated tokens. Next IDs "+d.originalID+" and "+d.adapterID+".",
     "Keep the original configuration. Retest on fresh prompts before changing it.",
     "Archive "+p.archiveSha256].join("\n\n")};
}

// Offsets index Unicode code points in the literal response, independently of token IDs.
function Slice({doc,summary,split,mode,cycle}){
 const [at,select]=useState(0),[source,showSource]=useState(false);
 const pane=useRef(null),text=Array.from(doc.text),m=doc.metrics,all=doc.repeats;
 const [myMode,setMode]=useState(mode);
 useLayoutEffect(()=>{
    setMode(mode);showSource(false);
    select(mode==="end"?Math.max(0,all.length-1):0);
 },[mode,cycle]);
 const e=all[at];
 let range=null;
 if(myMode==="difference"){
    let end=split+1;
    while(end<text.length&&end<split+24&&!/\s/.test(text[end]))end++;
    range=[split,Math.min(end,text.length)];
 }
 if(myMode==="reader")range=[doc.reading.offset,doc.reading.offset+Array.from(doc.reading.quote).length];
 if(myMode==="repeat"&&e)range=doc.spans[source?e.prior:e.i];
 const cursor=range?.[0],last=range?.[1];
 useLayoutEffect(()=>{
   const box=pane.current;if(!box)return;
   if(myMode==="end"){box.scrollTop=box.scrollHeight;return;}
   const target=box.querySelector(".wr-focus");
   box.scrollTop=target?box.scrollTop+target.getBoundingClientRect().top-box.getBoundingClientRect().top-32:0;
 },[cursor,last,myMode,cycle]);
 const events=all.map(item=>({item,span:doc.spans[item.i]}));
 const edges=new Set([0,text.length,...events.flatMap(v=>v.span)]);
 if(range){edges.add(cursor);edges.add(last);}
 const parts=Array.from(edges).sort((a,b)=>a-b);
 function move(n){
   setMode("repeat");select(n);showSource(false);
 }
 const who=name[doc.arm];
 const words=m.words+" words";
 return <article className="wr-side" data-arm={doc.arm}>
  <header>
    <div className="wr-row"><strong>{who}</strong><span className={m.unwanted?"wr-alert":"wr-quiet"}>{m.unwanted} flagged</span></div>
    {summary.tailCycle&&<div className="wr-cycle">{summary.tailCycle===1?"One sentence repeats":"Two sentences alternate"} at the end</div>}
    <div className="wr-counts">{words} · {m.generated} tokens · {m.natural?"Natural end":"Token cap"}</div>
  </header>
  <div className="wr-text" ref={pane} tabIndex={0} role="region" aria-label={who+" passage"}>
   {parts.slice(0,-1).map((a,i)=>{
      const b=parts[i+1],hit=events.find(v=>v.span[0]<=a&&v.span[1]>=b);
      const active=range&&cursor<=a&&b<=last;
      const cls=(active?"wr-focus ":"")+(hit?"wr-repeat ":"")+(active&&myMode==="difference"?"wr-start":"");
      const s=text.slice(a,b).join("");
      return hit?<mark key={a} title={"Repeats sentence "+(hit.item.prior+1)+" · "+hit.item.variant}
            className={cls}>{s}</mark>:<span key={a} className={cls}>{s}</span>;
   })}
  </div>
  {e&&<div className="wr-nav">
    <button aria-label={"Previous repeat in "+who} disabled={at===0} onClick={()=>move(at-1)}>‹</button>
    <button className="wr-match" aria-label={"Inspect repeat in "+who} onClick={()=>move(at)}>Flag {at+1} of {all.length}</button>
    <button aria-label={"Next repeat in "+who} disabled={at===all.length-1} onClick={()=>move(at+1)}>›</button>
    <button className="wr-source" aria-label={(source?"Return to flagged use in ":"Show earlier use in ")+who} onClick={()=>{setMode("repeat");showSource(!source);}}>{source?"Return":"Show earlier"}</button>
  </div>}
  <div className="wr-reading">
   {m.refrain&&<p className="wr-metric">
     {m.refrain.literalCount} uses of “She let go.” · {m.refrain.satisfied?"Pair preserved":"Invalid pair"}<br/>
     {m.echoes} exact instruction echoes · {m.terminalRepeatEvents} final repeats
   </p>}
   <b>AI reading</b><p>{doc.reading.note}</p>
   {myMode==="repeat"&&e&&<p role="status">Sentence {e.i+1} repeats {e.prior+1} · {e.variant}{source?" · earlier use shown":""}</p>}
  </div>
 </article>;
}

function Review({v,save,saved}){
 const [mode,choose]=useState("difference"),[cycle,change]=useState(0);
 const d=v.divergence,doc=v.document;
 const options=[["difference","First change"],...(v.edited.flags||v.original.flags?[["repeat","First repeat"]]:[]),["reader","Story check"],["end","Ending"]];
 return <>
 <section className={"wr-verdict "+(v.decision==="regression"?"wr-worse":"")} role="status">
   <strong>{v.decision==="regression"?"Regression":"Hold change"}</strong>
   <span>{v.reason} {v.sameOutputAs.length?"Identical to "+v.sameOutputAs.map(x=>name[x]).join(", ")+" on this passage.":""}</span>
 </section>
 <details className="wr-instructions"><summary>Read prompt · 130–200 words</summary><p>{v.instruction}</p></details>
 <div className="wr-row wr-controls" role="group" aria-label="Jump in both passages">
  <div>{options.map(([k,label])=><button key={k} aria-pressed={mode===k} data-jump={k}
    onClick={()=>{choose(k);change(n=>n+1);}}>{label}</button>)}</div>
  <span>{d.sharedTokens} shared tokens · {d.originalID} → {d.adapterID}</span>
 </div>
 <div className="wr-grid">
  <Slice doc={doc.original} summary={v.original} split={d.sharedCodepoints} mode={mode} cycle={cycle}/>
  <Slice doc={doc.edited} summary={v.edited} split={d.sharedCodepoints} mode={mode} cycle={cycle}/>
 </div>
 <p className="wr-legend"><mark>Repeated sentence</mark> <span>Selected text</span> Green starts at the visible change or marks the selected text. Token IDs are compared separately.</p>
 <div className="wr-bottom">
  <b>Retest before changing Maple</b>
  <p>{v.case==="oar"?"Require two adjacent uses at the rest, new events after the refrain and a safe arrival before a natural end.":"Check the physical cause of the nightly sound and a concrete change to the routine. A natural stop alone cannot establish either."}</p>
  <button disabled={!!saved} className="wr-save" onClick={()=>save(v)}>{saved==="busy"?"Saving…":saved?"Saved to Notebook":"Save comparison to Notebook"}</button>
 </div>
 <details className="wr-proof"><summary>How this was measured</summary>
  <p>Two development prompts · Maple Preview · CPU · greedy · seed {doc.settings.seed} · cap {doc.settings.n_predict}. Input tokens and decoding settings matched. The original run used an earlier plan. These comparisons cover adapters, separate from direct row edits.</p>
  <p>Flags count repeated complete sentences after case and punctuation normalization. The lake prompt allows exactly two matching, adjacent uses inside the story. If that check fails, the scorer exempts none. Echoes count the copied instruction “twice consecutively without quotes.”</p>
  <p>Brief recovery means a new complete sentence follows the first flagged one. A final cycle requires at least three complete, exact copies in the flagged tail. A clipped fragment at the end is excluded.</p>
  <p>The first {d.sharedCodepoints} visible characters match. A shorter answer or a lower repeat count cannot establish story quality. The reading notes are retrospective AI judgments. Neither arm was deployed here.</p>
  <p>{doc.provenance}</p>
  <dl>{[["Archive",v.archiveSha256],["Maple",doc.modelSha256],["Adapter",doc.edited.provenance.adapterSha256],["Matched input",doc.inputSha256],
      ["Original output",v.original.rawSha256],["Adapter output",v.edited.rawSha256]].map(([k,x])=><React.Fragment key={k}><dt>{k}</dt><dd><code>{x}</code></dd></React.Fragment>)}</dl>
 </details>
 </>;
}

export function WritingReview({req,back}){
 const [caseId,setCase]=useState("oar"),[adapter,setAdapter]=useState("ranking");
 const [data,load]=useState(null),[failed,fail]=useState(false),[reload,again]=useState(0);
 const [written,setWritten]=useState({});
 const key=caseId+"-"+adapter;
 const v=data?.case===caseId&&data?.adapter===adapter?data:null;
 const page=useRef(null);
 useLayoutEffect(()=>{const box=page.current?.closest(".window-body");if(box)box.scrollTop=0;},[]);
 useEffect(()=>{
   let live=true;fail(false);load(null);
   req("tool",{command:"model.passage",input:{case:caseId,adapter}}).then(value=>{
     if(!live)return;
     if(value?.document)load(value);else fail(true);
   }).catch(()=>{if(live)fail(true);});
   return ()=>{live=false;};
 },[key,reload]);
 async function save(row){
    if(written[key])return;
    setWritten(s=>({...s,[key]:"busy"}));
    try{
       const note=await req("tool",{command:"notebook.add",input:asNote(row)});
       setWritten(s=>({...s,[key]:note?.id||null}));
    }catch{setWritten(s=>({...s,[key]:null}));}
 }
 return <div ref={page} className="page model-lab writing-review">
  <div className="wr-row">
    <button className="as-link leave-writing" onClick={back}>← Model Lab</button>
    <span className="micro">Maple · Measured on CPU</span>
  </div>
  <div className="wr-row wr-title"><h1>Writing review</h1>
    <div className="actions"><button className="open-inspector" onClick={()=>req("writing-inspector")}>Writing inspector</button>
    <button disabled={!v} className="wr-ask" onClick={()=>req("suggest",{source:"passage",case:caseId,adapter})}>Draft agent task ↗</button>
    </div>
  </div>
  <div className="wr-options">
   <label>Passage<select value={caseId} onChange={e=>setCase(e.target.value)} aria-label="Writing passage">
     {Object.entries(pass).map(([id,s])=><option key={id} value={id}>{s}</option>)}</select></label>
   <label>Compare original with<select value={adapter} onChange={e=>setAdapter(e.target.value)} aria-label="Writing adapter">
     {["start","protected","ranking"].map(id=><option value={id} key={id}>{name[id]}</option>)}</select></label>
  </div>
  {v?<Review key={key} v={v} save={save} saved={written[key]}/>:failed?<div role="alert">Verified passages unavailable. <button onClick={()=>again(n=>n+1)}>Retry</button></div>:<p role="status">Checking archived evidence…</p>}
 </div>;
}
