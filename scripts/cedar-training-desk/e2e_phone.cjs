"use strict";
const {app,BrowserWindow}=require("electron");
const fs=require("node:fs"),path=require("node:path");
const output=process.env.HEMLOCK_DESK_CAPTURE;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
app.disableHardwareAcceleration();app.setPath("userData",path.join(output,"profile"));
app.whenReady().then(async()=>{
 const w=new BrowserWindow({width:390,height:844,useContentSize:true,show:false,webPreferences:{offscreen:true,contextIsolation:true,nodeIntegration:false,sandbox:true}});
 await w.loadURL("http://127.0.0.1:8775/");let i=0;
 async function seq(n){for(let k=0;k<n;k++){let im=await w.webContents.capturePage();fs.writeFileSync(path.join(output,"p"+String(i++).padStart(4,"0")+".png"),im.toPNG());await wait(83)}}
 for(let k=0;k<60;k++){if(await w.webContents.executeJavaScript("Number(document.querySelector('#receipts').textContent)>0"))break;await wait(100)}
 await seq(19);
 await w.webContents.executeJavaScript("document.querySelector('.grid').scrollIntoView({behavior:'smooth'})");await seq(22);
 await w.webContents.executeJavaScript("document.querySelector('#jobs').scrollIntoView({behavior:'smooth'})");await seq(25);
 await w.webContents.executeJavaScript("document.querySelector('.registry').scrollIntoView({behavior:'smooth'})");await seq(17);
 await w.webContents.executeJavaScript("document.querySelector('details summary').click()");await seq(17);
 fs.writeFileSync(path.join(output,"done.json"),JSON.stringify({frames:i,view:'390x844'}));app.exit(0)
}).catch(e=>{console.error(e);app.exit(1)});
