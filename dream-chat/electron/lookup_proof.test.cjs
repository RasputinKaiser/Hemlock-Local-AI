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
 a.deepEqual(p.reads,[{name:find.command,call:1,status:"returned",matches:1,coverage:"all",seen:true},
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

const search=(query,offset=0,command="notebook.search")=>({command,input:{query,offset}});
const scan=(h,t,call=1)=>h.command("lookup-source",{id:t.id,call,kind:"search"});
test("a full search with no hits is different from a refusal or unobserved result",async t=>{
 const {run,h,project}=make(t);
 const row=await run([search("Tupelo"),{final:"MISSING"}]);
 const result=project(row.id).value;
 a.deepEqual(result.lookup.reads,[{call:1,name:"notebook.search",status:"returned",seen:true,matches:0,coverage:"all"}]);
 a.doesNotMatch(JSON.stringify([row.lookupProof,result]),/Tupelo|Quiet|railing/);
 a.doesNotMatch(JSON.stringify(result),/offset|query|stamp|[a-f0-9]{64}/);
 a.deepEqual(await scan(h,row),{field:"search",term:"Tupelo",from:0,until:1,items:1,appended:0});
 const skipped=await run([{final:"MISSING"}]);a(taskOutcome(skipped).flags.includes("noLookup"));
 await a.rejects(scan(h,skipped));
 const interrupted=await run([search("Tupelo"),Error("offline")]);
 const read=taskOutcome(interrupted).lookup.reads[0];
 a.equal(read.coverage,"all");a.equal(read.seen,false);
 h.data.notes=[];
 const blank=await run([search("Tupelo"),done]);
 a.equal(taskOutcome(blank).lookup.reads[0].coverage,"empty");
 a.equal((await scan(h,blank)).items,0);
});
test("a suffix with no hits cannot be a full search, even if it reaches the end",async t=>{
 const {h,run}=make(t);
 h.data.notes=Array.from({length:8},(_,i)=>({id:i+1,title:"log",body:i>2?"Tupelo":"Fir"}));
 const row=await run([search("Tupelo"),search("Tupelo",5),done]);
 a.deepEqual(taskOutcome(row).lookup.reads.map(v=>[v.matches,v.coverage]),[[5,"partial"],[0,"partial"]]);
 a.deepEqual(await scan(h,row,2),{field:"search",term:"Tupelo",from:5,until:8,items:8,appended:0});
 const jump=await run([search("Tupelo"),search("Tupelo",7),done]);
 a.equal(taskOutcome(jump).lookup.reads[1].coverage,"partial");
 const failed=await run([search("Tupelo",5),done]);
 a.equal(taskOutcome(failed).lookup.reads[0].coverage,undefined);
 await a.rejects(scan(h,failed));
});
test("the approved original items can be distinguished from appended tasks or source loss",async t=>{
 const {h,run}=make(t);
 const row=await run([search("Not there",0,"threads.search"),done],["readThreads"]);
 a.deepEqual(await scan(h,row),{field:"search",term:"Not there",from:0,until:1,items:1,appended:1});
 const first=h.archive[0];h.archive[0]={...first,task:"Changed in place"};
 await a.rejects(scan(h,row));h.archive[0]=first;
 await a.rejects(h.command("lookup-source",{id:row.id,call:1,kind:"search",query:"Other"}));
 await a.rejects(h.command("lookup-source",{id:row.id,call:1,kind:"find"}));
 h.archive.shift();await a.rejects(scan(h,row));
});
test("a valid-looking legacy result and a synthetic host cannot mint a range",async t=>{
 const {h,run}=make(t);
 const row=await run([find,done]);
 a.equal(taskOutcome(row).lookup.reads[0].coverage,"all");
 delete row.lookupProof.steps[0].scan;
 a.equal(taskOutcome(row).lookup.reads[0].coverage,undefined);await a.rejects(scan(h,row));
 const impl=h.action.bind(h);
 h.action=(...args)=>structuredClone(impl(...args));
 const copy=await run([find,done]);
 a.equal(taskOutcome(copy).lookup.reads[0].coverage,undefined);
 await a.rejects(scan(h,copy));
});

const jump=(h,t,match,call=1,more={})=>h.command("lookup-source",{id:t.id,call,kind:"search",match,...more});
test("an observed result opens by its original rank and Unicode span only while the source still matches",async t=>{
 const {h,run}=make(t),prefix="İ🛶 ";
 h.data.notes=Array.from({length:6},(_,i)=>({id:i+1,title:"log",body:prefix+"TuPeLo "+i}));
 const row=await run([search("tupelo"),search("tupelo",5),done]);
 const hit={field:"body",start:prefix.length,end:prefix.length+6,match:"TuPeLo"};
 a.deepEqual(await jump(h,row,1),{id:6,hit});a.deepEqual(await jump(h,row,5),{id:2,hit});
 a.deepEqual(await jump(h,row,1,2),{id:1,hit});await a.rejects(jump(h,row,2,2));
 for(const rank of [0,-1,1.5,null,"1",6,true])await a.rejects(jump(h,row,rank));
 await a.rejects(jump(h,row,1,1,{field:"title"}));
 h.data.notes.push({id:7,title:"tupelo",body:"Other"});
 a.equal((await scan(h,row)).appended,1);a.deepEqual(await jump(h,row,1),{id:6,hit});
 h.data.notes[2].body+="?";await a.rejects(jump(h,row,1));
 h.data.notes[2].body=h.data.notes[2].body.slice(0,-1);
 h.data.notes[6].id=6;await a.rejects(jump(h,row,1));
 h.data.notes.length=5;
 const exact=await run([search("tupelo"),done]),r=taskOutcome(exact).lookup.reads[0];
 a.equal(r.matches,5);a.equal(r.coverage,"all");a.deepEqual(await jump(h,exact,5),{id:1,hit});
});
test("a history match opens the original request or original answer, never the task that ran the search",async t=>{
 const {h,run}=make(t);
 const row=await run([search("boat",0,"threads.search"),search("oars",0,"threads.search"),done],["readThreads"]);
 a.deepEqual(await jump(h,row,1),{id:"berth-5",hit:{field:"task",start:7,end:11,match:"boat"}});
 const start=raw.indexOf("oars");
 a.deepEqual(await jump(h,row,1,2),{id:"berth-5",hit:{field:"output",start,end:start+4,match:"oars"}});
 h.archive[0]={...h.archive[0],id:"berth-6"};await a.rejects(jump(h,row,1,2));
});
test("changed query, checksum, range, ID and result count lose coverage and recheck",async t=>{
 const {h,run,project}=make(t);
 const row=await run([find,done]),copy=structuredClone(row),at=h.archive.indexOf(row);
 for(const change of [
   x=>x.turns[0].text=JSON.stringify(search("Quiet")),x=>x.task="Different.",
   x=>x.id="replaced",x=>x.lookupProof.steps[0].matches=0,
   x=>x.lookupProof.steps[0].seen=false,x=>x.lookupProof.steps[0].scan.stamp="a".repeat(64),
   x=>x.lookupProof.steps[0].scan.until=0,x=>x.lookupProof.steps[0].scan.seal="a".repeat(64),
   x=>x.lookupProof.steps[0].scan=null,x=>x.lookupProof.steps[0]=null]){
   const z=structuredClone(copy);change(z);h.archive[at]=z;
   const projection=project(z.id).value;
   a(projection.flags.includes("lookupUnknown"));a(!projection.lookup);
   await a.rejects(scan(h,z));await a.rejects(jump(h,z,1));
 }
 h.archive[at]=copy;
 a.equal(project(row.id).value.lookup.reads[0].coverage,"all");
 a.equal((await jump(h,copy,1)).id,1);
});

test("an actual save and reopen checks the old search before rendering coverage",async t=>{
 const {h,run}=make(t),row=await run([find,done]);
 h.save();
 for(const altered of [false,true]){
   const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-reopen-"));
   const payload=JSON.parse(fs.readFileSync(h.file,"utf8"));
   if(altered)payload.archive.find(r=>r.id===row.id).turns[0].text=JSON.stringify(search("other"));
   fs.writeFileSync(path.join(profile,"workspace.json"),JSON.stringify(payload));
   const reopened=new Station({profile,training:async()=>({runs:[]}),provider:()=>{throw Error("no inference")}});
   try{
     const r=taskOutcome(reopened.snapshot().archive.find(r=>r.id===row.id));
     if(altered){
       a(r.flags.includes("lookupUnknown"));a(!r.lookup);await a.rejects(scan(reopened,row));
     }else{
       a.equal(r.lookup.reads[0].coverage,"all");a.equal((await scan(reopened,row)).term,"railing");
     }
   }finally{await reopened.shutdown();fs.rmSync(profile,{recursive:true,maxRetries:5})}
 }
});

test("a brace query cannot reuse same-count evidence from the old pattern matcher",async t=>{
 const {h,run}=make(t);
 h.data.notes=[{id:1,title:"Old",body:"aa"},{id:2,title:"New",body:"a{2}"}];
 const row=await run([{command:"notebook.search",input:{query:"a{2}"}},done]);
 const ask={kind:"search",id:row.id,call:1,match:1};
 a.deepEqual(await h.command("lookup-source",ask),{id:2,hit:{field:"body",start:0,end:4,match:"a{2}"}});
 const r=row.lookupProof.steps[0],s=r.scan;
 const {digest}=require("./desktop_actions.cjs");
 s.seal=digest(["search-v1",row.id,row.task,r.call,r.name,r.matches,r.seen,row.turns[0].text,s.from,s.until,s.items,s.stamp]);
 a.equal(require("./lookup_proof.cjs").checked(row).lookupProof.invalidScan,true);
 await a.rejects(h.command("lookup-source",ask),/available/);
});

test("a return to an older read is visible without a pause or a third copy",async t=>{
 const {run,project}=make(t);
 const row=await run([find,read,read,find,done]),out=project(row.id),p=out.value.lookup;
 a.deepEqual(p.reads.map(r=>r.again),[undefined,undefined,{call:2,result:"same"},{call:1,result:"same"}]);
 a.equal(p.cycle,undefined);
 a.deepEqual(taskOutcome(row),out.value);
 a.doesNotMatch(JSON.stringify(out),/railing|oars|stamp|seal|quiet|[0-9a-f]{64}/i);
 const legacy=structuredClone(row);
 for(const v of legacy.lookupProof.steps)delete v.returnCheck;
 a.deepEqual(taskOutcome(legacy).lookup.reads[3].again,{call:1,result:"unknown"});
});
test("changed full tool text is distinct even for equally many results with equal length",async t=>{
 const {run,h,project}=make(t);
 const row=await run([read,find,read,read,done],["readNotes"],i=>{
   if(i===2)h.data.notes[0].body=raw.replace("oars","keys");
 });
 const {reads}=project(row.id).value.lookup;
 a.equal(reads[0].units,reads[2].units);
 a.deepEqual(reads[2].again,{call:1,result:"changed"});
 a.deepEqual(reads[3].again,{call:3,result:"same"});
});
test("rechecks compare exact request text, exclude failures and retain delivery separately",async t=>{
 const {run}=make(t);
 const line={...answer(read),text:JSON.stringify(read,null,1)};
 const bad={...read,input:{id:99}};
 const row=await run([read,line,bad,bad,read,done],["readNotes"],(i,m)=>{
   if(i===1)m.at(-1).content+=" ";
 });
 const p=taskOutcome(row).lookup;
 a.equal(p.reads[0].seen,false);
 a.deepEqual(p.reads.filter(r=>r.again).map(r=>[r.call,r.again]),[[5,{call:1,result:"same"}]]);
});
test("restored comparisons refuse a substituted response bit, request or linked call",async t=>{
 const {run}=make(t),{checked}=require("./lookup_proof.cjs");
 const row=await run([find,read,find,done]);
 a.equal(taskOutcome(checked(row)).lookup.reads[2].again.result,"same");
 for(const edit of [
  x=>x.lookupProof.steps[2].returnCheck.same=false,
  x=>x.lookupProof.steps[2].returnCheck.call=2,
  x=>x.turns[0].text+=" ",
  x=>x.lookupProof.steps[0].returnCheck=x.lookupProof.steps[2].returnCheck,
  x=>x.lookupProof.steps[2].returnCheck=null,
  x=>x.id+="x"
 ]){
   const bad=structuredClone(row);edit(bad);
   a.equal(taskOutcome(checked(bad)).lookup,undefined);
 }
});
test("eight identical read calls fit the agent wire budget including the undelivered result",async t=>{
 const {run,project}=make(t),row=await run(Array(8).fill({command:"threads.read",input:{id:"berth-5"}}),["readThreads"]);
 const out=project(row.id);a.equal(out.value.lookup.reads[7].seen,false);
 a.equal(out.value.lookup.reads[7].again.call,7);
 a.deepEqual(JSON.parse(wire(out)),out);a(wire(out).length<=LIMIT);
});
