"use strict";
// A separate, single-task scope for public, built-in thresholds only.
// Neither a model nor a renderer can supply the source, a path, an edit or a trial ID.
const fs=require("node:fs"),path=require("node:path");
const {createHash}=require("node:crypto");
const {exact,readJSON,digest}=require("./desktop_actions.cjs");
const {wire}=require("./result_pages.cjs");
const {exampleWindow,checkWindow}=require("../src/station/editWindow.js");
const key="model.editWindow",grant=Object.freeze(["readEditForecast"]);
const forms=Object.freeze({[key]:{trace:"maple",strength:1}});
const pinned="a4d8cfaeb156434fdde0a33f453fe110521e6f59f7bf7008fcdeb7a901443f21";
const pending=new WeakMap();
const selected=p=>Array.isArray(p)&&p.includes(grant[0]);
const allowed=(k,p,t)=>selected(p)&&p.length===1&&k===key&&!!t?.id&&!t.parent;
const valid=v=>exact(v,"trace","strength")&&["maple","sample"].includes(v.trace)&&
 Number.isFinite(v.strength)&&v.strength>=0&&v.strength<=1;
const bad=code=>({ok:false,code,value:null});
const need=value=>{if(!value)throw Error("Forecast unavailable")};
function builtIn(trace){
 if(trace==="sample"){
   const packet=exampleWindow();return {packet,origin:"fictional",source:digest(packet)};
 }
 const f=path.resolve(__dirname,"../src/station/mapleWindow.json"),st=fs.lstatSync(f);
 need(st.isFile()&&st.nlink===1&&!st.isSymbolicLink()&&st.size<262145&&!path.relative(f,fs.realpathSync.native(f)));
 const b=fs.readFileSync(f);
 need(createHash("sha256").update(b).digest("hex")===pinned);
 return {packet:readJSON(b.toString("utf8"),262144),origin:"recorded thresholds",source:pinned};
}
function answer(q){
 if(!exact(q,"command","input")||q.command!==key||!valid(q.input))return bad("INVALID_INPUT");
 try{
   const {trace,strength}=q.input;
   const {packet,origin,source}=builtIn(trace),r=checkWindow({...packet,strength});
   need(r.ok);
   return {ok:true,code:"OK",value:{trace,strength,origin,source,approved:false,nativeRun:false,
     status:r.status,range:r.range,steps:r.steps,
     cases:r.cases.map(c=>({name:c.name,window:c.window,status:c.status,alone:c.inIsolation?.kind??null,
        firstPossible:c.firstPossible,firstCertain:c.firstCertain,protectBy:c.protect.certain,
        targetFrom:c.target?.possible??null}))}};
 }catch{return bad("EVIDENCE_UNAVAILABLE")}
}
function interact(host,q,t){
 const r=!t||allowed(q?.command,t.permissions,t)?answer(q):bad("PERMISSION_DENIED");
 host.data.events.push({seq:(host.data.events.at(-1)?.seq||0)+1,command:q?.command===key?key:"model.forecast.denied",result:{ok:r.ok,code:r.code}});
 return r;
}
function suggestion(x){
 if(!exact(x,"source","trace","strength")||x.source!=="edit-window")throw Error("Choose a built-in example.");
 const input={trace:x.trace,strength:x.strength};
 need(valid(input)&&answer({command:key,input}).ok);
 return {source:"Edit strength",permissions:[...grant],
    task:"Use model.editWindow with "+JSON.stringify(input)+". Can this edit reach every target without changing protected text? Give the range verdict and one specific reason using the returned steps or thresholds. Explain one limitation of this forecast."};
}
const instruction=[
 "Review a local first-change forecast. Return one JSON object per turn.",
 'To check a strength use {"command":"model.editWindow","input":{"trace":"maple","strength":1}}. Use the requested trace and number from 0 to 1.',
 'Trace "maple" uses recorded thresholds. Trace "sample" is fictional. No other tools are available.',
 "range.kind describes whether any strength fits. status describes only the selected strength. null windows protect every step. Other windows exclude the end index.",
 "alone tests one target in isolation. protectBy is a known risk above its strength on the original text. targetFrom is a lower bound. firstPossible and firstCertain bracket the first change at this strength. Null means unavailable.",
 'Finish with {"final":"brief report"}. Use only returned evidence. No edit was applied. New prose quality is unknown.'
].join("\n");
function begin(t){if(selected(t.permissions))t.forecast={schema:1,steps:[]}}
const contentFor=out=>"Hemlock tool result\n"+wire(out);
function item(t,call,out,seen){
 const v=out.value;
 return {call,trace:v.trace,strength:v.strength,status:v.status,kind:v.range.kind,seen,
    cases:v.cases,range:v.range,
    stamp:digest(["forecast-read:1",t.id,t.agent,t.task,call,t.turns[call-1].text,contentFor(out),seen])};
}
function returned(t,cmd,content,actual){
 if(!t.forecast||!actual?.ok)return;
 const call=t.turns.length,out=answer(cmd);
 need(out.ok&&cmd.command===key&&contentFor(out)===content&&content===contentFor(actual));
 t.forecast.steps.push(item(t,call,out,false));
 pending.set(t,{call,content,out});
}
function dispatched(t,sent){
 const p=pending.get(t);
 if(!p)return;
 // Check the actual provider packet after the desk applies its prompt transformations.
 const row=t.forecast.steps.at(-1),last=sent.at(-1),prior=sent.at(-2);
 need(last?.role==="user"&&last.content===p.content&&prior?.role==="assistant"&&
   prior.content===t.turns[p.call-1].text&&row.call===p.call&&t.turns.length===p.call);
 p.sent=true;
}
function observed(t){
 const p=pending.get(t);
 if(!p)return;
 const row=t.forecast.steps.at(-1);
 need(p.sent&&row.call===p.call&&t.turns.length===p.call);
 Object.assign(row,item(t,p.call,p.out,true));
 pending.delete(t);
}
function checked(t){
 if(!t?.forecast)return t;
 try{
   need(exact(t.forecast,"schema","steps")&&t.forecast.schema===1&&Array.isArray(t.forecast.steps)&&
     !t.parent&&Array.isArray(t.turns)&&t.turns.length<=64);
   const steps=[];
   for(const [i,turn] of t.turns.entries()){
     if(turn.finish!=="stop")continue;
     let q;
     try{q=readJSON(turn.text)}catch{continue}
     if(q?.command!==key)continue;
     const r=answer(q);
     if(r.code==="INVALID_INPUT")continue;
     need(r.ok);
     steps.push(item(t,i+1,r,i+1<t.turns.length));
   }
   need(digest(steps)===digest(t.forecast.steps));
   return {...t,forecast:{schema:1,steps}};
 }catch{return {...t,forecast:{invalid:true}}}
}
module.exports={key,grant,forms,selected,allowed,answer,interact,suggestion,instruction,begin,returned,dispatched,observed,checked};
