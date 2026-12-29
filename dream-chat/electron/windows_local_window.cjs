"use strict";
const path = require("node:path");
const { BrowserWindow, ipcMain } = require("electron");
const {randomUUID}=require("node:crypto");
const { createWindowsLocalChat } = require("./windows_local_chat.cjs");
const active = new Map();
let registered = false;
function register() {
  if (registered) return;
  registered = true;
  ipcMain.handle("hemlock-win:chat", async (event, messages) => {
    const state = active.get(event.sender.id);
    if (!state || event.senderFrame !== event.sender.mainFrame) throw new Error("This window cannot use Windows local chat.");
    if (state.busy) throw new Error("Wait for the current local response.");
    state.busy = true;
    const requestId=randomUUID();let flush=()=>{};
    try {
      const latest=Array.isArray(messages)?messages.at(-1):null;
      // Keep the visible user turn only, never system text, raw provider reasoning, or chat history copies.
      flush=state.record;
      flush("local.chat.started","running",{requestId,windowId:state.sessionId,model:state.model,user:latest?.role==="user"&&typeof latest.content==="string"?latest.content.slice(0,8000):null,toolCalls:0});
      const reply=await state.lane.chat(messages,{maxTokens:512});
      const {answer,...metrics}=reply;
      flush("local.chat.completed","completed",{requestId,windowId:state.sessionId,assistant:answer,toolCalls:0,...metrics});
      return reply;
    } catch(e){flush("local.chat.failed","failed",{requestId,windowId:state.sessionId,model:state.model});throw e;}
    finally { state.busy = false; }
  });
}
function openWindowsLocalWindow({ baseUrl, model, driver="ollama", modelTitle="Cedar (Qwen3.5 baseline)", record=()=>{} }, parent) {
  const lane = createWindowsLocalChat({baseUrl, model, driver});
  register();
  const window = new BrowserWindow({ title: "Hemlock | " + modelTitle, width: 780, height: 680, minWidth: 520, minHeight: 440,
    ...(parent ? {parent} : {}), backgroundColor: "#101b17",
    webPreferences: { preload: path.join(__dirname,"windows_local_preload.cjs"), sandbox:true, contextIsolation:true, nodeIntegration:false } });
  window.on("page-title-updated", event => event.preventDefault());
  const wc = window.webContents;
  const id = wc.id;
  active.set(id,{lane,busy:false,model,sessionId:randomUUID(),record});
  window.once("closed", () => active.delete(id));
  wc.setWindowOpenHandler(() => ({action:"deny"}));
  wc.on("will-navigate", event => event.preventDefault());
  wc.once("did-finish-load", () => {
    console.log("[hemlock] Windows local chat renderer ready");
    if (process.env.HEMLOCK_WINDOWS_GUI_SMOKE === "1") {
      wc.executeJavaScript(`window.hemlockWindows.send([{ role:"user",content:"Reply with the single word READY." }]).then(r => r.answer.trim().toUpperCase().replace(/[^A-Z]/g,"") === "READY")`)
        .then(pass => console.log("[hemlock] Windows renderer-to-model smoke " + (pass ? "PASS" : "unexpected text")))
        .catch(error => console.error("[hemlock] Windows renderer-to-model smoke failed:", error.message));
    }
  }); window.loadFile(path.join(__dirname,"windows_local_chat.html")).catch(error => console.error("[hemlock] Windows local chat load failed:", error.message));
  return window;
}
module.exports={openWindowsLocalWindow};
