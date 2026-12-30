import React from "react";
import {Icon} from "../components/Icons.jsx";
import {reasonFor} from "./replyFailures.js";
import "./failure.css";

// No attempts to repair, parse or execute an archived reply here.
export function FailureNote({r,t,compact=false}){
 const f=r.failure;
 const reason=f&&reasonFor(f.code);
 if(!reason)return t.error?<p className="fail" dir="auto">{t.error}</p>:null;
 const raw=t.turns[f.call-1]?.text;
 return <div className="reply-failure">
  <div><Icon name="warning" size={16}/><strong>{reason.title}</strong><span>Call {f.call}</span></div>
  <p>{reason.message}</p>
  {r.changes>0&&<p><strong>Check the earlier actions before trying again.</strong></p>}
  {compact?<details>
    <summary>{t.mode==="direct"&&raw?"Show incomplete reply":"Why this stopped"}</summary>
    <p>{reason.hint}</p>
    {t.mode!=="chat"&&typeof raw==="string"&&<pre dir="auto">{raw||"[empty content]"}</pre>}
   </details>:<p>{reason.hint}</p>}
 </div>;
}
