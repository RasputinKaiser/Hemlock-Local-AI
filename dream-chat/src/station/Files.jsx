import {ReaderButton} from "./Reader.jsx";
import React,{useEffect,useLayoutEffect,useRef,useState} from "react";
import {StoryOrigin} from "./StoryDesk.jsx";
import {Icon} from "../components/Icons.jsx";
import {clock,shortDate,models} from "./Kit.jsx";

import {ReviewForm} from "./ReviewSet.jsx";
import {RevisionDesk} from "./Revision.jsx";
import {copyName} from "./fileText.js";
import {editorSpan} from "./readerText.js";
import {replyDraft} from "./replyText.js";
import {checkedHit} from "./searchText.js";
import {FindBar,Repetition,revealText} from "./Passages.jsx";
const validName=name=>/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,55}\.(md|txt|csv|json)$/i.test(name)&&!name.includes("..");
const empty=()=>({name:"",text:"",base:0,dirty:false});
const sample={name:"harvest.csv",text:"plot,crates\nNorth,14\nEast,23\nSouth,17\nWest,10",base:0,dirty:true};
function Summary({s,req,doc,open}){
 const [column,set]=useState(doc.versions.at(-1).text.split(/\r?\n/,1)[0].split(",").at(-1).trim());
 const [result,show]=useState(null),[saved,mark]=useState(false);
 const disabled=s.disabled.includes("tables");
 const items={count:"Rows",sum:"Sum",mean:"Mean",min:"Minimum",max:"Maximum"};
 const body=result?doc.name+" · v"+result.version+"\n"+result.column+"\n"+Object.entries(items).map(([k,label])=>label+" = "+result[k]).join("\n"):"";
 return <section className="sheet">
  <div className="section-line"><h2 className="section-label">Tables · saved v{doc.versions.length}</h2><button className="as-link" onClick={()=>open("plugins")}>Plugins</button></div>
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
export function Files({s,req,open,jump,consumed}){
 const [committed,ack]=useState(null);
 const [panel,view]=useState("write"),[notice,say]=useState(""),[search,find]=useState(null);
 const form=useRef(null),text=useRef(null),prompt=useRef(null),fileName=useRef(null);
 const [intent,move]=useState(null);
 const focusRef=(ref,span=null)=>move({ref,span});
 const [copied,markCopy]=useState(null);
 const [entry,edit]=useState(()=>s.drafts.find(d=>d.id==="artifact")?.value||empty());
 const modes=useRef(null),compareButton=useRef(null),directButton=useRef(null);
 const [query,filter]=useState(""),[saving,start]=useState(false),[choice,ask]=useState(null);
 useLayoutEffect(()=>{
   if(!intent)return;
   move(null);
   if(s.focus!=="artifact"||document.querySelector(".shade,.menu-back"))return;
   if(intent.span)revealText(intent.ref,entry.text,intent.span);
   else intent.ref.current?.focus();
 },[intent,entry.text,s.focus]);
 const choose=doc=>({name:doc.name,base:doc.versions.length,text:doc.versions.at(-1).text,dirty:false});
 const update=next=>{edit(next);say("");void req("draft",{id:"artifact",value:next});};
 const load=({hit,...next})=>{
   if(hit){
     const d=s.documents.find(item=>item.name===next.name);
     if(d?.versions.length!==next.base||!checkedHit({name:d.name,text:d.versions.at(-1).text},hit)){
       ask(null);say("The matching version has changed. Search again.");focusRef(text);return;
     }
   }
   find(null);view("write");ask(null);update(next);
   focusRef(next.name?text:fileName,hit?.field==="text"?hit:null);
 };
 function change(next){if(saving)return;if(entry.dirty){ask(next);focusRef(prompt)}else load(next);}
 useEffect(()=>{
   if(!jump||saving)return;
   const d=s.documents.find(x=>x.name===jump.name);
   consumed(jump);
   if(jump.reply){
     const draft=replyDraft(s.archive,s.documents,jump.reply);
     if(draft)change(draft);
     else say("That reply is no longer available for a new draft.");
   }
   else if(jump.resume){view("write");ask(null);focusRef(entry.name?text:fileName)}
   else if(jump.hit&&(!d||d.versions.length!==jump.version)){
     say("The matching version has changed. Search again.");
   }
   else if(d){filter("");change({...choose(d),hit:jump.hit})}
   else if(jump.newFile)change(empty());
   else say("That file is no longer available.");
 },[jump,saving]);
 const doc=s.documents.find(d=>d.name.toLowerCase()===entry.name.toLowerCase());
 const newer=!!doc&&doc.versions.length!==entry.base;
 useLayoutEffect(()=>{
   // Report completion only after the committed version and enabled view
   // controls are present in the same snapshot. An immediate shortcut must work.
   if(!committed||doc?.name!==committed.name||doc.versions.length<committed.version)return;
   ack(null);start(false);say("Saved "+committed.name+" · v"+committed.version);
 },[committed,doc]);
 const focusAfterSave=useRef(false);
 useLayoutEffect(()=>{
   if(focusAfterSave.current&&!saving){
     focusAfterSave.current=false;
     if(s.focus==="artifact"&&!document.querySelector(".shade,.menu-back"))text.current?.focus({preventScroll:true});
   }
 },[saving,s.focus]);
 const suggested=s.documents.find(d=>d.name===s.suggestedFile);
 useEffect(()=>{
   if(!suggested?.story||entry.dirty||choice||saving)return;
   if(entry.name!==suggested.name||entry.base!==suggested.versions.length)update(choose(suggested));
   void req("hide-file-handoff");
 },[suggested?.name,entry.dirty,choice,saving]);
 const term=query.trim().toLowerCase();
 const visible=s.documents.filter(d=>!term||d.name.toLowerCase().includes(term)||d.versions.at(-1).text.toLowerCase().includes(term)).slice().sort((a,b)=>b.versions.at(-1).at-a.versions.at(-1).at);
 const invalid=!!entry.name&&!validName(entry.name);
 const blocked=!!choice||saving||newer||invalid||!entry.text.trim()||!entry.name.trim()||!entry.dirty;
 const clean=doc&&!entry.dirty&&!newer&&!choice&&!saving;
 const suggest=kind=>req("suggest",{source:"files",name:doc.name,version:entry.base,kind});
 const compare=doc&&(doc.versions.length>1||entry.dirty||newer);
 const showFind=()=>{
   if(choice||saving)return;
   const box=text.current;
   const selected=box?.value.slice(box.selectionStart,box.selectionEnd);
   const keep=selected&&selected.length<=1200&&!/[\r\n]/.test(selected);
   view("write");find({value:keep?selected:search?.value||"",start:keep?box.selectionStart:null});
 };
 const showSpan=span=>{view("write");find(null);focusRef(text,span);};
 useLayoutEffect(()=>{
   if(s.focus!=="artifact")return;
   const onSave=e=>{
     if(e.defaultPrevented||e.isComposing||e.shiftKey||document.querySelector(".shade,.menu-back"))return;
     if(e.altKey&&!e.ctrlKey&&!e.metaKey&&/^[1-4]$/.test(e.key)){
       const button=modes.current?.children[Number(e.key)-1];
       if(!button)return;
       e.preventDefault();
       if(button.disabled){say("Save and open the latest version first.");return}
       button.focus();button.click();return;
     }
     if(e.altKey||!(e.ctrlKey||e.metaKey))return;
     if(e.key.toLowerCase()==="f"){e.preventDefault();showFind();return}
     if(e.key.toLowerCase()!=="s")return;
     e.preventDefault();
     if(panel!=="write"){view("write");focusRef(text);say("Review the draft before saving.");return}
     if(!blocked)form.current?.requestSubmit();
     else if(!entry.dirty)say("No unsaved changes.");
     else if(invalid||!entry.name)focusRef(fileName);
     else say(newer?"Resolve the newer version before saving.":"Check the draft before saving.");
   };
   window.addEventListener("keydown",onSave);
   return()=>window.removeEventListener("keydown",onSave);
 },[s.focus,panel,blocked,invalid,newer,entry,choice,saving,search]);
 async function save(e){
   e.preventDefault();if(blocked)return;
   start(true);
   const r=await req("tool",{command:"files.write",input:{name:entry.name,base:entry.base,text:entry.text}});
   if(r){update({...entry,name:r.name,base:r.version,dirty:false});focusAfterSave.current=true;ack(r);}
   else {say("Save failed. Your draft is still here.");start(false)}
 }
 return <div className="page files">
  <div className="page-head"><div><h1>Files</h1><small>{s.documents.length} of 64 files · local workspace</small></div>
    <div className="actions flex">{clean&&<button onClick={()=>suggest("review")}>Ask an agent</button>}<button disabled={saving} onClick={()=>change({...sample,name:s.documents.some(d=>d.name.toLowerCase()===sample.name)?copyName(sample.name,s.documents):sample.name})}>Try sample CSV</button>
    <button disabled={saving} onClick={async()=>{const draft=await req("choose-file");if(draft)change(draft);}}>Import text</button>
    <button disabled={saving} onClick={()=>change(empty())}><Icon name="plus" size={15}/>New file</button></div>
  </div>
  {suggested&&<div className="sheet open-measurements" role="status">
    <div className="section-line"><div><strong>{suggested.story?"Story from Model Lab":"Saved by Test Lab"}</strong><small>{suggested.name} · local copy</small></div>
     <div className="actions"><button onClick={()=>req("hide-file-handoff")}>Dismiss</button>
      <button className="primary" onClick={()=>{change(choose(suggested));req("hide-file-handoff");}}>{suggested.story?"Open story":"Open CSV"}</button></div></div></div>}
  {choice&&<div className="sheet file-ask" role="region" aria-label="Unsaved changes"><p role="alert">Discard your unsaved changes to open {choice.name||"a new file"}?</p>
   <div className="actions"><button ref={prompt} className="primary" onClick={()=>{ask(null);view("write");focusRef(text)}}>Keep editing</button>
   <button onClick={()=>load(choice)}>Discard draft</button></div></div>}
  <div className="file-panes">
    <nav className="file-index" aria-label="Saved files"><input type="search" placeholder="Search name or text…" aria-label="Search files" value={query} onChange={e=>filter(e.target.value)}/>
      <div className="file-list">{visible.map(d=><button disabled={saving} key={d.name} aria-pressed={d===doc} onClick={()=>change(choose(d))}>
        <strong>{d.name}</strong><small>v{d.versions.length} · {shortDate(d.versions.at(-1).at)} {clock(d.versions.at(-1).at)}</small>
       </button>)}</div>
      <span className="launcher-read" role="status">{visible.length} files found</span>
      {!visible.length&&<p className="quiet">{query?"No matching files":"Create a draft here or ask an agent to save a file."}</p>}
    </nav>
    <section>
     {doc?.originChecked&&entry.base>0&&<StoryOrigin key={doc.name} doc={doc} entry={entry}/>}
     {doc&&<div className="file-modes" ref={modes} role="group" aria-label="File view" aria-description="Use Alt and 1, 2, 3 or 4 to choose a view.">
       <button title="Alt + 1" aria-keyshortcuts="Alt+1" aria-pressed={panel==="write"} onClick={()=>view("write")}>Editor</button>
       <button title="Alt + 2" aria-keyshortcuts="Alt+2" aria-pressed={panel==="versions"} onClick={()=>view("versions")}>{compare?"Compare":"History"} · {doc.versions.length}</button>
       <button title="Alt + 3" aria-keyshortcuts="Alt+3" aria-pressed={panel==="check"} disabled={!clean} onClick={()=>view("check")}>Check repeats</button>
       <button title="Alt + 4" aria-keyshortcuts="Alt+4" aria-pressed={["agent","readers","direct"].includes(panel)} disabled={!clean} onClick={()=>view("agent")}>Agent review</button>
     </div>}
     {doc&&panel==="check"&&(clean?<Repetition req={req} doc={doc} select={showSpan}/>:<p role="status">Open the latest saved version before checking repeats.</p>)}
     {doc&&panel==="versions"&&<RevisionDesk key={doc.name+":"+doc.versions.length+":"+entry.base} doc={doc} entry={entry} blocked={saving||!!choice} restore={change}/>}
     {doc&&panel==="agent"&&<section className="file-review">
       <h2>Review {doc.name} · v{entry.base}</h2>
       {clean?<><p>Choose a single task or compare independent reviews. You can adjust the question before you approve.</p>
       <div className="file-options">
        <button onClick={()=>suggest("review")}><strong>Check the writing</strong><span>Read v{entry.base} and look for repeated passages.</span></button>
        <button disabled={entry.base<2} onClick={()=>suggest("compare")}><strong>Compare versions</strong><span>{entry.base<2?"Save a second version first.":"Read this file’s history and explain the latest change."}</span></button>
        <button onClick={()=>suggest("edit")}><strong>Suggest one change</strong><span>Read v{entry.base}. Review the exact replacement before saving.</span></button>
        <button ref={directButton} onClick={()=>view("direct")}><strong>Read directly</strong><span>Attach a short draft to one question. Each reader gets one call and no tools.</span></button>
        <button ref={compareButton} onClick={()=>view("readers")}><strong>Compare reviews</strong><span>Ask two or three models about the same file, or one model about several files.</span></button>
       </div><small>Each reviewer can read one file. No delegation or access to other apps.</small></>:<p role="status">Open the latest saved version before sharing.</p>}
     </section>}
     {doc&&["readers","direct"].includes(panel)&&(clean?<ReviewForm {...{s,doc,req,open}} initial={panel} back={()=>{view("agent");focusRef(panel==="direct"?directButton:compareButton)}}/>:
       <p role="status">Open the latest saved version before starting reviews.</p>)}
     {search&&(panel==="write"||!doc)&&<FindBar search={search} entry={entry} box={text} busy={saving||!!choice} change={update} close={()=>{find(null);focusRef(text)}}/>}
     <form ref={form} hidden={panel!=="write"&&!!doc} onSubmit={save}>
      <div className="section-line file-find flex">
       <label className="file-caption" htmlFor="file-name">File name</label>
       {entry.text&&<ReaderButton text={entry.text} title={entry.name||"Untitled file"}
         source={entry.dirty||!entry.base?"Files · Unsaved draft":"Files · Version "+entry.base}
         disabled={!!choice||saving}
         selection={()=>editorSpan(entry.text,text.current.selectionStart,text.current.selectionEnd)}
         onLocate={span=>focusRef(text,span)}/>}
       <button type="button" aria-expanded={!!search} disabled={!!choice||saving} className="as-link" aria-keyshortcuts="Control+f" onClick={()=>search?find(null):showFind()}>
        <Icon name="search" size={14}/> {search?"Close find":"Find & replace"}</button>
      </div>
      <input ref={fileName} id="file-name" aria-label="File name" aria-invalid={invalid} aria-describedby="file-rules" value={entry.name} disabled={saving} maxLength={60} placeholder="notes.md" onChange={e=>update({...entry,name:e.target.value,base:0,dirty:true})}/>
      <small id="file-rules" className={invalid?"file-invalid":""}>{invalid?"Start with a letter or digit. Use letters, numbers, spaces, hyphens, underscores or single dots. End with .md, .txt, .csv or .json.":".md, .txt, .csv or .json"}</small>
      <textarea ref={text} data-code={/\.(json|csv)$/i.test(entry.name)} className="file-text" aria-label="File content" placeholder="Write plain text, Markdown, JSON or CSV…" required value={entry.text} disabled={saving} rows={10} maxLength={12000} onChange={e=>update({...entry,text:e.target.value,dirty:true})} spellCheck="false"/>
      {newer&&<div className="message file-conflict"><p role="alert">{doc.name} is now at v{doc.versions.length}. Your {entry.dirty?"draft":"open version"} is unchanged.</p>
        <div className="actions flex"><button type="button" onClick={()=>view("versions")}>Compare changes</button>
         {entry.dirty&&<button type="button" onClick={()=>{update({...entry,name:copyName(entry.name,s.documents),base:0});focusRef(fileName)}}>Rename a copy</button>}
         <button type="button" onClick={()=>change(choose(doc))}>Open latest</button></div></div>}
      <div className="section-line flex"><small>{entry.dirty?"Draft":entry.base?"Saved · v"+entry.base:"New file"} · {entry.text.length} / 12,000</small>
        {doc&&<button type="button" className="as-link" title="Jump to Editor, History, Check repeats and Agent review" onClick={()=>modes.current?.querySelector("button")?.focus()}>File views ↑</button>}
        <button aria-keyshortcuts="Control+s" className="primary" disabled={blocked}>{saving?"Saving…":entry.base?"Save version":"Save file"}</button></div>
     </form>
     <div role="status" className="file-notice">{notice||(!choice&&newer&&panel!=="write"?"A newer saved version is available.":"")}</div>
     {clean&&panel==="write"&&<div className="section-line flex">
       <button className="as-link ex-file" disabled={saving||!!choice} onClick={()=>req("experiment",{op:"select",source:{kind:"file",key:doc.name,revision:entry.base}})}>Review v{entry.base} in Experiments →</button>
       <button className="as-link" onClick={async()=>{
        if(await req("save-copy",{name:doc.name,version:entry.base}))markCopy(doc.name+":"+entry.base);
       }}>Export .txt copy…</button>
       {copied===doc.name+":"+entry.base&&<small>Copy saved</small>}
     </div>}
     {panel==="write"&&doc&&/\.csv$/i.test(doc.name)&&<Summary key={doc.name+":"+doc.versions.length} {...{s,doc,req,open}}/>}
    </section>
  </div>
  <p className="quiet">Files are stored as text in this local profile. Use .txt, .md, .json or .csv. No file paths or executable content. Each save adds a new version.</p>
 </div>;
}
