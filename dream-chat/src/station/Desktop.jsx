import React,{useState,useEffect,useLayoutEffect,useRef,useCallback} from "react";
import {createRoot} from "react-dom/client";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/dm-sans/latin-600.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/dm-mono/latin-400.css";
import "@fontsource/newsreader/latin-500.css";
import {WindowFrame} from "./Frame.jsx";
import {WindowBoundary} from "../components/WindowBoundary.jsx";
import {Icon} from "../components/Icons.jsx";
import {resizeWindow,moveWindow} from "../windowManager.js";
import {nextWindowInCycle} from "../workspaceNavigation.js";
import {META,Glyph,ModelIcon,models,Wallpaper,clock,shortDate} from "./Kit.jsx";
import {Agents,Chat,Threads,live} from "./Agents.jsx";
import {Cedar} from "./Cedar.jsx";
import {Files} from "./Files.jsx";
const ModelLab=React.lazy(()=>import("./ModelLab.jsx").then(mod=>({default:mod.ModelLab})));
import {TestLab} from "./TestLab.jsx";
import {Notebook,Plugins,Grove,Library,Journal,Control,Settings} from "./Utilities.jsx";
import "./station.css";
import "./review.css";
import {Experiments,experimentMessage} from "./ExperimentDesk.jsx";

const COMPONENTS={weights:ModelLab,center:Control,map:Control,lab:TestLab,chat:Chat,crew:Agents,threads:Threads,notebook:Notebook,
  memory:Notebook,dream:Experiments,artifact:Files,sips:Library,grove:Grove,receipts:Journal,activity:Journal,
  settings:Settings,plugins:Plugins,training:Cedar};
