"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const os=require("node:os");
const path=require("node:path");
const {trainingSnapshot,checkedTail,parseRows}=require("./cedar_training_monitor.cjs");
const start={event:"start",parameters:251781120,budget_steps:8192,budget_positions:33554432,context:512};
const row={event:"train",step:1024,positions:4194304,train_seconds:201.4,loss:3.71,peak_allocated_gib:5.092};
const metric={event:"validation",step:1024,results:{python:{bpt:5.24,top1:.33,n:528}}};
async function sample(t, items=[], flags={}, dir=["cedar-250m-dec17","run"]) {
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"hemlock-training-monitor-"));
 t.after(async()=>{await fs.rm(root,{recursive:true,force:true});});
 const where=path.join(root,...dir);await fs.mkdir(where,{recursive:true});
 const log=path.join(where,"events.jsonl");
 const text=items.map(x=>typeof x==="string"?x:JSON.stringify(x)).join("\n")+"\n"+(flags.partial||"");
 await fs.writeFile(log,text);
 if(flags.done)await fs.writeFile(path.join(where,"done.json"),JSON.stringify(flags.done));
 if(flags.failure)await fs.writeFile(path.join(root,dir[0],"train.failed"),"Private diagnostic should not be returned");
 if(flags.stale){const old=new Date(Date.now()-120_000);await fs.utimes(log,old,old);}
 return root;
}
test("separates current training, checkpoint, and held-out metrics",async t=>{
 const root=await sample(t,[start,row,metric,{event:"saved",step:960,positions:3932160,path:"not-returned"}, {...row,step:900,positions:2000}, {event:"out_of_schema", secret:"no"}],{partial:'{"event":'});
 const x=(await trainingSnapshot(root)).runs[0];
 assert.equal(x.observed,"recent");assert.equal(x.current.step,1024);assert.equal(x.saved.step,960);
 assert.equal(x.latest.metrics[0].bits,5.24);assert.equal(x.partial,true);
 assert.equal(x.targetPositions,33554432);assert.equal(JSON.stringify(x).includes("not-returned"),false);
 assert.equal(JSON.stringify(x).includes("secret"),false);
});
test("checks completion against both final progress and saved checkpoint",async t=>{
 const d=await sample(t,[start,{...row,step:8192,positions:33554432},{event:"saved",step:8192,positions:33554432}],{done:{status:"completed",steps:8192},stale:true});
 assert.equal((await trainingSnapshot(d)).runs[0].observed,"complete");
 const e=await sample(t,[start,row],{done:{status:"completed",steps:8192},stale:true});
 assert.equal((await trainingSnapshot(e)).runs[0].observed,"stale");
});
test("accepts both trainer marker formats",async t=>{
 const r=await sample(t,[{event:"start",steps:16,batch:8,context:192,params:7191552},{event:"train",step:16,token_positions:24576,training_seconds:4,loss:2},{event:"checkpoint",step:16,token_positions:24576}],{done:{status:"completed",step:16}},["native-width-dec17","long-run"]);
 const x=(await trainingSnapshot(r)).runs[0];assert.equal(x.observed,"complete");assert.equal(x.targetPositions,24576);
});
test("does not present error text, respects older failure and a later stop",async t=>{
 const r=await sample(t,[start,row,{event:"stopped",step:1024}]);
 assert.equal((await trainingSnapshot(r)).runs[0].observed,"stopped");
 const f=await sample(t,[start,row],{failure:true});const x=(await trainingSnapshot(f)).runs[0];
 assert.equal(x.observed,"failed");assert.equal(JSON.stringify(x).includes("Private diagnostic"),false);
 const g=await sample(t,[start,row],{failure:true});
 await fs.utimes(path.join(g,"cedar-250m-dec17","train.failed"),1,1);
 assert.notEqual((await trainingSnapshot(g)).runs[0].observed,"failed");
});
test("bounds large logs, rejects unsafe paths, ignores oversize and malformed rows",async t=>{
 const r=await sample(t,[start,"invalid",row],{partial:"trailing"});
 assert.equal((await trainingSnapshot(r)).runs[0].current.step,1024);
 assert.equal(parseRows({raw:"{}\n{"}).rows.length,1);
 assert.equal(await checkedTail(r,["..","private.txt"],16),null);
 const fixed=path.join(r,"cedar-250m-dec17","run","events.jsonl");
 await fs.writeFile(fixed,"x".repeat(300000)+"\n"+JSON.stringify(row)+"\n");
 assert.equal((await checkedTail(r,["cedar-250m-dec17","run","events.jsonl"],256,{tail:true})).trimmed,true);
});
test("does not follow a junction outside the fixed run root",async t=>{
 const r=await sample(t,[]);
 const outer=await fs.mkdtemp(path.join(os.tmpdir(),"not-cedar-training-"));
 t.after(async()=>{await fs.rm(outer,{recursive:true,force:true});});
 await fs.writeFile(path.join(outer,"events.jsonl"),JSON.stringify(row)+"\n");
 const junction=path.join(r,"untrusted-junction");
 await fs.symlink(outer,junction,process.platform==="win32"?"junction":"dir");
 assert.equal(await checkedTail(r,["untrusted-junction","events.jsonl"],256),null);
});
