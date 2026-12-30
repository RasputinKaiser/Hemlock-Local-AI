import React,{useMemo,useRef,useState} from "react";
import {Icon} from "../components/Icons.jsx";
import {appPairs,pairLabel} from "./appPairs.js";
import {META,Glyph,models,clock,shortDate} from "./Kit.jsx";
import {searchArea,sameArea} from "./searchArea.js";
import {excerpt} from "./searchText.js";
import {finder,localFinder,orderResults,partNames,TERM_LIMIT} from "./passageFinder.js";
import "./passageFinder.css";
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
function results(s,mode,phrase,search,stats){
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
 const entries=[];
 function add(record,fields,item){
   if(!phrase){entries.push(item);return;}
   const info=search?.find(record,fields,stats);
   if(info)entries.push({...item,row:record,record:info});
 }
 if(mode==="threads"){
   if(!search)return [];
   for(const t of s.archive.slice().reverse()){
     add(t,["output","task"],{id:"threads",label:(models[t.agent]||"Unknown model")+" · "+shortDate(t.ended)+" · "+clock(t.ended),
       key:"t:"+t.id,meta:(t.fixture?"Scripted · ":"")+t.phase,jump:{record:t.id},at:t.ended});
   }
 }else{
   for(const file of s.files){
     const {name,at,version}=file;
     add(file,["text","name"],{id:"artifact",label:name,key:"f:"+name,
       meta:"File · v"+version,jump:{name,version},at});
   }
   for(const n of s.notes.slice().reverse()){
     add(n,["body","title"],{id:"notebook",label:n.title,key:"n:"+n.id,at:n.at,
       meta:"Note "+n.id,jump:{note:n.id}});
   }
 }
 return entries.sort(orderResults);
}

function withPreview(item,hit,terms){
 if(!hit)return item;
 const line=excerpt(item.row[hit.field],hit);
 const detail=terms?item.record.count+"/"+item.record.total+(item.record.total===1?" term · ":" terms · "):"";
 return {...item,line,jump:{...item.jump,hit},meta:detail+item.meta};
}
export function Launcher({s,open,dismiss,initial}){
 const [mode,setMode]=useState(initial);
 const area=useMemo(()=>searchArea(mode,s),[s,mode]);
 return <SearchSheet s={area} {...{mode,setMode,open,dismiss}}/>;
}

// Keep the sheet mounted when changing scopes. Only skip a render for
// identical saved content and callbacks. Menus show live window state.
const SearchSheet=React.memo(Sheet,(a,b)=>a.mode===b.mode&&a.setMode===b.setMode&&
 a.open===b.open&&a.dismiss===b.dismiss&&sameArea(a.s,b.s));

