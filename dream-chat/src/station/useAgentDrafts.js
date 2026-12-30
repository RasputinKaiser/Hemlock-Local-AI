import {useState,useSyncExternalStore} from "react";

export function countDrafts(row){
 return row?.questions?row.questions.filter(Boolean).length:row?.text?1:0;
}
const empty=Object.freeze({questions:Object.freeze([""]),watch:false,focused:false});

export function useAgentDrafts(store,suggestion){
 const entries=useSyncExternalStore(store.subscribe,store.snapshot);
 const custom=entries.find(r=>r.key==="custom");
 const [saved]=useState(()=>new WeakSet(custom?[custom]:[]));
 const [agent,select]=useState(custom?.agent||"qwen4");
 const [lookup,setLookup]=useState(()=>{
   const latest=entries.find(countDrafts);
   return !suggestion&&latest?.questions?latest.key:"";
 });
 const form=entries.find(r=>r.key===lookup)||empty;
 const task=custom?.text||"";
 const choose=id=>{
   if(custom?.busy)return;
   if(task)store.put("custom",{text:task,agent:id},custom);
   select(id);
 };
 function setTask(text){
   if(text)store.put("custom",{text,agent},custom);
   else store.drop(custom);
 }
 function setForm({questions,watch,focused}){
   if(!lookup)return;
   const previous=form===empty?undefined:form;
   if(questions.length===1&&!questions[0]&&!watch&&!focused)store.drop(previous);
   else store.put(lookup,{questions:Object.freeze([...questions]),watch:watch===true,focused:focused===true},previous);
 }
 const counts=Object.fromEntries(entries.map(r=>[r.key,countDrafts(r)]));
 return {
   agent,choose,task,setTask,custom,restored:saved.has(custom),
   counts,lookup,setLookup,form,setForm,sending:!!custom?.busy,
   waiting:entries.some(r=>r.key!=="custom"&&r.busy)
 };
}
