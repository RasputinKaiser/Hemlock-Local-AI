import React,{useState} from "react";
import {oneCopy} from "./replyText.js";
import "./replyCheck.css";

const captions={answer:"Visible answer",fragment:"Incomplete reply",empty:"No visible text",unavailable:"No saved answer"};
function ReplyFacts({result:r,t,open}){
 const s=r.repeats?.strongest,copies=r.quotes?.copies;
 const text=r.singleCopy?oneCopy(t):null;
 const draft=single=>open("artifact",{reply:{id:t.id,single}});
 return <>
  <p className="reply-stats" role="status">{captions[r.visible]}{r.characters>0?" · "+r.characters.toLocaleString()+" UTF-16 units":""}
    {r.generated!=null?" · "+r.generated+" tokens generated on the last call":""}</p>
  {r.visible==="empty"&&<p>The last call returned no visible text. The token count alone cannot tell us what happened.</p>}
  {r.marker&&<div className="reply-marker">
   <strong>{r.identical?"Same text on both sides of a marker":"Marker in the reply"}</strong>
   <p>{r.identical?"The text before and after </think> matches exactly after trimming outer whitespace.":
     "The reply contains </think>. This check cannot tell whether the marker was intentional."}</p>
   {text&&<details><summary>Preview one copy</summary>
    <pre dir="auto" tabIndex={0} aria-label="One matching copy">{text}</pre>
    <button className="primary" onClick={()=>draft(true)}>Open one copy in Files</button>
   </details>}
  </div>}
  {r.repeats?<dl className="reply-counts">
    <div><dt>Repeated sentence groups</dt><dd>{r.repeats.sentenceGroups}</dd></div>
    {r.repeats.firstSize>0&&<div><dt>First group · sentences</dt><dd>{r.repeats.firstGroup.join(", ")}
      {r.repeats.firstSize>r.repeats.firstGroup.length?"…":""}</dd></div>}
    <div><dt>Sentences with a repeated phrase</dt><dd>{r.repeats.runs}</dd></div>
    {s&&<div><dt>Longest run · sentence {s.sentence}</dt><dd>{s.copies} × {s.width} {s.width===1?"word":"words"}</dd></div>}
  </dl>:r.characters>0&&<p>No sentence analysis is available for this text.</p>}
  {s&&<details className="reply-run"><summary>See the repeated phrase</summary>
    <pre tabIndex={0} dir="auto" aria-label="First use, followed by highlighted repetitions">{t.output.slice(s.start,s.repeatStart)}<mark>{t.output.slice(s.repeatStart,s.end)}</mark></pre>
   </details>}
  {!!copies?.length&&<div className="reply-quotes">
   <strong>Exact matches in source v{r.quotes.version}</strong>
   <ol>{copies.map((n,i)=><li key={i}>Quote {i+1} · {n} {n===1?"match":"matches"}</li>)}</ol>
   <p>Overlapping matches count.{r.quotes.incomplete?" Some quotation marks could not be checked.":""}</p>
  </div>}
  {r.characters>0&&<>
   <p>Repetition can be intentional. Opening a draft keeps the reply intact. Nothing is sent to a model.</p>
   <button onClick={()=>draft(false)}>Open {r.visible==="fragment"?"fragment":"full answer"} in Files</button>
  </>}
 </>;
}
export function ReplyCheck({t,req,open}){
 const [result,show]=useState(null),[busy,run]=useState(false),[failed,fail]=useState(false);
 async function check(e){
   if(e.target!==e.currentTarget||!e.currentTarget.open||busy||result)return;
   run(true);fail(false);
   try{
    const r=await req("tool",{command:"threads.check",input:{id:t.id}});
    if(r?.schema===1&&r.phase===t.phase&&r.characters===(t.output?.length??0))show(r);
    else fail(true);
   }catch{fail(true)}finally{run(false)}
 }
 return <details className="reply-check" onToggle={check}>
  <summary>Check the reply</summary>
  {busy&&<p role="status">Checking saved text…</p>}
  {failed&&<p role="alert">Reply unavailable. Reopen this check to try again.</p>}
  {result&&<ReplyFacts {...{result,t,open}}/>}
 </details>;
}