function Sheet({s,mode,setMode,open,dismiss}){
 const [query,setQuery]=useState(""),[focus,setFocus]=useState(null);
 const [wholeWords,setWholeWords]=useState(false);
 const [kind,setKind]=useState("phrase"),[position,setPosition]=useState(0);
 const [required,setRequired]=useState([]),[expanded,setExpanded]=useState(false);
 const grid=useRef(null),field=useRef(null);
 const label=mode==="threads"?"Search saved tasks and replies":prompts[mode];
 const saved=mode==="workspace"||mode==="threads",terms=kind==="terms";
 const lookup=useMemo(localFinder,[s]);
 const {search,stats,raw}=useMemo(()=>{
   const search=saved?lookup(query,kind,required,wholeWords):null;
   const stats=terms?search?.summary():null;
   return {search,stats,raw:results(s,mode,query.trim(),search,stats)};
 },[s,mode,query,kind,required,saved,terms,lookup,wholeWords]);
 const filters=stats?.length>1;
 const count=raw.length+(raw.length===1?" result":" results");
 // Preserve the chosen item when a background job adds a newer match.
 const current=raw.length?Math.max(0,raw.findIndex(row=>row.key===focus)):-1,item=raw[current];
 const hits=useMemo(()=>item?.record?search.occurrences(item.row,item.record):[],[item,search]);
 const at=Math.min(item?.key===focus?position:0,hits.length-1);
 const shown=raw.map((row,i)=>withPreview(row,i===current?hits[at]:row.record?.first,terms));
 const selected=shown[current];
 const place=hits.length?"Match "+(at+1)+" of "+hits.length:"";
 function choose(i){
   if(i!==current)setPosition(0);
   setFocus(raw[i]?.key);
 }
 function move(by){
   if(hits.length<2)return;
   setFocus(item.key);
   setPosition((at+by+hits.length)%hits.length);
   grid.current?.children[current]?.scrollIntoView({block:"nearest"});
 }
 function requirements(next){
   setRequired(next);setPosition(0);setFocus(null);
   if(grid.current)grid.current.scrollTop=0;
 }
 function toggle(term){
   requirements(required.includes(term)?required.filter(t=>t!==term):required.concat(term));
 }
 function method(k){
   setKind(k);requirements([]);setExpanded(false);
   field.current?.focus();
 }
 function boundaries(restore=true){
   setWholeWords(v=>!v);
   requirements(required);
   if(restore)field.current?.focus();
 }
 function change(value){
   setQuery(value);requirements([]);setExpanded(false);
 }
 function clear(){change("");field.current?.focus()}
 function switchTo(key,focusField=true){
   const saved=k=>k==="workspace"||k==="threads";
   if(!saved(key))setWholeWords(false);
   setMode(key);change(saved(mode)&&saved(key)?query:"");if(focusField)field.current?.focus();
 }
 function keys(e){
   if(e.nativeEvent.isComposing||e.key==="Process"||e.keyCode===229)return;
   if(e.key==="Escape"){e.preventDefault();e.stopPropagation();dismiss();return}
   if(e.key==="Tab"){
     const nodes=[...e.currentTarget.querySelectorAll("input,select,button:not(:disabled)")].filter(el=>el.checkVisibility());
     e.preventDefault();nodes[(nodes.indexOf(e.target)+(e.shiftKey?-1:1)+nodes.length)%nodes.length].focus();return;
   }
   if(saved&&e.key==="F3"&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();move(e.shiftKey?-1:1);return}
   if(saved&&e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&e.key.toLowerCase()==="b"){
     e.preventDefault();if(!e.repeat)boundaries();return;
   }
   if(saved&&e.altKey&&!e.ctrlKey&&!e.metaKey&&e.key.toLowerCase()==="w"){e.preventDefault();method(terms?"phrase":"terms");return}
   if(filters&&e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&/^[1-8]$/.test(e.key)){
     const slot=stats[Number(e.key)-1];
     if(e.repeat){e.preventDefault();return}
     if(slot){e.stopPropagation();e.preventDefault();toggle(slot.term)}
     return;
   }
   if(e.target.matches("select"))return;
   const typed=e.target===field.current;
   if(typed&&e.key==="Enter"&&selected){e.preventDefault();open(selected.id,selected.jump);return}
   if(!shown.length||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
   if(typed&&query&&["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
   if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"].includes(e.key))return;
   const items=Array.from(grid.current.children);
   let cols=1;
   if(mode==="apps"&&(e.key==="ArrowUp"||e.key==="ArrowDown")){
     const top=items[0].offsetTop;
     while(cols<items.length&&items[cols].offsetTop===top)cols++;
   }
   const at=typed?current:items.indexOf(e.target);
   const offset={ArrowRight:1,ArrowLeft:-1,ArrowUp:-cols,ArrowDown:cols,Home:-at,End:items.length-1-at}[e.key];
   if(!Number.isInteger(offset)||at<0)return;
   const next=(at+offset+items.length)%items.length;
   e.preventDefault();
   choose(next);if(!typed)items[next].focus({preventScroll:true});
   items[next].scrollIntoView({block:"nearest",inline:"nearest"});
 }
 const apps=mode==="apps",hasQuery=!!query.trim();
 const missing=required.length?"No items contain all the required terms.":
   saved&&hasQuery&&!search?"Use up to "+TERM_LIMIT+" different terms or switch to phrase search.":
   saved&&wholeWords&&hasQuery?"No whole-word matches.":
   hasQuery?"No matches. Try a shorter search.":
   mode==="threads"?"Enter a phrase to search up to 40 saved requests and replies.":"No saved files or notes yet.";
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
   {saved&&<div className="find-options">
    <select aria-label="Match text" value={kind} onChange={e=>method(e.target.value)} title="Change matching · Alt + W" aria-keyshortcuts="Alt+W">
      <option value="phrase">Phrase</option><option value="terms">Any term</option>
    </select>
    <button type="button" aria-pressed={wholeWords} className="find-whole" title="Match whole words · Alt + B"
      aria-keyshortcuts="Alt+B" onClick={()=>boundaries(false)}><span aria-hidden="true">{wholeWords?"✓":""}</span>Whole words</button>
    <small className="find-scope">{terms&&search?count+" · Most terms first":terms?"Most terms first":"Ignore case"}</small>
    {hits.length>0&&<div role="group" aria-label="Matches in the selected result" className="find-count">
      <span>{place}</span>
      {hits.length>1&&<>
        <button type="button" onClick={()=>move(-1)} aria-label="Previous match" title="Previous match · Shift + F3" aria-keyshortcuts="Shift+F3"><Icon name="chevronLeft" size={15}/></button>
        <button type="button" onClick={()=>move(1)} aria-label="Next match" title="Next match · F3" aria-keyshortcuts="F3"><Icon name="chevronRight" size={15}/></button>
      </>}
    </div>}
   </div>}
   {filters&&<>
   <button className="find-disclose" type="button" aria-expanded={expanded} aria-controls="find-term-list" onClick={()=>setExpanded(!expanded)}>
     <span>Require terms{required.length?" ("+required.length+")":""}</span>
     <span aria-hidden="true">{expanded?"−":"+"}</span>
   </button>
   <div role="group" aria-label="Require terms. Counts include all saved items in this search." id="find-term-list" className="find-terms" data-expanded={expanded}>
    <span className="find-lead">Require</span>
    <span className="find-instructions">Choose terms. Counts show items.</span>
    {stats.map(({term,items,required:on},i)=>{
      const label=items+(items===1?" item":" items"),key="Alt+"+(i+1);
      return <button type="button" key={term} aria-pressed={on}
        title={term+" · "+label+" · "+key} aria-label={term+", "+label} aria-keyshortcuts={key} onClick={()=>toggle(term)}>
        <span aria-hidden="true" className="find-check">{on?"✓":i+1}</span>
        <bdi>{term}</bdi><span className="find-total">{items}</span>
      </button>;
    })}
    <button className="find-show" type="button" onClick={()=>{setExpanded(false);field.current?.focus()}}>Show {count}</button>
   </div></>}
   {shown.length?<div className={apps?"app-grid":"launch-list"} ref={grid}>{shown.map(({id,label,key,jump,meta,line},i)=>
    <button key={key} data-picked={i===current} aria-current={i===current?"true":undefined} onFocus={()=>choose(i)} onClick={()=>open(id,jump)}>
     <Glyph id={id} size={apps?43:32}/><span dir="auto">{label}
       {line&&<span dir="auto" className="search-excerpt">
        <bdi>{partNames[jump.hit.field]} · </bdi>
        {line.before}<mark>{line.match}</mark>{line.after}
       </span>}
      </span><small>{meta}</small>
    </button>)}</div>
    :<div className="launcher-empty"><p>{missing}</p>
      {saved&&wholeWords&&hasQuery&&search&&<button onClick={()=>boundaries()}>Include partial words</button>}
      {saved&&hasQuery&&!terms&&/\s/u.test(query.trim())&&finder(query,"terms")&&<button onClick={()=>method("terms")}>Match any term</button>}
      {required.length>0&&<button onClick={()=>{requirements([]);field.current?.focus()}}>Clear requirements</button>}
      {hasQuery?<button onClick={clear}>Clear search</button>:mode!=="threads"&&<button onClick={()=>open("artifact",{newFile:true})}>New file</button>}</div>}
   <span id="app-result" role="status" className="launcher-read" aria-atomic="true">{saved&&wholeWords?"Whole words. ":""}{required.length?"Required terms "+required.join(", ")+". ":""}{selected?
      selected.label+" "+selected.meta+(place?" · "+partNames[selected.jump.hit.field]+" · "+place:"")+(selected.line?" · "+selected.line.before+selected.line.match+selected.line.after:"")+" · "+(current+1)+" of "+shown.length+". Use arrow keys. Press Enter to open.":missing}</span>
   <footer className="launcher-hint">{filters?"Alt + 1–"+stats.length+" Require term · Counts show items · F3 Next match · Enter Open":saved&&hasQuery?"F3 Next match · Alt + W Phrase or terms · Alt + B Whole words · Enter Open":mode==="workspace"?"Latest saved text · Ctrl + Shift + F":mode==="threads"?"Saved tasks and visible replies · Ctrl + Shift + T":"Arrow keys to choose · Enter to open"}</footer>
  </section>
 </div>;
}
