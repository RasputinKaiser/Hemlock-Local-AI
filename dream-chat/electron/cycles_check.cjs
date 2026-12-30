"use strict";
const a=require("node:assert/strict");
module.exports=async({open,key,wait,insert,js,elem,focus,tabTo,activate,ok,state,win,setting,delay,poll})=>{
 const note="The lantern is lit.";
 await state.command("tool",{command:"notebook.add",input:{title:"Harbor",body:note}});
 const find={command:"notebook.search",input:{query:"lantern"}};
 const read={command:"notebook.read",input:{id:1}};
 const actions=[find,read,find,read,find,read,{final:"Lit."}];
 let authorizations=0,requests=0;
 state.confirm=async(title,text)=>{
   a.match(title,/locally/);a.match(text,/Pause this task/);authorizations++;return true;
 };
 state.provider=(agent,msgs)=>{
   if(requests===6){
     a.equal(msgs.length,14);
     a.equal(msgs.at(-1).content,msgs[5].content);
     a(msgs.at(-1).content.includes(note));
   }
   return {text:JSON.stringify(actions[requests++]),finish:"stop",outputTokens:8};
 };
 await open("Agents","crew");
 const box=elem('[aria-label="Task for agent"]'),watch=elem('.composer input[name="pauseReads"]');
 await tabTo(box,"task");await insert("Check the lantern.");
 a.equal(await js("!!"+watch),false);
 await tabTo(elem('[data-scope="readNotes"]'),"Grant note access");await key("Space");
 await tabTo(watch,"Enable pause");a.equal(await js(watch+".checked"),false);
 await key("Space");await wait(watch+".checked");
 ok("no pause without access and explicit opt in");
 await activate(".is-active .start-agent","Start task");
 const paused=elem(".branch .read-cycle");
 await wait(paused+'?.innerText.includes("Paused after repeated reads")',"paused");
 await poll(()=>!state.pool.needsCompute(),"no pending compute");
 a.equal(requests,6);a.equal(authorizations,1);
 a.equal(await js(watch+".checked"),false);
 await wait(elem(".widget")+'.innerText.includes("Paused")',"desktop status");
 await open("Command Center","center");
 await activate(".work-home button","paused");
 await wait(focus+'.matches("article.branch[data-job]")',"direct focus on paused task");
 ok("one shot pause after three repeated pairs");
 await setting("contrast",true);win.setContentSize(400,650);await setting("scale",200);await delay(230);
 a(await js("["+paused+","+elem(".is-active .window-body")+"].every(e=>e.scrollWidth<=e.clientWidth+1)"));
 ok("pause notice fits at 200 percent");
 await activate(".branch button","Resume");
 await poll(()=>state.archive.some(t=>t.phase==="complete"),"completion");
 a.equal(requests,7);
 await wait(paused+'?.innerText.includes("The task paused once")');
 ok("resumed at call seven");
 await open("Threads","threads");
 await tabTo(elem('[aria-label="Filter by outcome"]'),"filter");
 await key("End");for(let i=0;i<5;i++)await key("Up");await key("Enter");
 await wait(elem('[aria-label="Filter by outcome"]')+'.value==="cycles"',"cycle filter");
 await activate(".thread-row>summary","Check the lantern");
 await wait(elem(".thread-row .read-cycle")+'?.innerText.includes("notebook.search")');
 a.equal(requests,7);a.equal(state.data.notes.length,1);
 ok("read-only history after resume");
 return {requests,authorizations};
};
