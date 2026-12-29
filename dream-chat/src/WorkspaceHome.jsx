import React, {useEffect,useRef,useState} from "react";
import {Icon} from "./components/Icons.jsx";
import "./workspaceHome.css";
import {TrainingDesk} from "./TrainingDesk.jsx";
import {modelCatalog,modelOpenFeedback,projectFolderFeedback} from "./workspaceHomeState.js";

const surfaces=[
 ["threads","chat","Projects","Open saved work and switch project threads."],
 ["artifact","apps","Artifacts","View and inspect the things your agent makes."],
 ["receipts","check","Receipts","See what ran and review the evidence."],
 ["memory","memory","Memory","Review what Hemlock has learned."],
];
export function WorkspaceHome({onOpen,onFolder,onDismiss,taskStatus,api,training}) {
 const [tab,setTab]=useState("workspace"), [models,setModels]=useState(null);
 const [feedback,setFeedback]=useState({text:"",retryId:null}), [busy,setBusy]=useState(null), [slow,setSlow]=useState(false);
 const [catalogState,setCatalogState]=useState("idle"), [reload,setReload]=useState(0);
 const pending=useRef(null);
 const title=useRef(null);
 useEffect(()=>{title.current?.focus();},[]);
 useEffect(()=>{
   if(tab!=="models")return;
   if(!api){setCatalogState("unavailable");return;}
   let drop=false;
   setCatalogState("loading");
   const timer=setTimeout(()=>{if(!drop){drop=true;setCatalogState("error");}},8000);
   Promise.resolve().then(()=>api.list()).then(modelCatalog).then(xs=>{if(!drop){setModels(xs);setCatalogState(xs.length?"ready":"empty");}}).catch(()=>{if(!drop)setCatalogState("error");}).finally(()=>clearTimeout(timer));
   return ()=>{drop=true;clearTimeout(timer);};
 },[tab,api,reload]);
 useEffect(()=>{if(!busy)return;const timer=setTimeout(()=>setSlow(true),4000);return()=>clearTimeout(timer);},[busy]);
 function select(next){setTab(next);}
 function open(id){onDismiss();onOpen(id);}
 async function launch(id){
   if(pending.current||!api)return;
   pending.current=id;setBusy(id);setSlow(false);setFeedback({text:"",retryId:null});
   try{if(await api.open(id)!==true)throw Error("Model window not opened");setFeedback({text:"Opened a local model window.",retryId:null});}
   catch(e){setFeedback({text:modelOpenFeedback(e),retryId:id});}
   finally{pending.current=null;setBusy(null);}
 }
 async function chooseFolder(){
   if(pending.current)return;
   pending.current="folder";setBusy("folder");setSlow(false);setFeedback({text:"",retryId:null});
   try{const outcome=projectFolderFeedback(await onFolder());if(outcome.dismiss)onDismiss();else setFeedback({text:outcome.text,retryId:null});}
   catch{setFeedback({text:projectFolderFeedback("failed").text,retryId:null});}
   finally{pending.current=null;setBusy(null);}
 }
 return <section className={tab==="training"?"home-os home-training":"home-os"} aria-label="HemlockOS home" onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();onDismiss(true);}}}>
  <aside className="home-rail">
   <div className="home-mark"><Icon name="tree" size={22}/><span>Hemlock<span>OS</span></span></div>
   <nav aria-label="Workspace areas">
    {[["workspace","desktop","Workspace"],["models","apps","Models"],["access","settings","Apps & files"],...(training?[["training","activity","Training"]]:[])].map(([id,icon,label])=><button key={id} type="button" aria-current={tab===id?"page":undefined} onClick={()=>select(id)}><Icon name={icon} size={17}/>{label}</button>)}
    <button type="button" onClick={()=>open("dream")}><Icon name="moon" size={17}/>Dream Lab</button>
    <button type="button" onClick={()=>open("activity")}><Icon name="windows" size={17}/>Activity</button>
   </nav>
   <button className="home-return" type="button" onClick={()=>onDismiss(true)}>Back to windows <span aria-hidden="true">↗</span></button>
  </aside>
  <div className="home-content">
   <header className="home-heading"><h1 ref={title} tabIndex={-1}>{tab==="models"?"Models":tab==="access"?"Apps & files":tab==="training"?"Cedar Training":"Workspace"}</h1>
   <p>{tab==="models"?"Open a local model without changing your project or default.":tab==="access"?"Give an agent the tools and files it needs for the current project.":tab==="training"?"Check training progress, saved checkpoints, and held-out scores.":"A local desk for projects, models, and work you can review."}</p></header>
   {tab==="workspace"&&<>
      <div className="home-actions"><button type="button" className="home-primary" disabled={!!busy} onClick={chooseFolder}>Choose project folder</button><button type="button" disabled={!api||!!busy} onClick={()=>launch("cedar")}>Open Cedar</button><button type="button" onClick={()=>select("models")}>Browse models</button></div>
      <div className="home-surface-list" aria-label="Workspace apps">{surfaces.map(([id,icon,label,desc])=><button key={id} type="button" onClick={()=>open(id)}><Icon name={icon} size={19}/><span><strong>{label}</strong><small>{desc}</small></span><b aria-hidden="true">↗</b></button>)}</div>
   </>}
   {tab==="models"&&<div className="home-models" aria-busy={catalogState==="loading"}>
      {catalogState==="ready"&&models?.map(m=><div className="home-model" key={m.id}><div><strong dir="auto">{m.title}</strong><small>{m.dream?"Dream target":"Worker"} · {m.ready?"Available":"Not set up"}</small></div><button type="button" disabled={!m.ready||!!busy} aria-label={m.ready?"Open "+m.title:m.title+" is not set up"} onClick={()=>launch(m.id)}>{busy===m.id?"Opening…":m.ready?"Open":"Unavailable"}</button></div>)}
      {catalogState==="loading"&&<p role="status">Reading installed models…</p>}
      {catalogState==="empty"&&<p>No local models were found. Set up a model in Settings.</p>}
      {catalogState==="unavailable"&&<p>Local model controls are unavailable in this workspace.</p>}
      {catalogState==="error"&&<p role="status">Couldn’t read the model catalog.</p>}
      {["empty","error"].includes(catalogState)&&<div className="home-actions"><button type="button" onClick={()=>setReload(n=>n+1)}>Refresh models</button><button type="button" onClick={()=>open("settings")}>Open Settings</button></div>}
   </div>}
   {tab==="training"&&<TrainingDesk api={training}/>}
   {tab==="access"&&<><div className="home-access">
    <article><h2>Project files</h2><p>Choose the folder for the current thread. A project folder does not give the agent your entire disk.</p><button type="button" disabled={!!busy} onClick={chooseFolder}>Choose project folder</button></article>
    <article><h2>Agent tools</h2><p>Use the existing local tool catalog, with workspace limits and receipts. Operations outside that catalog are not enabled here.</p><button type="button" onClick={()=>open("center")}>Open Command Center</button></article>
   </div><p className="home-access-note">Review consequential edits before applying them. Use Activity to see pending work.</p></>}
   <div className="home-result"><span role="status" aria-live="polite">{busy==="folder"?"Waiting for a project folder…":busy?(slow?"Still opening the model. You can browse other workspace tabs.":"Opening local model…"):feedback.text}</span>{!busy&&feedback.retryId&&<button type="button" onClick={()=>launch(feedback.retryId)}>Retry model</button>}</div>
  </div>
  <aside className="home-inspector" aria-label="Workspace status">
   <h2>Local desk</h2>
   <dl><div><dt>Task</dt><dd>{taskStatus}</dd></div><div><dt>Dream targets</dt><dd>Cedar, Maple</dd></div><div><dt>Worker output</dt><dd>Verify before training</dd></div></dl>
   <button type="button" onClick={()=>open("receipts")}>Review receipts <span aria-hidden="true">↗</span></button>
  </aside>
 </section>;
}
