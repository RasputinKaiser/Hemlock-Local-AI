import React,{useEffect,useState} from "react";
import {StoryOrigin} from "./StoryDesk.jsx";
import {Icon} from "../components/Icons.jsx";
import {clock,shortDate,models} from "./Kit.jsx";

const empty=()=>({name:"",text:"",base:0,dirty:false});
const sample={name:"harvest.csv",text:"plot,crates\nNorth,14\nEast,23\nSouth,17\nWest,10",base:0,dirty:true};
function Summary({s,req,doc,open}){
 const [column,set]=useState(doc.versions.at(-1).text.split(/\r?\n/,1)[0].split(",").at(-1).trim());
 const [result,show]=useState(null),[saved,mark]=useState(false);
 const disabled=s.disabled.includes("tables");
 const items={count:"Rows",sum:"Sum",mean:"Mean",min:"Minimum",max:"Maximum"};
 const body=result?doc.name+" · v"+result.version+"\n"+result.column+"\n"+Object.entries(items).map(([k,label])=>label+" = "+result[k]).join("\n"):"";
 return <section className="sheet">
  <div className="section-line"><h3>Tables · saved v{doc.versions.length}</h3><button className="as-link" onClick={()=>open("plugins")}>Plugins</button></div>
  <form className="section-line" onSubmit={async e=>{e.preventDefault();mark(false);show(await req("tool",{command:"tables.stats",input:{name:doc.name,column}}));}}>
    <input required maxLength={160} value={column} aria-label="Numeric column" onChange={e=>{set(e.target.value);show(null);}}/>
    <button className="primary" disabled={!column.trim()||disabled}>{disabled?"Plugin off":"Summarize"}</button>
  </form>
  {!result?<small>Enter an exact column name. Each value must be a number. Up to 300 data rows.</small>:<>
    <div className="table-metrics">{Object.entries(items).map(([k,label])=><div key={k}><small>{label}</small><strong>{Number(result[k].toPrecision(8))}</strong></div>)}</div>
    <button onClick={async()=>{if(saved)open("notebook");else if(await req("tool",{command:"notebook.add",input:{title:"Summary · "+doc.name,body}}))mark(true);}}>{saved?"Open Notebook":"Save summary to Notebook"}</button>
  </>}
 </section>;
}

