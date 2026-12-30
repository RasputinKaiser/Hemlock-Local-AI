import React,{useRef,useState} from "react";
import {Icon} from "../components/Icons.jsx";
import {appPairs,pairLabel} from "./appPairs.js";
import {META,Glyph,models,clock,shortDate} from "./Kit.jsx";
import {literalSearch,excerpt} from "./searchText.js";
import "./savedSearch.css";

const modes={apps:"Apps",workspace:"Files & notes",actions:"Shortcuts",threads:"Threads"};
const prompts={apps:"Find an app",workspace:"Find a saved file or note",actions:"Find a shortcut",threads:"Find a task or reply"};
const shortcuts=[
 ["artifact","New file","Write a local document",{newFile:true}],
 ["notebook","Write a note","Start or resume a draft",{newNote:true}],
 ["crew","Review agent requests","Inspect pending changes",{review:true}],
 ["plugins","Find an agent command","Check the required access",{catalog:true}],
 ["weights","Open Model Lab","Explore model behavior"],
 ["dream","Open Experiments","Check local evidence"],
 ["settings","Display and motion","Text size, contrast and motion",{display:true}],
 ["settings","Keyboard shortcuts","Navigate without a mouse",{keyboard:true}],
 ["chat","Unsent messages","Resume a chat draft · Ctrl + Shift + M",{unsent:true}],
];
const includes=(value,term)=>value.toLowerCase().includes(term);
function results(s,mode,phrase){
 const term=phrase.toLowerCase();
 if(mode==="apps")return Object.entries(s.apps)
  .filter(([id,label])=>includes(label+" "+META[id][2]+" "+id,term))
  .map(([id,label])=>({id,label,key:id,meta:({closed:"",minimized:"Minimized"})[s.windows[id].state]??"Open"}));
 if(mode==="actions")return [...shortcuts,
   ["center","Open Command Center","Start work and choose an app pair"],
   ...appPairs.map(([a,b,detail])=>[a,pairLabel(s,[a,b]),"Pair · "+detail,{pair:{action:"start",apps:[a,b]}}]),
   ...s.pair?[["center","Switch paired apps",pairLabel(s,s.pair.apps),{pair:{action:"switch"}}],
              ["center","Undo pair","Restore window sizes",{pair:{action:"undo"}}]]:[]
 ].filter(([id,label,info])=>includes(label+" "+info+" "+s.apps[id],term))
  .map(([id,label,meta,jump])=>({id,label,key:label,meta,jump}));
 // Each text search visits its selected scope only. Never search unsaved
 // drafts, older file versions, raw calls or tool results.
 const locate=literalSearch(phrase);
 const entries=[];
 function add(record,fields,item){
   if(!phrase){entries.push(item);return;}
   const match=locate?.(record,fields);
   if(!match)return;
   const line=excerpt(record[match.field],match);
   const hit={...match,match:line.match};
   const title=["name","title"].includes(hit.field);
   entries.push({...item,...(!title&&{line}),jump:{...item.jump,hit}});
 }
 if(mode==="threads"){
   if(!locate)return [];
   for(const t of s.archive){
     add(t,["output","task"],{id:"threads",label:(models[t.agent]||"Unknown model")+" · "+shortDate(t.ended)+" · "+clock(t.ended),
       key:"t:"+t.id,meta:(t.fixture?"Scripted · ":"")+t.phase,jump:{record:t.id},at:t.ended});
   }
 }else{
   for(const d of s.documents){
     const v=d.versions.at(-1);
     add({name:d.name,text:v.text},["text","name"],{id:"artifact",label:d.name,key:"f:"+d.name,
       meta:"File · v"+d.versions.length,jump:{name:d.name,version:d.versions.length},at:v.at});
   }
   for(const n of s.notes){
     add(n,["body","title"],{id:"notebook",label:n.title,key:"n:"+n.id,at:n.at,
       meta:"Note "+n.id,jump:{note:n.id}});
   }
 }
 return entries.sort((a,b)=>(b.at||0)-(a.at||0));
}

