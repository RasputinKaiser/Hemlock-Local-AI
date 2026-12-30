import React,{useState,useSyncExternalStore} from "react";
import {Glyph,ModelIcon,models,clock,shortDate} from "./Kit.jsx";
import {Icon} from "../components/Icons.jsx";
import {live} from "./Agents.jsx";
import {countDrafts} from "./useAgentDrafts.js";
import {appPairs,pairLabel} from "./appPairs.js";

function Entry({icon,action,title,detail,children}){
 return <button className="row full work-link" onClick={action}>
   {icon}<span><strong>{title}</strong><small>{detail}</small></span>
   {children||<Icon name="chevronRight" size={15}/>}
 </button>;
}
function PairMenu({s,open}){
 const [left,first]=useState("chat"),[right,second]=useState("notebook");
 const ids=Object.keys(s.apps).sort((a,b)=>s.apps[a].localeCompare(s.apps[b]));
 const choose=apps=>open(apps[0],{pair:{action:"start",apps}});
 return <section aria-labelledby="pair-label">
   <h2 id="pair-label" className="section-label">Open together</h2>
   {appPairs.map(([a,b,detail])=><Entry key={a} action={()=>choose([a,b])}
     title={pairLabel(s,[a,b])} detail={detail}
     icon={<span className="paired-icons"><Glyph id={a} size={29}/><Glyph id={b} size={29}/></span>}/>)}
   <details className="choose-pair">
     <summary>Choose two other apps</summary>
     <form onSubmit={e=>{e.preventDefault();if(left!==right)choose([left,right]);}}>
       {[[left,first,"First app"],[right,second,"Second app"]].map(([value,set,label])=>
         <label key={label}>{label}<select value={value} onChange={e=>set(e.target.value)}>
           {ids.map(id=><option value={id} key={id}>{s.apps[id]}</option>)}
         </select></label>)}
       <button disabled={left===right}>Open pair</button>
     </form>
     <small role="status">{left===right?"Choose two different apps.":"On small screens, the apps stack. Press F8 to switch."}</small>
   </details>
 </section>;
}

function Continue({s,open,chatDrafts,agentDrafts}){
 const tasks=useSyncExternalStore(agentDrafts.subscribe,()=>agentDrafts.snapshot().reduce((total,r)=>total+countDrafts(r),0));
 const unsent=useSyncExternalStore(chatDrafts.subscribe,()=>chatDrafts.snapshot().length);
 const recent=[
   ...s.documents.map(d=>({id:"artifact",title:d.name,at:d.versions.at(-1).at,
      target:{name:d.name},meta:"File · v"+d.versions.length,key:"f:"+d.name})),
   ...s.notes.map(n=>({id:"notebook",title:n.title,at:n.at,target:{note:n.id},meta:"Note",key:"n:"+n.id}))
 ].sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,4);
 const drafts=s.drafts.filter(d=>d.id==="artifact"?d.value?.dirty:
   ["notebook","memory","dream"].includes(d.id)&&(d.value?.title||d.value?.body));
 const empty=!recent.length&&!drafts.length;
 return <section aria-labelledby="resume-label">
   <h2 className="section-label" id="resume-label">{empty&&!unsent&&!tasks?"Explore HemlockOS":"Pick up where you left off"}</h2>
   {unsent>0&&<Entry icon={<Glyph id="chat" size={32}/>} title={unsent+" unsent "+(unsent===1?"message":"messages")}
     detail="Chat · only in this session" action={()=>open("chat",{unsent:true})}/>}
   {tasks>0&&<Entry icon={<Glyph id="crew" size={32}/>} title={tasks+" unsent "+(tasks===1?"task":"tasks")}
     detail="Agents · only in this session" action={()=>open("crew",{unsent:true})}/>}
   {drafts.map(d=><Entry key={d.id} icon={<Glyph id={d.id} size={32}/>}
     title={d.value.name||d.value.title||"Untitled"} detail={s.apps[d.id]+" · unsaved draft"}
     action={()=>open(d.id,d.id==="artifact"?{resume:true}:{newNote:true})}/>)}
   {recent.map(d=><Entry key={d.key} icon={<Glyph id={d.id} size={32}/>} title={d.title}
     detail={d.meta+(d.at?" · "+shortDate(d.at)+" · "+clock(d.at):"")} action={()=>open(d.id,d.target)}/>)}
   {empty&&[
     ["weights","Model Lab","Inspect drafts, edits and outcomes"],
     ["plugins","Agent commands","See available tools and the access they need",{catalog:true}],
     ["grove","Physics Grove","Run a local physics experiment"]
   ].map(([id,title,detail,target])=><Entry key={id} icon={<Glyph id={id} size={32}/>}
     title={title} detail={detail} action={()=>open(id,target)}/>)}
   <button className="as-link all-work" onClick={()=>open(empty?"map":"artifact")}>
     {empty?"Browse all "+Object.keys(s.apps).length+" apps":"All files"}<Icon name="chevronRight" size={14}/>
   </button>
   {!empty&&<button className="as-link all-work" onClick={()=>open("notebook")}>All notes<Icon name="chevronRight" size={14}/></button>}
 </section>;
}

