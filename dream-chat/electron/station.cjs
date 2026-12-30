"use strict";
const {app,BrowserWindow,ipcMain,dialog,session,Menu}=require("electron");
const fs=require("node:fs"),path=require("node:path");
const {pathToFileURL}=require("node:url");
const {Station}=require("./station_host.cjs");
app.disableHardwareAcceleration();
const file=path.resolve(__dirname,"../dist-os/os.html");
const location=pathToFileURL(file).href;
function createStation({profile,show=true,confirm,provider,training,qaClipboard,qaOperator}){
  require("../scripts/runtime-check.cjs").assertElectron(process.versions.electron);
  const win=new BrowserWindow({show:false,width:1450,height:940,minWidth:400,minHeight:420,
    title:"HemlockOS",backgroundColor:"#102c29",autoHideMenuBar:true,
    webPreferences:{offscreen:!show,backgroundThrottling:show,sandbox:true,contextIsolation:true,nodeIntegration:false,devTools:!show,
      webviewTag:false,preload:path.join(__dirname,"station_preload.cjs")}});
  let closing=false,deciding=false;
  const wc=win.webContents;
  const writing=require("./writing_window.cjs").writingWindow(win,show);
  const operator=require("./operator_gate.cjs").operatorGate({win,dialog,show,qaOperator});
  const operatorReady=(!show&&typeof qaOperator==="function")||(()=>{
    try {return !!require("./operator_gate.cjs").installed();} catch {return false;}
  })();
  const send=s=>{if(!wc.isDestroyed())wc.send("station:changed",s);};
  const state=new Station({profile,provider,training,operatorReady,
    notify:send,notifyDraft:send,
    confirm:confirm||((message,detail,scope)=>dialog.showMessageBox(win,{type:"question",title:"HemlockOS · Local access",
      buttons:["Cancel",scope==="story"?"Create file":scope==="diagnosis"?"Save decision":scope==="experiment"?"Keep limited result":scope==="link"?"Keep unverified link":scope==="revoke"?"Revoke":"Run locally"],defaultId:0,cancelId:0,message,detail}).then(x=>x.response===1))});
  session.defaultSession.setPermissionRequestHandler((w,p,cb)=>cb(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);
  session.defaultSession.webRequest.onBeforeRequest({urls:["http://*/*","https://*/*","ws://*/*","wss://*/*"]},(_,cb)=>cb({cancel:true}));
  wc.setWindowOpenHandler(()=>({action:"deny"}));
  wc.on("will-navigate",e=>e.preventDefault());
  wc.on("will-attach-webview",e=>e.preventDefault());
  ipcMain.handle("station:request",async(e,op,input)=>{
    if(closing||e.sender!==wc||e.senderFrame!==wc.mainFrame||wc.getURL()!==location)throw Error("Not the active workspace");
    try{
      // Operator-selected report bytes only. Never enter Station state, history, jobs or the agent registry.
      if(op==="clinic-operator"&&!operatorReady)throw Error("The separate Windows repair operator is missing or failed verification.");
      const value=op==="clinic-operator"?await operator.open(input):op==="clinic-inbox"?require("./clinic_inbox.cjs").admit(input):
        op==="clinic-copy"?require("./clinic_request.cjs").copy(input,show?
          (win.isFocused()?t=>require("electron").clipboard.writeText(t):null):qaClipboard):
        op==="writing-inspector"?await writing.open(input):op==="choose-file"||op==="save-copy"?
        await require("./file_exchange.cjs").exchange({op,x:input,h:state,dialog,win}):await state.command(op,input);
      return {ok:true,value};
    }
    catch(error){return {ok:false,reason:error.message.slice(0,320)};}
  });
  win.on("close",async e=>{
    e.preventDefault();
    if(closing||deciding)return;
    deciding=true;
    try{await closeDesk()}finally{deciding=false}
  });
  async function closeDesk(){
    if(show&&operator.busy()){
      await dialog.showMessageBox(win,{type:"info",title:"HemlockOS",message:"Close the native operator first.",detail:"Any confirmed trial continues under workstation control."});
      return;
    }
    if(show&&(state.pool.busy()||state.control)){
      const q=await dialog.showMessageBox(win,{type:"question",message:"Stop local work and exit HemlockOS?",
        detail:"Running agents and tests will be cancelled. Partial results stay on this PC.",
        buttons:["Keep working","Stop and close"],defaultId:0,cancelId:0});
      if(q.response!==1)return;
    }
    closing=true;
    try{
      await state.shutdown();
      win.destroy();
    }catch{
      if(win.isDestroyed())return;
      closing=false;
      if(!show)return;
      const answer=await dialog.showMessageBox(win,{type:"warning",title:"HemlockOS",
        message:"Changes could not be saved",
        detail:"Keep the window open to copy your work or retry saving. Closing now may discard unsaved changes.",
        buttons:["Keep open","Close without saving"],defaultId:0,cancelId:0});
      if(answer.response===1&&!win.isDestroyed()){closing=true;win.destroy();}
    }
  }
  win.once("closed",()=>ipcMain.removeHandler("station:request"));
  if(show)win.once("ready-to-show",()=>win.show());
  Menu.setApplicationMenu(null);
  const ready=win.loadFile(file);
  return {win,state,ready,writing};
}
function profileAt(profile){
  fs.mkdirSync(profile,{recursive:true});
  if(path.relative(profile,fs.realpathSync.native(profile)))throw Error("Profile cannot redirect");
  app.setPath("userData",profile);
}
module.exports={createStation,profileAt,launch};
function launch(){
  const check=process.argv.includes("--workspace-check");
  const profile=check?fs.mkdtempSync(path.join(require("node:os").tmpdir(),"Hemlock-check-")):path.resolve(__dirname,"../../local-profile");
  profileAt(profile);
  if(!app.requestSingleInstanceLock()){app.quit();}
  else{
    if(check)setTimeout(()=>app.exit(2),25000).unref();
    app.whenReady().then(async()=>{
      const lab=createStation(check?{profile,show:false,confirm:async()=>false}:{profile});
      await lab.ready;
      if(check){
        const status=await require("./station_check.cjs")(lab);
        const snapshot=lab.state.snapshot();
        const ok=status.desktop&&status.api==="function"&&!status.fail&&status.title==="HemlockOS"&&snapshot.mode==="idle";
        console.log(JSON.stringify({ok,status,models:snapshot.catalog.map(m=>({name:m.name,files:m.staged})),apps:Object.keys(snapshot.apps).length,
          inspected:snapshot.latest,profile:"disposable",inference:false}));
        await lab.state.shutdown();app.exit(ok?0:1);
      }
    }).catch(error=>{
      if(check)console.error(error.message);
      else dialog.showErrorBox("Could not open HemlockOS",error.message);
      app.exit(1);
    });
    app.on("second-instance",()=>{const w=BrowserWindow.getAllWindows()[0];if(w){w.restore();w.focus();}});
    app.on("window-all-closed",()=>app.quit());
  }
}
