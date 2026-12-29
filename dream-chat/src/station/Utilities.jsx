import React,{useState,useEffect} from "react";
import {Glyph,ModelIcon,models,clock,shortDate} from "./Kit.jsx";
import {Icon} from "../components/Icons.jsx";
import {live} from "./Agents.jsx";

function SaveNote({req,title,body,onSaved}){
 const [sent,done]=useState(null);
 async function save(){
   const note=await req("tool",{command:"notebook.add",input:{title,body}});
   if(note){done(note.id);onSaved?.();}
 }
 return <button type="button" className="primary" onClick={save} disabled={!title.trim()||!body.trim()||!!sent}>
   <Icon name={sent?"check":"plus"} size={15}/>{sent?"Added · "+sent:"Save note"}</button>;
}
export function Notebook({s,req,open,id}){
 const stored=s.drafts.find(d=>d.id===id)?.value;
 const [title,name]=useState(stored?.title||""),[body,write]=useState(stored?.body||""),[query,search]=useState("");
 const [draft,setDraft]=useState(!!stored?.draft);
 useEffect(()=>{void req("draft",{id,value:{title,body,draft}});},[req,id,title,body,draft]);
 const filter=id==="memory"?s.pinned:id==="dream"?s.reviewed:null;
 const notes=s.notes.filter(n=>(!filter||filter.includes(n.id))&&(!query||(n.title+" "+n.body).toLowerCase().includes(query.toLowerCase()))).reverse();
 const info={notebook:"Save a new version to keep the original intact.",memory:"Only notes you pin appear here.",artifact:"Inspect local drafts as plain text. Make a copy to revise a draft.",
    dream:"Candidates you selected for manual review. Nothing here feeds a model automatically. Training is unavailable in this desktop."};
 return <div className="page">
   <div className="page-head"><h1>{id==="dream"?"Review queue":s.apps[id]}</h1><button onClick={()=>setDraft(!draft)}><Icon name="plus" size={15}/>{draft?"Hide draft":title||body?"Resume draft":"New note"}</button></div>
   {draft&&<section className="composer">
    <input aria-label="Note title" maxLength="90" value={title} onChange={e=>name(e.target.value)} placeholder="Note title"/>
    <textarea aria-label="Note body" maxLength="1800" value={body} onChange={e=>write(e.target.value)} rows={6} placeholder="Write a note…"/>
    <div className="section-line"><small>{body.length} / 1,800</small><SaveNote req={req} title={title} body={body} onSaved={()=>{setDraft(false);name("");write("");}}/></div>
   </section>}
   <input type="search" placeholder="Search notes…" aria-label="Search notes" value={query} onChange={e=>search(e.target.value)}/>
   <p className="quiet">{info[id]}</p>
   {notes.map(n=><article className="sheet" key={n.id}>
     <div className="section-line"><strong>{n.title}</strong><small>№ {n.id}</small></div>
     <pre dir="auto">{n.body}</pre>
     <div className="actions">
      <button aria-pressed={s.pinned.includes(n.id)} onClick={()=>req("pin",{id:n.id})}>{s.pinned.includes(n.id)?"Unpin":"Pin to Memory"}</button>
      {(id==="memory"||id==="dream")&&<button className="as-link ex-note" onClick={()=>req("experiment",{op:"select",source:{kind:id==="memory"?"memory":"queue",key:n.id,revision:1}})}>Start experiment →</button>}
      <button className="as-link" onClick={()=>{setDraft(true);name(n.title);write(n.body);}}>Revise copy</button>
      <button className="as-link" onClick={()=>req("review",{id:n.id})}>{s.reviewed.includes(n.id)?"Remove from review":"Add to review"}</button>
     </div>
   </article>)}
   {!notes.length&&<div className="empty"><h2>{query?"No matches":"No notes here yet"}</h2>
    {filter?<button onClick={()=>open("notebook")}>Open Notebook</button>:<p>Save a draft, or ask an agent with permission to leave its work here.</p>}</div>}
 </div>;
}
function Calculator({s,req}){
 const [a,first]=useState("37"),[b,second]=useState("16"),[op,setOp]=useState("subtract"),[result,show]=useState(null);
 return <form className="composer" onSubmit={async e=>{e.preventDefault();const value=await req("tool",{command:"calculator."+op,input:{a:Number(a),b:Number(b)}});
   if(value!=null)show({value,formula:a+(op==="add"?" + ":" − ")+b});}}>
   <div className="calc">
    <input type="number" step="any" aria-label="First number" value={a} required onChange={e=>{first(e.target.value);show(null);}}/>
    <select aria-label="Operator" value={op} onChange={e=>{setOp(e.target.value);show(null);}}><option value="subtract">−</option><option value="add">+</option></select>
    <input type="number" step="any" aria-label="Second number" value={b} required onChange={e=>{second(e.target.value);show(null);}}/>
    <button className="primary" disabled={s.disabled.includes("calculator")}>Calculate</button>
   </div>
   {result&&<div className="section-line"><output className="big-result">{result.value}</output>
     <SaveNote key={result.formula} req={req} title="Calculation" body={result.formula+" = "+result.value}/></div>}
 </form>;
}
export function Plugins({s,req,open}){
 const [chosen,pick]=useState("calculator");
 return <div className="page">
  <div className="page-head"><h1>Plugins</h1><span className="stamp">Local only</span></div>
  <p className="quiet">People and agents use the same tools. Disabling a plugin also blocks the next call from a running task.</p>
  {Object.entries(s.plugins).map(([k,p])=><div key={k} className="row">
   <button className="plain grow" onClick={()=>{pick(k);if(k!=="calculator")open(k==="physics"?"grove":k==="tables"?"artifact":"sips");}}>
     <strong>{p.name}</strong><small>{p.description}</small></button>
   <button role="switch" aria-label={p.name} aria-checked={!s.disabled.includes(k)} onClick={()=>req("enable",{plugin:k,enabled:s.disabled.includes(k)})}>{s.disabled.includes(k)?"Off":"On"}</button>
  </div>)}
  {chosen==="calculator"&&<><h3>Calculator</h3><Calculator s={s} req={req}/></>}
  <h3>Agent command catalog</h3>
  <details><summary>{Object.keys(s.actions).length} typed actions</summary>
   {Object.entries(s.actions).map(([k,v])=><div className="row" key={k}><strong>{k}</strong><code>{v}</code></div>)}
  </details>
 </div>;
}

