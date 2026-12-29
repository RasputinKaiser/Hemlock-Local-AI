"use strict";
const list = document.querySelector("#messages");
const input = document.querySelector("#prompt");
const status = document.querySelector("#status");
const send = document.querySelector("#send");
const clear = document.querySelector("#clear");
let history = [];
function bubble(role, value) {
  list.querySelector(".empty")?.remove();
  const element = document.createElement("div");
  element.className = "bubble " + role;
  element.textContent = value;
  list.append(element);
  list.scrollTop = list.scrollHeight;
}
clear.addEventListener("click", () => { history=[]; list.replaceChildren(); status.textContent="Chat cleared"; input.focus(); });
document.querySelector("form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const content = input.value.trim();
  if (!content || send.disabled) return;
  send.disabled=true;clear.disabled=true;input.value="";
  bubble("user",content);status.textContent="Running locally…";
  try {
    const next=[...history,{role:"user",content}];
    const r=await window.hemlockWindows.send(next);
    bubble("assistant",r.answer);
    history=[...next,{role:"assistant",content:r.answer}].slice(-12);
    status.textContent="Windows local / " + (r.completionTokens ?? "unreported") + " output tokens";
  } catch(err) {status.textContent=String(err.message||err).slice(0,180);}
  finally {send.disabled=false;clear.disabled=false;input.focus();}
});
