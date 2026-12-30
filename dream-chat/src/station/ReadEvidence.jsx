import React,{useId,useState} from "react";
import {Icon} from "../components/Icons.jsx";
import "./readEvidence.css";

const names={
 "notebook.list":"List notes","notebook.read":"Read note","notebook.search":"Search notes",
 "threads.list":"List threads","threads.search":"Search threads","threads.read":"Read thread preview"
};
function ReadStep({step:s,id,req}){
 const [found,show]=useState(null);
 const [busy,setBusy]=useState(false);
 const anchor=useId();
 const kind=names[s.name]||(s.field==="task"?"Read saved request":s.field==="output"?"Read saved reply":"Read thread passage");
 const state=s.status==="failed"?"Tool failed":s.status==="preview"?"Truncated result":
   s.matches!=null?s.matches+(s.matches===1?" match":" matches")+" on this page":
   s.units?s.units.toLocaleString()+" UTF-16 units":"List returned";
 const inspect=async()=>{
   if(busy)return;
   if(found){show(null);return}
   setBusy(true);
   try{
     const v=await req("lookup-source",{id,call:s.call},{inline:true});
     show(v?.field===s.field&&v.text?.length===s.units?v:false);
   }catch{show(false)}
   finally{setBusy(false)}
 };
 const label=found?"Hide passage":found===false?"Check again":"Check passage";
 return <li>
   <div className="read-line">
    <span className="read-number" aria-label={"Call "+s.call} role="img">{s.call}</span>
    <div className="read-label"><strong>{kind}</strong> · {state}
      <small>{s.seen?"Included in call "+(s.call+1):"No later call verified"}</small>
    </div>
    {s.hasSource&&<button type="button" aria-expanded={!!found} aria-controls={anchor} aria-disabled={busy}
      aria-label={label+" from call "+s.call} onClick={inspect}>{label}</button>}
   </div>
   {s.hasSource&&<div className="read-check" id={anchor}>
     <div role="status">{busy?"Checking saved text…":found?"Matched the saved text at offset "+found.offset:
       found===false?"Passage unavailable or changed. No comparison shown.":""}</div>
     {found&&<pre dir="auto" tabIndex={0} aria-label={"Saved passage from call "+s.call}>{found.text}</pre>}
   </div>}
 </li>;
}
export function ReadEvidence({t,r,req,open}){
 const p=r.lookup;
 if(!p)return r.flags.includes("lookupUnknown")?
   <p className="proof-alert">Read record incomplete. Check the raw replies and original sources.</p>:null;
 const none=r.flags.includes("noLookup");
 const why=none?"The agent replied without calling a tool. Check the source before relying on its answer.":
   p.reads.length?"A later call counts only if it returned a response. Check the answer against the original text.":
   p.delegations?"No direct lookup here. Check the subagents’ own records.":"No note or thread lookup was recorded for this task.";
 const label=none?"No tool call":
   p.bodies===1?p.delivered?"Source text included":"Source text returned only":
   p.bodies?p.delivered+" of "+p.bodies+" text results included":
   p.reads.length?"No text page returned":"Read record";
 return <div role="group" aria-label="Note and thread reads" className={"read-proof"+(none?" read-empty":"")}>
   <div className="read-heading"><Icon name={none?"warning":"search"} size={17}/><strong>{label}</strong></div>
   {p.reads.length>0&&<ol>{p.reads.map(s=><ReadStep key={s.call} step={s} id={t.id} req={req}/>)}</ol>}
   <small>{why}</small>
   {p.delivered===0&&<div className="read-help">
    {p.notes&&<button type="button" aria-haspopup="dialog" onClick={()=>open("notebook",{findSaved:true})}>Find a note</button>}
    {p.threads&&<button type="button" aria-haspopup="dialog" onClick={()=>open("threads",{findSaved:true})}>Find a thread</button>}
   </div>}
 </div>;
}
