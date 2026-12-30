import React from "react"
import {Icon} from "../components/Icons.jsx"
import {SelectionEntry} from "./DraftReview.jsx"
import {WorkshopEntry} from "./Workshop.jsx"
import {IncidentEntry} from "./Incident.jsx"
import {EnvelopeEntry} from "./EnvelopeReview.jsx"

// An illustration of two annotated pages. No measurements encoded in the art.
function Pages(){
 return <svg aria-hidden="true" width="104" height="80" viewBox="0 0 104 80" fill="none" strokeLinejoin="round">
   <g transform="rotate(-11 41 42)">
    <rect x="16" y="7" width="46" height="61" rx="3" fill="#c6d9bd" stroke="#537863"/>
    <path d="M24 19h30M24 25h23M24 37h30M24 43h28M24 49h20" stroke="#456a54" strokeWidth="1.5" strokeLinecap="round"/>
    <path d="M24 31h33" stroke="#e5ab48" strokeWidth="4"/>
   </g>
   <g transform="rotate(8 62 40)">
    <rect x="40" y="11" width="47" height="61" rx="3" fill="#fdfbf1" stroke="#537863"/>
    <path d="M47 23h32M47 29h24M47 35h29M47 53h32M47 59h21" stroke="#305646" strokeWidth="1.5" strokeLinecap="round"/>
    <path d="M47 44h32" stroke="#ecbe6b" strokeWidth="6"/>
    <path d="M72 46l3 3 7-10" stroke="#174531" strokeWidth="2.2" strokeLinecap="round"/>
   </g>
 </svg>
}
export function LabShelf({go,busy,operator,inspector,query,search}){
 const groups=[
  ["Work with writing",[
    ["wi-entry","Check a draft","File, text, paste, repeat, milestones and requirements","draft",IncidentEntry],
    ["dr-entry","Draft review","Blind vote on Maple versions with Qwen","choice",SelectionEntry],
    ["open-inbox","Review inbox","Verify a local trial report","inbox","receipt"],
    ["open-edit-window","Check edit strength","Find when a proposed weight edit first changes a word","strength","target"],
    ["open-inspector","Writing inspector","Compare your own text in a separate window","inspector","pencil"]
  ]],
  ["Recorded studies",[
    ["lw-open","Letter workshop","Read Qwen’s decision and the proposed token span","book",WorkshopEntry],
    ["ev-launch","The blue envelope","Trace a sentence loop through four edits","envelope",EnvelopeEntry],
    ["open-writing","Compare writing","Read eight passages from an adapter test","writing","windows"],
    ["open-clinic","Repair study","Inspect Qwen’s recorded repair requests","results","verify"]
  ]]
 ]
 const matches=t=>query.trim().toLowerCase().split(/\s+/).every(k=>t.toLowerCase().includes(k))
 const items=groups.map(([label,links])=>[label,links.filter(item=>matches([label,...item.slice(1,3)].join(" ")))])
 const feature=matches("Compare edits Maple model weight rows Qwen drafts writing results receipt report original")
 const n=items.reduce((sum,[,links])=>sum+links.length,Number(feature))
 return <section className="ml-shelf" aria-label="Writing and recorded studies">
   <div className="ml-filter">
    <label><Icon name="search" size={16}/><input type="search" placeholder="Find a tool or study" aria-label="Find a writing tool or study" aria-keyshortcuts="Control+f" title="Find a tool · Ctrl + F"
      value={query} onChange={e=>search(e.target.value)}/></label>
    <small role="status">{query.trim()?n===1?"1 match":n+" matches":operator?"Local runs require approval":"Recorded studies work offline"}</small>
   </div>
   {feature&&<button type="button" disabled={busy} className="open-edit-study" onClick={go("compare")}>
     <Pages/>
     <span><span className="micro">Maple Preview · 6 recorded runs</span>
       <b>Compare weight edits</b>
       <span>Follow a change from the first token to the full draft.</span></span>
     <Icon name="chevronRight" size={20}/>
   </button>}
   <div className="ml-shelf-index">
    {items.map(([label,links])=>links.length>0&&<section key={label}>
      <h2 className="micro">{label}</h2>
      {links.map(([key,title,note,screen,Visual])=>{
        const handler=screen==="inspector"?inspector:go(screen)
        if(typeof Visual==="function")return <Visual key={key} disabled={busy} onClick={handler}/>
        return <button key={key} className={key} onClick={handler} disabled={busy}>
          <span className="ml-icon"><Icon name={Visual} size={19}/></span>
          <span><b>{title}</b><span>{note}</span></span><Icon name="chevronRight" size={15}/>
        </button>
      })}
    </section>)}
   </div>
   {!n&&<button onClick={()=>search("")}>Show every study</button>}
   {!operator&&<small className="ml-operator">Blind requests can be prepared here. A new model run needs the separate Windows operator.</small>}
 </section>
}