export function Grove({s,req,open}){
 const [experiment,set]=useState("collision"),[inputs,edit]=useState(s.defaults.collision);
 const last=s.experiments.at(-1);
 return <div className="page"><div className="page-head"><h1>Physics Grove</h1><button onClick={()=>open("plugins")}>Plugins</button></div>
   <label>Experiment<select value={experiment} onChange={e=>{set(e.target.value);edit(s.defaults[e.target.value]);}}>
    {s.tools.map(t=><option value={t} key={t}>{t}</option>)}</select></label>
   <form className="composer" onSubmit={e=>{e.preventDefault();req("tool",{command:"physics.run",input:{experiment,input:Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,Number(v)]))}});}}>
     <div className="input-grid">{Object.entries(inputs).map(([k,v])=><label key={k}>{k}
       <input type="number" required step="any" value={v} onChange={e=>edit({...inputs,[k]:e.target.value})}/></label>)}</div>
     <button className="primary" disabled={s.disabled.includes("physics")}>{s.disabled.includes("physics")?"Plugin off":"Run simulation"}</button>
   </form>
   {last&&<section className="sheet"><h3>Latest · {last.experiment}</h3>
     {Object.entries(last.measured).map(([k,v])=><div className="row" key={k}><span>{k}</span><strong>{v==null?"No reading":Number(v.toPrecision(7))}</strong></div>)}
     <small>Hemlock local simulator · {last.steps} step{last.steps!==1?"s":""}</small>
     <SaveNote key={JSON.stringify(last)} req={req} title={last.experiment+" · simulation"} body={JSON.stringify(last,null,2)}/>
   </section>}
 </div>;
}
export function Library({s,req,open}){
 const [name,setName]=useState(""),[body,write]=useState(""),[q,search]=useState("");
 return <div className="page">
   <div className="page-head"><h1>Record library</h1><button onClick={()=>open("plugins")}>Plugins</button></div>
   <p className="quiet">T8, B6 and A4 are fictional examples. Any added record is available to agents with plugin access. Keep private credentials out.</p>
   <form className="composer" onSubmit={async e=>{e.preventDefault();if(await req("record",{name,body})){setName("");write("");}}}>
     <input maxLength={32} placeholder="New record ID" aria-label="Record ID" value={name} onChange={e=>setName(e.target.value)}/>
     <textarea rows={3} maxLength={1200} placeholder="Text for agents to look up" aria-label="Record text" value={body} onChange={e=>write(e.target.value)}/>
     <button disabled={!name.trim()||!body.trim()} className="primary">Add record</button>
   </form>
   <input type="search" value={q} onChange={e=>search(e.target.value)} placeholder="Filter records" aria-label="Filter records"/>
   {Object.entries(s.records).filter(([k,v])=>(k+" "+v).toLowerCase().includes(q.toLowerCase())).map(([k,v])=><div className="row" key={k}><strong>{k}</strong><pre>{v}</pre></div>)}
 </div>;
}
export function Journal({id,s,open,req}){
 return <div className="page">
   <div className="page-head"><h1>{s.apps[id]}</h1><button onClick={()=>req("refresh")}><Icon name="refresh" size={14}/>Refresh</button></div>
   {id==="receipts"&&<><h3>Test runs</h3>
    {s.reports.map(r=><button className="row full" disabled={r.state!=="recorded"} onClick={()=>req("select-report",{id:r.id})} key={r.id}>
     <span>{shortDate(r.started)} · {clock(r.started)}<small>{r.id.slice(0,16)}</small></span><strong>{r.state}</strong></button>)}
    <p className="quiet">Completed receipts are rechecked in Test Lab. Incomplete runs carry no score.</p></>}
   <h3>Local activity</h3>
   {!s.events.length&&<div className="empty">No actions recorded in this profile.</div>}
   {s.events.slice().reverse().map((e,i)=><details key={e.at+"-"+i}>
    <summary>{clock(e.at)} · {e.action} · {e.result}</summary>
    <strong>{e.source}</strong><pre>{e.detail}</pre></details>)}
 </div>;
}
export function Control({s,open,req,id}){
 const current=s.agentPool.filter(live);
 return <div className="page">
   <h1>{s.apps[id]}</h1>
   {id==="center"?<>
     <div className="sheet"><span className="eyebrow">Workstation</span><h2>{current.length} active tasks</h2>
       <p>{s.mode==="idle"?"No local inference session.":"Local session · "+s.mode}</p>
       <button className="primary" onClick={()=>open("crew")}>Open Agents</button></div>
     <h3>Models on this PC</h3>
     {s.catalog.map(m=><div className="row" key={m.id}><ModelIcon id={m.id}/><div><strong>{m.name}</strong><small>{m.flavor} · {m.backend}</small></div><span>{m.staged?"Staged":"Missing"}</span></div>)}
     <div className="actions"><button onClick={()=>req("refresh")}>Refresh</button><button onClick={()=>open("activity")}>Activity</button></div>
   </>:<>
    <p>One workspace, {Object.keys(s.apps).length} apps. Follow a connection to open an app.</p>
    {[["Direct an agent","crew","plugins","notebook","activity"],["Check a result","lab","receipts","training"],["Develop a draft","chat","threads","artifact","dream"],["Look up data","sips","memory","grove"],["Manage the desktop","center","settings"]].map(([label,...ids])=><section key={label} className="sheet"><h3>{label}</h3>
      <div className="actions flex">{ids.map(k=><button key={k} onClick={()=>open(k)}><Glyph id={k} size={24}/>{s.apps[k]}</button>)}</div></section>)}
   </>}
 </div>;
}

