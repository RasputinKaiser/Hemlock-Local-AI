"use strict";
const {contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("hemlockOS",{
  request:(op,input={})=>ipcRenderer.invoke("station:request",op,input),
  subscribe:callback=>{
    const onChange=(_e,snapshot)=>callback(snapshot);
    ipcRenderer.on("station:changed",onChange);
    return ()=>ipcRenderer.removeListener("station:changed",onChange);
  }
});
