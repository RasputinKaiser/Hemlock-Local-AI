"use strict";
// Only fabricated replies. The host never executes text or tests edits against a user's profile.
const {test}=require("node:test"),a=require("node:assert/strict");
const {DeskPool}=require("./desk_pool.cjs");
const {taskOutcome}=require("../src/station/taskOutcome.js");
const token="NeverShareThisString";
const raw=x=>typeof x==="string"?x:JSON.stringify(x);
async function run(output,{mode="agent",finish="stop",permissions=[],turns=3,provider}={}){
 const attempts=[];
 const pool=new DeskPool({
  limits:{turns},
  infer:provider||asyncReply,execute:async q=>{attempts.push(q);return {ok:true,value:{},code:"OK"}}
 });
 async function asyncReply(){
  return {text:raw(output),finish,outputTokens:3,promptTokens:37,elapsedMs:1}
 }
 pool.start({agent:"liquid3",task:"Inspect a sample.",mode,permissions});
 const [task]=await pool.wait();
 return {task,result:taskOutcome(task),attempts};
}
for(const [reason,text,finish] of [
 ["shape",{result:token}],["shape",{action:"KEEP",selected_part:token}],
 ["shape",{command:"files.read",name:token}],["shape",{command:"notebook.add",input:{},final:token}],
 ["shape",{command:3,input:{}}],["shape",[]],["shape",null],
 ["finalType",{final:4}],["finalText",{final:"    "}],["finalText",{final:"s".repeat(1201)}],
 ["syntax","<tool_call>"+token+"</tool_call>"],["syntax","{} {}"],
 ["duplicate",'{"final":"A","f\\u0069nal":"B"}'],
 ["complexity","[".repeat(25)+"0"+"]".repeat(25)],["complexity","雪".repeat(3000)],
 ["unknownTool",{command:token,input:{}}],["unknownTool",{command:"toString",input:{}}],
 ["scope",{command:"notebook.add",input:{title:"Example",body:token}}],
 ["empty"," "],["limit",'{"final":"partial','length'],["limit","","length"],
 ["interrupted",'{"final":"not stopped"}',"unknown"]
]){
 test("Rejected reply stays inert and reports "+reason+" ("+raw(text).length+" chars)",async()=>{
  const {result,task,attempts}=await run(text,{finish});
  a.equal(task.phase,"failed");a.equal(task.turns[0].text,raw(text));a.equal(task.output,null);
  a.deepEqual(attempts,[]);a.deepEqual(result.failure,{code:reason,call:1});
  a.doesNotMatch(JSON.stringify(result),/NeverShareThisString|notebook\.add|Inspect a sample/);
  a.doesNotMatch(task.error,/NeverShareThisString/);
 });
}
test("A chat cutoff keeps the partial answer visible, including after a tool-shaped response",async()=>{
 const s=raw({command:"notebook.add",input:{title:"A",body:token}});
 for(const text of [s,""]){
  const {task,result,attempts}=await run(text,{mode:"chat",finish:"length"});
  a.equal(task.phase,"failed");a.equal(task.output,text||null);
  a.deepEqual(result.failure,{code:"limit",call:1});a.deepEqual(attempts,[]);
 }
 const {task,attempts,result}=await run(s,{mode:"chat"});
 a.equal(task.output,s);a.deepEqual(attempts,[]);a.equal(result.phase,"complete");a(!result.failure);
});
test("Stop, user scope and call exhaustion are distinct",async()=>{
 const ok=await run({final:"What I found."});
 a.equal(ok.task.output,"What I found.");a(!ok.result.failure);
 const q={command:"notebook.list",input:{}};
 const denied=await run(q);
 a.deepEqual(denied.result.failure,{code:"scope",call:1});
 const allowed=await run(q,{permissions:["readNotes"],turns:2});
 a.deepEqual(allowed.attempts,[q,q]);a.deepEqual(allowed.result.failure,{code:"turns",call:2});
});
test("Never infer a host failure from provider text, old records, or a mismatched call",async()=>{
 const {task}=await run({result:token});
 const provider=async()=>{throw Error(task.error)};
 a(!(await run("",{provider})).result.failure);
 const old={...task,error:"Command or permission denied"};delete old.failure;
 for(const bad of [old,{...task,phase:"complete"},{...task,turns:[]},{...task,error:"another failure"},
   ...[null,[],{code:"constructor",call:1},{code:"shape",call:2},{code:"shape",call:1,extra:token}].map(failure=>({...task,failure}))]){
    a(!taskOutcome(bad).failure);
 }
});

