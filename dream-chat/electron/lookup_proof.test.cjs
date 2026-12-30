"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {Station}=require("./station_host.cjs");
const {taskOutcome}=require("../src/station/taskOutcome.js");
const {wire,LIMIT}=require("./result_pages.cjs");
const {describe,observed}=require("./lookup_proof.cjs");
const raw="☂️ Beneath the railing the oars are warm.";
const done={final:"Ready."},find={command:"notebook.search",input:{query:"railing"}};
const read={command:"notebook.read",input:{id:1,offset:3}};
const passage={command:"threads.passage",input:{id:"berth-5",field:"output",offset:3}};
const answer=x=>({text:JSON.stringify(x),finish:"stop",outputTokens:12});
function make(t){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-reads-"));
 const h=new Station({profile,training:async()=>({runs:[]}),confirm:()=>{throw Error("no approvals")},
    provider:()=>{throw Error("no model")}});
 h.data.notes=[{id:1,title:"Quiet",body:raw}];
 h.archive=[{id:"berth-5",task:"Find a boat.",phase:"complete",mode:"chat",agent:"maple",output:raw}];
 const run=async(turns,permissions=["readNotes"],modify=()=>{},mode="agent")=>{
   let i=0;
   h.provider=(agent,messages)=>{
     modify(i,messages);
     const item=turns[i++];
     if(item instanceof Error)throw item;
     return item?.finish?item:answer(item);
   };
   const id=h.pool.start({agent:"maple",mode,task:"Where is it?",permissions});
   await h.pool.wait();h.captureResults();
   const row=h.archive.find(r=>r.id===id);
   a(row);a.equal(i,turns.length);
   return row;
 };
 const project=id=>h.action({command:"threads.result",input:{id}},{agent:"qwen4",permissions:["readThreads"]});
 t.after(async()=>{await h.shutdown();fs.rmSync(profile,{recursive:true,maxRetries:5})});
 return {h,run,project};
}
test("actual tool messages count and recheck the same note without projecting content",async t=>{
 const {h,run,project}=make(t);
 const row=await run([find,read,done]),r=project(row.id);
 a.equal(r.ok,true);a.deepEqual(r.value,taskOutcome(row));
 const {lookup:p}=r.value;
 a.deepEqual(p.reads,[{name:find.command,call:1,status:"returned",matches:1,seen:true},
   {name:read.command,call:2,status:"returned",units:raw.length-3,seen:true,field:"body",hasSource:true}]);
 a.equal(p.bodies,1);a.equal(p.delivered,1);a.equal(p.notes,true);a.equal(p.threads,false);
 a.doesNotMatch(JSON.stringify([r,row.lookupProof,h.events]),/railing|Quiet|warm/);
 a.doesNotMatch(JSON.stringify(r),/stamp|query|offset|[a-f0-9]{64}/);
 const x={id:row.id,call:2};
 a.deepEqual(await h.command("lookup-source",x),{field:"body",offset:3,text:raw.slice(3)});
 await a.rejects(h.command("lookup-source",{...x,id:"berth-5"}));
 await a.rejects(h.command("lookup-source",{...x,call:1}));
 await a.rejects(h.command("lookup-source",{...x,offset:0}));
 h.data.notes[0].body=raw.replace("warm","cold");
 await a.rejects(h.command("lookup-source",x),/available/);
 h.data.notes=[{id:1,body:raw},{id:1,body:raw}];
 await a.rejects(h.command("lookup-source",x));
 h.data.notes.pop();h.archive.push(row);
 await a.rejects(h.command("lookup-source",x));
});
test("threads distinguish question, reply, listing and the shorter combined preview",async t=>{
 const {h,run,project}=make(t);
 const task={...passage,input:{...passage.input,field:"task",offset:0}};
 const row=await run([{command:"threads.list",input:{}},{command:"threads.read",input:{id:"berth-5"}},task,passage,done],["readThreads"]);
 const r=project(row.id);a(r.ok);a.doesNotMatch(JSON.stringify(r),/berth-5|railing/);
 a.deepEqual(r.value.lookup.reads.map(v=>v.field),[undefined,"preview","task","output"]);
 a.equal(r.value.lookup.delivered,3);
 const check=call=>h.command("lookup-source",{id:row.id,call});
 a.deepEqual(await check(2),{field:"preview",request:"Find a boat.",reply:raw,more:false});
 a.equal((await check(3)).text,"Find a boat.");a.equal((await check(4)).text,raw.slice(3));
 h.archive.shift();await a.rejects(check(4));
});
test("returned on the last turn is distinct from included in a later answered call",async t=>{
 const {run,project}=make(t),row=await run(Array(8).fill(read)),r=project(row.id);
 a.equal(row.phase,"failed");a.equal(r.value.failure.code,"turns");
 a.equal(r.value.lookup.bodies,8);a.equal(r.value.lookup.delivered,7);a(r.value.flags.includes("undelivered"));
 a.equal(r.value.lookup.reads[7].seen,false);a.deepEqual(JSON.parse(wire(r)),r);a(wire(r).length<=LIMIT);
});
test("repeated identical results require matching role, slot, command and returned bytes",async t=>{
 const {run}=make(t);
 for(const bad of [m=>{m.at(-1).role="assistant"},m=>{m.at(-2).content="bad"},m=>{m.at(-1).content+=" "},m=>m.splice(2,2)]){
   const row=await run([read,read,read,done],["readNotes"],(i,m)=>{if(i===2)bad(m)});
   a.deepEqual(taskOutcome(row).lookup.reads.map(x=>x.seen),[true,false,true]);
 }
});
test("a returned result followed by an exception or invalid inference has no delivery credit",async t=>{
 const {run}=make(t);
 for(const reply of [Error("closed"),{...answer(done),outputTokens:-1}]){
   const row=await run([read,reply]);a.equal(row.phase,"failed");
   a.equal(taskOutcome(row).lookup.delivered,0);
 }
 const cut=await run([read,{...answer(done),finish:"length"}]);
 a.equal(cut.phase,"failed");a.equal(taskOutcome(cut).lookup.delivered,1);
});
test("zero calls, malformed replies, out-of-scope calls and legacy absence are distinct",async t=>{
 const {run}=make(t);
 const row=await run([done]);a.deepEqual(taskOutcome(row).flags,["noLookup"]);
 for(const item of [{tool:read.command,input:read.input},passage,{command:"NAME",input:{}}]){
   const r=taskOutcome(await run([item]));a.equal(r.phase,"failed");a.equal(r.lookup.reads.length,0);
   a(!r.flags.includes("noLookup"));
 }
 for(const item of [await run([done],[]),await run([done],["readNotes"],undefined,"chat"),{...row,lookupProof:undefined}]){
   a(!taskOutcome(item).lookup);a(!taskOutcome(item).flags.includes("noLookup"));
 }
 const other=taskOutcome(await run([{command:"calculator.add",input:{a:3,b:7}},done],["readNotes","plugins"]));
 a.equal(other.lookup.other,1);a(!other.flags.includes("noLookup"));
});
test("missing sources, zero matches and delivery of a truncated result never count as a text page",async t=>{
 const {run,h}=make(t);
 h.archive[0].output="\n".repeat(1000);h.archive[0].task=" ".repeat(1100);
 const row=await run([{command:"threads.search",input:{query:"absent"}},{command:"threads.read",input:{id:"berth-5"}},
    {...passage,input:{...passage.input,id:"gone"}},done],["readThreads"]);
 const p=taskOutcome(row).lookup;
 a.equal(p.reads[0].matches,0);a.deepEqual(p.reads.map(r=>r.status),["returned","preview","failed"]);
 a(p.reads.every(r=>r.seen));a.equal(p.delivered,0);a.equal(p.bodies,0);
});
test("child reads are independent of the parent's delegation",async t=>{
 const {run,h}=make(t);
 const row=await run([{delegate:[{agent:"maple",task:"Read the note."}]},read,done,done],["readNotes","delegate"]);
 const child=h.archive.find(t=>t.parent===row.id);
 a(child);a.equal(taskOutcome(child).lookup.delivered,1);a.equal(taskOutcome(row).lookup.delivered,0);
 a.equal(taskOutcome(row).lookup.delegations,1);a(!taskOutcome(row).flags.includes("noLookup"));
});
test("malformed records fail to unknown, never success or a false zero",async t=>{
 const {run}=make(t),base=await run([find,read,done]);
 for(const change of [p=>p.steps.shift(),p=>p.notes=false,p=>p.steps[1].call=3,p=>p.steps[1].source.id=2,
    p=>p.steps[0].matches=6,p=>p.steps[0].units=200,p=>p.steps[1].source.offset=8,p=>p.steps[1].name="other",
    p=>p.steps[0].seen=1,p=>p.steps[1].units=-2,p=>p.steps[1].source.stamp="bad",p=>p.steps[1].source.field="title",
    (_,v)=>v.output="rewritten",(_,v)=>v.turns[2].finish="length",(_,v)=>v.turns[0]=null]){
   const row=structuredClone(base);change(row.lookupProof,row);
   const r=taskOutcome(row);a(!r.lookup);a(r.flags.includes("lookupUnknown"));
 }
 const broken=await run([done]);broken.turns[0].text="bad";
 a(!taskOutcome(broken).flags.includes("noLookup"));
});
test("observation code tolerates missing or corrupt tool value",async t=>{
 const {run}=make(t),row=await run([find,done]);
 for(const tail of ["{",JSON.stringify({ok:true,value:null})]){
   const task={...row,lookupProof:{...row.lookupProof,steps:[]},turns:row.turns.slice(0,1),messages:[]};
   describe(task,find.command,"Hemlock tool result\n"+tail);
   observed(task);task.turns=row.turns;
   a(!taskOutcome(task).lookup);
 }
});
test("the preview binds the request separately and never exposes the rest of a long reply",async t=>{
 const {run,h,project}=make(t),cmd={command:"threads.read",input:{id:"berth-5"}};
 const first="x".repeat(994)+" FLOAT";
 const saved=h.archive[0];saved.output=first+"NOT IN PREVIEW";
 const task=await run([cmd,done],["readThreads"]);
 const get=()=>h.command("lookup-source",{id:task.id,call:1});
 const summary=project(task.id).value.lookup.reads[0];
 a.equal(summary.requestUnits,saved.task.length);a.equal(summary.replyUnits,1000);
 a.equal(summary.units,summary.replyUnits+summary.requestUnits);
 a.doesNotMatch(JSON.stringify(summary),/FLOAT|PREVIEW|berth|boat/);
 const result={field:"preview",request:saved.task,reply:first,more:true};
 a.deepEqual(await get(),result);
 saved.output=first+"A DIFFERENT ENDING";
 a.deepEqual(await get(),result);
 saved.output=first;
 a.deepEqual(await get(),{...result,more:false});
 saved.output="X"+first.slice(1);await a.rejects(get());
 saved.output=first;saved.task="Find a buoy.";await a.rejects(get());
 saved.task="Find a boat.";saved.output=null;await a.rejects(get());
});
test("empty saved reply, older records and interrupted previews remain distinct",async t=>{
 const {run,h}=make(t),cmd={command:"threads.read",input:{id:"berth-5"}};
 h.archive[0].output=null;
 const task=await run([cmd,done],["readThreads"]);
 const get=()=>h.command("lookup-source",{id:task.id,call:1});
 a.deepEqual(await get(),{field:"preview",request:"Find a boat.",reply:"",more:false});
 const r=taskOutcome(task);a.equal(r.lookup.reads[0].replyUnits,0);
 const old=task.lookupProof;old.schema=1;delete old.steps[0].source;
 const legacy=taskOutcome(task);a.equal(legacy.lookup.bodies,1);
 a(!legacy.lookup.reads[0].hasSource);await a.rejects(get());
 old.schema=2;a(taskOutcome(task).flags.includes("lookupUnknown"));await a.rejects(get());
});
test("preview record rejects forged fields, IDs, wrong spans and duplicate tasks",async t=>{
 const {run,h}=make(t);
 const row=await run([{command:"threads.read",input:{id:"berth-5"}},done],["readThreads"]);
 const step=row.lookupProof.steps[0],base=structuredClone(step.source);
 for(const edit of [{id:"berth-8"},{field:"task"},{replyUnits:1001},{requestUnits:0},{stamp:"no"}]){
   step.source={...base,...edit};a(!taskOutcome(row).lookup);
 }
 const get=()=>h.command("lookup-source",{id:row.id,call:1});
 step.source={...base,stamp:"0".repeat(64)};await a.rejects(get());
 step.source=base;h.archive.push(h.archive[0]);await a.rejects(get());
});
test("literal result ID is distinguished from an answer and a partial coincidence",async t=>{
 const {run,project}=make(t),ask={command:"threads.search",input:{query:"railing"}};
 for(const [cmd,grant,output,match] of [[ask,"readThreads","berth-5",true],[find,"readNotes","1",true],
   [ask,"readThreads","berth",false],[ask,"readThreads","berth-5 ",false],[find,"readNotes","01",false]]){
   const row=await run([cmd,{final:output}],[grant]);
   const p=project(row.id).value.lookup;
   a.equal(p.delivered,0);a.equal(p.reads[0].matches,1);
   a.equal(p.reads[0].replyIsId===true,match);a.doesNotMatch(JSON.stringify(p),/railing|berth/);
 }
 const row=await run([read,done]);row.lookupProof.steps[0].replyIsId=true;
 a(!taskOutcome(row).lookup);
});
