"use strict";
// Session-only layout. Keep geometry for the two partners, never app state,
// draft contents, model inputs or a snapshot of the rest of the workspace.
const WM=require("../src/windowManager.js");
const {APPS}=require("./lab_workspace.cjs");
const {active,layout,visible,createLayout}=require("./station_layout.cjs");
function summary(pair){
 return pair?{apps:[...pair.apps],mode:pair.mode}:null;
}
function fit(windows,size,scale,pair){
 if(!pair||pair.mode==="free")return {windows,pair};
 const half=Math.floor(size.width/2);
 // Keep at least 330 logical pixels per app at increased reading sizes.
 const fits=pair.apps.every((id,i)=>(i?size.width-half:half)>=Math.max(windows[id].minimumSize.width,330*scale/100));
 const mode=fits?"split":"stack";
 const next={...windows};
 pair.apps.forEach((id,i)=>{
   const old=windows[id];
   if(!old||old.state==="closed")throw Error("A paired app was closed");
   const hidden=old.state==="minimized";
   const {preferred,...base}=hidden?WM.setWindowState(old,"normal",size):old;
   const target=fits?(i?"half-right":"half-left"):"maximize";
   const placed=WM.keyboardPlacement(base,target,size);
   next[id]=hidden?WM.setWindowState(placed,"minimized",size):placed;
 });
 return {windows:next,pair:{...pair,mode}};
}
function undo(windows,size,pair){
 const next={...windows};
 // Reflow the original bounds directly from the saved values. A temporary
 // narrow viewport must not destroy the user's previous wide layout.
 const original=createLayout(size,pair.before);
 for(const id of pair.apps){
   const old=original[id];
   if(next[id].state==="closed")continue;
   // Keep newly opened apps mounted. Closing would discard component state.
   next[id]=old.state==="closed"?WM.setWindowState({...old,state:"normal",openedAt:next[id].openedAt},"minimized",size):old;
 }
 const focus=pair.focus&&visible(next[pair.focus])?pair.focus:active(next);
 return {windows:WM.normalizeZOrder(next,focus),pair:null};
}
function operate({windows,canvas:size,pair,restore,settings:{scale}},request){
 const {action,apps}=request;
 if(!["start","switch","undo"].includes(action)||
    Object.keys(request).length!==(action==="start"?2:1))throw Error("Invalid pair action");
 if(action==="start"){
   if(!Array.isArray(apps)||apps.length!==2||apps[0]===apps[1]||
       ![apps[0],apps[1]].every(id=>typeof id==="string"&&Object.hasOwn(APPS,id)))throw Error("Choose two different apps");
 }else if(!pair)throw Error("No active pair");
 // Resolve Show Desktop on a private copy only after input validation.
 if(restore)for(const id of [...restore].reverse())windows=layout(windows,size,id,"open");
 if(action==="undo")return undo(windows,size,pair);
 if(action==="switch"){
   const [a,b]=pair.apps;
   const target=active(windows)===a?b:a;
   // Bring both above any overlapping window. Switching never reopens a
   // closed window or resets a manually chosen geometry.
   for(const id of [target===a?b:a,target]){
     if(windows[id].state==="closed")throw Error("A paired app was closed");
     windows=layout(windows,size,id,"focus");
   }
   return {windows,pair};
 }
 if(pair)({windows}=undo(windows,size,pair));
 const before=Object.fromEntries(apps.map(id=>[id,windows[id]]));
 const focus=active(windows);
 for(const id of [...apps].reverse())windows=layout(windows,size,id,"open");
 return fit(windows,size,scale,{apps:[...apps],focus,before});
}
function afterPlacement(pair,id,action){
 if(!pair?.apps.includes(id))return pair;
 if(action==="close")return null;
 return ["maximize","left","right","restore","bounds"].includes(action)?{...pair,mode:"free"}:pair;
}
module.exports={summary,operate,fit,afterPlacement};
