"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {Station}=require("./station_host.cjs");
const {readText,writeText,exchange}=require("./file_exchange.cjs");
const {AgentPool}=require("./agent_pool.cjs");
const {permitted,grants}=require("./workspace_actions.cjs");

function folder(t){
 const p=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-check-"));t.after(()=>fs.rmSync(p,{recursive:true}));return p;
}
const wait=n=>new Promise(r=>setTimeout(r,n));
test("Human picks a local text draft. Paths, ambiguous names, hard links, invalid encodings, replacement and active exports are refused",async t=>{
 const dir=folder(t),file=path.join(dir,"Input.csv");
 fs.writeFileSync(file,"region,units\nnorth,23\nsouth,9");
 const draft=readText(file);
 assert.equal(draft.name,"Input.csv");assert.equal(draft.base,0);assert.ok(draft.dirty);
 assert.ok(!JSON.stringify(draft).includes("Hemlock-check"));
 const dest=path.join(dir,"copy.txt");
 writeText(dest,draft.text);
 assert.throws(()=>writeText(dest,"replaced"));
 assert.equal(fs.readFileSync(dest,"utf8"),draft.text);
 assert.throws(()=>writeText(path.join(dir,"program.cmd"),"example"));
 assert.throws(()=>writeText(path.join(dir,"export.csv"),"=formula"));
 const broken=path.join(dir,"bad.txt");
 fs.writeFileSync(broken,Buffer.from([0xc3,0x28]));assert.throws(()=>readText(broken));
 fs.writeFileSync(broken,"x".repeat(12001));assert.throws(()=>readText(broken));
 fs.linkSync(file,path.join(dir,"link.csv"));assert.throws(()=>readText(file));
 let opened=0;
 const h={enabled:true,provider:null,documents:[{name:"a.txt",versions:[{text:"a"}]}]};
 await assert.rejects(exchange({h,op:"choose-file",x:{path:file},dialog:{showOpenDialog:()=>{opened++;}}}),/host chooses/);
 assert.equal(opened,0);
 const stale=path.join(dir,"stale.txt");
 await assert.rejects(exchange({h,op:"save-copy",x:{name:"a.txt",version:1},dialog:{showSaveDialog:async()=>{
   h.documents[0].versions.push({text:"new"});return {filePath:stale};
 }}}),/changed/);
 assert.equal(fs.existsSync(stale),false);
 assert.ok(!permitted("choose-file",grants)&&!permitted("save-copy",grants));
});
test("Conversation resume is scoped to one model, new chat starts without the prior exchange",async t=>{
 const profile=folder(t),seen=[];
 const h=new Station({profile,confirm:async()=>true,provider:async(agent,msgs)=>{
    seen.push({agent,msgs});
    return {text:"Example "+seen.length,finish:"stop",outputTokens:4,promptTokens:20,elapsedMs:5};
 }});
 h.catalog=h.catalog.map(m=>({...m,staged:true})); // Scripted provider only.
 const start=async(task,continueId)=>{
    const id=await h.command("start",{mode:"chat",agent:"liquid3",permissions:["readNotes"],task,continueId});
    await h.pool.wait();await wait(48);return id;
 };
 const first=await start("a");assert.equal(h.chat.thread,first);
 const second=await start("b",first);
 assert.deepEqual(seen[1].msgs.slice(1).map(x=>x.content),["a","Example 1","b"]);
 assert.deepEqual(h.pool.jobs.get(first).permissions,[]);
 await assert.rejects(h.command("chat",{agent:"maple",thread:first}),/matching/);
 await h.command("chat",{agent:"liquid3"});
 await start("new");
 assert.deepEqual(seen[2].msgs.slice(1).map(x=>x.content),["new"]);
 await h.command("chat",{agent:"liquid3",thread:first});
 await assert.rejects(start("old",first),/changed/);
 await start("c",second);
 assert.deepEqual(seen[3].msgs.slice(1).map(x=>x.content),["b","Example 2","c"]);
 await h.shutdown();
 const restored=new Station({profile,provider:async()=>{throw Error("No model");}});
 assert.equal(restored.archive.length,4);assert.equal(restored.chat.thread,null);
 assert.equal(restored.pool.busy(),false);
 await restored.shutdown();
});
test("Shutdown cancels this host's roots, waits for the instrumented resource release and persists the cancelled result",async t=>{
 const profile=folder(t);
 let resolve;
 const deferred=new Promise(r=>resolve=r);
 const h=new Station({profile,confirm:async()=>true,provider:async()=>deferred});
 h.catalog=h.catalog.map(m=>({...m,staged:true})); // Scripted provider only.
 await h.command("start",{task:"hold",agent:"maple",permissions:["writeNotes"],mode:"agent"});
 await wait(30);
 let released=false;
 h.panelJob=wait(40).then(()=>{released=true;});
 await h.shutdown();assert.equal(released,true);
 resolve({text:'{"command":"notebook.add","input":{"title":"x","body":"y"}}',finish:"stop",outputTokens:7});
 await h.pool.wait();
 const saved=JSON.parse(fs.readFileSync(h.file));assert.equal(saved.archive[0].phase,"cancelled");assert.equal(saved.notes.length,0);
});
test("A role restricted to one child model cannot substitute another",async()=>{
 const pool=new AgentPool({allowedChildren:["maple"],infer:async()=>({text:'{"delegate":[{"agent":"qwen4","task":"x"}]}',outputTokens:1,finish:"stop"})});
 pool.start({agent:"maple",task:"test",permissions:["delegate"]});
 const events=await pool.wait();assert.equal(events.length,1);assert.equal(events[0].phase,"failed");
});