const {Station}=require("./station_host.cjs");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
async function station(t){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-call-"));
 const seen=[],reviews=[],answers=[];
 const options={profile:folder,provider:async(agent,messages)=>{
   seen.push(messages);
   const answer=answers.shift();a.ok(answer);
   return {outputTokens:4,promptTokens:29,elapsedMs:1,...answer};
 },confirm:async(title,detail)=>{reviews.push(detail);return true;},training:async()=>({runs:[]})};
 const make=()=>{
  const h=new Station(options);h.catalog=h.catalog.map(m=>({...m,staged:true}));return h;
 };
 let h=make();
 t.after(async()=>{await h.shutdown();fs.rmSync(folder,{recursive:true,maxRetries:6});});
 const chat=async (reply,args={})=>{
  answers.push(reply);
  const id=await h.command("start",{mode:"chat",agent:"liquid3",permissions:[],task:"Ask "+(seen.length+1),...args});
  await h.pool.wait();
  for(let i=0;i<200&&!h.archive.some(t=>t.id===id);i++)await new Promise(r=>setTimeout(r,5));
  a(h.archive.some(t=>t.id===id));return id;
 };
 return {seen,reviews,answers,chat,h:()=>h,async reload(){await h.shutdown();h=make();}};
}
const stopped={text:"New text.",finish:"stop"},limited={text:token,finish:"length"};
test("Incomplete chat context defaults to dropped, requires an explicit choice to include it",async t=>{
 const f=await station(t);
 const first=await f.chat(limited);
 const second=await f.chat(limited,{continueId:first});
 a.deepEqual(f.seen[1].slice(1),[{role:"user",content:"Ask 2"}]);
 a.match(f.reviews[1],/fresh context/i);
 const third=await f.chat(stopped,{continueId:second,usePrevious:true});
 a.deepEqual(f.seen[2].slice(1).map(m=>m.content),["Ask 2",token,"Ask 3"]);
 a.match(f.reviews[2],/incomplete reply/i);
 await f.chat(stopped,{continueId:third,usePrevious:false});
 a.deepEqual(f.seen[3].slice(1),[{role:"user",content:"Ask 4"}]);
 await f.reload();
 a.deepEqual(f.h().archive.map(t=>t.chatContext),["fresh","fresh","partial","fresh"]);
 const facts=id=>f.h().action({command:"threads.result",input:{id}},{agent:"qwen4",permissions:["readThreads"]}).value;
 a.deepEqual(facts(first).failure,{code:"limit",call:1});
 a.equal(facts(third).chatContext,"partial");
 a.doesNotMatch(JSON.stringify(facts(third)),/NeverShareThisString|Ask 2|New text/);
});
test("Conversation choice is restricted to the current model and one specific prior exchange",async t=>{
 const f=await station(t),h=f.h();
 const key=await f.chat(limited);
 const go=overrides=>h.command("start",{mode:"chat",agent:"liquid3",task:"Do not launch",permissions:[],continueId:key,usePrevious:true,...overrides});
 for(const x of [{continueId:null},{agent:"maple"},{mode:"agent"},{usePrevious:"yes"},{usePrevious:{}}])await a.rejects(go(x));
 a.equal(f.reviews.length,1);a.equal(f.seen.length,1);
 h.confirm=async()=>{h.archive.at(-1).output="replacement";return true;};
 await a.rejects(go({}),/changed/);
 h.confirm=async()=>{await h.command("chat",{agent:"liquid3"});return true;};
 await a.rejects(go({}),/changed/);
 a.equal(f.seen.length,1);
});
test("A missing visible answer cannot be treated as existing context",async t=>{
 const f=await station(t),h=f.h(),id=await f.chat({text:"",finish:"length"});
 await a.rejects(h.command("start",{mode:"chat",agent:"liquid3",permissions:[],task:"Blocked",continueId:id,usePrevious:true}));
 a.equal(f.reviews.length,1);a.equal(f.seen.length,1);
});
test("Disallowed delegation, invalid assignments and read-only child edits are distinct",async()=>{
 const group={delegate:[{agent:"maple",task:"Only inspect."}]};
 a.deepEqual((await run(group)).result.failure,{code:"delegate",call:1});
 a.deepEqual((await run({delegate:[]},{permissions:["delegate"]})).result.failure,{code:"assignment",call:1});
 const pool=new DeskPool({infer:async(agent,m)=>({
   text:raw(agent==="maple"?{command:"notebook.add",input:{title:"x",body:token}}:m.length===2?group:{final:"Done."}),
   finish:"stop",outputTokens:10,promptTokens:31,elapsedMs:1
 }),execute:async()=>a.fail("Unexpected edit")});
 pool.start({agent:"liquid3",task:"Inspect",permissions:["delegate","writeNotes"],
   cooperation:{readOnly:true,sameModel:false,shareRequest:false,quoted:false}});
 const rows=await pool.wait();
 const [parent,child]=rows;
 a.equal(parent.phase,"complete");a.deepEqual(taskOutcome(child).failure,{code:"childWrite",call:1});
 a.deepEqual(child.effects,[]);
});