export function Home({s,req,open,chatDrafts,agentDrafts}){
 const current=s.agentPool.filter(live),pending=current.filter(t=>t.review);
 const staged=s.catalog.filter(m=>m.staged).length;
 return <div className="page work-home">
   <header>
    <div><h1>Workspace</h1>
      <span>{pending.length?pending.length+(pending.length===1?" request needs":" requests need")+" review":
        current.length?current.length+(current.length===1?" active task":" active tasks"):
        s.mode!=="idle"?"Local session · "+s.mode:"Local profile · "+staged+(staged===1?" model":" models")+" staged"}</span>
    </div>
    <div className="actions flex">
      <button onClick={()=>open("artifact",{newFile:true})}><Icon name="plus" size={15}/>New file</button>
      <button onClick={()=>open("notebook",{newNote:true})}><Icon name="pencil" size={15}/>Write a note</button>
      <button className="primary" onClick={()=>open("crew",pending.length?{review:true}:undefined)}>
       <Icon name="map" size={16}/>{pending.length?"Review requests":"Open Agents"}</button>
    </div>
   </header>
   {s.pair&&<div className="pair-now">
     <strong>{pairLabel(s,s.pair.apps)}</strong>
     <button onClick={()=>open("center",{pair:{action:"switch"}})}>Switch <kbd>F8</kbd></button>
     <button onClick={()=>open("center",{pair:{action:"undo"}})}>Undo pair <kbd>Shift F8</kbd></button>
   </div>}
   {current.map(t=><Entry key={t.id} icon={<ModelIcon id={t.agent}/>} title={models[t.agent]+(t.parent?" · subagent":"")}
      detail={t.review?"Review "+t.review.action.command:t.phase} action={()=>open("crew",t.review?{review:true}:{job:t.id})}/>)}
   <div className="home-sections"><Continue {...{s,open,chatDrafts,agentDrafts}}/><PairMenu {...{s,open}}/></div>
   <footer>
     <details className="home-models">
       <summary>Models on this PC</summary>
       {s.catalog.map(m=><div className="row" key={m.id}><ModelIcon id={m.id}/><div><strong>{m.name}</strong>
         <small>{m.flavor} · {m.backend}</small></div><span>{m.staged?"Staged":"Missing"}</span></div>)}
       <button onClick={()=>req("refresh")}>Refresh inventory</button>
     </details>
     <nav aria-label="Workspace tools">
       <button onClick={()=>open("activity")}><Icon name="receipt" size={16}/>Activity</button>
       <button onClick={()=>open("lab")}><Icon name="activity" size={15}/>Test Lab</button>
       <button onClick={()=>open("settings",{keyboard:true})}><Icon name="keyboard" size={16}/>Shortcuts <kbd>F1</kbd></button>
     </nav>
   </footer>
 </div>;
}
