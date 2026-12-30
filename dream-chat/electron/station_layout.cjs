"use strict";
const WM=require("../src/windowManager.js");
const {APPS}=require("./lab_workspace.cjs");
const visible=w=>["normal","maximized"].includes(w.state);
const active=ws=>Object.values(ws).filter(visible).sort((a,b)=>b.zOrder-a.zOrder)[0]?.windowId||null;
const ordered=ws=>Object.values(ws).filter(visible).sort((a,b)=>b.zOrder-a.zOrder).map(w=>w.windowId);
const rectKeys=["x","y","width","height"];
const validRect=b=>b&&rectKeys.every(k=>Number.isFinite(b[k]));
const differs=(a,b)=>rectKeys.some(k=>a[k]!==b[k]);
function reflow(item,size){
 // A narrow display is a constraint, not a resize gesture. Retain the
 // requested rectangles while clamped, including across a restart.
 const {preferred, ...rest}=item;
 const floating=["normal","closed"].includes(item.state)||item.state==="minimized"&&item.minimizedFrom!=="maximized";
 const useBounds=floating&&!["left","right"].includes(item.snapTarget);
 const bounds=useBounds&&validRect(preferred?.bounds)?preferred.bounds:item.bounds;
 const restoreBounds=validRect(preferred?.restoreBounds)?preferred.restoreBounds:item.restoreBounds;
 const next=WM.reflowWindow({...rest,bounds,restoreBounds},size);
 const keep={};
 if(useBounds&&validRect(bounds)&&differs(bounds,next.bounds))keep.bounds=bounds;
 if(validRect(restoreBounds)&&differs(restoreBounds,next.restoreBounds))keep.restoreBounds=restoreBounds;
 if(keep.bounds||keep.restoreBounds)next.preferred=keep;
 return next;
}
function createLayout(size,restored=null){
 const windows={};let i=0;
 for(const id of Object.keys(APPS)){
   const wide=["weights","lab","crew","center","threads","training","artifact","dream"].includes(id);
   const width=wide?Math.min(970,Math.max(760,size.width-385)):id==="chat"?680:600;
   const height=wide?Math.min(686,size.height-44):id==="chat"?Math.min(680,Math.max(486,size.height-50)):486;
   const bounds={x:44+i%5*24,y:27+i%4*24,width,height};
   const state=WM.createWindowState(id,{canvas:size});
   const prev=restored?.[id];
   const min={width:Math.min(wide?420:322,size.width),height:Math.min(270,size.height)};
   const base=WM.clampBounds(bounds,size,min);
   const raw=prev?.windowId===id?prev:{...state,state:restored==null&&id==="center"?"normal":"closed",bounds:base,restoreBounds:base};
   windows[id]=reflow({...raw,minimumSize:min},size);
   i++;
 }
 return WM.normalizeZOrder(windows,active(windows));
}
function layout(ws,size,id,op,arg){
 if(!Object.hasOwn(APPS,id))throw Error("Unknown app");
 const original=ws[id];
 if(visible(original)&&original.focus&&op==="focus")return ws;
 if(op==="open"||op==="focus"){
   return original.state==="closed"?WM.openWindowBounds(ws,id,size):WM.focusWindow(ws,id,undefined,size);
 }
 let next={...ws};
 if(op==="minimize"||op==="close"){
   const state=op==="minimize"?"minimized":"closed";
   if(original.state==="closed")return ws;
   next[id]=WM.setWindowState(original,state,size);
   return WM.normalizeZOrder(next,active(next));
 }
 if(!visible(original))next=layout(ws,size,id,"open");
 const {preferred,...item}=next[id];
 if(op==="maximize")next[id]=WM.toggleMaximize(item,size);
 else if(op==="left"||op==="right"){
   next[id]=WM.keyboardPlacement(item,"half-"+op,size);
   if(next[id].snapTarget!==op)throw Error("Make the desktop wider before tiling.");
 }else if(op==="restore")next[id]=WM.keyboardPlacement(item,"restore",size);
 else if(op==="bounds"){
   if(!arg||!["x","y","width","height"].every(k=>Number.isFinite(arg[k])))throw Error("Invalid bounds");
   const bounds=WM.clampBounds(arg,size,item.minimumSize);
   next[id]={...item,bounds,restoreBounds:bounds,state:"normal",snapTarget:null};
 }else throw Error("Unsupported window action");
 return WM.normalizeZOrder(next,id);
}
function projection(ws){
 return Object.fromEntries(Object.entries(ws).map(([k,w])=>[k,w.state==="normal"&&w.snapTarget?w.snapTarget:w.state]));
}
module.exports={visible,active,ordered,createLayout,layout,projection};
