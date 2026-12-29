import React from "react";
import { Icon } from "./Icons.jsx";

const shortLabels = Object.freeze({
  center: "Command", chat: "Chat", threads: "Threads", artifact: "Studio",
  activity: "Activity", receipts: "Receipts", sips: "SIPS", memory: "Memory",
  dream: "Dream Lab", map: "Map", grove: "Grove", settings: "Settings",
});

export function dockLabel(id, fallback) {
  return shortLabels[id] || fallback;
}

export function DockGlyph({ id, icon, children }) {
  return <span className="dock-icon dock-app-glyph" data-dock-app={id} aria-hidden="true">
    <span className="dock-glyph-orbit" />
    <Icon name={icon} size={21} />
    {children}
  </span>;
}
