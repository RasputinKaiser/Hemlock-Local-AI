"use strict";
const {app}=require("electron");
const fs=require("node:fs");
const path=require("node:path");
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.disableHardwareAcceleration();
const result=(data,code)=>{
  fs.writeFileSync(path.join(process.env.HEMLOCK_DATA_DIR,"dock-smoke.json"),JSON.stringify(data,null,2));
  app.exit(code);
};
let seen=false;
app.on("browser-window-created",(_e,w)=>{
  if(seen)return;seen=true;
  w.webContents.once("did-finish-load",async()=>{
    try{
      w.setSize(1310,820);
      await sleep(600);
      const checks=await w.webContents.executeJavaScript("("+smoke.toString()+")()");
      const img=await w.webContents.capturePage();
      fs.writeFileSync(path.join(process.env.HEMLOCK_DATA_DIR,"hemlock-dock-and-windows.png"),img.toPNG());
      w.setSize(880,720);
      w.webContents.setZoomFactor(1.5);
      await sleep(400);
      const narrow=await w.webContents.executeJavaScript("("+narrowCheck.toString()+")()");
      result({ok:true,...checks,narrow},0);
    }catch(e){result({ok:false,error:e.stack||e.message},1);}
  });
});
async function smoke(){
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const until=async(fn,label)=>{for(let i=0;i<60;i++){const x=fn();if(x)return x;await wait(45);}throw Error(label);};
  const dock=id=>document.querySelector(".understory-dock button[data-window-id='"+id+"']");
  const win=id=>document.querySelector(".window-"+id);
  const press=(key,attrs={})=>document.activeElement.dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true,cancelable:true,...attrs}));
  const open=async id=>{(await until(()=>dock(id),"dock "+id)).click();await until(()=>win(id)?.classList.contains("is-active"),"active "+id);};
  await open("center"); await open("chat"); await open("artifact");
  if(document.querySelectorAll(".dock-app-glyph").length<5)throw Error("new icon tiles missing");
  const order=[];
  for(let i=0;i<3;i++){
    press("`",{ctrlKey:true});await wait(140);
    const active=document.querySelector(".os-window.is-active");
    if(!active?.contains(document.activeElement))throw Error("keyboard focus was left behind");
    order.push(active.dataset.windowId);
  }
  if(new Set(order).size!==3)throw Error("cycle repeated: "+order);
  const place=async(id,key,target)=>{await open(id);press(key,{ctrlKey:true,altKey:true});await until(()=>win(id)?.dataset.placement===target,"tile "+id+" "+target);};
  const rect=id=>{const a=win(id).getBoundingClientRect();return {x:a.x,y:a.y,width:a.width,height:a.height};};
  const frame=id=>{const s=win(id).style;return [s.left,s.top,s.width,s.height].join(",");};
  const initial=frame("chat");
  await place("chat","ArrowLeft","left");
  await place("chat","ArrowRight","right");
  press("ArrowDown",{ctrlKey:true,altKey:true});
  await until(()=>win("chat")?.dataset.placement==="floating","restore chat");
  await wait(450);
  const restored=frame("chat");
  if(restored!==initial)throw Error("restored dimensions changed "+JSON.stringify({initial,restored}));
  await place("chat","ArrowLeft","left");
  await place("artifact","ArrowRight","right");
  await open("center");
  win("center").querySelector("button[aria-label='Minimize Command Center']").click();
  await until(()=>dock("center").classList.contains("is-minimized")&&!win("center"),"minimized indicator");
  await wait(520);
  const left=rect("chat"),right=rect("artifact");
  if(Math.abs(left.x+left.width-right.x)>1.5||Math.abs(left.height-right.height)>1.5)throw Error("windows overlap or gap");
  await open("center");
  if(dock("center").classList.contains("is-minimized"))throw Error("dock did not restore");
  win("center").querySelector("button[aria-label='Minimize Command Center']").click();
  await until(()=>dock("center").classList.contains("is-minimized"),"minimize again");
  await wait(500);
  return {cycleOrder:order,sideBySide:[left,right],minimizeRestore:true,floatRestore:true,dockKeyboardFocus:true};
}
async function narrowCheck(){
  const root=document.querySelector(".understory-dock");
  const apps=root.querySelector(".dock-command");
  const pinned=[...root.querySelectorAll("[data-dock-group='pinned']")];
  pinned[0].focus();
  pinned[0].dispatchEvent(new KeyboardEvent("keydown",{key:"End",bubbles:true,cancelable:true}));
  await new Promise(r=>setTimeout(r,90));
  if(document.activeElement!==apps||document.documentElement.scrollWidth>innerWidth+1)throw Error("narrow dock keyboard or page overflow");
  return {dockHorizontalScroll:root.scrollWidth>root.clientWidth,allAppsKeyboardReachable:true,width:innerWidth};
}
setTimeout(()=>result({ok:false,error:"smoke timed out"},1),24000).unref();
require("./main.cjs");
