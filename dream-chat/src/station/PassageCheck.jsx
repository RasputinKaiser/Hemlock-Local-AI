import React,{useId,useRef,useState} from "react";
import {passageSchema,checkPassage,comparePassage} from "./editWindow.js";
import "./passageCheck.css";

const endOfPrefix=c=>Math.max(0,(c.window?.[0]??c.length)-1);
const label={no:"No change through step ",yes:"Changed by step ",unknown:"Uncertain through step "};

function description(v){
 const {firstPossible:p,firstCertain:c,through:n,length}=v;
 if(p===null)return "All "+length+" original decisions hold at this strength.";
 if(n<p)return "The earliest possible change is step "+p+", after the passage ends.";
 if(c===null)return "A change is possible from step "+p+". There is no confirmed change in these scores.";
 if(p===c)return "The first change is at step "+c+".";
 return "The first change falls between steps "+p+" and "+c+".";
}
function strengthHint({limit}){
 if(!limit.possible)return "This passage holds at every tested strength from 0 to 1.";
 const low=limit.possible.strength;
 return (low===0?"Only zero is certain to preserve this passage.":"Stay below "+low+" to preserve this passage.")+
   (limit.certain&&limit.certain.strength<1?" Above "+limit.certain.strength+" it changes.":"");
}
function PassageBar({value:v}){
 const [full,toggle]=useState(false);
 const {length,through,firstPossible:p,firstCertain:c}=v;
 const from=p===null?0:Math.max(0,Math.min(p,through)-6);
 const to=p===null?length-1:Math.min(length-1,Math.max(c??p,through)+6);
 const zoom=to-from+1<length;
 const low=full?0:from,high=full?length-1:to;
 const span=high-low+1;
 const x=t=>Math.min(span,Math.max(0,t-low));
 const size=n=>100*n/span+"%";
 const a=x(p??length),b=x(c??length);
 return <div className="pc-chart">
   <div className="pc-scale">
     <span>Steps {low}–{high} · {length} total</span>
     {zoom&&<button type="button" onClick={()=>toggle(!full)}>{full?"Focus on change":"Show whole draft"}</button>}
   </div>
   <div className="pc-line" aria-hidden="true">
     <i style={{width:size(a)}}/>
     <i style={{width:size(b-a)}}/>
     <i style={{width:size(span-b)}}/>
     <b style={{left:size(through-low+0.5)}}/>
   </div>
   <div className="pc-key" aria-hidden="true">
      <span>Unchanged</span><span>Uncertain</span><span>Changed by then</span><span>Step {through}</span>
   </div>
 </div>;
}
function Compare({q,opinion,store}){
 const key=JSON.stringify(q);
 const {raw,forQuery}=opinion;
 const stale=raw&&key!==forQuery;
 const id=useId(),packet=useRef(null);
 const result=raw&&!stale?comparePassage(q,raw):null,proof=result?.comparison;
 const msg=stale?"Draft, strength or step changed. The previous report is still here.":!raw?"":!result?.ok?(result?.code==="TOO_LARGE"?"Keep the report under 1 KiB.":"Use exactly the three fields shown, with an answer and two whole steps or null."):
   proof.matches?"Both the decision and steps match.":proof.boundsMatch?"The steps match. The decision differs.":
   proof.answerMatches?"The decision matches. The steps differ.":"The decision and steps both differ.";
 return <details className="pc-compare">
   <summary>Compare an agent report</summary>
   <p id={id+"-help"}>Ask whether the text changes at or before this step. Paste a JSON report from the same draft and strength. Compare locally, without running a model.</p>
   <code className="pc-example">{JSON.stringify({firstPossible:2,firstCertain:4,answer:"unknown"})}</code>
   <p id={id+"-type"}>Use whole steps in digits or <code>null</code> and answer <code>yes</code>, <code>no</code> or <code>unknown</code>.</p>
   <label htmlFor={id}>Agent report</label>
   <textarea id={id} value={raw} rows={2} spellCheck={false} maxLength={1025}
    aria-invalid={result?.ok===false} aria-describedby={id+"-help "+id+"-type "+id+"-feedback"}
    onChange={e=>store({raw:e.target.value,forQuery:key})}/>
   <div className="pc-feedback" data-ok={proof?.matches===true} role="status" aria-atomic="true" id={id+"-feedback"}>{msg}</div>
   {raw&&<div className="pc-jumps">
     {stale&&<button onClick={()=>{document.getElementById(id)?.focus();store({raw,forQuery:key})}}>Compare here</button>}
     <button onClick={()=>{document.getElementById(id)?.focus();store({raw:""})}}>Clear report</button>
   </div>}
   <div className="pc-copy"><label htmlFor={id+"-packet"}>Passage query</label>
     <button onClick={()=>{packet.current.focus();packet.current.select()}}>Select query</button>
   </div>
   <textarea id={id+"-packet"} ref={packet} value={JSON.stringify(q)} readOnly rows={2} spellCheck={false}/>
   <p>Copy this into <code>scripts/check-passage.cjs</code> on standard input. The query includes the original scores. Keep private data local.</p>
 </details>;
}
function Controls({plan}){
 const [chosen,pick]=useState(0);
 const [opinion,store]=useState({raw:""});
 const [raw,setRaw]=useState(()=>String(endOfPrefix(plan.cases[0])));
 const id=useId();
 const c=plan.cases[chosen],last=c.length-1;
 const through=/^(0|[1-9]\d*)$/.test(raw)?Number(raw):NaN;
 const q={schema:passageSchema,plan,name:c.name,through};
 const v=checkPassage(q);
 const jump=(n)=>setRaw(String(n));
 const useCase=i=>{pick(i);jump(endOfPrefix(plan.cases[i]))};
 const {firstPossible:p,firstCertain:at}=v;
 const shortcuts=v.ok?[p>0&&[p-1,"Before risk"],p!=null&&[p,"First possible"],at!=null&&at!==p&&[at,"Certain by"]].filter(Boolean):[];
 return <div className="pc-inner">
   <p id={id+"-context"}>At strength <b>{plan.strength}</b>, would the edit change anything from step 0 through the last step you want to keep?</p>
   <div className="pc-fields">
     <label>Draft<select value={chosen} onChange={e=>useCase(Number(e.target.value))}>
       {plan.cases.map((item,i)=><option key={item.name} value={i}>{item.name}</option>)}
     </select></label>
     <label>Through step<input type="number" min={0} step={1} max={last} value={raw} inputMode="numeric"
      aria-invalid={!v.ok} aria-describedby={id+"-context "+id+"-message"} onChange={e=>setRaw(e.target.value)}/></label>
   </div>
   <div role="status" aria-atomic="true" id={id+"-message"} className="pc-result" data-answer={v.answer}>
      {v.ok?<><strong>{label[v.answer]}{through}</strong> <span>{description(v)}</span></>:
       <strong>Enter a whole step from 0 to {last}.</strong>}
   </div>
   {v.ok&&<>
     <PassageBar value={v}/>
     {shortcuts.length>0&&<div className="pc-jumps">
       {shortcuts.map(([n,title])=><button key={n} onClick={()=>jump(n)}>{title} · {n}</button>)}
     </div>}
     <p>{strengthHint(v)} This checks the original sequence. It cannot predict later wording.</p>
     <Compare q={q} opinion={opinion} store={store}/>
   </>}
 </div>;
}

export function PassageCheck({plan,hidden}){
 const [open,set]=useState(false);
 return <details className="pc" hidden={hidden} onToggle={e=>{if(e.target===e.currentTarget&&e.currentTarget.open)set(true)}}>
   <summary>Check a passage by step</summary>
   {open&&<Controls plan={plan}/>}
 </details>;
}