export function Launcher({s,open,dismiss,initial}){
 const [mode,setMode]=useState(initial),[query,search]=useState(""),[focus,choose]=useState(0);
 const grid=useRef(null),field=useRef(null);
 const label=mode==="threads"?"Search saved tasks and replies":prompts[mode];
 const shown=results(s,mode,query.trim());
 const current=Math.min(focus,shown.length-1),selected=shown[current];
 function change(value){
   search(value);choose(0);
   if(grid.current)grid.current.scrollTop=0;
 }
 function clear(){change("");field.current?.focus()}
 function switchTo(key,focusField=true){
   const saved=k=>k==="workspace"||k==="threads";
   setMode(key);change(saved(mode)&&saved(key)?query:"");if(focusField)field.current?.focus();
 }
 function keys(e){
   if(e.nativeEvent.isComposing||e.key==="Process"||e.keyCode===229)return;
   if(e.key==="Escape"){e.preventDefault();e.stopPropagation();dismiss();return}
   if(e.key==="Tab"){
     const nodes=[...e.currentTarget.querySelectorAll("input,select,button:not(:disabled)")].filter(el=>el.checkVisibility());
     e.preventDefault();nodes[(nodes.indexOf(e.target)+(e.shiftKey?-1:1)+nodes.length)%nodes.length].focus();return;
   }
   if(e.target.matches("select"))return;
   const typed=e.target===field.current;
   if(typed&&e.key==="Enter"&&selected){e.preventDefault();open(selected.id,selected.jump);return}
   if(!shown.length||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
   if(typed&&query&&["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
   const items=Array.from(grid.current.children);
   const cols=items.filter(x=>x.offsetTop===items[0].offsetTop).length;
   const at=typed?current:items.indexOf(e.target);
   const offset={ArrowRight:1,ArrowLeft:-1,ArrowUp:-cols,ArrowDown:cols,Home:-at,End:items.length-1-at}[e.key];
   if(!Number.isInteger(offset)||at<0)return;
   const next=(at+offset+items.length)%items.length;
   e.preventDefault();
   choose(next);if(!typed)items[next].focus({preventScroll:true});
   items[next].scrollIntoView({block:"nearest",inline:"nearest"});
 }
 const apps=mode==="apps",hasQuery=!!query.trim();
 const missing=hasQuery?"No matches. Try a shorter search.":mode==="threads"?"Enter a phrase to search up to 40 saved requests and replies.":"No saved files or notes yet.";
 return <div className="shade" onPointerDown={dismiss}>
  <section className="launcher" role="dialog" aria-modal="true" aria-label="Desktop search" onPointerDown={e=>e.stopPropagation()} onKeyDown={keys}>
   <div className="search-box"><Icon name="search" size={19}/>
    <input ref={field} autoFocus type="search" placeholder={prompts[mode]+"…"} aria-label={label} aria-describedby="app-result"
     value={query} maxLength={240} onChange={e=>change(e.target.value)}/>
    <button type="button" onClick={dismiss} aria-label="Close search"><kbd>Esc</kbd></button>
   </div>
   <div className="search-modes" role="group" aria-label="Search in">{Object.entries(modes).map(([id,name])=>
    <button key={id} aria-pressed={mode===id} onClick={()=>switchTo(id)}>{name}</button>)}</div>
   <select className="search-scope" value={mode} aria-label="Search in" onChange={e=>switchTo(e.target.value,false)}>
    {Object.entries(modes).map(([id,name])=><option key={id} value={id}>{name}</option>)}
   </select>
   {shown.length?<div className={apps?"app-grid":"launch-list"} ref={grid}>{shown.map(({id,label,key,jump,meta,line},i)=>
    <button key={key} data-picked={i===current} onFocus={()=>choose(i)} onClick={()=>open(id,jump)}>
     <Glyph id={id} size={apps?43:32}/><span dir="auto">{label}
       {line&&<span dir="auto" className="search-excerpt">
        {id==="threads"&&<bdi>{jump.hit.field==="output"?"Reply":"Request"} · </bdi>}
        {line.before}<mark>{line.match}</mark>{line.after}
       </span>}
      </span><small>{meta}</small>
    </button>)}</div>
    :<div className="launcher-empty"><p>{missing}</p>
      {hasQuery?<button onClick={clear}>Clear search</button>:mode!=="threads"&&<button onClick={()=>open("artifact",{newFile:true})}>New file</button>}</div>}
   <span id="app-result" role="status" className="launcher-read" aria-atomic="true">{selected?
      selected.label+" "+selected.meta+(selected.line?" · "+selected.line.before+selected.line.match+selected.line.after:"")+" · "+(current+1)+" of "+shown.length+". Use arrow keys. Press Enter to open.":missing}</span>
   <footer className="launcher-hint">{mode==="workspace"?"Latest saved text · Ctrl + Shift + F":mode==="threads"?"Saved tasks and visible replies · Ctrl + Shift + T":"Arrow keys to choose · Enter to open"}</footer>
  </section>
 </div>;
}
