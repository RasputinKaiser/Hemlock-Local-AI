"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {Station}=require("./station_host.cjs");
const {taskOutcome,timings}=require("../src/station/taskOutcome.js");
const {bind,attach}=require("./file_tools.cjs");
const {observedPrompt}=require("./file_proof.cjs");
const {interact,permitted}=require("./lab_workspace.cjs");
const {wire}=require("./result_pages.cjs");
const {newSession}=require("./desktop_actions.cjs");
const name="play.md",line="Blow the horn.",find=line+" "+line;
const text="One blast was enough. "+find;
const read={command:"files.read",input:{name}};
const replace={command:"files.replace",input:{name,base:1,find,replace:line}};
const task="Check the performance. Begin with EDIT or KEEP.";
const focus={name,version:1,kind:"edit"};
const row={mode:"agent",agent:"liquid3",task,permissions:["oneFile"],history:[],fileFocus:focus};
const delay=n=>new Promise(resolve=>setTimeout(resolve,n));
async function fixture(t,commands,turns=8){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-result-"));
 const calls=[];let host;
 const provider=async(agent,messages)=>{
   calls.push(structuredClone(messages));
   a.equal(agent,"liquid3");a.ok(commands.length);
   return {text:JSON.stringify(commands.shift()),finish:"stop",outputTokens:18,promptTokens:30,elapsedMs:5};
 };
 const create=()=>new Station({provider,profile,training:async()=>({runs:[]})});
 host=create();
 t.after(async()=>{await host.shutdown();fs.rmSync(profile,{recursive:true,maxRetries:4});});
 await host.command("tool",{command:"files.write",input:{name,base:0,text}});
 host.pool.limits.turns=turns;
 const id=host.pool.start({...row,fileBinding:bind(host,row)});
 const job=host.pool.jobs.get(id);
 for(let i=0;i<160&&host.pool.busy();i++){
   if(job.review?.ticket&&host.pool.pending.has(job.review.ticket))host.pool.decide(job.review.ticket,true);
   await delay(6);
 }
 await host.pool.wait();
 a.equal(commands.length,0);a.equal(host.pool.busy(),false);
 const result=taskOutcome(host.pool.snapshot().find(x=>x.id===id));
 await host.shutdown();host=create();
 const call=(permissions,idValue=id)=>host.action({command:"threads.result",input:{id:idValue}},{agent:"qwen4",permissions});
 a.deepEqual(call(["readThreads"]).value,result);
 return {result,job,calls,call};
}
test("no source read cannot support an EDIT report",async t=>{
 const {result:r,call}=await fixture(t,[{final:"EDIT — changed it."}]);
 a.equal(r.changes,0);a.ok(!r.file.saved);a.equal(r.file.source.inPrompt,"none");
 a.deepEqual(r.flags,["labelConflict","noSourcePage"]);
 a.equal(r.session,"unrecorded");a.equal(r.fixture,true);a.equal(r.timing,null);
 a.equal(call([]).code,"PERMISSION_DENIED");
 a.equal(call(["readThreads"],"other").code,"THREAD_UNAVAILABLE");
 a.equal(call(["readThreads"],{}).code,"INVALID_INPUT");
 a.equal(permitted("threads.result",["oneFile"]),false);
 a.doesNotMatch(JSON.stringify(r),/play\.md|horn|changed it|performance/);
});
test("no change with source in the next prompt is distinct from a reported edit",async t=>{
 const {result:r,job}=await fixture(t,[read,{final:"KEEP — both lines belong."}]);
 a.equal(timings(job.turns).loadMs,null);
 a.equal(timings(job.turns).verifyMs,null);
 a.equal(r.file.source.inPrompt,"complete");a.equal(r.file.label,"KEEP");
 a.equal(r.file.saved,null);a.deepEqual(r.flags,[]);
});
test("a KEEP report cannot hide a committed replacement or its readback",async t=>{
 const {result:r,calls}=await fixture(t,[read,replace,read,{final:"KEEP. Recorded."}]);
 a.equal(r.file.source.inPrompt,"complete");
 a.deepEqual(r.file.saved,{version:2,reads:1,returned:"complete",inPrompt:"complete"});
 a.equal(r.changes,1);a.deepEqual(r.flags,["labelConflict"]);
 a.equal(calls.length,4);
 a.ok(calls.at(-1).at(-1).content.includes(text.replace(find,line)));
});
test("a final tool call at turn limit can return bytes without passing them to a following call",async t=>{
 const {result:r}=await fixture(t,[read,replace,read],3);
 a.equal(r.phase,"failed");
 a.deepEqual(r.file.saved,{version:2,reads:1,returned:"complete",inPrompt:"none"});
 a.deepEqual(r.flags,["checkSaved","failed"]);
});
test("a failed task may have saved an edit without any following read",async t=>{
 const {result:r}=await fixture(t,[read,replace],2);
 a.equal(r.phase,"failed");a.equal(r.changes,1);
 a.deepEqual(r.file.saved,{version:2,reads:0,returned:"none",inPrompt:"none"});
 a.equal(r.file.label,null);
});
test("coverage joins reordered pages and ignores repeated offsets, previews and text echoed by the user or assistant",()=>{
 const host={data:newSession(),documents:[{name,versions:[{text:"L".repeat(2200)}]}]};
 const t={...row,id:"leaf",effects:[]};
 attach(t,bind(host,row));
 function fetch(offset){
   const r=interact(host,{command:"files.read",input:{name,offset}},t);
   a.ok(r.ok);return {role:"user",content:"Hemlock tool result\n"+wire(r)};
 }
 const last=fetch(1100),prefix=[{role:"system"},{role:"user",content:task}],assistant={role:"assistant",content:"{}"};
 fetch(1100);a.equal(t.fileProof.source.returned,"partial");
 const first=fetch(0);
 a.equal(t.fileProof.source.returned,"complete");
 observedPrompt(t,[prefix[0],first,{...last,role:"assistant"},{role:"user",content:last.content.slice(0,38)}]);
 a.equal(t.fileProof.source.inPrompt,"none");
 observedPrompt(t,[...prefix,assistant,last]);a.equal(t.fileProof.source.inPrompt,"partial");
 observedPrompt(t,[...prefix,assistant,last,assistant,first]);a.equal(t.fileProof.source.inPrompt,"complete");
 a.equal(t.fileProof.source.reads,3);
});
test("legacy, malformed and unrequested labels provide no affirmative evidence",()=>{
 const t={mode:"agent",task,phase:"complete",effects:[],output:"EDIT"};
 a.equal(taskOutcome(t).file,null);
 t.fileProof={schema:1,kind:"edit",source:{version:1,reads:1,returned:"partial",inPrompt:"complete"},saved:null};
 a.deepEqual(taskOutcome(t).flags,["inconsistent"]);
 t.fileProof.source.returned="complete";
 for(const output of ["EDITED","Edit","We should EDIT",null])a.equal(taskOutcome({...t,output}).file.label,null);
 a.equal(taskOutcome({...t,task:"Write a short note"}).file.label,null);
 a.equal(taskOutcome({...t,effects:[{}]}).file,null);
 a.deepEqual(taskOutcome({...t,fileProof:null,sessions:[{status:"unconfirmed"}]}).flags,["unconfirmed"]);
});
test("timing summaries never turn missing values into zero",()=>{
 const turn={queueMs:0,wallMs:655,loadMs:290,verifyMs:100,elapsedMs:158,outputTokens:9,promptTokens:12};
 const r=timings([turn,{...turn,queueMs:-1,loadMs:null,verifyMs:Infinity,promptTokens:undefined}]);
 a.deepEqual(r,{calls:2,promptTokens:null,outputTokens:18,queueMs:null,wallMs:1310,verifyMs:null,loadMs:null,elapsedMs:316});
 a.equal(timings([]),null);a.equal(timings([turn]).queueMs,0);
});
