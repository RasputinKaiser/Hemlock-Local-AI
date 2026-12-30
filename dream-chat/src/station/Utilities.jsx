import React,{useState,useEffect,useRef,useLayoutEffect} from "react";
import {Glyph,ModelIcon,models,clock,shortDate} from "./Kit.jsx";
import {Icon} from "../components/Icons.jsx";
import {live} from "./Agents.jsx";
import {CommandGuide} from "./CommandGuide.jsx";

function SaveNote({req,title,body,onSaved}){
 const [ack,done]=useState(null),[busy,lock]=useState(false);
 const sent=ack&&ack.title===title&&ack.body===body?ack.id:null;
 async function save(){
   if(busy)return;
   lock(true);
   const note=await req("tool",{command:"notebook.add",input:{title,body}});
   lock(false);
   if(note){done({id:note.id,title,body});onSaved?.(note);}
 }
 return <button type="button" className="primary" onClick={save} disabled={!title.trim()||!body.trim()||!!sent||busy}>
   <Icon name={sent?"check":"plus"} size={15}/>{busy?"Saving…":sent?"Added · "+sent:"Save note"}</button>;
}
export function Notebook({s,req,open,id,jump,consumed}){
 const stored=s.drafts.find(d=>d.id===id)?.value;
 const [title,name]=useState(stored?.title||""),[body,write]=useState(stored?.body||""),[query,search]=useState("");
 const [draft,setDraft]=useState(!!stored?.draft);
 useEffect(()=>{void req("draft",{id,value:{title,body,draft}});},[req,id,title,body,draft]);
 const [target,highlight]=useState(null),[notice,say]=useState(""),[replace,ask]=useState(null);
 const titleBox=useRef(null),list=useRef(null),warning=useRef(null);
 const draftRef=useRef(null);draftRef.current={title,body};
 function showDraft(){
   setDraft(true);
   requestFocus({field:"title"});
 }
 function writeCopy(n){
   ask(null);name(n.title);write(n.body);showDraft();
 }
 const [requested,requestFocus]=useState(null);
 function locate(key){
   search("");highlight(key);requestFocus({key});
 }
 useLayoutEffect(()=>{
   if(!requested||s.focus!==id)return;
   if(requested.field){
     const node=requested.field==="title"?titleBox.current:warning.current;
     if(node){node.focus();requestFocus(null)}
     return;
   }
   // A successful save returns before the next throttled snapshot. Focus the
   // matching node only after React commits the new note, once per request.
   if(!s.notes.some(n=>n.id===requested.key))return;
   const article=Array.from(list.current?.querySelectorAll("[data-note]")||[])
    .find(node=>node.dataset.note===String(requested.key));
   requestFocus(null);
   if(article){article.focus({preventScroll:true});article.scrollIntoView({block:"nearest"})}
   else say("Saved in Notebook. Pin the note or add it to review to see it here.");
 },[requested,s.notes,s.focus,id,draft,replace]);
 useEffect(()=>{
   if(!jump)return;
   consumed(jump);
   if(jump.note)locate(jump.note);
   else if(jump.newNote)showDraft();
 },[jump]);
 const filter=id==="memory"?s.pinned:id==="dream"?s.reviewed:null;
 const notes=s.notes.filter(n=>(!filter||filter.includes(n.id))&&(!query||(n.title+" "+n.body).toLowerCase().includes(query.toLowerCase()))).reverse();
 const info={notebook:"Save a new version to keep the original intact.",memory:"Only notes you pin appear here.",artifact:"Inspect local drafts as plain text. Make a copy to revise a draft.",
    dream:"Candidates you selected for manual review. Nothing here feeds a model automatically. Training is unavailable in this desktop."};
 return <div className="page notebook" ref={list}>
   <div className="page-head"><h1>{id==="dream"?"Review queue":s.apps[id]}</h1><button onClick={()=>draft?setDraft(false):showDraft()}><Icon name="plus" size={15}/>{draft?"Hide draft":title||body?"Resume draft":"New note"}</button></div>
   {draft&&<section className="composer">
    <input ref={titleBox} aria-label="Note title" maxLength="90" value={title} onChange={e=>name(e.target.value)} placeholder="Note title"/>
    <textarea aria-label="Note body" maxLength="1800" value={body} onChange={e=>write(e.target.value)} rows={6} placeholder="Write a note…"/>
    <div className="section-line"><small>{body.length} / 1,800</small><SaveNote req={req} title={title} body={body} onSaved={n=>{
      say("Saved note "+n.id+".");
      if(draftRef.current.title!==title||draftRef.current.body!==body){say("Note "+n.id+" saved. Newer edits are still in the draft.");return}
      setDraft(false);name("");write("");ask(null);locate(n.id);
    }}/></div>
   </section>}
   <span role="status" className="quiet">{notice}</span>
   {replace&&<div className="draft-choice" tabIndex={-1} ref={warning} role="group" aria-label="Unfinished note">
     <strong>Replace your unfinished note with a copy of “{replace.title}”?</strong>
     <div className="actions flex"><button onClick={()=>{ask(null);showDraft()}}>Keep my draft</button>
     <button onClick={()=>writeCopy(replace)}>Replace draft</button></div>
   </div>}
   <input type="search" placeholder="Search notes…" aria-label="Search notes" value={query} onChange={e=>{search(e.target.value);highlight(null);say("")}}/>
   <p className="quiet">{info[id]}</p>
   {notes.map(n=><article className="sheet" data-note={n.id} data-highlight={target===n.id} tabIndex={-1} aria-label={n.title} key={n.id}>
     <div className="section-line"><strong>{n.title}</strong><small>№ {n.id}</small></div>
     <pre dir="auto">{n.body}</pre>
     <div className="actions flex">
      {target===n.id&&!draft&&!title&&!body&&<button className="as-link" onClick={showDraft}>Write another</button>}
      <button aria-pressed={s.pinned.includes(n.id)} onClick={()=>req("pin",{id:n.id})}>{s.pinned.includes(n.id)?"Unpin":"Pin to Memory"}</button>
      {(id==="memory"||id==="dream")&&<button className="as-link ex-note" onClick={()=>req("experiment",{op:"select",source:{kind:id==="memory"?"memory":"queue",key:n.id,revision:1}})}>Start experiment →</button>}
      <button className="as-link" onClick={()=>{if(title||body){ask(n);requestFocus({field:"replace"})}else writeCopy(n)}}>Revise copy</button>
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
export function Plugins({s,req,open,jump,consumed}){
 const [chosen,pick]=useState("calculator");
 return <div className="page">
  <div className="page-head"><h1>Plugins</h1><span className="stamp">Local only</span></div>
  <p className="quiet">People and agents use the same tools. Disabling a plugin also blocks the next call from a running task.</p>
  {Object.entries(s.plugins).map(([k,p])=><div key={k} className="row">
   <button className="plain grow" onClick={()=>{pick(k);if(k!=="calculator")open(k==="physics"?"grove":k==="tables"?"artifact":"sips");}}>
     <strong>{p.name}</strong><small>{p.description}</small></button>
   <button role="switch" aria-label={p.name} aria-checked={!s.disabled.includes(k)} onClick={()=>req("enable",{plugin:k,enabled:s.disabled.includes(k)})}>{s.disabled.includes(k)?"Off":"On"}</button>
  </div>)}
  {chosen==="calculator"&&<><h2 className="section-label">Calculator</h2><Calculator s={s} req={req}/></>}
  <CommandGuide {...{s,req,jump,consumed}}/>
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
   {last&&<section className="sheet"><h2 className="section-label">Latest · {last.experiment}</h2>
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
   {id==="receipts"&&<><h2 className="section-label">Test runs</h2>
    {s.reports.map(r=><button className="row full" disabled={r.state!=="recorded"} onClick={()=>req("select-report",{id:r.id})} key={r.id}>
     <span>{shortDate(r.started)} · {clock(r.started)}<small>{r.id.slice(0,16)}</small></span><strong>{r.state}</strong></button>)}
    <p className="quiet">Completed receipts are rechecked in Test Lab. Incomplete runs carry no score.</p></>}
   <h2 className="section-label">Local activity</h2>
   {!s.events.length&&<div className="empty">No actions recorded in this profile.</div>}
   {s.events.slice().reverse().map((e,i)=><details key={e.at+"-"+i}>
    <summary>{clock(e.at)} · {e.action} · {e.result}</summary>
    <strong>{e.source}</strong><pre>{e.detail}</pre></details>)}
 </div>;
}
function WorkQueue({s,req,open}){
 const current=s.agentPool.filter(live);
 const pending=current.filter(t=>t.review);
 const drafts=s.drafts.filter(d=>d.id==="artifact"?d.value?.dirty:
   ["notebook","memory","dream"].includes(d.id)&&(d.value?.title||d.value?.body));
 const files=s.documents.slice().sort((a,b)=>b.versions.at(-1).at-a.versions.at(-1).at).slice(0,4);
 return <>
  <div className="work-summary">
   <div><span className="eyebrow">Local workspace</span>
     <h2>{pending.length?pending.length+(pending.length===1?" request needs":" requests need")+" review":
          current.length?current.length+(current.length===1?" task in progress":" tasks in progress"):"Ready for a task"}</h2>
     <small>{s.mode==="idle"?"No model running in this workspace.":"Local session · "+s.mode}</small></div>
    <button className="primary" onClick={()=>open("crew",pending.length?{review:true}:undefined)}>{pending.length?"Review requests":"Open Agents"}</button>
  </div>
  {current.map(t=><button key={t.id} className="row full work-link" onClick={()=>open("crew",t.review?{review:true}:undefined)}>
    <ModelIcon id={t.agent}/><div><strong>{models[t.agent]}{t.parent?" · subagent":""}</strong>
    <small>{t.review?"Review "+t.review.action.command:t.phase}</small></div><Icon name="chevronRight" size={15}/></button>)}
  {drafts.length>0&&<><h2 className="section-label">Resume a draft</h2>{drafts.map(d=>
    <button key={d.id} className="row full work-link" onClick={()=>open(d.id,d.id==="artifact"?{resume:true}:{newNote:true})}>
      <Glyph id={d.id} size={30}/><div><strong>{d.value.name||d.value.title||"Untitled"}</strong>
      <small>{s.apps[d.id]} · unsaved</small></div><Icon name="chevronRight" size={15}/></button>)}</>}
  <div className="page-head work-heading"><h2 className="section-label">Recent files</h2>
   <button className="as-link" onClick={()=>open("artifact")}>All files <Icon name="chevronRight" size={14}/></button></div>
  {files.map(d=><button className="row full work-link" key={d.name} onClick={()=>open("artifact",{name:d.name})}>
     <Glyph id="artifact" size={30}/><div><strong>{d.name}</strong><small>v{d.versions.length} · {shortDate(d.versions.at(-1).at)} · {clock(d.versions.at(-1).at)}</small></div>
     <Icon name="chevronRight" size={15}/></button>)}
  {!files.length&&<p className="quiet">Files you save here will appear in this list.</p>}
  <div className="actions flex"><button onClick={()=>open("artifact",{newFile:true})}>New file</button>
    <button onClick={()=>open("notebook",{newNote:true})}>Write a note</button>
    <button onClick={()=>open("plugins",{catalog:true})}>Agent commands</button></div>
  <h2 className="section-label">Models on this PC</h2>
  {s.catalog.map(m=><div className="row" key={m.id}><ModelIcon id={m.id}/><div><strong>{m.name}</strong>
    <small>{m.flavor} · {m.backend}</small></div><span>{m.staged?"Staged":"Missing"}</span></div>)}
  <div className="actions flex"><button onClick={()=>req("refresh")}>Refresh</button>
    <button onClick={()=>open("activity")}>Activity</button><button onClick={()=>open("map")}>App Map</button></div>
 </>;
}

export function Control({s,open,req,id}){
 return <div className="page">
   <h1>{s.apps[id]}</h1>
   {id==="center"?<WorkQueue {...{s,req,open}}/>:<>
    <p>One workspace, {Object.keys(s.apps).length} apps. Follow a connection to open an app.</p>
    {[["Direct an agent","crew","plugins","notebook","activity"],["Check a result","lab","receipts","training"],["Develop a draft","chat","threads","artifact"],["Study a model","weights","dream"],["Look up data","sips","memory","grove"],["Manage the desktop","center","settings"]].map(([label,...ids])=><section key={label} className="sheet"><h2 className="section-label">{label}</h2>
      <div className="actions flex">{ids.map(k=><button key={k} onClick={()=>open(k)}><Glyph id={k} size={24}/>{s.apps[k]}</button>)}</div></section>)}
   </>}
 </div>;
}

const shortcuts=[
 ["Find apps and shortcuts","Ctrl + K"],["Search shortcuts","Ctrl + Shift + P"],["Review pending changes","Ctrl + Shift + R"],
 ["New file or note in the current app","Ctrl + N"],["Files views from Editor to Agent review","Alt + 1 through 4"],["Search saved files and notes","Ctrl + Shift + F"],
 ["Cycle app, Dock and system bar","F6"],["Cycle regions in reverse","Shift + F6"],
 ["Request a run from the task or chat box","Ctrl + Enter"],["Next open window","Ctrl + Tab"],["Previous open window","Ctrl + Shift + Tab"],
 ["Find a tool on the Model Lab home screen","Ctrl + F"],["Compare edits views","Alt + 1 through 4"],["Back from Compare edits","Alt + ←"],
 ["Save in Files","Ctrl + S"],["Find and replace in Files","Ctrl + F"],["Next or previous match","F3 / Shift + F3"],["Increase or reduce app size","Ctrl + + / −"],["Reset app size","Ctrl + 0"],
 ["Tile left or right","Ctrl + Alt + ← / →"],["Maximize or restore","Ctrl + Alt + ↑ / ↓"],
 ["Show desktop or restore","Ctrl + Alt + D"],["Minimize","Ctrl + Alt + M"],
 ["Close app","Ctrl + Alt + W"],["Dismiss menus","Esc"],["Show this guide","F1"]
];
export function Settings({s,req,open,jump,consumed}){
 const display=useRef(null),keyboard=useRef(null);
 useLayoutEffect(()=>{
   if(!jump)return;
   consumed(jump);
   const el=jump.keyboard?keyboard:display;
   el.current?.focus({preventScroll:true});el.current?.scrollIntoView({block:"start"});
 },[jump]);
 return <div className="page settings-page"><h1>Settings</h1>
  <h2 tabIndex={-1} ref={display}>Display and motion</h2>
  <label className="row"><strong>App size</strong>
    <select aria-label="App size" value={s.settings.scale} onChange={e=>req("setting",{name:"scale",value:Number(e.target.value)})}>
      {[100,115,130,150,175,200].map(n=><option key={n} value={n}>{n}%</option>)}
    </select></label>
  <small>Scales app contents. Use Ctrl + 0 to return to 100%.</small>
  {[["contrast","Higher contrast"],["reduced","Reduce window motion"]].map(([key,label])=>
    <div key={key} className="row"><strong>{label}</strong>
     <button role="switch" aria-label={label} aria-checked={s.settings[key]}
      onClick={()=>req("setting",{name:key,value:!s.settings[key]})}>{s.settings[key]?"On":"Off"}</button></div>)}
  <small>HemlockOS also follows system requests for reduced motion.</small>
  <h2>Wallpaper</h2>
  <div className="themes">{["dusk","dawn","pine"].map(w=><button key={w} aria-pressed={s.settings.wallpaper===w} onClick={()=>req("setting",{name:"wallpaper",value:w})}><span className={"swatch "+w}/>{w}</button>)}</div>
  <h2>Agent access</h2>
  <p>Each task requests its own permissions. Subagents can only use access their parent has. The local models share one device.</p>
  <div className="actions flex"><button onClick={()=>open("plugins")}>Manage plugins</button>
    <button onClick={()=>open("plugins",{catalog:true})}>Agent commands</button></div>
  <h2 tabIndex={-1} ref={keyboard}>Keyboard shortcuts</h2>
  <p className="quiet">In the Dock, use Left and Right to move between apps. Home and End jump to the first and last Dock items. Use Shift + F10 for window actions. On a resize handle, press Enter to choose an edge, then use arrows to resize. Hold Shift for larger steps.</p>
  <dl className="key-guide">{shortcuts.map(([action,key])=><div key={key} className="row"><dt>{action}</dt><dd><kbd>{key}</kbd></dd></div>)}</dl>
  <p className="quiet">This Windows edition uses its own local profile. It cannot train, delete external files, run arbitrary commands, or connect to cloud plugins.</p>
 </div>;
}
