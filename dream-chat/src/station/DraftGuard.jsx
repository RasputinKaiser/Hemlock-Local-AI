import React,{useId,useLayoutEffect,useRef,useState} from "react";

// Keep the decision next to the command. A confirmation only applies to
// the exact draft and replacement on screen when it was requested.
export function DraftGuard({entry,identity,disabled,ask,keep="Keep draft",confirm,onAccept,label,children,className="as-link"}){
 const [intent,arm]=useState(null);
 const note=useId(),trigger=useRef(null),safe=useRef(null),returning=useRef(false);
 const active=intent&&entry&&intent.entry===entry&&intent.identity===identity&&!disabled;
 useLayoutEffect(()=>{
   if(active)safe.current?.focus();
   else if(returning.current){returning.current=false;trigger.current?.focus()}
   else if(intent)arm(null);
 },[active,intent]);
 function cancel(){returning.current=true;arm(null)}
 function act(){arm(null);onAccept()}
 if(!active)return <button type="button" ref={trigger} disabled={disabled} className={className} aria-label={label}
   onClick={()=>entry?arm({entry,identity}):act()}>{children}</button>;
 return <div className="draft-guard" role="group" aria-labelledby={note} onKeyDown={e=>{
   if(e.key==="Escape"&&!e.nativeEvent.isComposing){e.stopPropagation();e.preventDefault();cancel()}
 }}>
   <strong id={note}>{ask}</strong>
   <div className="actions flex">
     <button type="button" ref={safe} aria-describedby={note} onClick={cancel}>{keep}</button>
     <button type="button" onClick={act}>{confirm}</button>
   </div>
 </div>;
}