export function Settings({s,req,open}){
 return <div className="page"><h1>Settings</h1>
  <h3>Wallpaper</h3>
  <div className="themes">{["dusk","dawn","pine"].map(w=><button key={w} aria-pressed={s.settings.wallpaper===w} onClick={()=>req("setting",{name:"wallpaper",value:w})}><span className={"swatch "+w}/>{w}</button>)}</div>
  <div className="row"><strong>Reduce window motion</strong><button role="switch" aria-checked={s.settings.reduced} onClick={()=>req("setting",{name:"reduced",value:!s.settings.reduced})}>{s.settings.reduced?"On":"Off"}</button></div>
  <h3>Agent access</h3>
  <p>Each new task requests its own local permissions. Subagents can never inherit more access than their parent. Model requests queue on a single device.</p>
  <button onClick={()=>open("plugins")}>Manage plugins</button>
  <h3>Keyboard</h3>
  {[["Ctrl + K","Find apps"],["Ctrl + Tab","Next open window"],["Ctrl + Alt + ← / →","Tile left or right"],["Ctrl + Alt + ↑ / ↓","Maximize or restore"],["Ctrl + Alt + D","Show desktop"],["Ctrl + Alt + M","Minimize"],["Ctrl + Alt + W","Close app"],["Esc","Dismiss menus"]].map(([key,action])=><div key={key} className="row"><span>{action}</span><kbd>{key}</kbd></div>)}
  <p className="quiet">This Windows edition uses its own local profile. It cannot train, delete external files, run arbitrary commands, or connect to cloud plugins.</p>
 </div>;
}