const PINNED=["crew","lab","weights","dream","chat","notebook","artifact","plugins","receipts","settings"];
const api=window.hemlockOS;
function Clock(){
 const [now,set]=useState(Date.now);
 useEffect(()=>{const t=setInterval(()=>set(Date.now()),15000);return()=>clearInterval(t);},[]);
 return <time>{shortDate(now)}<b>{clock(now)}</b></time>;
}
function Launcher({s,open,dismiss}){
 const [query,search]=useState(""),[focus,choose]=useState(0);
 const grid=useRef(null),field=useRef(null);
 const term=query.trim().toLowerCase();
 const shown=Object.entries(s.apps).filter(([id,label])=>(label+" "+META[id][2]+" "+id).toLowerCase().includes(term));
 const selected=shown[focus];
 function clear(){search("");choose(0);field.current?.focus()}
 function keys(e){
   if(e.nativeEvent.isComposing||e.key==="Process"||e.keyCode===229)return;
   if(e.key==="Escape"){e.preventDefault();e.stopPropagation();dismiss();return}
   if(e.key==="Tab"){
     const nodes=[...e.currentTarget.querySelectorAll("input,button")];
     e.preventDefault();nodes[(nodes.indexOf(e.target)+(e.shiftKey?-1:1)+nodes.length)%nodes.length].focus();return;
   }
   const typed=e.target===field.current;
   if(typed&&e.key==="Enter"&&selected){e.preventDefault();open(selected[0]);return}
   if(!shown.length||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return;
   if(typed&&query&&["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
   const items=Array.from(grid.current.children);
   const cols=items.filter(x=>x.offsetTop===items[0].offsetTop).length;
   const at=typed?focus:items.indexOf(e.target);
   const offset={ArrowRight:1,ArrowLeft:-1,ArrowUp:-cols,ArrowDown:cols,Home:-at,End:items.length-1-at}[e.key];
   if(!Number.isInteger(offset)||at<0)return;
   const next=(at+offset+items.length)%items.length;
   e.preventDefault();
   choose(next);if(!typed)items[next].focus({preventScroll:true});
   items[next].scrollIntoView({block:"nearest",inline:"nearest"});
 }
 return <div className="shade" onPointerDown={dismiss}>
  <section className="launcher" role="dialog" aria-modal="true" aria-label="All apps" onPointerDown={e=>e.stopPropagation()} onKeyDown={keys}>
   <div className="search-box"><Icon name="search" size={19}/>
    <input ref={field} autoFocus type="search" placeholder="Find an app…" aria-label="Find an app" aria-describedby="app-result"
     value={query} onChange={e=>{search(e.target.value);choose(0);if(grid.current)grid.current.scrollTop=0}}/>
    <kbd>Esc</kbd>
   </div>
   {shown.length?<><div className="app-grid" ref={grid}>{shown.map(([id,label],i)=>
    <button key={id} data-picked={i===focus} onFocus={()=>choose(i)} onMouseMove={()=>{if(focus!==i)choose(i)}} onClick={()=>open(id)}><Glyph id={id} size={43}/>{label}
      <small>{s.windows[id].state==="closed"?"":s.windows[id].state==="minimized"?"Minimized":"Open"}</small></button>)}</div>
    <span id="app-result" role="status" className="launcher-read">{selected?.[1]} · {focus+1} of {shown.length}. Press Enter to open.</span></>
    :<div className="launcher-empty"><p id="app-result" role="status">No matching app. Try a shorter name.</p><button onClick={clear}>Show all apps</button></div>}
  </section>
 </div>;
}
function WorkspaceWidget({s,open}){
 const active=s.agentPool.filter(live);
 return <aside className="widget" aria-label="Workbench status">
  <div className="section-line"><strong>Local agents</strong><button onClick={()=>open("crew")} title="Open Agents" aria-label="Open Agents"><Icon name="chevronRight" size={15}/></button></div>
  {s.catalog.map(m=><button key={m.id} className="widget-model" onClick={()=>open("crew")}><ModelIcon id={m.id}/><span>{m.name}</span>
    <small>{s.progress?.agent===m.id?s.progress.phase:active.some(t=>t.agent===m.id&&t.review)?"Review":active.some(t=>t.agent===m.id)?"Queued":m.staged?"Staged":"Absent"}</small></button>)}
  <div className="widget-links"><button onClick={()=>open("activity")}><Icon name="activity" size={15}/>{active.length?active.length+(active.length===1?" live task":" live tasks"):"Activity"}</button><button onClick={()=>open("plugins")}><Icon name="apps" size={14}/>{Object.keys(s.plugins).length-s.disabled.length} plugins</button></div>
 </aside>;
}
function Desktop(){
 const [s,update]=useState(null),[fault,warn]=useState(""),[menu,setMenu]=useState(null),[launcher,toggle]=useState(false);
 const [snap,setSnap]=useState(null),canvas=useRef(null),pointer=useRef(null),opener=useRef(null),restore=useRef(null);
 const req=useCallback(async(op,input={},options={})=>{
   try{
     const r=await api.request(op,input);
     if(!r.ok)throw Error(r.reason);
     return r.value;
   }catch(e){
     if(options.inline&&op==="experiment"&&input.op?.startsWith("case-"))return {localError:experimentMessage(e.message)};
     warn(op==="experiment"?experimentMessage(e.message):e.message);return null;
   }
 },[]);
 useEffect(()=>{
   let live=true;
   if(!api){warn("Open HemlockOS from the local desktop launcher.");return;}
   const show=state=>{if(live&&state)update(old=>old&&old.version>state.version?old:state);};
   const off=api.subscribe(show);req("snapshot").then(show);
   return()=>{live=false;off();};
 },[req]);
 const ready=!!s;
 useLayoutEffect(()=>{
   if(!ready)return;
   const node=canvas.current;
   const observer=new ResizeObserver(()=>{if(node.clientWidth>=240&&node.clientHeight>=146)req("resize",{width:node.clientWidth,height:node.clientHeight});});
   observer.observe(node);return()=>observer.disconnect();
 },[ready,req]);
 const arrange=useCallback((app,action="open",bounds)=>{
   setMenu(null);toggle(false);return req("window",{app,action,bounds});
 },[req]);
 const open=useCallback(id=>arrange(id),[arrange]);
 const dismiss=useCallback(()=>{
   toggle(false);setMenu(null);
   const el=restore.current;
   restore.current=null;
   if(el?.isConnected&&el.getClientRects().length)el.focus({preventScroll:true});
   else opener.current?.focus();
 },[]);
 const showApps=useCallback(e=>{
   restore.current=e?.currentTarget||document.activeElement;
   setMenu(null);toggle(true);
 },[]);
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

 useEffect(()=>{
   if(!s)return;
   const key=e=>{
     if(e.isComposing||e.keyCode===229||e.defaultPrevented)return;
     if(e.key==="Escape"){if(menu||launcher)dismiss();return;}
     if(!e.ctrlKey&&!e.metaKey)return;
     const k=e.key.toLowerCase();
     if(k==="k"){e.preventDefault();if(launcher)dismiss();else showApps(menu?{currentTarget:restore.current}:undefined);return}
     if(launcher)return;
     if(k==="tab"){
       e.preventDefault();const next=nextWindowInCycle(s.windows,s.focus);
       if(next)arrange(next,"focus");return;
     }
     if(!e.altKey)return;
     if(k==="d"){e.preventDefault();req("desktop");return;}
     const op={arrowleft:"left",arrowright:"right",arrowup:"maximize",arrowdown:"restore",m:"minimize",w:"close"}[k];
     if(op&&s.focus){e.preventDefault();if(op==="maximize"&&s.windows[s.focus].state==="maximized")return;arrange(s.focus,op);}
   };
   window.addEventListener("keydown",key);
   return()=>window.removeEventListener("keydown",key);
 },[s,launcher,menu,arrange,req,showApps,dismiss]);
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
 return <main className={"station "+s.settings.wallpaper+(s.settings.reduced?" still":"")}>
  <Wallpaper/>
  <header className="top">
   <button className="brand" onClick={showApps} aria-haspopup="dialog" aria-expanded={launcher} aria-label="Open launcher" ref={opener}><Icon name="tree" size={22}/>Hemlock<b>OS</b></button>
   <span className="divider"/><button className="focused-name" onClick={e=>s.focus?menuAt(s.focus,e.currentTarget):showApps(e)}>{s.apps[s.focus]||"Desktop"}</button>
   <button className="top-search" aria-label="Find apps" aria-keyshortcuts="Control+k" aria-haspopup="dialog" onClick={showApps}><Icon name="search" size={14}/><span>Find apps</span><kbd>Ctrl K</kbd></button>
   <span className="space"/>
   {s.fixture&&s.agentPool.length>0&&<span className="fixture-tag">Scripted control</span>}
   <button className={"status"+(pending?" needs-review":"")} onClick={()=>open("crew")}><i className="lamp"/>{pending?"Review "+pending:running.length?running.length+(running.length===1?" task":" tasks"):s.mode==="idle"?"Local":s.mode}</button>
   <button className="show" aria-label={s.canRestore?"Restore windows":"Show desktop"} title="Show desktop · Ctrl + Alt + D" onClick={()=>req("desktop")}><Icon name={s.canRestore?"windows":"desktop"} size={16}/></button>
   <button className="tray" aria-label="Open settings" onClick={()=>open("settings")}><Icon name="settings" size={16}/></button>
   <Clock/>
  </header>
  <section ref={canvas} className="canvas" aria-label="Desktop" onPointerDown={e=>{if(e.target===e.currentTarget)setMenu(null);}}>
   <WorkspaceWidget s={s} open={open}/>
   <div className="shortcuts">{["artifact","notebook","lab"].map(id=><button key={id} onClick={()=>open(id)}><Glyph id={id} size={42}/>{s.apps[id]}</button>)}</div>
   {Object.entries(s.windows).map(([id,w])=>{
     if(w.state==="closed")return null;
     const App=COMPONENTS[id],hidden=w.state==="minimized";
     return <div key={id} hidden={hidden} className="app-wrap">
      <WindowFrame windowState={hidden?{...w,state:"normal"}:w} active={s.focus===id}
       meta={{label:s.apps[id],icon:META[id][0]}}
       onFocus={k=>arrange(k,"focus")} onDragStart={drag} onResizeStart={drag}
       onMinimize={k=>arrange(k,"minimize")} onMaximize={k=>arrange(k,"maximize")} onClose={k=>arrange(k,"close")} onActions={menuAt}
       onResize={(k,edge,dx,dy)=>arrange(k,"bounds",resizeWindow(w,edge,dx,dy,{width:canvas.current.clientWidth,height:canvas.current.clientHeight}).bounds)}>
       <WindowBoundary label={s.apps[id]} windowId={id}><React.Suspense fallback={<div role="status" className="page">Opening {s.apps[id]}…</div>}>
         <App s={s} req={req} open={open} id={id}/>
       </React.Suspense></WindowBoundary>
      </WindowFrame>
     </div>;
   })}
   {snap&&<div className={"snap "+snap}/>}
  </section>

  <div className="dock-space">
   <nav className="dock" aria-label="Dock" onWheel={e=>{if(!e.deltaX)e.currentTarget.scrollLeft+=e.deltaY;}} onKeyDown={e=>{
      if(!["ArrowLeft","ArrowRight"].includes(e.key))return;
      const items=[...e.currentTarget.querySelectorAll("button")];items[(items.indexOf(e.target)+(e.key==="ArrowRight"?1:-1)+items.length)%items.length].focus();
    }}>
    <button title="All apps · Ctrl + K" className="dock-app" aria-label="All apps" aria-haspopup="dialog" onClick={showApps}><Glyph id="" size={44}/><span>Apps</span></button>
    <i className="divider"/>
    {dock.map(id=>{
     const state=s.windows[id].state,focused=s.focus===id;
     return <button key={id} className={"dock-app "+state+(focused?" focused":"")} aria-pressed={focused} data-app={id} aria-label={s.apps[id]+" · "+(focused?"focused":state)} title={s.apps[id]}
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
  {launcher&&<Launcher {...{s,open,dismiss}}/>}
  {(fault||s.settingsNotice)&&<div className="toast" role="alert">{fault||s.settingsNotice}<button onClick={()=>{warn("");req("dismiss");}}>Dismiss</button></div>}
 </main>;
}
createRoot(document.getElementById("root")).render(<Desktop/>);
