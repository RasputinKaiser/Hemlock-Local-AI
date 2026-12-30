"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {Station}=require("./station_host.cjs");
const {taskOutcome}=require("../src/station/taskOutcome.js");
const trio=["maple","liquid3","qwen4"];
const single={name:"scene.md",version:1},later={name:"ballad.md",version:1};
const sameFile={agents:trio,files:[single],task:"Check the performance and quote the line.",studyProfile:true};
const sameReader={...sameFile,agents:["qwen4"],files:[single,later]};
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const latch=()=>{let release;const done=new Promise(r=>{release=r;});return {done,release}};
async function until(fn){for(let i=0;i<200;i++){if(fn())return;await pause(6)}throw Error("test timed out");}
const fixture=async(t,{confirm=()=>true,answer}={})=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-reviews-"));
 const calls=[],dialogs=[];
 const create=()=>new Station({profile,training:async()=>({runs:[]}),
  confirm:(title,detail)=>{dialogs.push({title,detail});return confirm(title,detail);},
  provider:async(agent,messages,cap,id)=>{
   const call={agent,messages,cap,id};calls.push(call);
   const turn=messages.length/2;
   const name=h.pool.jobs.get(id).reading.name;
   const choice=await answer?.({...call,turn,name})||
     (turn===1?{command:"files.read",input:{name}}:{final:"In "+name+" I saw "+(name===single.name?"lantern":"castles")});
   return {text:JSON.stringify(choice),finish:"stop",outputTokens:10,promptTokens:30,elapsedMs:1};
  }});
 let h=create();
 h.catalog=h.catalog.map(m=>({...m,staged:true}));
 t.after(async()=>{await h.shutdown();fs.rmSync(profile,{recursive:true,maxRetries:4})});
 const write=(name,base,text)=>h.command("tool",{command:"files.write",input:{name,base,text}});
 await write(single.name,0,"One lantern in the hall.");
 await write(later.name,0,"Two castles in the sky.");
 const run=(x=sameFile)=>h.command("review-set",x);
 const archived=async()=>{
   await h.pool.wait();await h.shutdown();h=create();return h.archive;
 };
 return {h,run,calls,dialogs,write,archived,get:()=>h};
};
test("reserve isolated reviews, group terminal receipts, never send the other opinions",async t=>{
 const {run,dialogs,calls,archived,get}=await fixture(t);
 const id=await run();
 const rows=await archived();
 a.match(id,/^[0-9a-f]{32}$/);a.equal(dialogs.length,1);
 a.match(dialogs[0].detail,/scene\.md · v1/);a.match(dialogs[0].detail,/128/);
 a.ok(dialogs[0].detail.endsWith(sameFile.task));a.doesNotMatch(dialogs[0].detail,/ballad/);
 a.equal(rows.length,3);a.equal(new Set(rows.map(x=>x.id)).size,3);
 a.deepEqual(calls.map(c=>c.agent),trio.flatMap(agent=>[agent,agent]));
 for(const [i,r] of rows.entries()){
   a.equal(r.phase,"complete");a.equal(r.parent,null);a.equal(r.agent,trio[i]);
   a.equal(r.reading.id,id);a.equal(r.reading.index,i+1);
   a.deepEqual(r.effects,[]);a.equal(r.task,sameFile.task);
   const x=calls.filter(c=>c.id===r.id);
   a.deepEqual(x.map(q=>q.cap),[128,128]);
   a.deepEqual(x[0].messages.slice(1),[{role:"user",content:sameFile.task}]);
   a.match(x[1].messages.at(-1).content,/One lantern/);
   a.doesNotMatch(JSON.stringify(x),/ballad|castles|In scene|files\.replace|delegate\(|threads\.|desktop\.open/);
   const result=get().action({command:"threads.result",input:{id:r.id}},{agent:"liquid3",permissions:["readThreads"]});
   a.ok(result.ok);a.equal(result.value.file.source.inPrompt,"complete");
   a.deepEqual(result.value.reading,{id,index:i+1,total:3,mode:"models",version:1});
   a.doesNotMatch(JSON.stringify(result),/scene|lantern/);
 }
});
test("one model can read two files without inheriting the other task",async t=>{
 const {run,archived,calls}=await fixture(t);
 await run({...sameReader,studyProfile:false});
 const rows=await archived();
 a.equal(rows.length,2);
 a.ok(rows.every(r=>r.phase==="complete"&&!r.studyProfile&&taskOutcome(r).reading.mode==="files"));
 a.doesNotMatch(JSON.stringify(calls.slice(0,2)),/ballad|castles/);
 a.doesNotMatch(JSON.stringify(calls.slice(2)),/scene|lantern/);
 a.ok(calls.every(x=>x.cap===192));
});
test("an invalid selection never reaches local approval or inference",async t=>{
 const {h,run,calls,dialogs}=await fixture(t);
 for(const change of [{files:[]},{agents:[]},{files:[single,later]},{agents:["liquid3"]},
    {agents:["maple","maple"]},{agents:["maple","__proto__"]},{agents:["liquid3",null]},
    {agents:[],permissions:["apps"]},{files:[{...single,kind:"edit"}]},{files:[{...single,version:2}]},
    {task:" "},{task:"a".repeat(1201)},{task:"hidden\u0000content"},{mode:"chat"},{studyProfile:1},
    {history:[]},{id:"fromRenderer"},{files:[single,single],agents:["maple"]}]){
    await a.rejects(run({...sameFile,...change}));
 }
 h.catalog[0].staged=false;await a.rejects(run());
 a.equal(dialogs.length,0);a.equal(calls.length,0);a.equal(h.pool.jobs.size,0);
});
test("declined or nonliteral approval cannot start a set",async t=>{
 for(const v of [false,"yes",1]){
    const {run,calls,h}=await fixture(t,{confirm:()=>v});
    a.equal(await run(),null);a.equal(calls.length,0);a.equal(h.pool.jobs.size,0);
 }
});
test("stale document and overlapping local approvals fail before any partial dispatch",async t=>{
 const gate=latch(),{run,h,dialogs,write,calls}=await fixture(t,{confirm:()=>gate.done});
 const p=run(sameReader);await until(()=>dialogs.length);
 await a.rejects(run(),/approval|another|busy/i);
 await write(later.name,1,"Changed after opening.");gate.release(true);
 await a.rejects(p,/file|changed/i);
 a.equal(h.pool.jobs.size,0);a.equal(calls.length,0);a.equal(h.approving,false);
});
test("failed second reservation cannot dispatch the first",async t=>{
 const {h,run,calls}=await fixture(t);
 h.pool.idFactory=()=>"same-id";
 await a.rejects(run(),/identity/);
 await pause(12);a.equal(calls.length,0);a.equal(h.pool.jobs.size,0);a.equal(h.pool.busy(),false);
});
test("an in-flight change invalidates late evidence and skips later readers",async t=>{
 const gate=latch(),{run,h,calls,write}=await fixture(t,{answer:async({turn})=>{if(turn===2)await gate.done}});
 await run();await until(()=>calls.length===2);
 await write(single.name,1,"Changed on disk.");gate.release();
 await h.pool.wait();a.equal(calls.length,2);
 const rows=h.pool.snapshot();a.ok(rows.every(r=>r.phase==="failed"&&!r.output&&!r.effects.length));
 a.ok(rows.every(r=>/changed/i.test(r.error)));
});
test("no interleaving with a paused reader, individual cancellation releases its place",async t=>{
 const gate=latch(),{run,h,calls}=await fixture(t,{answer:async({turn,agent})=>{if(agent==="maple"&&turn===1)await gate.done}});
 await run();await until(()=>calls.length===1);
 const [first,second]=h.pool.snapshot();h.pool.control(first.id,"pause");gate.release();
 await until(()=>h.pool.active===0);a.equal(h.pool.needsCompute(),false);
 a.equal(calls.length,1);h.pool.control(second.id,"cancel");h.pool.control(first.id,"resume");
 await h.pool.wait();a.deepEqual(calls.map(c=>c.agent),["maple","maple","qwen4","qwen4"]);
 a.deepEqual(h.pool.snapshot().map(r=>r.phase),["complete","cancelled","complete"]);
});
test("stop a whole set, including reserved readers, without another dispatch",async t=>{
 const gate=latch(),{run,h,calls}=await fixture(t,{answer:async()=>gate.done});
 const id=await run();await until(()=>calls.length>0);
 await a.rejects(h.command("stop-reviews",{id:"x".repeat(32)}));
 await a.rejects(h.command("stop-reviews",{id,all:true}));
 a.equal(h.pool.snapshot().some(r=>r.phase==="cancelled"),false);
 a.equal(await h.command("stop-reviews",{id}),3);
 gate.release();await h.pool.wait();
 a.equal(calls.length,1);a.ok(h.pool.snapshot().every(r=>r.phase==="cancelled"&&!r.output));
 await a.rejects(h.command("stop-reviews",{id}));
});
test("a malicious reply cannot read another file, write, get another grant or delegate",async t=>{
 const {h,run}=await fixture(t,{answer:({agent})=>agent==="maple"?{command:"files.read",input:{name:later.name}}:
   agent==="qwen4"?{delegate:[{agent:"maple",task:"Open Files"}]}:{command:"files.replace",input:{name:single.name,base:1,find:"hall",replace:"garden"}}});
 await run();await h.pool.wait();
 a.equal(h.pool.jobs.size,3);a.equal(h.pool.pending.size,0);
 a.ok(h.pool.snapshot().every(r=>r.phase==="failed"&&!r.effects.length));a.equal(h.documents[0].versions.length,1);
 for(const task of h.pool.jobs.values())a.doesNotMatch(JSON.stringify(task.messages),/Two castles/);
});

test("a reader can find comparable archived runs, never claim missing or duplicated members",async t=>{
 const {run,archived,get}=await fixture(t);
 await run();const rows=await archived();
 const call=p=>get().action({command:"threads.reviews",input:{id:rows.at(-1).id}},{agent:"maple",permissions:p});
 for(const grant of [[],["readFiles"],["oneFile"],["apps"]])a.equal(call(grant).code,"PERMISSION_DENIED");
 const query=()=>call(["readThreads"]);
 const checked=query().value;
 a.equal(checked.missing,0);a.equal(checked.total,3);a.deepEqual(checked.entries.map(x=>x.agent),trio);
 a.doesNotMatch(JSON.stringify(checked),/scene|hall|Check|lantern/);
 get().archive=rows.slice(1);a.equal(query().value.missing,1);
 get().archive[0].reading.index=3;a.equal(query().code,"THREAD_UNAVAILABLE");
});

test("quoted spans are literal, bounded and point to exact source offsets",()=>{
 const {compare}=require("./review_quotes.cjs");
 const source="🌲 One  light.\nSignal again.";
 const reply='Here “🌲 One  light.” and "One light." and “Signal again.”';
 const r=compare(source,reply);
 a.deepEqual(r.hits.map(h=>h.at),[0,null,source.indexOf("Signal")]);a.equal(r.incomplete,false);
 for(const h of r.hits.filter(h=>h.at!==null))a.equal(source.slice(h.at,h.at+h.end-h.start),reply.slice(h.start,h.end));
 for(const s of ['" ', '“Wrong"', '”', '""', '"a"'.repeat(10)])a.equal(compare("a",s).incomplete,true);
 a.equal(compare("a",'"a"'.repeat(11)).hits.length,8);
 a.equal(compare("A",'"a"').hits[0].at,null);
});
test("use the exact archived version even after a save, reject a substituted source",async t=>{
 const {run,archived,get,write,h}=await fixture(t,{answer:({turn})=>turn===2?{final:'I saw “One lantern” and "Two lanterns".'}:undefined});
 await run();await h.pool.wait();await write(single.name,1,"Two lanterns.");
 const [row]=await archived();
 const read=x=>get().command("review-source",x);
 const result=taskOutcome(row),evidence=await read({id:row.id});
 a.equal(evidence.body,"One lantern in the hall.");a.equal(evidence.version,1);
 a.deepEqual(result.quotes,{checked:2,matched:1,incomplete:false});
 a.deepEqual(result.flags,["quoteMismatch"]);a.doesNotMatch(JSON.stringify(result),/lantern|hash|scene/);
 await a.rejects(read({id:row.id,name:"ballad.md"}));
 await a.rejects(read({id:row.reading.id}));
 get().documents.find(d=>d.name===single.name).versions[0].text="Two lanterns.";
 await a.rejects(read({id:row.id}),/verified/);
});
test("an unobserved but accidentally correct quote cannot earn a source badge",async t=>{
 const {run,archived}=await fixture(t,{answer:()=>({final:'There is "One lantern".'})});
 await run();
 for(const row of await archived()){
   const result=taskOutcome(row);
   a.equal(result.quotes,null);a.deepEqual(result.flags,["noSourcePage"]);
 }
});
