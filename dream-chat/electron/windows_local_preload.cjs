"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("hemlockWindows", { send: (messages) => ipcRenderer.invoke("hemlock-win:chat", messages) });
