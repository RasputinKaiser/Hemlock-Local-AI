import React,{useEffect,useId,useMemo,useState} from "react";
import {groups,toggleAccess,needsSource,describeAccess} from "./taskAccess.js";
import "./taskAccess.css";

const routes=[
 ["all","All parent commands"],["optional","Added by your choices"],["review","Separate approval"],
 ["trial","Trial operations"],["off","Plugin off"],["child","Listed for children"],["parent","Parent only"]
];
const choices=(n,singular)=>n+" "+singular+(n===1?"":"s");
const base=item=>item.routes.some(r=>!r.length);

function Commands({view,open}){
 const [filter,select]=useState("all"),[text,search]=useState(""),[details,show]=useState(false);
 const active=!view.child&&["child","parent"].includes(filter)?"all":filter;
 const needle=text.trim().toLowerCase();
 const shown=view.parent.filter(row=>(active==="all"||active==="optional"&&!base(row)||active==="review"&&row.review||
   active==="trial"&&row.trial||active==="off"&&view.off.includes(row)||
   active==="child"&&view.child?.includes(row)||active==="parent"&&!view.child?.includes(row))&&
   (!needle||row.signature.toLowerCase().includes(needle)));
 return <details className="access-commands">
   <summary>Review command list</summary>
   <p>A child can receive fewer tools. Agents see disabled tools in their instructions, but desktop.list leaves them out. Each command still needs valid inputs and local checks.</p>
   <div className="access-filter">
     <input type="search" aria-label="Find a task command" placeholder="Find by name or input…" value={text}
       onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing)e.preventDefault()}}
       onChange={e=>search(e.target.value)}/>
     <select aria-label="Filter command access" value={active} onChange={e=>select(e.target.value)}>
       {routes.filter(([k])=>view.child||!["child","parent"].includes(k)).map(([key,label])=>
         <option value={key} key={key}>{label}</option>)}
     </select>
   </div>
   <div className="section-line">
     <small role="status">{choices(shown.length,"command")} shown</small>
     <label className="access-inputs"><input type="checkbox" checked={details} onChange={e=>show(e.target.checked)}/>Show input formats</label>
     <button type="button" className="as-link" onClick={()=>open("plugins",{catalog:true})}>All agent commands</button>
   </div>
   {shown.length?<ul aria-label="Commands in this task" tabIndex={0}>{shown.map(item=>
     <li key={item.name}>
       <code>{details?item.signature:item.name}</code>
       <span>{[view.child?(view.child.includes(item)?"Parent and child":"Parent only"):base(item)?"Standard":"Selected",
         item.review&&"Needs approval",item.trial&&"Trial",item.name==="experiment.propose"&&"Saves a proposal",
         view.off.includes(item)&&"Plugin off"].filter(Boolean).join(" · ")}</span>
     </li>
   )}</ul>:<p>No matching commands. Try another filter or clear the search.</p>}
 </details>;
}

function Overview({catalog,view,retry,open}){
 if(catalog===false)return <p role="status">Command list unavailable. <button type="button" onClick={retry}>Retry</button></p>;
 if(!catalog)return <small role="status">Checking commands…</small>;
 if(!view)return <small>Complete the choices above to check the command list.</small>;
 const standard=view.parent.filter(base).length;
 return <>
   <div className="access-summary" role="status" aria-atomic="true">
     <strong>{choices(view.parent.length,"command")} listed for the parent</strong>
     {view.child&&<span>Up to {view.child.length} per child</span>}
     <span>{standard} standard · {view.approval.length} {view.approval.length===1?"needs":"need"} separate approval
       {view.off.length>0?" · "+view.off.length+" with plugins off":""}</span>
   </div>
   <Commands {...{view,open}}/>
 </>;
}
export function TaskAccess({permissions:grants,setPermissions,readOnly,s,req,open,scopes,busy}){
 const [catalog,update]=useState(null),[attempt,again]=useState(0);
 const heading=useId(),required=useId();
 useEffect(()=>{
   let active=true;
   update(null);
   req("command-guide").then(rows=>{if(active)update(Array.isArray(rows)&&rows.length?rows:false)},
     ()=>{if(active)update(false)});
   return ()=>{active=false};
 },[req,attempt]);
 const view=useMemo(()=>describeAccess(catalog,grants,readOnly,s.disabled),[catalog,grants,readOnly,s.disabled]);
 const incomplete=needsSource(grants);
 return <section className="task-access" aria-labelledby={heading}>
   <div className="section-line">
     <h2 id={heading}>Task access</h2>
     <button type="button" className="as-link" aria-disabled={busy||!grants.length}
       onClick={()=>{if(!busy&&grants.length)setPermissions([])}}>Clear optional access</button>
   </div>
   <p>Standard tools show workspace status, activity codes and test summaries. Add only what this task needs.</p>
   <div className="permissions scope-groups">
    {groups.map(([title,keys])=><fieldset key={title} disabled={busy}>
     <legend>{title}</legend>
     {keys.map(key=><label key={key}>
       <input type="checkbox" data-scope={key} checked={grants.includes(key)}
         aria-describedby={key==="prepareExperiment"&&incomplete?required:undefined}
         onChange={()=>setPermissions(xs=>toggleAccess(xs,key))}/>
       <span>{scopes[key]}</span>
     </label>)}
    </fieldset>)}
   </div>
   {incomplete&&<p id={required} role="alert">Choose Read notes or Read all saved files for this proposal, or turn off Propose one experiment.</p>}
   {grants.includes("writeNotes")&&!grants.includes("readNotes")&&
     <p>Adding a note is enabled. Pinning a note or adding it to review also needs Read notes.</p>}
   {grants.includes("readFiles")&&<p>This shares every current saved file. To share just one, start from Files.</p>}
   {grants.includes("editWeights")&&<p>Trial edits can run on disposable copies after you start this task. Branch changes need separate approval.</p>}
   <Overview catalog={catalog} view={view} retry={()=>again(n=>n+1)} open={open}/>
 </section>;
}
