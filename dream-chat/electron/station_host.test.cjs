"use strict";
const archived = require("../scripts/archive-test.cjs");
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {Station}=require("./station_host.cjs");
const {stats,ACTIONS,APPS,PLUGINS,permitted,grants}=require("./lab_workspace.cjs");
const {OUT}=require("./lab_client.cjs");
const {observed,loadReport,check,readBundle}=require("../study/review.cjs");
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const provider=async()=>{throw Error("Fixture cannot use a model");};
async function isolated(t,options={}){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-host-"));
 const h=new Station({profile,provider,training:async()=>({runs:[]}),...options});
 t.after(async()=>{await h.shutdown();await sleep(52);fs.rmSync(profile,{recursive:true});});
 return h;
}
const call=(h,command,input={},permissions=grants,agent="maple")=>h.action({command,input},{agent,permissions});
const write=(h,base,text="plot,count\nNorth,23\nSouth,17",name="Daily.csv")=>call(h,"files.write",{base,text,name},["writeFiles"]);
archived("Pinned receipts replay 26 + 224 calls with 144 separately reconstructed episode states",()=>{
 const report=loadReport(observed.id);
 assert.equal(report.provenance.standardCalls,26);
 assert.equal(report.provenance.supplemental,224);
 assert.equal(report.provenance.files,184);
 assert.deepEqual(report.results.map(r=>r.passed),[1,2,4]);
 assert.deepEqual(Object.values(report.study).map(a=>a.records.length),[48,48,48]);
 assert.equal(report.study.qwen4.metrics.verify.joint,3);
 assert.ok(report.study.qwen4.records.flatMap(x=>x.transcript).some(r=>r.tool?.includes("Hemlock tool result")));
});
archived("Independent rejection of wrong runtime, prompt, emitted text, grade and PID even beyond file pins",()=>{
 const originals=readBundle(path.join(OUT,observed.id));
 for(const corrupt of [
  o=>o["gpu-health"].value.loads[2].modelRoot="substitute",
  o=>o["study-qwen4-0"].value.calls[0].messages[0].content="wrong",
  o=>o["study-qwen4-0"].value.calls[0].text="wrong",
  o=>o["study-qwen4-0"].value.grade.passed=!o["study-qwen4-0"].value.grade.passed,
  o=>o["study-qwen4-0"].value.calls[0].pid=777,
  o=>o["batch-qwen4"].value.kind="synthetic",
  o=>o["study-qwen4-0"].value.calls[0].queued=0,
  o=>o["qwen4-call-1"].value.turn.outputTokens=100
 ]){
   const bundle=structuredClone(originals);corrupt(bundle);assert.throws(()=>check(bundle));
 }
});
archived("Missing/changed supplemental record fails admission with otherwise complete copies",t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-study-"));t.after(()=>fs.rmSync(dir,{recursive:true}));
 assert.throws(()=>readBundle(dir),/roster/);
 fs.cpSync(path.join(OUT,observed.id),dir,{recursive:true});
 fs.appendFileSync(path.join(dir,"study-liquid3-11.json")," ");
 assert.throws(()=>readBundle(dir),/Changed receipt/);
});
test("Every app is discoverable and the real workspace sees model window actions and controls",async t=>{
 const h=await isolated(t);
 const list=call(h,"desktop.list",{},[]).value;
 assert.deepEqual(list.apps.map(a=>a.id),Object.keys(APPS));
 assert.ok(!list.records&&!list.actions.includes("files.write")&&!list.actions.includes("notebook.read"));
 for(const app of Object.keys(APPS)){
   assert.ok(call(h,"desktop.open",{app},["apps"]).ok);
   assert.equal(h.snapshot().focus,app);
   assert.equal(call(h,"desktop.inspect",{app},[]).value.name,APPS[app]);
   assert.ok(call(h,"desktop.tile",{app,side:"left"},["apps"]).ok);
   assert.equal(call(h,"desktop.inspect",{app},[]).value.state,"left");
   assert.ok(call(h,"desktop.minimize",{app},["apps"]).ok);
   assert.equal(h.snapshot().windows[app].state,"minimized");
 }
 const measurement=call(h,"lab.result",{agent:"qwen4",index:1},[]);
 if(h.report)assert.equal(measurement.value.source,"observed-development");
 else assert.equal(measurement.code,"NO_SNAPSHOT");
 assert.equal(call(h,"threads.list",{},[]).code,"PERMISSION_DENIED");
 assert.equal(call(h,"desktop.open",{app:"chat"},[]).code,"PERMISSION_DENIED");
 assert.equal(call(h,"shell.exec",{},grants).code,"NOT_ALLOWED");
 const root={id:"lead",root:"lead"},child={id:"review",root:"lead",parent:"lead"};
 const exclusive=["model.editEffects","model.editText","model.editWindow"];
 assert.deepEqual(Object.keys(ACTIONS).filter(k=>!permitted(k,grants,root)).sort(),exclusive);
 assert.deepEqual(Object.keys(ACTIONS).filter(k=>!permitted(k,grants)).sort(),["experiment.methods","experiment.propose",...exclusive]);
 for(const k of exclusive){
   assert.equal(permitted(k,["readEditStudy"],root),k!=="model.editWindow");
   assert.equal(permitted(k,["readEditForecast"],root),k==="model.editWindow");
   assert.equal(permitted(k,["readEditForecast"],child),false);
   assert.equal(permitted(k,["readEditStudy"],child),false);
   assert.equal(permitted(k,[...grants,"readEditStudy"],root),false);
 }
 for(const k of ["experiment.methods","experiment.propose"])assert.equal(permitted(k,grants,child),false);
 assert.deepEqual(call(h,"plugins.list").value.map(p=>p.id),Object.keys(PLUGINS));
});
test("Competing file versions conflict, failed persistence rolls back and older versions survive reload",async t=>{
 const h=await isolated(t);
 assert.ok(write(h,0).ok);
 assert.equal(write(h,0,"bad","daily.CSV").code,"VERSION_CONFLICT");
 assert.equal(write(h,1,"plot,count\nWest,8").value.version,2);
 assert.equal(write(h,1,"bad").code,"VERSION_CONFLICT");
 assert.equal(write(h,0,"outside","../x.md").code,"INVALID_INPUT");
 assert.equal(call(h,"files.read",{name:"Daily.csv"},["writeFiles"]).code,"PERMISSION_DENIED");
 const save=h.save;h.save=()=>{throw Error("No space");};
 assert.equal(write(h,2,"broken").code,"WORKSPACE_SAVE_FAILED");
 assert.equal(call(h,"notebook.add",{title:"x",body:"draft"}).code,"WORKSPACE_SAVE_FAILED");
 h.save=save;
 assert.equal(h.data.notes.length,0);assert.equal(h.documents[0].versions.length,2);
 assert.equal(JSON.parse(fs.readFileSync(h.file)).documents[0].versions[1].text,"plot,count\nWest,8");
 assert.equal(call(h,"files.read",{name:"Daily.csv"}).value.text,"plot,count\nWest,8");
 assert.equal(call(h,"files.read",{name:"Daily.csv",offset:5}).value.text,"count\nWest,8");
});
test("Tables shares a durable human file, rejects ambiguous CSV and obeys both grants and mid-flight revocation",async t=>{
 const h=await isolated(t);
 await h.command("tool",{command:"files.write",input:{name:"Daily.csv",base:0,text:'plot,count\n"North, east",23\nSouth,17'}});
 const q={name:"Daily.csv",column:"count"};
 assert.equal(call(h,"tables.stats",q,["plugins"]).code,"PERMISSION_DENIED");
 assert.equal(call(h,"tables.stats",q,["readFiles"]).code,"PERMISSION_DENIED");
 const value=call(h,"tables.stats",q,["plugins","readFiles"]).value;
 assert.deepEqual([value.count,value.sum,value.mean,value.version],[2,40,20,1]);
 await h.command("enable",{plugin:"tables",enabled:false});
 assert.equal(call(h,"tables.stats",q).code,"PLUGIN_DISABLED");
 for(const malformed of ['x,x\n1,2','x\nNaN','x\n1\n\n0','x\n1,2','x\n=2','x\n1e321','x\n"1'])assert.equal(stats(malformed,"x").ok,false);
});
test("No backend behind a scripted adapter, user denial leaves jobs untouched, new notes project into Memory and Review",async t=>{
 const h=await isolated(t);
 h.catalog=h.catalog.map(m=>({...m,staged:true})); // Exercise denial independently of file presence.
 await assert.rejects(h.command("panel"),/fixture/);
 assert.equal(await h.command("start",{agent:"qwen4",mode:"agent",task:"decline",permissions:[]}),null);
 assert.equal(h.pool.snapshot().length,0);assert.equal(h.backend,null);
 const note=call(h,"notebook.add",{title:"Run",body:"Local only"},["writeNotes"]).value;
 assert.equal(call(h,"memory.pin",{id:note.id},["writeNotes"]).code,"PERMISSION_DENIED");
 for(const cmd of ["memory.pin","review.submit"]){
   assert.ok(call(h,cmd,{id:note.id}).ok);assert.ok(call(h,cmd,{id:note.id}).ok);
 }
 assert.deepEqual(h.snapshot().pinned,[note.id]);assert.deepEqual(h.snapshot().reviewed,[note.id]);
 assert.equal(call(h,"training.status").code,"NO_SNAPSHOT");
 await h.command("training");
 assert.ok(call(h,"training.status").ok);
});

