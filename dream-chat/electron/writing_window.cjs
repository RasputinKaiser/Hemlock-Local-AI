"use strict";
// An independent, pinned document with no preload, parent IPC or filesystem
// origin. Launches only on a user's explicit click in the trusted main frame.
const path=require("node:path"),fs=require("node:fs"),crypto=require("node:crypto");
const {exact}=require("./desktop_actions.cjs");
const hash="454f050828db259bd9fb3ba8f4e5aff3b3a72f1a75cea52615a1b2d43836cba1";
function readInspector(){
 const f=require('./frozen_assets.cjs').local('Writing-inspector.html'),stat=fs.lstatSync(f);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||stat.size>500000||path.relative(f,fs.realpathSync.native(f)))
    throw Error("Writing inspector unavailable");
 const bytes=fs.readFileSync(f);
 if(crypto.createHash("sha256").update(bytes).digest("hex")!==hash)throw Error("Writing inspector changed");
 return bytes;
}
function canSave(item){
 return /^blob:null\/[0-9a-f-]{36}$/i.test(item.getURL())&&
   ["writing-review.json","maple-experiment.json"].includes(item.getFilename())&&item.getMimeType()==="application/json";
}
function writingWindow(win,show){
 let child,opening;
 async function open(input){
    if(!exact(input))throw Error("Writing inspector accepts no arguments");
    if(opening)return opening;
    if(child&&!child.isDestroyed()){
      if(show){if(child.isMinimized())child.restore();child.focus();}
      return {ready:true,sha256:hash,isolated:true};
    }
    const html=readInspector();
    const {BrowserWindow,session}=require("electron");
    const isolated=session.fromPartition("writing-"+crypto.randomUUID(),{cache:false});
    isolated.setPermissionRequestHandler((_wc,_p,cb)=>cb(false));
    isolated.setPermissionCheckHandler(()=>false);
    isolated.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*","ws://*/*","wss://*/*","file://*/*","ftp://*/*"]},(_e,cb)=>cb({cancel:true}));
    const w=new BrowserWindow({parent:win,show:false,width:1160,height:815,minWidth:360,minHeight:440,
       backgroundColor:"#f6f6ef",title:"Writing inspector",autoHideMenuBar:true,
       webPreferences:{session:isolated,contextIsolation:true,sandbox:true,nodeIntegration:false,
          webviewTag:false,devTools:!show,offscreen:!show,backgroundThrottling:show,spellcheck:false}});
    child=w;
    const wc=w.webContents;
    wc.setWindowOpenHandler(()=>({action:"deny"}));
    wc.on("will-navigate",e=>e.preventDefault());
    wc.on("will-attach-webview",e=>e.preventDefault());
    // No unattended or scripted exports. Electron asks the human for a local
    // save destination. Neither the main renderer nor an agent receives it.
    isolated.on("will-download",(e,item,from)=>{
      if(!show||from!==wc||!canSave(item)){e.preventDefault();return;}
      item.setSaveDialogOptions({title:"Save a local writing file",defaultPath:item.getFilename(),
          filters:[{name:"JSON",extensions:["json"]}]});
    });
    w.once("closed",()=>{if(child===w)child=null;});
    opening=w.loadURL("data:text/html;charset=utf-8;base64,"+html.toString("base64")).then(()=>{
       if(show)w.show();return {ready:true,sha256:hash,isolated:true};
    }).catch(()=>{if(!w.isDestroyed())w.destroy();throw Error("Writing inspector failed to open");})
      .finally(()=>{opening=null;});
    return opening;
 }
 return {open,current:()=>child};
}
module.exports={writingWindow,readInspector,canSave,hash};
