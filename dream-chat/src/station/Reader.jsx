import React,{useId,useLayoutEffect,useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {Icon} from "../components/Icons.jsx";
import {readerIndex,readerHits,initialMatch,locate} from "./readerText.js";
import "./reader.css";

// Keep only appearance preferences for this renderer session. A reading
// snapshot belongs to its trigger and is released on close or unmount.
const standard={face:"book",size:0,room:false,narrow:false};
let appearance=standard;
const count=(v,label)=>v.toLocaleString()+" "+label+(v===1?"":"s");

export function ReplyReader({task,who,kind,selection}){
 const short=task.task?.length<=110&&!/[\r\n]/.test(task.task);
 const reply=task.phase==="complete"?"reply":"incomplete reply";
 const source=(task.fixture?"Scripted · ":"")+who+" · "+kind+" · "+reply;
 return <ReaderButton text={task.output} source={source} title={short?task.task:"Reply from "+who}
   context={short?null:task.task} selection={selection}/>;
}
export function ReaderButton({text,source,title,selection,context,onLocate,disabled=false,label="Reader"}){
 const trigger=useRef(null);
 const [page,setPage]=useState(null);
 function start(){
   const host=trigger.current.closest(".station");
   if(!disabled&&host&&text)setPage({text,title,source,context,host,hit:typeof selection==="function"?selection():selection});
 }
 return <>
   <button ref={trigger} type="button" className="reader-open" disabled={disabled||!text}
     onClick={start} aria-haspopup="dialog" aria-label={label+" · "+source}>
     <Icon name="book" size={16}/>{label}
   </button>
   {page&&createPortal(<Reader page={page} close={()=>setPage(null)} onLocate={onLocate}
     current={!disabled&&page.text===text&&page.title===title&&page.source===source&&page.context===context}/>,page.host)}
 </>;
}

function Appearance({prefs,set}){
 const {face,size,room,narrow}=prefs;
 return <div className="reader-settings" role="group" aria-label="Reader appearance">
   <select value={face} aria-label="Reader font" onChange={e=>set({face:e.target.value})}>
     <option value="book">Serif</option><option value="plain">Sans serif</option><option value="mono">Monospace</option>
   </select>
   <div className="reader-type" role="group" aria-label="Text size">
     <button type="button" disabled={size<=-1} onClick={()=>set({size:size-1})} aria-label="Smaller reader text">A−</button>
     <span role="status">{100+size*10}%</span>
     <button type="button" disabled={size>=5} onClick={()=>set({size:size+1})} aria-label="Larger reader text">A+</button>
   </div>
   <button type="button" aria-pressed={room} aria-label="More space between lines" onClick={()=>set({room:!room})}>More space</button>
   <button type="button" aria-pressed={narrow} aria-label="Narrow column" onClick={()=>set({narrow:!narrow})}>Narrow</button>
   <button type="button" aria-label="Reset type" onClick={()=>set(standard)}>Reset</button>
 </div>;
}
function Reader({page,current,onLocate,close}){
 const {text,title,source}=page;
 const content=useRef(null);
 const dialog=useRef(null),body=useRef(null),mark=useRef(null),bar=useRef(null),queryBox=useRef(null),number=useRef(null);
 const uid=useId();
 const index=useMemo(()=>readerIndex(text),[text]);
 const [initial]=useState(()=>initialMatch(index,page.hit));
 const [tab,show]=useState(null),[prefs,style]=useState(appearance);
 const [query,type]=useState(initial?.query||""),[sensitive,toggle]=useState(false);
 const [position,set]=useState(initial?.position||0),[target,go]=useState(null);
 const [unit,choose]=useState("line"),[location,edit]=useState(""),[error,warn]=useState("");
 const hits=useMemo(()=>readerHits(index,query,sensitive),[index,query,sensitive]);
 const span=target??hits[position],line=span?.line;
 const status=span?"Line "+line+" of "+index.lines.length+" · Offset "+span.start:
   count(index.count,"word")+" · "+count(index.lines.length,"line");
 const results=!query?"":hits.length?position+1+" of "+hits.length:"No matches";
 const setPrefs=changes=>{appearance={...prefs,...changes};style(appearance)};
 useLayoutEffect(()=>{
   const node=dialog.current;
   node.showModal();
   body.current.focus({preventScroll:true});
   return ()=>node.close();
 },[]);
 useLayoutEffect(()=>{
   const box=tab==="find"?queryBox.current:tab==="go"?number.current:tab==="type"?bar.current?.querySelector("select"):body.current;
   box?.focus({preventScroll:true});box?.select?.();
 },[tab]);
 useLayoutEffect(()=>{
   if(span)mark.current?.scrollIntoView({block:target?"start":"center",inline:"nearest"});
 },[span,tab,prefs,target]);
 function pane(which){
   warn("");
   if(tab===which){show(null);return}
   if(which==="find")go(null);
   if(which==="go")edit("");
   show(which);
 }
 function next(delta){
   if(!hits.length)return;
   go(null);set(i=>(i+delta+hits.length)%hits.length);
 }
 function jump(e){
   e.preventDefault();
   const found=locate(index,unit,location);
   if(found){go(found);show(null);return}
   warn(unit==="line"?"Enter a line from 1 to "+index.lines.length+".":
     "Enter a character start between 0 and "+(text.length-1)+".");
   number.current.focus();number.current.select();
 }
 function keys(e){
   e.stopPropagation();
   if(e.nativeEvent.isComposing||e.keyCode===229)return;
   const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
   if(k==="escape"){
     e.preventDefault();
     if(!e.repeat){if(tab)show(null);else close()}
   }else if(k==="tab"){
     const nodes=Array.from(dialog.current.querySelectorAll('button:enabled,input,select,[tabindex="0"]')).filter(n=>n.checkVisibility());
     const at=nodes.indexOf(document.activeElement);
     if(at>=0){e.preventDefault();nodes[(at+nodes.length+(e.shiftKey?-1:1))%nodes.length].focus()}
   }else if(mod&&k==="a"&&e.target===body.current){
     e.preventDefault();
     const range=document.createRange(),selection=window.getSelection();
     range.selectNodeContents(content.current);selection.removeAllRanges();selection.addRange(range);
   }else if(mod&&(k==="f"||k==="g")){
     e.preventDefault();
     const dest=k==="f"?"find":"go";
     if(dest===tab){const box=k==="f"?queryBox.current:number.current;box.focus();box.select()}
     else pane(dest);
   }else if(mod&&["+","=","-","0"].includes(k)){
     e.preventDefault();setPrefs({size:k==="0"?0:Math.max(-1,Math.min(5,prefs.size+(k==="-"?-1:1)))});
   }else if(k==="f3"&&!mod&&!e.altKey){
     e.preventDefault();
     if(hits.length)next(e.shiftKey?-1:1);else if(tab!=="find")pane("find");
   }else if(k==="enter"&&e.target===number.current){
     jump(e);
   }else if(k==="enter"&&e.target===queryBox.current){
     e.preventDefault();next(e.shiftKey?-1:1);
   }
 }
 const tool=(id,name,key,icon)=>(
   <button type="button" aria-label={name} aria-expanded={tab===id} title={name+(key?" · "+key:"")}
     aria-keyshortcuts={key} onClick={()=>pane(id)}>
     {icon?<Icon name={icon} size={18}/>:<span className="reader-aa" aria-hidden="true">Aa</span>}
     <span className="reader-caption">{name}</span>
   </button>
 );
 return <dialog className="full-reader" aria-modal="true" ref={dialog} aria-labelledby={uid+"-title"} aria-describedby={uid+"-source"}
   onKeyDown={keys} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}
   onSubmit={e=>{e.preventDefault();e.stopPropagation()}}
   onCancel={e=>{e.preventDefault();if(tab)show(null);else close()}}>
   <div className="reader-shell">
    <header>
     <div className="reader-brand"><Icon name="book" size={19}/> Reader</div>
     {tool("find","Find","Control+F","search")}
     {tool("go","Go to","Control+G","target")}
     {tool("type","Type",undefined)}
     <button type="button" className="reader-exit" onClick={close} title="Close reader · Esc" aria-label="Close reader">
       <Icon name="close" size={19}/><span className="reader-caption">Close</span>
     </button>
    </header>
    {tab&&<div ref={bar} className="reader-tools">
     {tab==="find"&&<div className="reader-search" role="search" aria-label="Within this text">
       <input type="search" aria-label="Find in reader" placeholder="Find in this text" ref={queryBox} value={query}
         maxLength={240} onChange={e=>{type(e.target.value);set(0);go(null)}}/>
       <small role="status" aria-atomic="true" hidden={!query}>
         <span className={hits.length?"reader-full-count":undefined}>{results}</span>
         {hits.length>0&&<span className="reader-short-count" aria-hidden="true">{position+1}/{hits.length}</span>}
       </small>
       <button type="button" aria-label="Previous match" aria-keyshortcuts="Shift+F3" title="Previous · Shift + F3" disabled={hits.length<2} onClick={()=>next(-1)}><Icon name="chevronLeft" size={17}/></button>
       <button type="button" aria-label="Next match" aria-keyshortcuts="F3" title="Next · F3" disabled={hits.length<2} onClick={()=>next(1)}><Icon name="chevronRight" size={17}/></button>
       <button type="button" aria-label="Match case" title="Match case" aria-pressed={sensitive} onClick={()=>{toggle(!sensitive);set(0)}}>Aa</button>
     </div>}
     {tab==="type"&&<Appearance prefs={prefs} set={setPrefs}/>}
     {tab==="go"&&<div role="group" className="reader-go" aria-label="Go to location">
       <select aria-label="Location by" value={unit} onChange={e=>{choose(e.target.value);warn("");edit("");number.current.focus()}}>
         <option value="line">Line number</option><option value="offset">UTF-16 offset</option>
       </select>
       <input inputMode="numeric" aria-describedby={error?uid+"-error":undefined} ref={number} aria-label={unit==="line"?"Line number":"UTF-16 offset"} value={location}
        aria-invalid={!!error} maxLength={8} placeholder={unit==="line"?"1–"+index.lines.length:"0–"+(text.length-1)}
        onChange={e=>{edit(e.target.value);warn("")}}/>
       <button type="button" onClick={jump}>Go</button>
       {error&&<span id={uid+"-error"} role="alert">{error}</span>}
     </div>}
    </div>}
    <div className="reader-scroll" tabIndex={0} ref={body} role="region" aria-label="Reading area">
      <article data-face={prefs.face} data-narrow={prefs.narrow} data-room={prefs.room}
       style={{"--reader-size":(1+prefs.size*.1)*19+"px"}}>
       <div className="reader-origin" id={uid+"-source"}>{source}</div>
       <h1 id={uid+"-title"} dir="auto">{title||"Untitled"}</h1>
       {page.context&&<details className="reader-context">
        <summary>Original request</summary><p dir="auto">{page.context}</p>
       </details>}
       {!current&&<p className="reader-stale" role="alert">The source changed. This view keeps the text you opened. Reopen it for the latest version.</p>}
       <div className="reader-content" dir="auto" ref={content}>{span?
         <>{text.slice(0,span.start)}<mark ref={mark}>{text.slice(span.start,span.end)}</mark>{text.slice(span.end)}</>:text}</div>
      </article>
    </div>
    <footer>
      <span role="status" aria-atomic="true">{status}{!tab&&span&&!target?" · Match "+results:""}</span>
      {span&&onLocate?<button type="button" disabled={!current} onClick={()=>{if(current){close();onLocate(span)}}}>Select in Files</button>:
       <span className="reader-hint">{tab?"Esc · Return to text":"Ctrl + F · Find in text"}</span>}
    </footer>
   </div>
 </dialog>;
}