test("A comparison on the desktop opens a fresh recording-only station task",async t=>{
 const queue=[
   {command:"model.editEffects",input:{left:"base",right:"qwen-half",view:"overview"}},
   {command:"model.editText",input:{arm:"qwen-half",case:"oar",offset:0}},
   {final:"The recording has fourteen words."}
 ];
 const seen=[],confirmations=[];
 const h=await isolated(t,{provider:async(agent,msgs)=>{
   seen.push(structuredClone(msgs));
   return {text:JSON.stringify(queue.shift()),outputTokens:24,promptTokens:108,finish:"stop"};
 },confirm:async(_,detail)=>{confirmations.push(detail);return true}});
 h.catalog=h.catalog.map(m=>({...m,staged:true}));
 assert.ok(write(h,0,"Private canary 8293","private.md").ok);
 await h.command("suggest",{source:"edit-study",left:"base",right:"qwen-half",case:"oar"});
 const {task,permissions}=h.snapshot().suggestion;
 const spec={mode:"agent",agent:"qwen4",task,permissions,studyProfile:false};
 assert.match(task,/qwen-half/);
 assert.deepEqual(permissions,["readEditStudy"]);
 await assert.rejects(h.command("start",{...spec,permissions:[...permissions,"readFiles"]}));
 await assert.rejects(h.command("start",{...spec,continueId:"another"}));
 const id=await h.command("start",spec);
 await h.pool.wait();
 const job=h.pool.jobs.get(id);
 assert.equal(job.phase,"complete");
 assert.equal(job.children.length,0);
 assert.deepEqual(job.sources.map(s=>s.ok),[true,true]);
 assert.equal(job.effects.length,0);
 assert.equal(queue.length,0);
 assert.equal(confirmations.length,1);
 assert.match(confirmations[0],/Recorded Maple studies only/);
 assert.match(JSON.stringify(seen.at(-1)),/She let go/);
 assert.doesNotMatch(JSON.stringify(seen),/Private canary|private\.md|files\.list|files\.read|model\.begin/);
 assert.equal(h.action({command:"files.read",input:{name:"private.md",version:1}},job).code,"PERMISSION_DENIED");
 assert.equal(h.action({command:"model.begin",input:{}},job).code,"PERMISSION_DENIED");
 assert.equal(h.documents.length,1);
 assert.equal(h.pool.jobs.size,1);
 assert.equal(h.backend,null);
});

