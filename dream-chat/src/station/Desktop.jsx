import React,{useState,useEffect,useLayoutEffect,useRef,useCallback} from "react";
import {createRoot} from "react-dom/client";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/dm-mono/latin-400.css";
import "@fontsource/newsreader/latin-500.css";
import {WindowFrame} from "./Frame.jsx";
import {coveredByFront} from "./exposure.js";
import {stationFeed} from "../stationFeed.js";
import {WindowBoundary} from "../components/WindowBoundary.jsx";
import {Icon} from "../components/Icons.jsx";
import {resizeWindow,moveWindow} from "../windowManager.js";
import {META,Glyph,ModelIcon,models,Wallpaper,clock,shortDate} from "./Kit.jsx";
import {Agents,Chat,Threads,live} from "./Agents.jsx";
import {Cedar} from "./Cedar.jsx";
import {Files} from "./Files.jsx";
const ModelLab=React.lazy(()=>import("./ModelLab.jsx").then(mod=>({default:mod.ModelLab})));
import {TestLab} from "./TestLab.jsx";
import {Notebook,Plugins,Grove,Library,Journal,Control,Settings} from "./Utilities.jsx";
import "./station.css";
import "./review.css";
import {Launcher} from "./Launcher.jsx";
import "./access.css";
import {Home} from "./Home.jsx";
import {sessionDrafts} from "./sessionDrafts.js";
import {pairStatus} from "./appPairs.js";
import "./home.css";
import {Experiments,experimentMessage} from "./ExperimentDesk.jsx";

const COMPONENTS={weights:ModelLab,center:Home,map:Control,lab:TestLab,chat:Chat,crew:Agents,threads:Threads,notebook:Notebook,
  memory:Notebook,dream:Experiments,artifact:Files,sips:Library,grove:Grove,receipts:Journal,activity:Journal,
  settings:Settings,plugins:Plugins,training:Cedar};
