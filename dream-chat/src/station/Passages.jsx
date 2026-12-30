import React,{useEffect,useMemo,useRef,useState,useLayoutEffect} from "react";
import {editorOffset,findSpans} from "./fileText.js";
import {Icon} from "../components/Icons.jsx";

// Use real selection offsets, including after a CRLF, a wrapped line or a
// supplementary character. Text never becomes executable markup.
export function revealText(box,raw,span){
 const el=box.current;
 if(!el||el.disabled||!span)return;
 const start=editorOffset(raw,span.start),end=editorOffset(raw,span.end);
 el.focus({preventScroll:true});el.setSelectionRange(start,end,"forward");
 const mirror=document.createElement("div"),cs=getComputedStyle(el);
 for(const k of ["font","lineHeight","letterSpacing","wordSpacing","padding","textIndent","tabSize","wordBreak","overflowWrap","direction"])mirror.style[k]=cs[k];
 Object.assign(mirror.style,{width:el.clientWidth+"px",height:"auto",position:"absolute",
   top:"0",visibility:"hidden",whiteSpace:"pre-wrap",pointerEvents:"none",boxSizing:"border-box"});
 mirror.setAttribute("aria-hidden","true");mirror.textContent=el.value.slice(0,start)+"\u200b";
 el.parentElement.appendChild(mirror);
 el.scrollTop=Math.max(0,mirror.offsetHeight-el.clientHeight*.4);
 mirror.remove();el.scrollIntoView({block:"nearest"});
}

export function FindBar({entry,box,search,close,change,busy}){
 const [query,type]=useState(search.value),[next,write]=useState(""),[matchCase,match]=useState(false);
 const [index,set]=useState(0),[undo,remember]=useState(null),[message,say]=useState("");
 const input=useRef(null),undoButton=useRef(null);
 const reveal=useRef(null);
 useLayoutEffect(()=>{
   const request=reveal.current;
   reveal.current=null;
   if(!request||entry.text!==request.text||!box.current?.closest(".is-active")||document.querySelector(".shade,.menu-back"))return;
   revealText(box,entry.text,request.hit);
   if(request.focusUndo)undoButton.current?.focus();
 },[entry]);
 useEffect(()=>{
   input.current?.focus();input.current?.select();remember(null);say("");
   // Find must start on the selected copy. A second occurrence may be the
   // specific one chosen in the repeat inspector. Preserve that choice.
   const normalized=entry.text.replace(/\r\n?/g,"\n");
   const at=search.start===null?-1:findSpans(normalized,search.value,matchCase).findIndex(h=>h.start===search.start);
   set(Math.max(0,at));type(search.value);
 },[search]);
 const hits=useMemo(()=>findSpans(entry.text,query,matchCase),[entry.text,query,matchCase]);
 const i=Math.min(index,hits.length-1),hit=hits[i],before=hit?entry.text.slice(hit.start,hit.end):"";
 const changed=hit&&before!==next?entry.text.slice(0,hit.start)+next+entry.text.slice(hit.end):null;
 function locate(offset=0){
   if(!hit)return;
   const to=(i+offset+hits.length)%hits.length;
   set(to);revealText(box,entry.text,hits[to]);say("");
 }
 useEffect(()=>{
   const keys=e=>{
     if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||
        !box.current?.closest(".is-active")||document.querySelector(".shade,.menu-back"))return;
     if(e.key==="F3"){e.preventDefault();locate(e.shiftKey?-1:1)}
     if(e.key==="Escape"){e.preventDefault();close()}
   };
   window.addEventListener("keydown",keys);return()=>window.removeEventListener("keydown",keys);
 });
 function replace(){
   if(busy||changed===null||changed.length>12000||!changed.isWellFormed())return;
   reveal.current={text:changed,hit:{start:hit.start,end:hit.start+next.length},focusUndo:true};
   remember({entry,changed,hit});change({...entry,text:changed,dirty:true});
   say("Replaced one match in the draft.");
 }
 return <section className="find-bar" aria-label="Find and replace in this draft">
  <div className="find-row">
   <input ref={input} type="text" aria-label="Find in draft" placeholder="Find text" maxLength={1200} value={query}
    onChange={e=>{type(e.target.value);set(0);say("")}}
    onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing){e.preventDefault();locate(e.shiftKey?-1:0)}}}/>
   <button type="button" aria-label="Previous match" disabled={busy||!hit} onClick={()=>locate(-1)}>Previous</button>
   <button type="button" aria-label="Next match" disabled={busy||!hit} onClick={()=>locate(1)}>Next</button>
   <button type="button" aria-label="Close find" onClick={close}><Icon name="close" size={16}/></button>
  </div>
  <div className="find-row"><label><input type="checkbox" checked={matchCase} onChange={e=>{match(e.target.checked);set(0);say("")}}/> Match case</label>
    <span role="status">{message}{query?" "+(hit?(i+1)+" of "+hits.length:"No matches"):""}</span></div>
  {hit&&<button type="button" className="find-context" onClick={()=>locate()} aria-label={"Show match "+(i+1)+" in editor"}>
    <span>{hit.start>38?"…":""}{entry.text.slice(Math.max(0,hit.start-38),hit.start).replace(/^[\udc00-\udfff]/,"")}<mark>{before}</mark>
      {entry.text.slice(hit.end,hit.end+38).replace(/[\ud800-\udbff]$/,"")}{hit.end+38<entry.text.length?"…":""}</span></button>}
  <div className="find-row">
    <input type="text" value={next} maxLength={1200} onChange={e=>write(e.target.value)} aria-label="Replace match with" placeholder="Replacement text"/>
    <button type="button" onClick={replace} disabled={busy||changed===null||changed.length>12000||!changed.isWellFormed()}>{next?"Replace this match":"Remove this match"}</button>
    {undo&&entry.text===undo.changed&&entry.dirty&&entry.name===undo.entry.name&&entry.base===undo.entry.base&&
     <button type="button" ref={undoButton} onClick={()=>{reveal.current={text:undo.entry.text,hit:undo.hit};change(undo.entry);remember(null);say("Replacement undone.")}}>Undo replacement</button>}
  </div>
  <small>{changed?.length>12000?"That change is over the 12,000 character limit.":"F3 for the next match. Shift + F3 for the previous one. Changes stay in your draft."}</small>
 </section>;
}

