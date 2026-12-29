"use strict";
// One capability surface for the desktop, live model tools and replay.
// Only JSON envelopes cross the boundary. No path, program, URL or renderer code is accepted.
const {runExperiment, EXPERIMENTS, BOUNDS} = require("./physics_sandbox.cjs");
const {createHash}=require("node:crypto");

const APPS = {
  center: "Command Center", chat: "Chat / Code", threads: "Threads", artifact: "Artifact Studio",
  sips: "SIPS Control", memory: "Memory Garden", dream: "Dream Lab", activity: "Activity",
  receipts: "Receipts", map: "Project Map", grove: "Understory Grove", settings: "Settings",
  lab: "Test Lab", crew: "Agents", plugins: "Plugins", notebook: "Notebook", training: "Training"
};
const PLUGINS = {
  calculator: {name:"Calculator", description:"Add or subtract two finite numbers.", commands:["calculator.add","calculator.subtract"]},
  physics: {name:"Physics", description:"Hemlock’s local simulator. Six bounded experiments.", commands:["physics.run"]},
  library: {name:"Record lookup", description:"Read one record from the attached in-memory collection.", commands:["library.read"]},
};
const ACTIONS={
  "desktop.list":"{}", "desktop.open":'{"app":"lab"}', "desktop.minimize":'{"app":"lab"}',
  "desktop.tile":'{"app":"lab","side":"left|right"}', "desktop.inspect":'{"app":"lab"}',
  "plugins.list":"{}", "calculator.add":'{"a":1,"b":2}', "calculator.subtract":'{"a":3,"b":2}',
  "library.read":'{"id":"A1"}', "physics.run":'{"experiment":"collision","input":{"velocityA":4}}',
  "notebook.add":'{"title":"Result","body":"Plain text"}', "notebook.list":"{}",
  "notebook.read":'{"id":1}', "activity.list":"{}", "receipts.list":"{}",
  "lab.summary":"{}", "training.status":"{}", "agent.status":"{}", "settings.status":"{}"
};
const PLUGIN_FOR=Object.fromEntries(Object.entries(PLUGINS).flatMap(([key,p])=>p.commands.map(id=>[id,key])));
const OWN=(o,k)=>Object.hasOwn(o,k);
const object=o=>o!==null && typeof o==="object" && !Array.isArray(o);
const exact=(o,...keys)=>object(o) && Object.keys(o).length===keys.length && keys.every(k=>OWN(o,k));
const validText=(s,cap)=>typeof s==="string" && s.trim().length>0 && s.length<=cap && !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s);
function canonical(x){
  if (Array.isArray(x))return "["+x.map(canonical).join(",")+"]";
  if(object(x))return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}";
  if(typeof x==="number"&&!Number.isFinite(x))throw Error("Non-finite value");
  return JSON.stringify(x);
}
const digest=x=>createHash("sha256").update(canonical(x)).digest("hex");
function readJSON(raw,limit=8192){
  if(typeof raw!=="string" || Buffer.byteLength(raw)>limit)throw Error("Input too long");
  const value=JSON.parse(raw);
  // JSON.parse otherwise silently retains only the last occurrence of an object key.
  const levels=[];
  for(const match of raw.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)){
    const t=match[0];
    if(t==='{'||t==='['){levels.push(new Set());if(levels.length>24)throw Error("Input too deep");}
    else if(t==='}'||t===']')levels.pop();
    else if(/^\s*:/.test(raw.slice(match.index+t.length))){
      const name=JSON.parse(t), seen=levels.at(-1);
      if(seen.has(name))throw Error("Duplicate key");
      seen.add(name);
    }
  }
  return value;
}
function newSession({records={},disabled=[],notes=[],views={},summaries={}}={}){
  return {records:{...records},disabled:[...disabled],notes:structuredClone(notes),views:{...views},
          summaries:structuredClone(summaries),events:[],experiments:[]};
}
function list(state){
  const plugins=Object.entries(PLUGINS).map(([id,p])=>({id,...p,available:!state.disabled.includes(id)}));
  const apps=Object.keys(APPS).map(id=>({id,name:APPS[id],state:state.views[id]||"closed"}));
  return {apps,plugins,experiments:EXPERIMENTS,records:Object.keys(state.records),actions:ACTIONS};
}
function output(ok,code,value=null){return {ok,code,value};}
function attempt(state,request){
  const bad=()=>output(false,"INVALID_INPUT");
  const done=value=>output(true,"OK",value);
  if(!exact(request,"command","input")||typeof request.command!=="string"||!object(request.input))return bad();
  const {command:id,input:v}=request;
  if(!OWN(ACTIONS,id))return output(false,"NOT_ALLOWED");
  if(OWN(PLUGIN_FOR,id)&&state.disabled.includes(PLUGIN_FOR[id]))return output(false,"PLUGIN_DISABLED");
  if(ACTIONS[id]==="{}"&&!exact(v))return bad();
  if(id==="desktop.list")return done(list(state));
  if(id==="plugins.list")return done(list(state).plugins);
  if(id.startsWith("desktop.")){
    const tile=id==="desktop.tile";
    if(!(tile?exact(v,"app","side")&&["left","right"].includes(v.side):exact(v,"app"))
       ||typeof v.app!=="string"||!OWN(APPS,v.app))return bad();
    if(id==="desktop.inspect")return done({name:APPS[v.app],state:state.views[v.app]||"closed",summary:state.summaries[v.app]??null});
    if(id==="desktop.minimize"&&(!state.views[v.app]||state.views[v.app]==="closed"))return output(false,"WINDOW_CLOSED");
    state.views[v.app]=tile?v.side:id==="desktop.open"?"normal":"minimized";
    return done({app:v.app,state:state.views[v.app]});
  }

  if(id.startsWith("calculator.")){
    if(!exact(v,"a","b")||![v.a,v.b].every(n=>Number.isFinite(n)&&Math.abs(n)<1e12))return bad();
    return done(id==="calculator.add"?v.a+v.b:v.a-v.b);
  }
  if(id==="library.read"){
    if(!exact(v,"id")||!validText(v.id,32))return bad();
    return OWN(state.records,v.id)?done(state.records[v.id]):output(false,"RECORD_UNAVAILABLE");
  }
  if(id==="physics.run"){
    if(!exact(v,"experiment","input")||!EXPERIMENTS.includes(v.experiment)||!object(v.input))return bad();
    const allowed=BOUNDS[v.experiment];
    if(Object.entries(v.input).some(([k,n])=>!OWN(allowed,k)||!Number.isFinite(n)||n<allowed[k][0]||n>allowed[k][1]))return bad();
    const {experiment,input,measured,steps}=runExperiment(v);
    const result={experiment,input,measured,steps};state.experiments.push(result);
    return done(result);
  }
  if(id==="notebook.list")return done(state.notes.map(({id,title})=>({id,title})));
  if(id==="notebook.read"){
    if(!exact(v,"id")||!Number.isSafeInteger(v.id))return bad();
    const note=state.notes.find(n=>n.id===v.id);
    return note?done(note):output(false,"NOTE_UNAVAILABLE");
  }
  if(id==="notebook.add"){
    if(!exact(v,"title","body")||!validText(v.title,90)||!validText(v.body,1800))return bad();
    if(state.notes.length>=100)return output(false,"NOTE_LIMIT");
    const note={id:(state.notes.at(-1)?.id||0)+1,title:v.title,body:v.body};
    state.notes.push(note);
    return done(note);
  }
  if(id==="activity.list"||id==="receipts.list")return done(state.events.slice(-12).map(e=>({seq:e.seq,command:e.command,code:e.result.code})));
  const summary={ "lab.summary":"lab","training.status":"training","agent.status":"crew","settings.status":"settings" }[id];
  return summary&&OWN(state.summaries,summary)?done(state.summaries[summary]):output(false,"NO_SNAPSHOT");
}
function dispatch(state,request){
  let result;
  try{ result=attempt(state,request); }catch{ result=output(false,"INVALID_INPUT"); }
  const cmd=typeof request?.command==="string"&&OWN(ACTIONS,request.command)?request.command:"denied";
  state.events.push({seq:state.events.length+1,command:cmd,result});
  return result;
}
module.exports={APPS,PLUGINS,ACTIONS,PLUGIN_FOR,list,newSession,dispatch,readJSON,exact,digest,canonical};
