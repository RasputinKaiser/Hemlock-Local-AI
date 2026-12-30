"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {Station}=require("./station_host.cjs");
const {guide}=require("./command_guide.cjs");
const {wire,LIMIT}=require("./result_pages.cjs");
const {literalSearch,checkedHit,excerpt}=require("../src/station/searchText.js");
const raw="📕 ".repeat(363)+"İ, bright. \r\nOne Brass key [.*] by the quay.";
function setup(t){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-seek-"));
 const h=new Station({profile,training:async()=>({runs:[]}),confirm:()=>{throw Error("no approvals")},
   provider:()=>{throw Error("no model")}});
 h.archive=Array.from({length:40},(_,i)=>({id:"t-"+i,task:"Inspect the port.",agent:"liquid3",mode:"chat",
   output:i===2?raw:"Old quay "+i+".",phase:"complete",turns:[{text:"raw-secret"}],fixture:true,
   effects:[{file:"side.txt"}],log:["private log"],error:"irrelevant"}));
 h.data.notes=Array.from({length:64},(_,i)=>({id:i+1,title:"Route",body:i===46?"The ship docked. Call CURLEW at dusk.":"The river is silent."}));
 const task={agent:"qwen4",permissions:["readThreads","readNotes"]};
 const call=(command,input={},actor=task)=>h.action({command,input},actor);
 t.after(async()=>{await h.shutdown();fs.rmSync(profile,{recursive:true,maxRetries:5})});
 return {h,call,task};
}
test("literal case-insensitive matches retain original units even after case expansion",()=>{
 const hit=literalSearch("brass KEY [.*]")({text:raw},["text"]);
 a.equal(hit.start,raw.indexOf("Brass"));a.equal(raw.slice(hit.start,hit.end),"Brass key [.*]");
 a.equal(literalSearch("[.*]")({text:"a long string"},["text"]),null);
 for(const v of ["","\ud800",null,"  ","x".repeat(241)])a.equal(literalSearch(v),null);
 const parts=excerpt(raw,hit),tag={...hit,match:parts.match};
 a(checkedHit({text:raw},tag));a(!checkedHit({text:" "+raw},tag));a(!checkedHit({text:raw},{...tag,end:Infinity}));
 const other="📕x📕",e=excerpt(other,{start:2,end:3},1);
 a.equal(e.before+e.match+e.after,other);
});
test("find one older answer past both preview limits, with no raw turns or log indexing",t=>{
 const {h,call}=setup(t),before=structuredClone(h.archive);
 a(!call("threads.list").value.some(r=>r.id==="t-2"));
 a.equal(call("threads.read",{id:"t-2"}).value.output.includes("Brass"),false);
 const r=call("threads.search",{query:"brass KEY"});
 a.deepEqual(r.value,{results:[{id:"t-2",field:"output",phase:"complete",fixture:true,
   start:raw.indexOf("Brass"),end:raw.indexOf("Brass")+9}],next:null});
 const [{id,field,start}]=r.value.results;
 const p=call("threads.passage",{id,field,offset:start});
 a.equal(p.value.text,raw.slice(start));a.equal(p.value.next,null);a.equal(p.value.characters,raw.length);
 for(const q of ["raw-secret","side.txt","private log","irrelevant"])a.deepEqual(call("threads.search",{query:q}).value.results,[]);
 a.equal(call("threads.search",{query:"inspect"}).value.results[0].field,"task");
 a.equal(call("threads.passage",{id,field:"task",offset:0}).value.text,"Inspect the port.");
 a.deepEqual(h.archive,before);
 a.doesNotMatch(JSON.stringify([h.events,h.data.events]),/Brass|secret|quay|t-2|CURLEW|private log/i);
});
test("notebook search gives an exact offset, no title or body and no draft",t=>{
 const {h,call}=setup(t);
 h.drafts=[{id:"notebook",value:{title:"Preview",body:"in-progress",draft:true}}];
 const r=call("notebook.search",{query:"curlew"});
 a.deepEqual(r.value,{results:[{id:47,field:"body",start:22,end:28}],next:null});
 const p=call("notebook.read",{id:47,offset:r.value.results[0].start});
 a.equal(p.value.body,"CURLEW at dusk.");a.equal(call("notebook.search",{query:"Route"}).value.results[0].field,"title");
 a.deepEqual(call("notebook.search",{query:"in-progress"}).value.results,[]);
 a.doesNotMatch(JSON.stringify([h.events,h.data.events]),/curlew|dusk|route/i);
});
test("page an answer without splitting pairs, even with escape-heavy content",t=>{
 const {h,call}=setup(t),id=h.archive[2].id;
 for(const text of ["a".repeat(999)+"📖"+" · ".repeat(500),"\"\\\n".repeat(2400),"\t".repeat(8192)]){
   h.archive[2].output=text;
   let offset=0,s="";
   do{
     const r=call("threads.passage",{id,field:"output",offset});
     a(r.ok);const sent=wire(r);a(sent.length<=LIMIT);a.deepEqual(JSON.parse(sent),r);
     const p=r.value;
     a(p.text.isWellFormed()&&p.text.length>0);a.equal(p.offset,s.length);s+=p.text;
     offset=p.next;
   }while(offset!==null);
   a.equal(s,text);
 }
});
test("paging binds a task, collection and phrase and fails on changed evidence",t=>{
 const {h,call,task}=setup(t),query="quay";
 const p=call("threads.search",{query}).value;
 a.equal(p.results.length,5);a.equal(p.results[0].id,"t-39");a.equal(p.next,5);
 const next={query,offset:p.next};
 a.equal(call("threads.search",next,{...task}).code,"LIST_CHANGED_RESTART_AT_ZERO");
 a.equal(call("threads.search",{...next,query:"old"}).code,"LIST_CHANGED_RESTART_AT_ZERO");
 a.equal(call("threads.search",next).value.results[0].id,"t-34");
 h.archive[0].output="Changed.";
 a.equal(call("threads.search",next).code,"LIST_CHANGED_RESTART_AT_ZERO");
 const n=call("notebook.search",{query:"Route"}).value;
 h.data.notes.push({id:65,title:"Route",body:"Revision"});
 a.equal(call("notebook.search",{query:"Route",offset:n.next}).code,"LIST_CHANGED_RESTART_AT_ZERO");
});
test("permission discovery and direct calls restrict every route independently",t=>{
 const {call}=setup(t);
 for(const [command,input,grant] of [
    ["threads.search",{query:"quay"},"readThreads"],
    ["threads.passage",{id:"t-2",field:"output",offset:0},"readThreads"],
    ["notebook.search",{query:"curlew"},"readNotes"]]){
   const row=guide().find(x=>x.name===command);
   a.equal(row.review,false);a.deepEqual(row.routes,[[grant]]);
   for(const permissions of [[],["apps"],["oneFile"],["readEditStudy"],["readFiles"],[grant==="readNotes"?"readThreads":"readNotes"]]){
     const r=call(command,input,{agent:"qwen4",permissions});
     a(!r.ok);a.equal(r.value,null);
   }
   a(call(command,input,{agent:"qwen4",permissions:[grant]}).ok);
   a(!call(command,{...input,prompt:"X"}).ok);
 }
});
test("unknown or ambiguous identities, invalid offsets and blank answers are unavailable",t=>{
 const {call,h}=setup(t),input={id:"t-2",field:"output",offset:0};
 for(const change of [{field:"turns"},{offset:1},{offset:-1},{offset:0.5},{offset:raw.length},{field:"error"},{offset:"2"},{id:""}])
   a(!call("threads.passage",{...input,...change}).ok);
 for(const query of [null,"",42," ","\ud800","x".repeat(141)])a(!call("threads.search",{query}).ok);
 a.equal(call("threads.passage",{...input,id:"deleted"}).code,"THREAD_UNAVAILABLE");
 h.archive[2].output=null;h.archive[2].phase="failed";
 a.equal(call("threads.passage",input).code,"NO_VISIBLE_TEXT");
 h.archive[0].id=input.id;
 for(const [k,v] of [["threads.search",{query:"port"}],["threads.passage",input]])a.equal(call(k,v).code,"THREAD_UNAVAILABLE");
});

