"use strict";
const a=require("node:assert/strict");
module.exports=async({open,key,wait,insert,js,elem,focus,tabTo,activate,ok,state,win,setting,delay,poll})=>{
 const text="A message. Thrush went east.";
 const moves=[{final:"I will look in the history."},{command:"notebook.search",input:{query:"Thrush"}},
   {command:"notebook.read",input:{id:1,offset:11}},{final:"east"}];
 await state.command("tool",{command:"notebook.add",input:{title:"Birds",body:text}});
 const calls=[];
 state.provider=async(agent,messages)=>{
   calls.push(structuredClone(messages));
   return {text:JSON.stringify(moves.shift()),finish:"stop",outputTokens:20};
 };
 const ids=[];
 for(const [task,grant] of [["Check the previous reply.","readThreads"],["Which way did Thrush fly?","readNotes"]]){
   const id=state.pool.start({agent:"qwen4",task,mode:"agent",permissions:[grant]});ids.push(id);
   await poll(()=>state.archive.some(t=>t.id===id),"saved result");
 }
 a.equal(calls.length,4);a(calls[3].at(-1).content.includes(text.slice(11)));
 const inspect=id=>state.action({command:"threads.result",input:{id}},{agent:"liquid3",permissions:["readThreads"]}).value;
 a.deepEqual(inspect(ids[0]).flags,["noLookup"]);a.equal(inspect(ids[1]).lookup.delivered,1);
 a.doesNotMatch(JSON.stringify(inspect(ids[1])),/Thrush|Birds|east|offset|stamp/);
 ok("bounded thread metadata");
 await open("Threads","threads");
 const row=".is-active .thread-row",check=row+" .read-proof";
 await tabTo(elem('[aria-label="Filter by outcome"]'),"read records");
 await key("End");for(let i=0;i<4;i++)await key("Up");await key("Enter");
 await wait(elem('[aria-label="Filter by outcome"]')+'.value==="reads"',"read filter");
 await activate(row+">summary","Check the previous reply");
 await wait(elem(check)+'.innerText.includes("No tool call")',"no call");
 await activate(check+" button","Find a thread");
 await wait(focus+'.getAttribute("aria-label")==="Search saved tasks and replies"',"history search");
 await insert("previous");await wait(elem(".launch-list mark"),"history match");
 await key("Escape");await wait(focus+'.innerText==="Find a thread"',"return focus");
 ok("a promise is not an observed lookup");
 await activate(row+">summary","Which way");
 await wait(elem(check)+'.innerText.includes("Included in call 3")',"delivery");
 await activate(check+" button","Check passage");
 const pre=elem(check+" pre");
 await wait(pre+"?.textContent==="+JSON.stringify(text.slice(11)),"matched quote");
 a.equal(await js(elem(check+" pre mark")+".textContent"),"east");
 await tabTo(pre,"keyboard-accessible text");
 ok("original text matches the exact returned page");
 await setting("contrast",true);win.setContentSize(400,660);await setting("scale",200);await delay(240);
 a(await js('['+pre+','+elem(check)+','+elem('.is-active .window-body')+'].every(e=>e.scrollWidth<=e.clientWidth+1)'));
 ok("checked passage at 200 percent");
 await activate(check+" button","Hide passage");
 state.data.notes[0].body="The source now differs.";
 await activate(check+" button","Check passage");
 await wait(elem(check)+'.innerText.includes("Passage unavailable")&& !'+pre+"&&!"+elem(".toast"),"unavailable inline");
 a.equal(calls.length,4);a.equal(moves.length,0);
 ok("changed source hides stale text without a new call");
 const quoted={id:"saved-boat",agent:"maple",mode:"chat",phase:"complete",fixture:true,
   task:"Which dock?",output:"Dock A52. "+"x".repeat(1024)+"outsidepreview",turns:[],ended:1700000000000};
 state.archive.push(quoted);
 moves.push({command:"threads.read",input:{id:quoted.id}},{final:"A52"});
 const id=state.pool.start({agent:"liquid3",mode:"agent",task:"Return the dock code",permissions:["readThreads"]});
 await poll(()=>state.archive.some(t=>t.id===id),"saved preview");
 await activate(row+">summary","Return the dock code");
 await activate(check+" button","Check preview");
 const section=elem(".passage-preview");
 await wait(section+'?.innerText.includes("continues beyond")',"cutoff disclosure");
 a.equal(await js(section+'.querySelector("mark").textContent'),"A52");
 a.equal(await js(section+'.querySelectorAll("pre")[1].textContent'),quoted.output.slice(0,1000));
 a.equal(await js(section+'.querySelectorAll("pre")[0].querySelector("mark")'),null);
 a.equal(await js(section+'.textContent.includes("outsidepreview")'),false);
 a.equal(calls.length,6);a.equal(moves.length,0);
 ok("the saved request and clipped reply stay distinct");
 return {authorizations:0,requests:calls.length};
};
