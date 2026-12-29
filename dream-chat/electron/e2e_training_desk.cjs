"use strict";
// Headed test offscreen. Uses the genuine desktop IPC and the current local journal.
const {app}=require("electron");
const fs=require("node:fs");
const path=require("node:path");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
app.disableHardwareAcceleration();
function report(data){
  const dest=process.env.HEMLOCK_DATA_DIR;
  fs.mkdirSync(dest,{recursive:true});
  fs.writeFileSync(path.join(dest,"training-smoke.json"),JSON.stringify(data,null,2));
  console.log("[hemlock training smoke]",JSON.stringify(data));
}
let attempted=false;
app.on("browser-window-created",(_e,w)=>{
 if(attempted)return;attempted=true;
 w.webContents.once("did-finish-load",async()=>{
  try{
   await wait(450);
   // Run the smoke interaction in the isolated renderer.
   const value=await w.webContents.executeJavaScript("("+smoke.toString()+")()");
   w.setSize(850,700);
   w.webContents.setZoomFactor(1.75);
   await wait(180);
   const box=await w.webContents.executeJavaScript("(()=>{const x=document.querySelector('.home-os');return {hadPanel:!!document.querySelector('.training-hero'),overflows:x.scrollWidth>x.clientWidth+1}})()");
   if(!box.hadPanel||box.overflows)throw Error("Narrow layout overflow: "+JSON.stringify(box));
   w.setSize(1180,800);
   w.webContents.setZoomFactor(1);
   await wait(180);
   let screenshot=false; try { const img=await w.webContents.capturePage();
   fs.writeFileSync(path.join(process.env.HEMLOCK_DATA_DIR,"training-desk-smoke.png"),img.toPNG()); screenshot=true; } catch {}
   report({...value,narrowLayout:true,screenshot});app.quit();
  }catch(e){report({ok:false,error:e.message});app.exit(1);}
 });
});
async function smoke(){
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const appear=async(fn)=>{for(let i=0;i<80;i++){const x=fn();if(x)return x;await sleep(75);}throw Error("Element did not appear");};
 let home=await appear(()=>document.querySelector(".home-os")||[...document.querySelectorAll(".desktop-strip button")].find(b=>b.textContent.trim()==="Workspace home"));
 if(!home.classList.contains("home-os"))home.click();
 await appear(()=>document.querySelector(".home-os"));
 const btn=(root,heading)=>[...document.querySelectorAll(root+" button")].find(x=>x.textContent.trim().startsWith(heading));
 (await appear(()=>btn(".home-os","Training"))).click();
 await appear(()=>document.querySelector(".training-hero progress"));
 const snap=await window.mapleDesktop.cedarTraining.snapshot();
 const picked=snap.runs.find(x=>x.id==="scratch-250m");
 if(!picked||picked.parameters!==251781120||picked.current.step<1024||!picked.saved)throw Error("Missing verified machine telemetry");
 const pane=()=>document.querySelector(".training-desk");
 if(!pane().innerText.includes("Last reported save")||!pane().innerText.includes("Held-out prediction"))throw Error("Summary did not render");
 btn(".training-desk","Pause updates").click();
 await appear(()=>btn(".training-desk","Follow updates"));
 btn(".training-desk","Refresh now").click();
 btn(".training-runlist","Cedar 7.2M").click();
 await appear(()=>document.querySelector(".training-state")?.textContent==="Completed");
 btn(".training-runlist","Cedar 250M").click();
 await appear(()=>document.querySelector(".training-hero h2")?.textContent==="Cedar 250M");
 return {ok:true,seen:picked.current.step,reportedSave:picked.saved.step,bitsDomains:picked.latest.metrics.length,completedHistory:true,manualRefresh:true};
}
setTimeout(()=>{report({ok:false,error:"Timed out waiting for main window."});app.exit(1);},24_000).unref();
require("./main.cjs");