const PINNED=["crew","lab","weights","dream","chat","notebook","artifact","plugins","receipts","settings"];
const api=window.hemlockOS;
function Clock(){
 const [now,set]=useState(Date.now);
 useEffect(()=>{const t=setInterval(()=>set(Date.now()),15000);return()=>clearInterval(t);},[]);
 return <time>{shortDate(now)}<b>{clock(now)}</b></time>;
}
function WorkspaceWidget({s,open}){
 const active=s.agentPool.filter(live);
 return <section className="widget" aria-label="Workbench status">
  <div className="section-line"><strong>Local agents</strong><button onClick={()=>open("crew")} title="Open Agents" aria-label="Open Agents"><Icon name="chevronRight" size={15}/></button></div>
  {s.catalog.map(m=>{
    const group=active.filter(t=>t.agent===m.id);
    const review=group.find(t=>t.review),paused=group.find(t=>t.paused),task=review||paused||group[0];
    const status=review?"Review":paused?"Paused":s.progress?.agent===m.id?s.progress.phase:task?"Queued":m.staged?"Staged":"Absent";
    return <button key={m.id} className="widget-model" onClick={()=>open("crew",review?{review:true}:task?{job:task.id}:undefined)}>
      <ModelIcon id={m.id}/><span>{m.name}</span><small>{status}</small>
    </button>;
  })}
  <div className="widget-links"><button onClick={()=>open("activity")}><Icon name="activity" size={15}/>{active.length?active.length+(active.length===1?" live task":" live tasks"):"Activity"}</button><button onClick={()=>open("plugins")}><Icon name="apps" size={14}/>{Object.keys(s.plugins).length-s.disabled.length} plugins</button></div>
 </section>;
}
function Desktop(){
 const [chatDrafts]=useState(sessionDrafts),[agentDrafts]=useState(sessionDrafts);
 const [s,update]=useState(null),[fault,warn]=useState(""),[menu,setMenu]=useState(null),[launcher,toggle]=useState(false);
 const [jump,go]=useState(null),[dockStop,setDockStop]=useState("apps");
 const remembered=useRef(new Map()),requestFocus=useRef(false),returnTo=useRef(null);
 const consumed=useCallback(j=>go(current=>current===j?null:current),[]);
 const [snap,setSnap]=useState(null),canvas=useRef(null),pointer=useRef(null),opener=useRef(null),restore=useRef(null);
 const req=useCallback(async(op,input={},options={})=>{
   try{
     const r=await api.request(op,input);
     if(!r.ok)throw Error(r.reason);
     return r.value;
   }catch(e){
     if(options.inline&&op==="lookup-source")return null;
     if(options.inline&&op==="experiment"&&input.op?.startsWith("case-"))return {localError:experimentMessage(e.message)};
     warn(op==="experiment"?experimentMessage(e.message):e.message);return null;
   }
 },[]);
 useEffect(()=>{
   if(!api){warn("Open HemlockOS from the local desktop launcher.");return;}
   const feed=stationFeed(()=>req("snapshot"),update,()=>warn("Workspace updates interrupted. Reopen the app to refresh."));
   const off=api.subscribe(feed.accept);
   feed.refresh();
   return()=>{feed.close();off();};
 },[req]);
 const ready=!!s;
 useLayoutEffect(()=>{
   if(!ready)return;
   const node=canvas.current;
   const observer=new ResizeObserver(()=>{if(node.clientWidth>=240&&node.clientHeight>=146)req("resize",{width:node.clientWidth,height:node.clientHeight});});
   observer.observe(node);return()=>observer.disconnect();
 },[ready,req]);
 const arrange=useCallback((app,action="open",bounds)=>{
   if(action==="open"||action==="focus")requestFocus.current=true;
   setMenu(null);toggle(false);return req("window",{app,action,bounds});
 },[req]);
 const rememberField=useCallback(el=>{
   const frame=el?.closest(".os-window");
   if(frame&&el.closest(".window-body")&&!el.matches(".window-body"))remembered.current.set(frame.dataset.windowId,el);
 },[]);
 const pair=useCallback(input=>{
   rememberField(document.activeElement);
   requestFocus.current=true;
   setMenu(null);toggle(false);go(null);return req("pair",input);
 },[req,rememberField]);
 const showApps=useCallback((e,mode="apps")=>{
   rememberField(document.activeElement);
   restore.current=e?.currentTarget||document.activeElement;
   setMenu(null);toggle(mode);
 },[rememberField]);
 const open=useCallback((id,target)=>{
   if(target?.findSaved&&(id==="notebook"||id==="threads"))return showApps(undefined,id==="threads"?"threads":"workspace");
   if(target?.pair)return pair(target.pair);
   go(target?{...target,app:id}:null);
   return arrange(id);
 },[arrange,pair,showApps]);
 const dismiss=useCallback(()=>{
   toggle(false);setMenu(null);
   returnTo.current=restore.current||opener.current;
   restore.current=null;
 },[]);
 function focusApp(id,remember=true){
   const body=canvas.current?.querySelector(".is-active .window-body");
   if(!body)return opener.current?.focus();
   const prior=remember&&remembered.current.get(id);
   if(prior&&body.contains(prior)&&!prior.disabled&&prior.getClientRects().length)prior.focus();
   else body.focus({preventScroll:true});
 }
 const last=useRef(undefined);
 useLayoutEffect(()=>{
   if(!s||menu||launcher)return;
   const changed=last.current!==s.focus;
   last.current=s.focus;
   for(const id of remembered.current.keys())if(s.windows[id]?.state==="closed")remembered.current.delete(id);
   const target=returnTo.current;
   returnTo.current=null;
   const move=requestFocus.current;
   requestFocus.current=false;
   if(target?.isConnected&&target.getClientRects().length&&!target.disabled){target.focus({preventScroll:true});return}
   const active=document.activeElement;
   if((changed||move||target||active===document.body&&s.focus)&&!active?.closest(".is-active .window-body")){
     if(move||target||active===document.body||active.closest(".os-window")&&!active.closest(".is-active"))focusApp(s.focus);
   }
 },[s,menu,launcher]);
 function cycleRegion(back){
   const active=document.activeElement;
   rememberField(active);
   const regions=[()=>opener.current.focus()];
   if(s.focus)regions.push(()=>focusApp(s.focus));
   regions.push(()=>(document.querySelector(".dock button[data-app='"+s.focus+"']")||document.querySelector(".dock button"))?.focus());
   const here=active.closest(".top")?0:active.closest(".dock")?regions.length-1:s.focus?1:0;
   regions[(here+regions.length+(back?-1:1))%regions.length]();
 }
 function menuKeys(e){
   const nodes=[...e.currentTarget.querySelectorAll('[role="menuitem"]')];
   const at=nodes.indexOf(e.target);
   if(e.key==="Escape"||e.key==="Tab"){
     e.preventDefault();e.stopPropagation();dismiss();return
   }
   const step={ArrowDown:1,ArrowUp:-1,Home:-at,End:nodes.length-at-1}[e.key];
   if(!Number.isInteger(step)||at<0)return;
   e.preventDefault();nodes[(at+step+nodes.length)%nodes.length].focus();
 }

 useLayoutEffect(()=>{
   if(!s)return;
   const key=e=>{
     if(e.isComposing||e.keyCode===229||e.defaultPrevented)return;
     if(e.key==="Escape"){if(menu||launcher)dismiss();return;}
     const k=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
     if(!launcher&&!menu&&!mod&&!e.altKey){
       if(k==="f8"&&s.pair){e.preventDefault();if(!e.repeat)pair({action:e.shiftKey?"undo":"switch"});return}
       if(k==="f6"){e.preventDefault();cycleRegion(e.shiftKey);return}
       if(k==="f1"){e.preventDefault();open("settings",{keyboard:true});return}
     }
     if(!mod||e.altKey&&e.shiftKey)return;
     if(k==="k"){e.preventDefault();if(launcher)dismiss();else showApps(menu?{currentTarget:restore.current}:undefined);return}
     if(k==="p"&&e.shiftKey&&!e.altKey){
       e.preventDefault();if(launcher)toggle("actions");else showApps(menu?{currentTarget:restore.current}:undefined,"actions");return;
     }
     if(k==="f"&&e.shiftKey&&!e.altKey){
       e.preventDefault();if(launcher)toggle("workspace");else showApps(menu?{currentTarget:restore.current}:undefined,"workspace");return;
     }
     if(k==="t"&&e.shiftKey&&!e.altKey){
       e.preventDefault();if(launcher)toggle("threads");else showApps(menu?{currentTarget:restore.current}:undefined,"threads");return;
     }
     if(!e.altKey&&["+","=","-","0"].includes(k)){
       e.preventDefault();req("scale",{step:k==="0"?0:k==="-"?-1:1});return;
     }
     if(launcher||menu)return;
     if(!e.altKey&&!e.shiftKey&&k==="n"&&["artifact","notebook","memory","dream"].includes(s.focus)){
       e.preventDefault();
       if(s.focus==="artifact")open("artifact",{newFile:true});
       else open(s.focus==="memory"||s.focus==="dream"?"notebook":s.focus,{newNote:true});
       return;
     }
     if(!e.altKey&&k==="m"&&e.shiftKey){e.preventDefault();if(!e.repeat)open("chat",{unsent:true});return}
     if(!e.altKey&&!e.shiftKey&&k==="l"&&(s.focus==="chat"||s.focus==="crew")){
       e.preventDefault();if(!e.repeat)open(s.focus,{compose:true});return
     }
     if(!e.altKey&&k==="h"&&e.shiftKey){e.preventDefault();open("center");return}
     if(!e.altKey&&k==="r"&&e.shiftKey){e.preventDefault();open("crew",{review:true});return}
     if(k==="tab"&&!e.altKey){
       e.preventDefault();rememberField(document.activeElement);requestFocus.current=true;
       req("cycle",{backward:e.shiftKey});return;
     }
     if(!e.altKey)return;
     if(k==="d"){e.preventDefault();req("desktop");return;}
     const op={arrowleft:"left",arrowright:"right",arrowup:"maximize",arrowdown:"restore",m:"minimize",w:"close"}[k];
     if(op&&s.focus){e.preventDefault();if(op==="maximize"&&s.windows[s.focus].state==="maximized")return;arrange(s.focus,op);}
   };
   window.addEventListener("keydown",key);
   return()=>window.removeEventListener("keydown",key);
 },[s,launcher,menu,arrange,req,showApps,dismiss,pair,open,rememberField]);
 function menuAt(id,el){
   restore.current=el;
   const rect=el.getBoundingClientRect();
   setMenu({id,x:Math.max(8,Math.min(window.innerWidth-205,rect.left)),y:Math.max(6,Math.min(window.innerHeight-325,rect.bottom+4))});
 }
 function drag(e,id,edge=null){
   if(pointer.current||e.target.closest(".window-controls")||e.button!==0||e.isPrimary===false)return;
   const w=s.windows[id],handle=e.currentTarget;
   if(w.state==="maximized")return;
   const el=handle.closest(".os-window"),pid=e.pointerId,x=e.clientX,y=e.clientY;
   const size={width:canvas.current.clientWidth,height:canvas.current.clientHeight};
   const listeners=new AbortController(),opt={signal:listeners.signal};
   const paint=b=>Object.assign(el.style,{left:b.x+"px",top:b.y+"px",width:b.width+"px",height:b.height+"px"});
   let final=w,side=null;
   const move=event=>{
     if(event.pointerId!==pid)return;
     const dx=event.clientX-x,dy=event.clientY-y;
     final=edge?resizeWindow(w,edge,dx,dy,size):moveWindow(w,dx,dy,size,{altKey:true});
     paint(final.bounds);
     if(!edge){
       const next=event.clientX<10?"left":event.clientX>size.width-10?"right":event.clientY<50?"maximize":null;
       if(next!==side){side=next;setSnap(side)}
     }
   };
   const finish=(commit=false,bounds=w.bounds)=>{
     if(listeners.signal.aborted)return;
     listeners.abort();
     if(handle.hasPointerCapture?.(pid))handle.releasePointerCapture(pid);
     el.classList.remove("moving");pointer.current=null;setSnap(null);
     if(commit&&final!==w)arrange(id,side||"bounds",final.bounds);
     else if(el.isConnected&&!el.classList.contains("is-maximized"))paint(bounds);
   };
   const cancel=()=>finish();
   const cancelled=event=>{if(event.pointerId===pid)cancel()};
   pointer.current={id,start:w,cancel,replace:b=>finish(false,b)};
   el.classList.add("moving");
   try{handle.setPointerCapture(pid)}catch{/* Window listeners also handle uncaptured pointers. */}
   window.addEventListener("pointermove",move,opt);
   window.addEventListener("pointerup",event=>{if(event.pointerId===pid)finish(true)},opt);
   window.addEventListener("pointercancel",cancelled,opt);
   handle.addEventListener("lostpointercapture",cancelled,opt);
   window.addEventListener("blur",cancel,opt);
   window.addEventListener("resize",cancel,opt);
   document.addEventListener("visibilitychange",()=>{if(document.hidden)cancel()},opt);
   window.addEventListener("keydown",k=>{if(k.key==="Escape"){k.preventDefault();k.stopPropagation();cancel()}},{...opt,capture:true});
 }
 useLayoutEffect(()=>{
   const p=pointer.current;if(!p)return;
   const next=s?.windows[p.id];
   if(!next||next.state!==p.start.state||["x","y","width","height"].some(k=>next.bounds[k]!==p.start.bounds[k]))p.replace(next?.bounds);
 },[s]);
 useLayoutEffect(()=>()=>pointer.current?.cancel(),[]);
 if(!s)return <div className="startup" role="status">{fault||"Opening HemlockOS…"}</div>;
 const running=s.agentPool.filter(live),pending=running.filter(t=>t.review).length;
 const dock=[...PINNED,...Object.keys(s.apps).filter(k=>!PINNED.includes(k)&&s.windows[k].state!=="closed")];
 const partner=s.pair?.apps.find(id=>id!==s.focus);
 const blocked=!!(launcher||menu),dockTarget=dock.includes(dockStop)?dockStop:"apps";
 return <main className={"station "+s.settings.wallpaper+(s.settings.reduced?" still":"")+(s.settings.contrast?" high-contrast":"")}
   style={{"--reading-scale":s.settings.scale/100}}>
  <div className="launcher-read" role="status" aria-atomic="true">{s.apps[s.focus]||"Desktop"} · {s.settings.scale}%{pending?" · "+pending+" pending reviews":""}</div>
  <div className="launcher-read" role="status" aria-atomic="true">{pairStatus(s)}</div>
  {!s.focus&&<h1 className="launcher-read">HemlockOS desktop</h1>}
  <Wallpaper/>
  <div className="top" role="group" inert={blocked} aria-label="System bar">
   <button className="brand" onClick={showApps} aria-haspopup="dialog" aria-expanded={!!launcher} aria-label="Open launcher" ref={opener}><Icon name="tree" size={22}/>Hemlock<b>OS</b></button>
   <span className="divider"/><button className="focused-name" onClick={e=>s.focus?menuAt(s.focus,e.currentTarget):showApps(e)}>{s.apps[s.focus]||"Desktop"}</button>
   <button className="top-search" aria-label="Find apps, files and shortcuts" aria-keyshortcuts="Control+k Control+Shift+f" aria-haspopup="dialog" onClick={showApps}><Icon name="search" size={14}/><span>Search</span><kbd>Ctrl K</kbd></button>
   <span className="space"/>
   {s.pair&&<div className="pair-controls" role="group" aria-label="Paired windows">
     <button aria-label={"Switch to "+s.apps[partner]} aria-keyshortcuts="F8" title={pairStatus(s)} onClick={()=>pair({action:"switch"})}>
       <Icon name="windows" size={16}/><span>{s.apps[partner]}</span><kbd>F8</kbd></button>
     <button aria-label="Undo pair" aria-keyshortcuts="Shift+F8" title="Undo pair · Shift + F8" onClick={()=>pair({action:"undo"})}>
       <Icon name="restore" size={16}/><span>Undo pair</span></button>
   </div>}
   {s.fixture&&s.agentPool.length>0&&<span className="fixture-tag">Scripted control</span>}
   <button className={"status"+(pending?" needs-review":"")} onClick={()=>open("crew",pending?{review:true}:undefined)}><i className="lamp"/>{pending?"Review "+pending:running.length?running.length+(running.length===1?" task":" tasks"):s.mode==="idle"?"Local":s.mode}</button>
   <button className="show" aria-label={s.canRestore?"Restore windows":"Show desktop"} title="Show desktop · Ctrl + Alt + D" onClick={()=>req("desktop")}><Icon name={s.canRestore?"windows":"desktop"} size={16}/></button>
   <button className="tray" aria-label="Open settings" onClick={()=>open("settings")}><Icon name="settings" size={16}/></button>
   <Clock/>
  </div>
  <div className="workspace-messages" inert={blocked}>
    {s.saveFault?<div className="save-warning" role="alert">
       <span>{s.saveFault}</span><button onClick={()=>req("retry-save")}>Retry save</button>
    </div>:s.recoveredDrafts?.length>0&&<div className="draft-restored" role="status">
       <span>Recovered {s.recoveredDrafts.length===1?"one draft":s.recoveredDrafts.length+" drafts"} after the last session.</span>
       <button onClick={()=>{open("center");req("dismiss-recovery")}}>Review drafts</button>
       <button onClick={()=>req("dismiss-recovery")} aria-label="Dismiss recovery message" title="Dismiss"><Icon name="close" size={14}/></button>
    </div>}
  </div>
  <section ref={canvas} inert={blocked} onFocusCapture={e=>rememberField(e.target)} className="canvas" aria-label="Desktop" onPointerDown={e=>{if(e.target===e.currentTarget)setMenu(null);}}>
   <WorkspaceWidget s={s} open={open}/>
   <div className="shortcuts">{["artifact","notebook","lab"].map(id=><button key={id} onClick={()=>open(id)}><Glyph id={id} size={42}/>{s.apps[id]}</button>)}</div>
   {Object.entries(s.windows).map(([id,w])=>{
     if(w.state==="closed")return null;
     const App=COMPONENTS[id],hidden=w.state==="minimized";
     return <div key={id} hidden={hidden} className="app-wrap">
      <WindowFrame windowState={hidden?{...w,state:"normal"}:w} active={s.focus===id} covered={s.focus!==id&&coveredByFront(s.windows,id)}
       meta={{label:s.apps[id],icon:META[id][0]}}
       onFocus={k=>arrange(k,"focus")} onDragStart={drag} onResizeStart={drag}
       onMinimize={k=>arrange(k,"minimize")} onMaximize={k=>arrange(k,"maximize")} onClose={k=>arrange(k,"close")} onActions={menuAt}
       onResize={(k,edge,dx,dy)=>arrange(k,"bounds",resizeWindow(w,edge,dx,dy,{width:canvas.current.clientWidth,height:canvas.current.clientHeight}).bounds)}>
       <WindowBoundary label={s.apps[id]} windowId={id}><React.Suspense fallback={<div role="status" className="page">Opening {s.apps[id]}…</div>}>
         <App s={s} req={req} open={open} id={id}
           chatDrafts={id==="chat"||id==="center"?chatDrafts:undefined}
           agentDrafts={id==="crew"||id==="center"?agentDrafts:undefined} jump={jump?.app===id&&s.focus===id?jump:null} consumed={consumed}/>
       </React.Suspense></WindowBoundary>
      </WindowFrame>
     </div>;
   })}
   {snap&&<div className={"snap "+snap}/>}
  </section>

  <div className="dock-space" inert={blocked}>
   <nav className="dock" aria-label="Dock" aria-description="Use Left and Right to move between apps. Use Enter to open or minimize." onFocus={e=>setDockStop(e.target.dataset.app||"apps")} onWheel={e=>{if(!e.deltaX)e.currentTarget.scrollLeft+=e.deltaY;}} onKeyDown={e=>{
      if(e.ctrlKey||e.altKey||e.metaKey)return;
      if(["ContextMenu","F10"].includes(e.key)&&e.target.dataset.app&&(e.key!=="F10"||e.shiftKey)){
        e.preventDefault();menuAt(e.target.dataset.app,e.target);return;
      }
      if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
      e.preventDefault();
      const items=[...e.currentTarget.querySelectorAll("button")];
      const next=e.key==="Home"?0:e.key==="End"?items.length-1:(items.indexOf(e.target)+(e.key==="ArrowRight"?1:-1)+items.length)%items.length;
      items[next].focus();
    }}>
    <button tabIndex={dockTarget==="apps"?0:-1} title="All apps · Ctrl + K" className="dock-app" aria-label="All apps" aria-haspopup="dialog" onClick={showApps}><Glyph id="" size={44}/><span>Apps</span></button>
    <i className="divider"/>
    {dock.map(id=>{
     const state=s.windows[id].state,focused=s.focus===id;
     return <button key={id} tabIndex={dockTarget===id?0:-1} className={"dock-app "+state+(focused?" focused":"")} aria-pressed={focused} data-app={id} aria-label={s.apps[id]+" · "+(focused?"focused":state)} title={s.apps[id]}
        onContextMenu={e=>{e.preventDefault();menuAt(id,e.currentTarget);}}
        onClick={()=>arrange(id,focused?"minimize":"open")}>
       <Glyph id={id} size={44}/>{id==="crew"&&running.length>0&&<b>{pending?"!":running.length}</b>}
       <span>{META[id][2]}</span><i/>
     </button>;
    })}
   </nav>
  </div>
  {menu&&<div className="menu-back" onPointerDown={dismiss}><div className="window-menu" role="menu" aria-label={s.apps[menu.id]+" window actions"} onKeyDown={menuKeys} onPointerDown={e=>e.stopPropagation()} style={{left:menu.x,top:menu.y}}>
    <strong>{s.apps[menu.id]}</strong>
    {[["open","Bring to front"],["left","Tile left"],["right","Tile right"],["maximize","Toggle maximize"],["restore","Restore size"],["minimize","Minimize"],["close","Close window"]].map(([key,label])=>
      <button key={key} role="menuitem" tabIndex={-1} autoFocus={key==="open"} onClick={()=>arrange(menu.id,key)}>{label}</button>)}
  </div></div>}
  {launcher&&<Launcher key={launcher} initial={launcher} {...{s,open,dismiss}}/>}
  {(fault||s.settingsNotice)&&<div className="toast" role="alert" inert={blocked}>{fault||s.settingsNotice}<button onClick={()=>{warn("");req("dismiss");}}>Dismiss</button></div>}
 </main>;
}
createRoot(document.getElementById("root")).render(<Desktop/>);
