"use strict";
const assert=require("node:assert/strict");
async function exercise({key,wait,poll,js,elem,focus,insert,tabTo,activate,ok,assertApp,state,win,setting}){
 const view=".is-active ";
 const field=selector=>{
   // Both apps have textareas. The previous frame can still be focused
   // between the key event and the next host snapshot.
   const app=selector==="textarea"?"crew":"artifact";
   return wait(focus+"===("+elem(".window-"+app+view+selector)+")","focus in "+app+" "+selector);
 };
 const checked=async(id,mode)=>{
   await assertApp(id);await poll(()=>state.pair?.mode===mode,mode+" pair");
   assert.equal(await js(elem(".pair-controls button")+".getAttribute('aria-label')"),"Switch to "+state.snapshot().apps[state.pair.apps.find(a=>a!==id)]);
   assert.equal(await js(focus+'.closest("[inert]")===null'),true);
 };
 const before=state.windows.center.bounds;
 await assertApp("center");
 await activate(view+"[aria-labelledby=pair-label] .work-link","Files + Agents");
 await checked("artifact","split");
 await tabTo(elem(view+"textarea.file-text"),"File editor");
 await insert("A quiet harbor");
 await key("F8");await checked("crew","split");
 await tabTo(elem(".window-crew.is-active textarea"),"Agent task");
 await insert("Do not send this draft.");
 await key("F8");await checked("artifact","split");
 await field("textarea.file-text");await insert(" after rain.");
 assert.equal(await js(focus+".value"),"A quiet harbor after rain.");
 await key("F8");await field("textarea");
 assert.equal(await js(focus+".value"),"Do not send this draft.");
 ok("switch fields without losing either draft or starting a task");

 win.setContentSize(960,720);await setting("scale",200);
 await checked("crew","stack");
 await key("F8");await field("textarea.file-text");
 assert.ok(await js(elem(".window-crew .window-body")+".inert"));
 await key("F8");await field("textarea");
 assert.equal(await js(focus+".value"),"Do not send this draft.");
 await setting("scale",100);win.setContentSize(1280,840);
 await checked("crew","split");await poll(()=>state.canvas.width===1280,"restore width");
 ok("stacked at 200 percent and restored split");

 await key("F8","shift");await assertApp("center");
 assert.equal(state.pair,null);
 assert.equal(state.windows.crew.state,"minimized");
 assert.deepEqual(state.windows.center.bounds,before);
 await key("P","control","shift");await wait(focus+'.matches(".search-box input")',"shortcut search");
 await insert("Notebook + Files");await key("Enter");await checked("notebook","split");
 await key("F8");await field("textarea.file-text");
 assert.equal(await js(focus+".value"),"A quiet harbor after rain.");
 ok("restore layout and reopen draft through shortcuts");

 await key("H","control","shift");await assertApp("center");
 await activate(view+".choose-pair summary");
 await tabTo(elem(view+".choose-pair select"),"first app");
 await key("Home");await key("Tab");
 await wait(focus+'.closest("label")?.innerText.includes("Second app")',"second app");
 await key("Home");
 await wait(elem(view+".choose-pair button")+".disabled","duplicate prevention");
 await key("End");await activate(view+".choose-pair button","Open pair");
 await checked("activity","split");
 await key("F8","shift");await assertApp("center");
 ok("custom pair blocks the same app twice");
}
module.exports={exercise};