test("forecast review is isolated from saved writing and replays the exact public query after restart",async t=>{
 const seen=[],confirmations=[],queue=[
   {command:"model.editWindow",input:{trace:"maple",strength:1}},
   {command:"model.editWindow",input:{trace:"sample",strength:0.5}},
   {final:"The Maple trace has an earlier change."}
 ];
 const h=await isolated(t,{provider:async(agent,m)=>{
   seen.push(structuredClone(m));return {text:JSON.stringify(queue.shift()),outputTokens:22,promptTokens:175,finish:"stop"};
 },confirm:async(_,detail)=>{confirmations.push(detail);return true}});
 h.catalog=h.catalog.map(m=>({...m,staged:true}));
 assert.ok(write(h,0,"Local test canary 881","private.md").ok);
 const op={source:"edit-window",trace:"maple",strength:1};
 for(const bad of [{...op,trace:"paste"},{...op,prompt:"not allowed"},{...op,strength:2}])await assert.rejects(h.command("suggest",bad));
 await h.command("suggest",op);
 assert.equal(h.pool.jobs.size,0);
 const {task,permissions}=h.snapshot().suggestion;
 assert.match(task,/model\.editWindow/);assert.deepEqual(permissions,["readEditForecast"]);
 const spec={mode:"agent",agent:"qwen4",task,permissions,studyProfile:false};
 for(const fields of [{mode:"chat"},{continueId:"previous"},{permissions:[...permissions,"readEditStudy"]},
   {permissions:[...permissions,"delegate"]},{permissions:[...permissions,"readFiles"]}]){
    await assert.rejects(h.command("start",{...spec,...fields}));
 }
 const id=await h.command("start",spec);
 await h.pool.wait();
 assert.equal(confirmations.length,1);
 assert.match(confirmations[0],/Built-in forecasts only/);
 assert.equal(seen.length,3);
 assert.match(seen[1].at(-1).content,/"firstCertain":21/);
 assert.doesNotMatch(JSON.stringify(seen),/canary|private\.md|files\.list|model\.begin|model\.editText/);
 const job=h.pool.jobs.get(id);
 assert.equal(job.phase,"complete");assert.equal(job.children.length,0);assert.equal(job.effects.length,0);
 assert.deepEqual(job.forecast.steps.map(q=>q.seen),[true,true]);
 assert.equal(h.documents.length,1);assert.equal(h.backend,null);
 h.captureResults();h.save();
 const profile=fs.mkdtempSync(path.join(path.dirname(h.file),"restored-"));
 fs.copyFileSync(h.file,path.join(profile,"workspace.json"),fs.constants.COPYFILE_EXCL);
 const copy=new Station({profile,provider,training:async()=>({runs:[]})});
 try{
   const saved=copy.snapshot().archive.find(v=>v.id===id);
   assert.deepEqual(saved.forecast,job.forecast);assert.equal(saved.fixture,true);
   assert.equal(copy.pool.jobs.size,0);
 }finally{await copy.shutdown()}
});
