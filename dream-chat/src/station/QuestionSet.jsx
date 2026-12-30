import React,{useLayoutEffect,useRef} from "react";
import {questionStats,blocks,groupId} from "./questionSet.js";
import {taskOutcome} from "./taskOutcome.js";
import {duration} from "./Kit.jsx";
import {Icon} from "../components/Icons.jsx";

function Progress({members}){
 const p=questionStats(members);
 if(!p)return <p className="quiet">The saved question set is incomplete or inconsistent. Check each task.</p>;
 return <div className="set-progress">
   <strong>{p.total} questions · {p.items} saved {p.notes?(p.items===1?"note":"notes"):(p.items===1?"thread":"threads")}</strong>
   <span role="status">{p.complete?p.finished+" of "+p.total+" finished":members.length+" of "+p.total+" records available"} · {p.withText} with source text · {p.calls} {p.calls===1?"call":"calls"}</span>
   {p.shared&&<span>One released session{p.loadMs!==null?" · "+duration(p.verifyMs)+" checks · "+duration(p.loadMs)+" load · "+duration(p.elapsedMs)+" inference":""}</span>}
 </div>;
}
export function AgentGroups({jobs,req,focus,children}){
 const tasks=jobs.filter(t=>!t.parent).reverse();
 return blocks(tasks).map(({task,id,members})=>{
   if(task)return <React.Fragment key={task.id}>{children(task)}</React.Fragment>;
   const remaining=members.filter(t=>taskOutcome(t).phase==="pending").length;
   return <section key={id} aria-label="Qwen question set" className="question-set">
     <Progress members={members}/>
     <div className="question-jumps" role="group" aria-label="Go to question">
       {members.map(t=><button key={t.id} onClick={()=>focus(t.id)}>Question {t.lookupProof.set.index}</button>)}
       {remaining>0&&<button className="stop-questions" onClick={()=>req("stop-lookups",{id})}>Cancel {remaining} remaining</button>}
     </div>
     {members.map(t=><React.Fragment key={t.id}>{children(t)}</React.Fragment>)}
   </section>;
 });
}
export function SavedQuestions({id,s,back,Record,req,open,Effects}){
 const members=s.archive.filter(t=>groupId(t)===id).sort((a,b)=>a.lookupProof.set.index-b.lookupProof.set.index);
 const title=useRef(null);
 useLayoutEffect(()=>{title.current?.focus()},[id]);
 return <div className="page task-history">
   <div className="page-head"><h1 tabIndex={-1} ref={title}>Question set</h1>
      <button type="button" onClick={back}><Icon name="chevronLeft" size={14}/>Back to threads</button></div>
   <Progress members={members}/>
   <p className="quiet">Qwen had the same saved sources for each question. Open a reply to check what it read.</p>
   {members.map(t=><Record key={t.id} t={t} r={taskOutcome(t)} {...{req,open,Effects}} inSet/>)}
 </div>;
}
