"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {Station}=require("./station_host.cjs");
const {taskOutcome}=require("../src/station/taskOutcome.js");
const {cycleLength,readKey}=require("../src/station/readCycles.js");
const {record}=require("./read_watch.cjs");
const {wire}=require("./result_pages.cjs");
const find={command:"notebook.search",input:{query:"goose"}};
const read={command:"notebook.read",input:{id:1,offset:0}};
const bad={command:"desktop.inspect",input:{app:"goose"}};
const stop={final:"The goose arrived."};
function setup(t){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-watch-"));
 const h=new Station({profile,training:async()=>({runs:[]}),provider:()=>{throw Error("no model")},confirm:()=>{throw Error("no approvals")}});
 t.after(async()=>{await h.shutdown();fs.rmSync(profile,{recursive:true,maxRetries:5})});
 h.data.notes=[{id:1,title:"Garden",body:"The goose returned."}];
 const seen=[];
 function start(script,flag=true,extra={}){
   const task={agent:"maple",mode:"agent",permissions:["readNotes"],task:"Find a bird.",pauseReads:flag,...extra};
   h.provider=(agent,m,cap,id)=>{
     const x=script[seen.length];seen.push({id,agent,m});
     return {text:JSON.stringify(x),finish:"stop",outputTokens:6};
   };
   return h.pool.start(task);
 }
 async function waitFor(action){
   for(let i=0;i<200;i++){
     const found=action();if(found)return found;
     await new Promise(r=>setTimeout(r,4));
   }
   throw Error("No expected transition");
 }
 const row=async id=>{await h.pool.wait();h.captureResults();return h.archive.find(x=>x.id===id)};
 return {h,seen,start,waitFor,row};
}
test("a pause stops before the next call, releases compute demand and resumes the exact turn only once",async t=>{
 const {h,start,seen,waitFor,row}=setup(t),id=start([...Array(7).fill(find),stop]);
 const task=h.pool.jobs.get(id);await waitFor(()=>task.paused);
 a.equal(task.turns.length,3);a.equal(seen.length,3);a.equal(h.pool.needsCompute(),false);
 a.equal(task.lookupProof.steps[2].seen,false);
 const before=structuredClone(task.messages);
 const snap=h.pool.snapshot().find(v=>v.id===id);
 a.equal(snap.phase,"paused");
 a.deepEqual(taskOutcome(snap).lookup.cycle,{first:1,last:3,tools:[find.command],paused:true});
 await h.command("control",{id,action:"resume"});
 const r=await row(id);
 a.equal(r.phase,"complete");a.equal(seen.length,8);a.deepEqual(seen[3].m.slice(1),before);
 a.equal(r.lookupProof.steps[2].seen,true);
 a(taskOutcome(r).flags.includes("readCycle"));
 const summary=h.action({command:"threads.result",input:{id}},{agent:"qwen4",permissions:["readThreads"]});
 a.equal(summary.value.lookup.pauseEnabled,true);a.equal(summary.value.lookup.cycle.last,3);
 a.doesNotMatch(JSON.stringify(summary),/Garden|goose|query/);
 a.deepEqual(JSON.parse(wire(summary)),summary);
});
test("a two-read cycle is recognized, cancelling preserves exactly the observed calls",async t=>{
 const {h,start,seen,row,waitFor}=setup(t);
 const id=start([find,read,find,read,find,read,stop]);
 await waitFor(()=>h.pool.jobs.get(id).paused);a.equal(seen.length,6);
 await h.command("control",{id,action:"cancel"});
 const r=await row(id),p=taskOutcome(r).lookup;
 a.equal(seen.length,6);a.equal(r.phase,"cancelled");a.equal(p.delivered,2);a.equal(p.bodies,3);
 a.deepEqual(p.cycle,{first:1,last:6,tools:[find.command,read.command],paused:true});
});
test("observation alone does not delay a legitimate successful final answer",async t=>{
 const {h,seen,start,row}=setup(t),id=start([find,find,find,stop],undefined,{pauseReads:undefined});
 const r=await row(id);
 a.equal(seen.length,4);a.equal(r.phase,"complete");a(!h.pool.jobs.get(id).paused);
 a.equal(taskOutcome(r).lookup.cycle.paused,false);a(!taskOutcome(r).lookup.pauseEnabled);
});
test("the same invalid inspection repeated after another action can be stopped",async t=>{
 const {h,seen,start,row,waitFor}=setup(t);
 const id=start([find,bad,bad,bad,stop]);await waitFor(()=>h.pool.jobs.get(id).paused);
 a.equal(seen.length,4);h.pool.control(id,"resume");
 const r=await row(id);a.equal(r.phase,"complete");
 a.deepEqual(taskOutcome(r).lookup.cycle,{first:2,last:4,tools:["desktop.inspect"],paused:true});
});
test("last-turn cycles signal without pausing a completed budget",async t=>{
 const {start,row}=setup(t),r=await row(start([read,find,bad,read,find,bad,bad,bad]));
 const result=taskOutcome(r);
 a.equal(result.failure.code,"turns");a.equal(result.lookup.cycle.last,8);a.equal(result.lookup.cycle.paused,false);
});
test("changing IDs, pages, wire text and non-reading actions cannot trigger a pause",()=>{
 a.equal(readKey(read.command,{offset:0,id:1}),readKey(read.command,read.input));
 for(const k of ["files.replace","desktop.open","model.propose","notebook.add","physics.run","review.submit","unknown"])
    a.equal(readKey(k,{}),null);
 for(const k of [true,[],{id:{n:1}},{n:NaN}])a.equal(readKey("notebook.read",k),null);
 const work=(items)=>{
   const t={lookupProof:{steps:[],watch:true},turns:[]};
   return items.map(([cmd,content,status])=>{
     t.turns.push({text:JSON.stringify(cmd)});
     t.lookupProof.steps.push({call:t.turns.length,status:status||"returned",seen:true});
     return record(t,cmd.command,cmd.input,content,true);
   }).some(Boolean);
 };
 const copies=(n,f)=>Array.from({length:n},(_,i)=>f(i));
 a(!work(copies(8,i=>[{...find,input:{query:"goose",offset:i*5}},"same"])));
 a(!work(copies(8,i=>[read,i%2?"odd":"even"])));
 a(!work(copies(8,i=>[read,"page "+i])));
 a(!work(copies(8,()=>[read,"same","preview"])));
 a(!work(copies(8,()=>[{command:"desktop.open",input:{app:"chat"}},"ok"])));
 a(work(copies(3,i=>[i===1?{...read,input:{offset:0,id:1}}:read,"same"])));
});
test("parent and child pauses use independent histories and no idle demand",async t=>{
 const {start,waitFor,h,row,seen}=setup(t);
 const id=start([{delegate:[{agent:"maple",task:"Check the bird."}]},read,read,read,stop,stop],true,{permissions:["readNotes","delegate"]});
 const child=await waitFor(()=>[...h.pool.jobs.values()].find(x=>x.parent===id&&x.paused));
 a.equal(h.pool.needsCompute(),false);
 a.equal(child.turns.length,3);a.equal(h.pool.jobs.get(id).paused,false);
 h.pool.control(child.id,"resume");
 const r=await row(id);a.equal(r.phase,"complete");a.equal(seen.length,6);
 a(!taskOutcome(r).lookup.cycle);
 a(taskOutcome(h.archive.find(v=>v.id===child.id)).lookup.cycle.paused);
});
test("watch is opt-in, permission scoped, disclosed and independent from parser failure",async t=>{
 const {h}=setup(t);
 h.catalog=h.catalog.map(m=>({...m,staged:true})); // no local model required by the scripted gate
 const base={agent:"maple",mode:"agent",task:"Look up the bird.",permissions:["readNotes"],pauseReads:true};
 for(const x of [{pauseReads:"true"},{mode:"chat"},{permissions:["plugins"]}]){
   a.throws(()=>h.pool.start({...base,...x}),/note or thread/);
   await a.rejects(h.command("start",{...base,...x}),/note or thread/);
 }
 let text;h.confirm=async(_,info)=>{text=info;return false};
 a.equal(await h.command("start",base),null);a.match(text,/Pause this task/);
 a.equal(h.pool.jobs.size,0);
});
test("corrupted operation, response, interval or watch marker invalidates a cycle",async t=>{
 const {start,row}=setup(t),base=await row(start([read,read,read,stop],false));
 for(const edit of [p=>p.cycle.width=2,p=>p.cycle.paused=true,p=>p.cycle.end=9,p=>p.steps[0].seen=false,
    p=>p.steps[1].source.stamp="0".repeat(64),p=>p.watch="yes",
    (p,x)=>x.turns[0].text=JSON.stringify(find)]){
   const x=structuredClone(base);edit(x.lookupProof,x);
   a(taskOutcome(x).flags.includes("lookupUnknown"));
 }
});
test("a third complete sequence is required",()=>{
 a.equal(cycleLength(["a","a"]),0);a.equal(cycleLength(["b","a","a","a"]),1);
 a.equal(cycleLength(["a","b","a","b","a"]),0);a.equal(cycleLength(["a","b","a","b","a","b"]),2);
 a.equal(cycleLength(["a","b",null,"b","a","b"]),0);
});