test("a scripted reader sees only its grant, follows a result and gets the actual data on the next call",async t=>{
 const {h}=setup(t);
 h.catalog=h.catalog.map(m=>({...m,staged:true}));
 const prompts=[],seen=[];
 h.confirm=(title,explanation)=>{prompts.push(explanation);return prompts.length>1};
 h.provider=async(agent,messages,cap)=>{
   a.equal(agent,"liquid3");a.equal(cap,192);
   const n=seen.length;
   seen.push(messages);
   const get=()=>JSON.parse(messages.at(-1).content.split("\n").slice(1).join("\n")).value;
   const reply=s=>({text:JSON.stringify(s),finish:"stop",outputTokens:24,promptTokens:490,elapsedMs:2});
   if(!n)return reply({command:"threads.search",input:{query:"brass key"}});
   if(n===1){
     const [{id,field,start}]=get().results;
     return reply({command:"threads.passage",input:{id,field,offset:start}});
   }
   return reply({final:get().text});
 };
 const x={task:"Find the key in a previous reply.",mode:"agent",agent:"liquid3",permissions:["readThreads"]};
 a.equal(await h.command("start",x),null);a.equal(seen.length,0);
 const id=await h.command("start",x);await h.pool.wait();h.captureResults();
 const row=h.archive.find(r=>r.id===id);
 a.equal(row?.phase,"complete");a.equal(row?.output,raw.slice(raw.indexOf("Brass")));
 a.equal(row.fixture,true);a.equal(row.turns.length,3);
 a(prompts.every(msg=>msg.includes("full archived requests")&&!msg.includes("Brass")));
 const base=seen[0][0].content;
 a.match(base,/threads\.search\(/);a.match(base,/threads\.passage\(/);a.doesNotMatch(base,/notebook\.search\(/);
 a.doesNotMatch(JSON.stringify(seen.slice(0,2)),/Brass|CURLEW/);
 a.doesNotMatch(JSON.stringify(seen),/CURLEW|raw-secret|private log/);
});
