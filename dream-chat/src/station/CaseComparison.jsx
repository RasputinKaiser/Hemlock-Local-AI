import React,{useRef,useState} from "react";
import "./case_comparison.css";

const words={met:"Cited",gap:"Gap",absent:"Absent",unknown:"Unsure",rejected:"Invalid"};
const stage={replay:"What changed in the draft?",reject:"Trial declined",abstain:"Editor abstained","no-authority":"No authorized edit"};
const role={original:"Original",sample:"Ordinary draw",candidate:"Weight trial"};

function Draft({a,name,scale}){
  const inRange=a.words>=130&&a.words<=200;
  return <article className="cc-draft">
    <h3>{role[name]}</h3>
    <strong>{a.words.toLocaleString("en-US")} <small>{a.words===1?"word":"words"}</small></strong>
    <div className="cc-ruler" aria-label={inRange?"Inside the 130–200 word range":"Outside the 130–200 word range"} role="img">
      <span style={{left:(13000/scale)+"%",width:(7000/scale)+"%"}}/><i data-inside={inRange} style={{left:(100*a.words/scale)+"%"}}/>
    </div>
    <div className="cc-distance" data-problem={!inRange}>{inRange?"In range":a.words<130?"Short by "+(130-a.words):"Over by "+(a.words-200)}</div>
    <div data-problem={a.flag}>{a.flag?"Repetition flagged":"No repetition flag"}</div>
    <div data-problem={!a.complete}>{a.stop==="limit"?"Token ceiling":a.complete?"Natural stop":"Check ending"} · {a.emitted} IDs</div>
    <div className="cc-claims">{a.checks.map((q,i)=><span key={i} data-problem={q!=="met"}><b>{i+1}</b> {words[q]}</span>)}</div>
  </article>;
}
function factor(p){
  if(p===0)return "Mute";
  return (p<0?"Invert":p>100?"Amplify":"Attenuate")+" · "+p/100+"×";
}
function Display({v,clear}){
  const d=v.intervention,names=Object.keys(role).filter(k=>!!v[k]);
  const scale=Math.ceil(Math.max(250,...names.map(k=>v[k].words))/50)*50;
  return <section className="cc-result">
    <header className="ex-row">
      <span className="cc-origin">Local paste · unverified</span>
      <button className="as-link" onClick={clear}>Clear readout</button>
    </header>
    <h2 tabIndex={-1}>{stage[v.decision]}</h2>
    <p>{d?d.first===null?"The reported token stream stayed identical.":"The first different generated token was number "+(d.first+1)+".":"The ordinary draw uses a different sampler on the original weights. It gives no evidence of a weight repair."}</p>
    <div className="cc-columns" data-count={names.length}>{names.map(k=><Draft key={k} name={k} a={v[k]} scale={scale}/>)}</div>
    <p className="cc-guide">The band marks the 130–200 word target. All scales run from 0 to {scale.toLocaleString("en-US")}. Checks 1 and 2 show the reviewer’s claims. Read the story to judge the citations and the ending.</p>
    {d&&<div className="cc-change">
      <h3>Reported edits to the private copy</h3>
      {d.edits.map(e=><div className="ex-row" key={e.layer+"."+e.expert}><span>Layer {e.layer} · Expert {e.expert}</span><b>{factor(e.factorPct)}</b></div>)}
      <small>{d.bytes.toLocaleString("en-US")} bytes changed across {d.scales.toLocaleString("en-US")} scales. The report says the original weights were restored and the packed codes stayed intact.</small></div>}
    <details><summary>Compare local fingerprints</summary><code>Base · {v.base}{"\n"}Tool release · {v.release}{"\n"}Bound request · {v.bound}
      {d?"\nEdit · "+d.receipt:""}{Object.keys(role).map(k=>v[k]?"\n"+role[k]+" IDs · "+v[k].ids:"")}</code></details>
    <p className="cc-hint">The request matches this review. Verify the saved case locally before trusting the result. This view runs no model and installs no changes.</p>
  </section>;
}
export function CaseComparison({review,busy,invoke}){
  const [q,setQ]=useState(null),[packet,paste]=useState(""),[report,show]=useState(null),[err,warn]=useState("");
  const [reading,read]=useState(false),sending=useRef(false),section=useRef(null);
  const bytes=packet.length>6144?Infinity:new TextEncoder().encode(packet).length,tooLong=bytes>6144;
  const blocked=busy||reading;
  function focus(sel){requestAnimationFrame(()=>section.current?.querySelector(sel)?.focus({preventScroll:true}))}
  function clear(){show(null);paste("");setQ(null);warn("");focus(".cc-start")}
  async function run(op){
    if(sending.current||blocked||tooLong)return;
    sending.current=true;read(true);warn("");
    try{
      const v=await invoke(op,{review,...(op==="case-read"?{packet}:{})});
      if(v?.localError){warn(v.localError);return}
      if(op==="case-query"&&v?.schema==="hemlock.case.query.v1"){setQ(v);focus(".cc-query");return}
      if(op==="case-read"&&v?.unverified===true&&v?.data){show(v.data);paste("");focus(".cc-result h2");return}
      warn("This check couldn’t finish. Check the active review and try again.");
    }catch{
      warn("Hemlock couldn’t read this case. Your paste is still here. Check the workspace and try again.");
    }finally{sending.current=false;read(false)}
  }
  return <section ref={section} className="cc-panel" aria-label="Repair case comparison" aria-busy={reading}>
    {report?<Display v={report} clear={clear}/>:<>
      <div className="ex-row"><h2>Compare a repair case</h2><span className="cc-local">Local only</span></div>
      <p>Compare the original draft with an ordinary redraw and any edited version. The editor’s forecast stays in the casebook.</p>
      {!q?<button className="cc-start" disabled={blocked} onClick={()=>run("case-query")}>Prepare a local check</button>:<>
        <label>Request for the Windows casebook
          <textarea rows={3} className="cc-query" readOnly value={JSON.stringify(q)} onFocus={e=>e.target.select()} aria-label="Case comparison request"/>
        </label>
        <small>Copy into the local comparison tool. Keep the request on this PC. Its fingerprints can identify your draft.</small>
        <label>Response from compare.py measure<textarea className="cc-input" rows={4} value={packet} spellCheck={false} autoComplete="off"
          disabled={blocked} aria-invalid={!!err||tooLong} aria-describedby="cc-response"
          onChange={e=>{paste(e.target.value);warn("")}} placeholder="Paste the complete measurement JSON"/></label>
        <div id="cc-response">
         {tooLong?<p role="alert" className="ex-alert">This exceeds 6 KiB. Paste one measurement. Your text is still intact.</p>:
           <small>One JSON response, up to 6 KiB. Clearing the comparison removes it from this view.</small>}
        </div>
        <div className="ex-row cc-actions"><button className="primary cc-read" disabled={blocked||!packet.trim()||tooLong} onClick={()=>run("case-read")}>Check and compare</button>
          <button className="as-link" disabled={blocked} onClick={clear}>Clear</button></div>
      </>}
      {reading&&<p role="status">Checking this review locally…</p>}
      {err&&<p role="alert" className="ex-alert">{err}</p>}
    </>}
  </section>;
}