export function Repetition({req,doc,select}){
 const [result,show]=useState(null),[error,warn]=useState(false);
 const version=doc.versions.length,text=doc.versions.at(-1).text;
 useEffect(()=>{
   let alive=true;
   req("tool",{command:"files.check",input:{name:doc.name,version}}).then(v=>{if(alive)v?show(v):warn(true)});
   return()=>{alive=false};
 },[doc.name,version,req]);
 if(error)return <p role="status">This version couldn’t be checked. The local scanner accepts up to 320 sentences of plain text. Check the version and remove unsupported control characters.</p>;
 if(!result)return <p role="status">Checking saved v{version}…</p>;
 const excerpt=r=>{
   const piece=text.slice(r.start,r.end);
   return piece.length>160?piece.slice(0,157).replace(/[\ud800-\udbff]$/,"")+"…":piece;
 };
 return <section className="repeat-result" aria-label="Repetition review">
   <div className="eyebrow">Saved v{version} · local check · no model</div>
   <h2>Repeated passages</h2>
   <p role="status">{result.sentenceGroups||result.runCount?
    result.sentenceGroups+" repeated sentence "+(result.sentenceGroups===1?"group":"groups")+" · "+result.runCount+" repeating "+(result.runCount===1?"phrase":"phrases"):
    "No repeated sentence or phrase found by this check."}</p>
   {result.runs.map(r=><div className="repeat-hit" key={r.start}>
     <strong>Sentence {r.sentence} · {r.width} {r.width===1?"word":"words"} × {r.copies}</strong>
     <p dir="auto">{excerpt({...r,end:r.repeatStart})}</p>
     <button onClick={()=>select(r)}>Select all {r.copies} copies</button></div>)}
   {result.anchors.map((rows,i)=><div className="repeat-hit" key={rows[0].id}>
     <strong>Sentences {result.sentences[i].join(", ")}</strong>
     <p dir="auto">{excerpt(rows[0])}</p>
     <div className="actions flex">{rows.map(r=><button key={r.id} onClick={()=>select(r)}>Select sentence {r.id}</button>)}</div></div>)}
   {result.clipped&&<p>Some results are omitted. Use Find to inspect more copies.</p>}
   <small>This compares words in complete sentences and looks for consecutive phrases within a sentence. Intentional refrains can match. A clear check does not guarantee a good draft.</small>
 </section>;
}