// A draft has a stable base revision. Observing a newer version cannot silently
// rebase an unfinished human edit. Copies retain every previous version.
export function Files({s,req,open}){
 const [copied,markCopy]=useState(null);
 const [entry,edit]=useState(()=>s.drafts.find(d=>d.id==="artifact")?.value||empty());
 const [query,filter]=useState(""),[saving,start]=useState(false),[choice,ask]=useState(null);
 const choose=doc=>({name:doc.name,base:doc.versions.length,text:doc.versions.at(-1).text,dirty:false});
 const update=next=>{edit(next);void req("draft",{id:"artifact",value:next});};
 function change(next){if(entry.dirty)ask(next);else update(next);}
 const doc=s.documents.find(d=>d.name.toLowerCase()===entry.name.toLowerCase());
 const newer=!!doc&&doc.versions.length!==entry.base;
 const suggested=s.documents.find(d=>d.name===s.suggestedFile);
 useEffect(()=>{
   if(!suggested?.story||entry.dirty||choice||saving)return;
   if(entry.name!==suggested.name||entry.base!==suggested.versions.length)update(choose(suggested));
   void req("hide-file-handoff");
 },[suggested?.name,entry.dirty,choice,saving]);
 const visible=s.documents.filter(d=>d.name.toLowerCase().includes(query.toLowerCase())).slice().sort((a,b)=>b.versions.at(-1).at-a.versions.at(-1).at);
 async function save(e){
   e.preventDefault();if(saving||newer)return;
   start(true);
   const r=await req("tool",{command:"files.write",input:{name:entry.name,base:entry.base,text:entry.text}});
   if(r)update({...entry,name:r.name,base:r.version,dirty:false});
   start(false);
 }
 return <div className="page files">
  <div className="page-head"><div><div className="eyebrow">Private workspace · {s.documents.length} / 64 files</div><h1>Files</h1></div>
    <div className="actions flex">{doc&&<button onClick={()=>req("suggest",{source:"files",name:doc.name})}>Ask an agent</button>}<button onClick={()=>change({...sample,name:s.documents.some(d=>d.name==="harvest.csv")?"harvest-copy.csv":sample.name})}>Try sample CSV</button>
    <button disabled={saving} onClick={async()=>{const draft=await req("choose-file");if(draft)change(draft);}}>Import text</button>
    <button onClick={()=>change(empty())}><Icon name="plus" size={15}/>New file</button></div>
  </div>
  {suggested&&<div className="sheet open-measurements" role="status">
    <div className="section-line"><div><strong>{suggested.story?"Story from Model Lab":"Saved by Test Lab"}</strong><small>{suggested.name} · local copy</small></div>
     <div className="actions"><button onClick={()=>req("hide-file-handoff")}>Dismiss</button>
      <button className="primary" onClick={()=>{change(choose(suggested));req("hide-file-handoff");}}>{suggested.story?"Open story":"Open CSV"}</button></div></div></div>}
  {choice&&<div className="sheet" role="status"><p>You have an unsaved draft. Open the other file and discard this draft?</p>
   <div className="actions"><button className="primary" onClick={()=>ask(null)}>Keep editing</button>
   <button onClick={()=>{update(choice);ask(null);}}>Discard draft</button></div></div>}
  <div className="file-panes">
    <aside><input placeholder="Find files…" aria-label="Search files" value={query} onChange={e=>filter(e.target.value)}/>
      <div className="file-list">{visible.map(d=><button key={d.name} aria-pressed={d===doc} onClick={()=>change(choose(d))}>
        <strong>{d.name}</strong><small>v{d.versions.length} · {shortDate(d.versions.at(-1).at)} {clock(d.versions.at(-1).at)}</small>
       </button>)}</div>
      {!visible.length&&<p className="quiet">{query?"No matching files":"Create a draft here or ask an agent to save a file."}</p>}
    </aside>
    <section>
     {doc?.originChecked&&entry.base>0&&<StoryOrigin key={doc.name} doc={doc} entry={entry}/>}
     <form onSubmit={save}>
      <input aria-label="File name" value={entry.name} disabled={saving} maxLength={60} placeholder="notes.md" onChange={e=>update({...entry,name:e.target.value,base:0,dirty:true})}/>
      <textarea className="file-text" aria-label="File content" placeholder="Write plain text, Markdown, JSON or CSV…" required value={entry.text} disabled={saving} rows={10} maxLength={12000} onChange={e=>update({...entry,text:e.target.value,dirty:true})} spellCheck="false"/>
      {newer&&<div className="message">A file with this name is at v{doc.versions.length}. Change the name to save a copy, or <button className="as-link" type="button" onClick={()=>change(choose(doc))}>open the latest version</button>.</div>}
      <div className="section-line"><small>{entry.dirty?"Draft":entry.base?"Saved · v"+entry.base:"New file"} · {entry.text.length} / 12,000</small>
        <button className="primary" disabled={!!choice||saving||newer||!entry.text.trim()||!entry.name.trim()||!entry.dirty}>{entry.base?"Save version":"Save file"}</button></div>
     </form>
     {doc&&!entry.dirty&&!newer&&<div className="section-line">
       <button className="as-link ex-file" disabled={saving||!!choice} onClick={()=>req("experiment",{op:"select",source:{kind:"file",key:doc.name,revision:entry.base}})}>Review v{entry.base} in Experiments →</button>
       <button className="as-link" onClick={async()=>{
        if(await req("save-copy",{name:doc.name,version:entry.base}))markCopy(doc.name+":"+entry.base);
       }}>Export .txt copy…</button>
       {copied===doc.name+":"+entry.base&&<small>Copy saved</small>}
     </div>}
     {doc&&/\.csv$/i.test(doc.name)&&<Summary key={doc.name+":"+doc.versions.length} {...{s,doc,req,open}}/>}
     {doc&&<details><summary>Version history · {doc.versions.length}</summary>
       {doc.versions.slice().reverse().map((v,i)=><details key={doc.versions.length-i}>
         <summary>v{doc.versions.length-i} · {models[v.source]||v.source} · {shortDate(v.at)} {clock(v.at)}</summary>
         <pre>{v.text}</pre>
         <button onClick={()=>change({name:doc.name,text:v.text,base:doc.versions.length,dirty:true})}>Use as a new draft</button>
       </details>)}
     </details>}
    </section>
  </div>
  <p className="quiet">Files are stored as text in this local profile. Use .txt, .md, .json or .csv. No file paths or executable content. Each save adds a new version.</p>
 </div>;
}
