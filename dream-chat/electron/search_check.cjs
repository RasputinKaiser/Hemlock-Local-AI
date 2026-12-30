"use strict";
const a=require("node:assert/strict");
module.exports=async({key,wait,insert,js,elem,focus,tabTo,activate,ok,state,win,setting,delay})=>{
 const name="log.md",text="İ · 📖\r\n"+"The light went out. ".repeat(50)+"The Turnstone landed.";
 const tool=(command,input)=>state.command("tool",{command,input});
 await tool("files.write",{name,base:0,text:"Retired secret."});
 await tool("files.write",{name,base:1,text});
 await tool("notebook.add",{title:"Log",body:"The Brass key stayed aboard."});
 state.archive=Array.from({length:40},(_,i)=>({id:"note-"+i,agent:"maple",phase:"complete",mode:"chat",fixture:true,
   task:i===1?"Recall the Moonrise.":"Look for the ferry.",ended:1700000000000+i,turns:[],children:[],effects:[],
   output:i===2?"The harbor went quiet. ".repeat(48)+"Osprey left at dawn.":"No fog."}));
 await setting("contrast",true);
 const box=elem(".search-box input");
 async function search(scope,term){
   await key(scope==="threads"?"T":"F","control","shift");
   await wait(focus+"==="+box,"active search");await insert(term);
 }
 const missing=()=>wait(elem(".launcher-empty")+'?.innerText.includes("No matches")',"no match");
 const hit=phrase=>wait(elem(".launch-list mark")+'?.textContent==='+JSON.stringify(phrase),"literal preview");
 await search("workspace","retired");await missing();await key("Escape");
 await search("workspace","osprey");await missing();
 await activate(".search-modes button","Threads");await hit("Osprey");
 await key("Enter");
 await wait(focus+'.matches(".thread-row .answer mark")&&'+focus+'.textContent==="Osprey"',"deep reply");
 a.equal(await js(focus+".previousSibling.textContent.length"),"The harbor went quiet. ".length*48);
 ok("separate thread search reaches an older answer past the first thousand characters");
 await search("workspace","turnstone");await hit("Turnstone");await key("Enter");
 await wait(focus+'.matches(".file-text")',"source");
 a.equal(await js(focus+".value.slice("+focus+".selectionStart,"+focus+".selectionEnd)"),"Turnstone");
 a.equal(await js(focus+".selectionStart"),text.replace(/\r\n/g,"\n").indexOf("Turnstone"));
 ok("exact editor selection after mixed line endings and emoji");
 await insert("Unsaved");
 await search("workspace","unsaved");await missing();await key("Escape");
 await search("workspace","turnstone");await key("Enter");
 await wait(focus+'.innerText==="Keep editing"',"dirty confirmation");
 await activate(".file-ask button","Keep editing");
 await wait(focus+'.matches(".file-text")&&'+focus+'.value.includes("Unsaved")',"draft preserved");
 a.equal(state.documents[0].versions.length,2);
 ok("no indexing of unsaved drafts or retired file versions");
 await search("workspace","brass KEY");await hit("Brass key");await key("Enter");
 await wait(focus+'.matches("[data-note]")&&'+focus+'.querySelector("mark")?.textContent==="Brass key"',"note match");
 ok("note focus and case-preserving highlight");
 await search("threads","moonrise");await hit("Moonrise");await key("Enter");
 await wait(focus+'.matches(".task-detail details[open] mark")&&'+focus+'.textContent==="Moonrise"',"request match");
 ok("explicit history shortcut reveals the matching saved request");
 win.setContentSize(400,610);await setting("scale",200);await delay(230);
 await search("threads","osprey");await hit("Osprey");
 const z=await js(box+".getBoundingClientRect().height");
 a(z>63);a(await js('[".shade",".launcher",".launch-list",".launch-list button"].every(q=>{const el=document.querySelector(q);return el.scrollWidth<=el.clientWidth+1})'));
 await tabTo(elem(".search-scope"),"compact search scope");
 await key("Home");await key("Down");
 await wait(focus+'.matches(".search-scope")&&'+focus+'.value==="workspace"',"scope keyboard");
 await key("Escape");await search("workspace","turnstone");
 await key("0","control");await wait(box+'.getBoundingClientRect().height<'+z*.7,"resize active search");
 a.equal(await js(box+".value"),"turnstone");
 await key("Escape");
 ok("search stays usable at 200 percent");
 return {authorizations:0,requests:0};
};
