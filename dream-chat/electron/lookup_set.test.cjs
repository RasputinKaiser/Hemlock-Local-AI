"use strict";
const {test}=require("node:test"),a=require("node:assert/strict"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {Station}=require("./station_host.cjs");
const {taskOutcome}=require("../src/station/taskOutcome.js");
const {view}=require("./lookup_set.cjs");
const group={source:"readNotes",questions:["Check Alder.", "Check Lantern."],pauseReads:false};
const threads={source:"readThreads",questions:["First person", "Second person", "Third person"],pauseReads:true};
const done=final=>({final}),act=(command,input={})=>({command,input});
const find=act("notebook.search",{query:"Alder"});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(f){
 for(let i=0;i<300;i++){if(f())return;await delay(5)}
 throw Error("No task transition");
}
function setup(t){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-questions-"));
 const approvals=[],calls=[],scripts={};
 let active=0,peak=0;
 const h=new Station({profile,training:async()=>({runs:[]}),
   confirm:async(title,text)=>{approvals.push({title,text});return true},
   provider:async(agent,msg,cap,id)=>{
     const task=h.pool.jobs.get(id),index=task.lookupProof.set.index;
     a.equal(agent,"qwen4");a.equal(cap,128);a.equal(msg[1].content,task.task);
     a.equal(msg.length,task.turns.length*2+2);a.equal(msg[0].role,"system");
     calls.push({index,msg:structuredClone(msg),id});
     peak=Math.max(peak,++active);
     try{
       await delay(1);
       const x=scripts[index]?.shift();
       const next=typeof x==="function"?await x(task,msg):x;
       a(next,"unexpected request");
       return {text:JSON.stringify(next),finish:"stop",outputTokens:8};
     }finally{active--}
   }});
 h.catalog=h.catalog.map(m=>({...m,staged:true}));
 h.data.notes=[{id:1,title:"Alder",body:"Alder is lit."}];h.pinned=[1];h.reviewed=[];
 h.archive=[{mode:"chat",phase:"complete",agent:"maple",id:"original",task:"Check sea",output:"Larch Harbor",effects:[],children:[],turns:[],ended:1}];
 t.after(async()=>{await h.shutdown();a(!h.backend);fs.rmSync(profile,{recursive:true,maxRetries:5})});
 const jobs=()=>[...h.pool.jobs.values()].filter(x=>x.lookupProof?.set);
 const results=async()=>{await h.pool.wait();h.captureResults();return h.archive.filter(x=>x.lookupProof?.set).sort((x,y)=>x.lookupProof.set.index-y.lookupProof.set.index)};
 return {h,scripts,approvals,calls,peak:()=>peak,jobs,results};
}
test("a single review reserves all roots, separate conversations and one serial queue",async t=>{
 const {h,calls,approvals,peak,scripts,results}=setup(t);
 scripts[1]=[find,act("notebook.read",{id:1}),done("lit")];
 scripts[2]=[act("notebook.search",{query:"Lantern"}),done("Nothing")];
 const id=await h.command("lookup-set",group);
 const [x,y]=await results();
 a.equal(x.id,id);a.equal(x.output,"lit");a.equal(y.output,"Nothing");a.equal(peak(),1);
 a.equal(approvals.length,1);a.match(approvals[0].text,/Check Alder\./);a.match(approvals[0].text,/Check Lantern\./);
 a.equal(calls.length,5);a.equal(calls[0].msg.length,2);a.equal(calls[1].msg.length,2);
 a.deepEqual(calls.slice(0,2).map(v=>v.index),[1,2]);
 a.equal(x.lookupProof.set.id,y.lookupProof.set.id);
 for(const [i,row] of [x,y].entries()){
   a.equal(row.phase,"complete");a.deepEqual(row.effects,[]);a.deepEqual(row.children,[]);
   const result=taskOutcome(row);
   a.deepEqual(result.lookup.set,{index:i+1,total:2,items:1});
   a(!JSON.stringify(result).includes(row.lookupProof.set.id));
   a(!JSON.stringify(calls.filter(c=>c.id===row.id)).includes(group.questions[1-i]));
 }
 a.equal(taskOutcome(x).lookup.delivered,1);
 a.throws(()=>view(h,h.pool.jobs.get(x.id)),/unavailable/);
 a(!JSON.stringify(h.snapshot()).includes('"saved":{"notes"'));
});
test("freeze approved notes, pins and review queue while other writes continue outside the set",async t=>{
 const {h,calls,scripts,results}=setup(t);
 scripts[1]=[()=>{
   h.pinned=[];h.reviewed=[1];h.data.notes[0].body="Updated.";h.data.notes.push({id:2,title:"More",body:"Fresh fact"});
   return act("memory.list");
 },act("notebook.read",{id:1}),done("first")];
 scripts[2]=[act("review.list"),act("notebook.list"),done("second")];
 await h.command("lookup-set",group);
 const [x,y]=await results();a.equal(x.output,"first");a.equal(y.output,"second");
 const wire=i=>calls.filter(c=>c.index===i).at(-1).msg.filter(v=>v.content.startsWith("Hemlock tool result")).map(v=>JSON.parse(v.content.split("\n")[1]).value);
 a.deepEqual(wire(1)[0],[1]);a.deepEqual(wire(2)[0],[]);
 a.equal(wire(1)[1].body,"Alder is lit.");a(!JSON.stringify(wire(2)).includes("More"));
 a.equal(h.data.notes[0].body,"Updated.");
 await a.rejects(h.command("lookup-source",{id:x.id,call:2}));
});
test("a completed sibling or new task cannot be searched, listed or fetched by its ID",async t=>{
 const {h,scripts,results,calls}=setup(t);
 scripts[1]=[done("NewSiblingValue")];
 scripts[2]=[()=>{
   h.captureResults();const sibling=h.archive.find(r=>r.output==="NewSiblingValue");a(sibling);
   return act("threads.search",{query:"NewSiblingValue"});
 },act("threads.list"),()=>act("threads.read",{id:h.archive.find(r=>r.output==="NewSiblingValue").id}),done("missing")];
 scripts[3]=[act("threads.search",{query:"Harbor"}),act("threads.passage",{id:"original",field:"output",offset:0}),done("Larch")];
 await h.command("lookup-set",threads);
 const [x,y,z]=await results();
 a.equal(x.output,"NewSiblingValue");a.equal(y.output,"missing");a.equal(z.output,"Larch");
 const r=calls.filter(c=>c.index===2).at(-1).msg.filter(m=>m.content.startsWith("Hemlock tool result")).map(m=>JSON.parse(m.content.split("\n")[1]));
 a.deepEqual(r[0].value.results,[]);a.deepEqual(r[1].value.map(t=>t.id),["original"]);a.equal(r[2].code,"THREAD_UNAVAILABLE");
 a.equal(taskOutcome(z).lookup.delivered,1);
 a(!JSON.stringify(calls.filter(v=>v.index===3)).includes("NewSiblingValue"));
});
test("reject an unsafe roster or invalid request before permission, defer all work until explicit approval",async t=>{
 const {h,approvals,calls,jobs}=setup(t);
 for(const v of [{agent:"maple"},{source:"readFiles"},{pauseReads:1},{questions:["only"]},{questions:["1","2","3","4"]},
    {questions:["A"," A "]},{questions:["ok","  "]},{questions:["ok","x".repeat(1201)]},{questions:["ok","\u202etest"]},
    {questions:["ok","\ud800"]},{questions:["ok",undefined]},{questions:["ok",null]},{permissions:["readNotes"]}]){
   await a.rejects(h.command("lookup-set",{...group,...v}));
 }
 a.equal(approvals.length,0);
 for(const status of [false,null,1,undefined]){
    h.confirm=async()=>status;a.equal(await h.command("lookup-set",group),null);
 }
 a.equal(calls.length,0);a.equal(jobs().length,0);
});
test("changes during review and partial reservation never dispatch work",async t=>{
 const {h,calls,jobs}=setup(t);
 h.confirm=async()=>{h.data.notes[0].body="Changed.";return true};
 await a.rejects(h.command("lookup-set",group),/source changed/);
 h.confirm=async()=>true;
 const real=h.pool.start.bind(h.pool);
 h.pool.start=x=>{if(jobs().length)throw Error("Second slot unavailable");return real(x)};
 await a.rejects(h.command("lookup-set",group),/Second slot/);
 a(!h.approving);a(!h.pool.reserving);a.equal(calls.length,0);a.equal(jobs().length,0);a(!h.pool.busy());
});
test("one pause leaves the rest free to run and cancellation is limited to this set",async t=>{
 const {h,scripts,results,jobs,calls}=setup(t);
 scripts[1]=[find,find,find,done("would continue")];scripts[2]=[done("finished")];
 const id=await h.command("lookup-set",{...group,pauseReads:true});
 await until(()=>jobs()[0].paused&&jobs()[1].phase==="complete"&&!h.pool.needsCompute());
 const set=jobs()[0].lookupProof.set.id;
 await a.rejects(h.command("stop-lookups",{id:"0".repeat(32)}));
 a.equal(h.pool.jobs.get(id).phase,"observed");
 a.equal(await h.command("stop-lookups",{id:set}),1);
 const [x,y]=await results();
 a.equal(x.phase,"cancelled");a.equal(y.output,"finished");a.equal(calls.length,4);
 await a.rejects(h.command("stop-lookups",{id:set}));
});
test("denied mutations do not cancel a legitimate sibling, broken set metadata is unknown",async t=>{
 const {h,scripts,results}=setup(t);
 scripts[1]=[act("notebook.add",{title:"Rewrite",body:"new"})];scripts[2]=[done("All clear")];
 await h.command("lookup-set",group);
 const [x,y]=await results();
 a.equal(x.phase,"failed");a.equal(y.phase,"complete");a.equal(h.data.notes.length,1);
 for(const broken of [{id:"bad"},{total:10},{index:0},{index:3},{items:-1},{items:101}]){
   const bad=structuredClone(y);Object.assign(bad.lookupProof.set,broken);
   a(taskOutcome(bad).flags.includes("lookupUnknown"));
 }
});
const {questionStats,blocks}=require("../src/station/questionSet.js");
test("shared timing needs exact coverage and one common released session",async t=>{
 const {h,scripts,results}=setup(t);
 scripts[1]=[done("first")];scripts[2]=[done("second")];
 await h.command("lookup-set",group);
 const rows=await results();
 a.equal(blocks(rows.slice().reverse())[0].members[0].id,rows[0].id);
 const s=questionStats(rows);a.equal(s.shared,false);a.equal(s.finished,2);a.equal(s.withText,0);
 a.equal(questionStats(rows.slice(1)).complete,false);
 a.equal(questionStats([...rows,rows[0]]),null);
 // Synthetic representation of two rows in one fully released session.
 // This tests the presentation predicates only. No live run is recorded.
 const sample=structuredClone(rows);
 for(const [i,r] of sample.entries()){
    r.fixture=false;
    r.sessions=[{id:"b".repeat(32),hash:"3".repeat(64),calls:2,status:"released"}];
    Object.assign(r.turns[0],{verifyMs:i?0:300,loadMs:i?0:450,elapsedMs:50});
 }
 const v=questionStats(sample);
 a.equal(v.shared,true);a.equal(v.verifyMs,300);a.equal(v.loadMs,450);a.equal(v.elapsedMs,100);
 for(const edit of [v=>v.id="e".repeat(32),v=>v.hash="4".repeat(64),v=>v.calls=3,v=>v.status="pending",v=>v.status="unconfirmed"]){
   const fake=structuredClone(sample);edit(fake[1].sessions[0]);
   a(!questionStats(fake).shared);a.equal(questionStats(fake).loadMs,null);
 }
 delete sample[0].turns[0].loadMs;
 a.equal(questionStats(sample).loadMs,null);
});

test("rechecking both searches uses the exact approved group, even when another note now matches",async t=>{
 const {h,scripts,results}=setup(t);
 scripts[1]=[()=>{
   h.data.notes.push({id:2,title:"New",body:"Alder and Lantern."});
   return find;
 },done("Yes")];
 scripts[2]=[act("notebook.search",{query:"Lantern"}),done("No")];
 await h.command("lookup-set",group);
 const [x,y]=await results();
 const args={kind:"search",call:1};
 for(const [i,row] of [x,y].entries()){
   const proof=taskOutcome(row).lookup;
   a.equal(proof.reads[0].coverage,"all");a.equal(proof.reads[0].matches,1-i);
   a.deepEqual(await h.command("lookup-source",{id:row.id,...args}),
     {field:"search",term:i?"Lantern":"Alder",items:1,from:0,until:1,appended:1});
   a.throws(()=>view(h,h.pool.jobs.get(row.id)),/unavailable/);
 }
 a.equal((await h.command("lookup-source",{id:x.id,...args,match:1})).id,1);
 await a.rejects(h.command("lookup-source",{id:y.id,...args,match:1}));
 x.lookupProof.set.items=2;
 a(!taskOutcome(x).lookup);await a.rejects(h.command("lookup-source",{id:x.id,...args}));
});
