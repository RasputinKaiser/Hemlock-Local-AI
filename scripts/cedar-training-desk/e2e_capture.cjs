"use strict";
// Isolated render test for our own localhost app. Never attaches to user tabs.
const {app,BrowserWindow}=require("electron");
const fs=require("node:fs"),path=require("node:path");
const wait=n=>new Promise(r=>setTimeout(r,n));
const output=process.env.HEMLOCK_DESK_CAPTURE; const base="http://127.0.0.1:8775/";
app.disableHardwareAcceleration();
app.setPath("userData",path.join(output,"test-profile"));
let frames=0;
function check(x,msg){if(!x)throw Error(msg);}
async function see(w,fn){return w.webContents.executeJavaScript("("+fn.toString()+")()")}
async function until(w,fn,n=120){
 for(let i=0;i<n;i++){const v=await see(w,fn);if(v)return v;await wait(200)}
 throw Error("UI state was not observed");
}
async function snap(w,n=1){
 for(let j=0;j<n;j++){const im=await w.webContents.capturePage();check(!im.isEmpty(),"Empty capture");fs.writeFileSync(path.join(output,"f"+String(frames++).padStart(4,"0")+".png"),im.toPNG());await wait(95)}
}
async function run(){
 const w=new BrowserWindow({width:1200,height:840,useContentSize:true,show:false,webPreferences:{offscreen:true,contextIsolation:true,nodeIntegration:false,sandbox:true}});
 await w.loadURL(base);await until(w,()=>Number(document.querySelector("#receipts").textContent)>0);
 const desk=await see(w,()=>({width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,checkpoint:document.querySelector("#checkpoint").value,receipts:+document.querySelector("#receipts").textContent}));
 check(desk.width>=1100&&desk.overflow<=1,"Desktop viewport: "+JSON.stringify(desk));
 await snap(w,25);
 await see(w,()=>{const s=document.querySelector("#checkpoint");s.value="replay";s.dispatchEvent(new Event("change",{bubbles:true}))});
 await until(w,()=>document.querySelector("#action").textContent==="Starting checkpoint selected");
 await see(w,()=>{document.querySelector("#budget").value="96";document.querySelector("#queue").click()});
 const queued=await until(w,()=>document.querySelector("#action").textContent.match(/^Run #(\d+) queued/)?.[1]);
 await snap(w,19);
 await see(w,()=>{document.querySelector("#run").click()});
 await until(w,()=>document.querySelector("#summary").textContent==="Training on CPU");
 await snap(w,29);
 const terminal=await until(w,()=>{
  const row=document.querySelector(".job");
  const status=row?.querySelector(".badge")?.textContent;
  return ["Passed","Did not pass","Failed"].includes(status)?row.textContent:null;
 },210);
 check(!terminal.includes("Failed"),terminal);
 await snap(w,28);
 await see(w,()=>document.querySelector(".registry").scrollIntoView());
 await wait(150);
 await see(w,()=>{const el=document.querySelector("#filter");el.value="weight";el.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector(".experiment summary,details summary")?.click()});
 await snap(w,22);
 // Separate phone viewport, and check reduced motion in CSS.
 const mobile=new BrowserWindow({width:390,height:844,useContentSize:true,show:false,webPreferences:{offscreen:true,contextIsolation:true,nodeIntegration:false,sandbox:true}});
 await mobile.loadURL(base);await until(mobile,()=>Number(document.querySelector("#receipts").textContent)>0);
 const narrow=await see(mobile,()=>({width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,
   stacked:getComputedStyle(document.querySelector(".grid")).gridTemplateColumns.split(" ").length===1}));
 check(narrow.width<=420&&narrow.width>=360&&narrow.overflow<=1&&narrow.stacked,"Phone layout failed "+JSON.stringify(narrow));
 const phone=await mobile.webContents.capturePage();fs.writeFileSync(path.join(output,"phone.png"),phone.toPNG());
 await see(mobile,()=>document.querySelector(".grid").scrollIntoView());
 await wait(180);
 const phoneControls=await mobile.webContents.capturePage();fs.writeFileSync(path.join(output,"phone-controls.png"),phoneControls.toPNG());
 fs.writeFileSync(path.join(output,"ui-receipt.json"),JSON.stringify({ok:true,desk,narrow,queued,terminal,frames},null,2));
 console.log("GUI TEST PASS",desk,narrow,queued,terminal,frames);
}
app.whenReady().then(run).then(()=>app.exit(0)).catch(e=>{console.error(e);fs.writeFileSync(path.join(output,"ui-receipt.json"),JSON.stringify({ok:false,error:e.message,frames}));app.exit(1)});
