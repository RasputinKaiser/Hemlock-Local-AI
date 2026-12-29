"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {monitor,verify,settle,restore}=require("./session_receipt.cjs");
const {launchPlan}=require("./response_profile.cjs");
const {append}=require("./lab_client.cjs");
const {MODELS}=require("./lab_client.cjs");
const {digest}=require("./desktop_actions.cjs");
function syntheticSession(){
 const agent="liquid3",pid=37,model=MODELS[agent];
 const controller="4d12facf8398f254e9acf42dfd94894229ea2f81459d3211049a5e59b890a66c";
 const head={host:controller,models:digest(MODELS),started:"2026-01-01T00:00:00Z"};
 const health={controller,exitCode:0,events:[],calls:1,diskFreeGiB:34,deadlineUnix:Date.parse(head.started)/1000+60,
   startedAt:head.started,finishedAt:"2026-01-01T00:00:04Z",initial:{gpuWindow:{status:"clear at check"},
   gpuHealthHold:false,pause:false,godotRunning:false},admission:[{disk:35,runway:600},{disk:34,runway:596}],
   loads:[{pid,agent,modelRoot:model.folder,args:["--alias",model.alias],before:{utilizationPct:0,totalMiB:24576,usedMiB:900}}],
   formatCalls:[{agent,pid,arm:"object",format:{type:"json_object"}}]};
 return {head,health};
}
// A synthetic workspace wrapping a fictional Liquid 3
// run. No fixture may be admitted as another benchmark, and none uses OUT.
function fixture(t,edit,stock=false){
 const b=syntheticSession();
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"Session-proof-")),id="5".repeat(32);
 t.after(()=>fs.rmSync(root,{recursive:true}));
 const dir=path.join(root,id);fs.mkdirSync(dir);
 const run={dir,id,header:{...b.head,id,kind:"workspace"}};
 append(dir,"header.json",run.header);
 if(!stock){
   const plan=launchPlan(run,"liquid3");
   append(dir,"format-plan.json",plan);
   b.health.formatTest=plan.runtime;
 }
 const h=structuredClone(b.health);
 const packet=h.formatCalls.find(x=>x.arm==="object");
 h.formatCalls=[packet];h.calls=1;
 if(stock){delete h.formatCalls;delete h.formatTest;}
 edit?.(h);
 append(dir,"gpu-health.json",h);
 const entry={pid:packet.pid,agent:"liquid3"};
 return {run,root,h,entry,profile:stock?"standard":"liquid3"};
}
test("Approved workspace format and standard mode verify independently against a synthetic health layout",t=>{
 for(const stock of [true,false]){
   const {run,entry,profile,root}=fixture(t,null,stock);
   const proof=verify(run,profile,[entry]);
   assert.equal(proof.status,"released");assert.deepEqual(restore([proof],root),[proof]);
   assert.throws(()=>verify(run,profile,[{...entry,pid:0}]));
   assert.throws(()=>verify(run,profile==="standard"?"liquid3":"standard",[entry]));
   fs.appendFileSync(path.join(run.dir,"gpu-health.json"),"\n");
   assert.equal(restore([proof],root)[0].status,"unconfirmed");
   assert.equal(restore([{id:run.id,status:"pending"}],root)[0].status,"unconfirmed");
   assert.equal(restore([{...proof,id:"../other"}],root)[0].id,"unknown");
 }
});
test("Changed guard, wrong alias, errors, lost release and low disk all fail closed",t=>{
 for(const broken of [h=>h.controller="other",h=>h.exitCode=1,h=>h.events.push("device reset"),h=>h.diskFreeGiB=22.9,
    h=>h.calls++,h=>h.loads[0].args[1]="other",h=>h.formatCalls[0].arm="open",h=>h.admission=[]]){
   const {run,entry,profile}=fixture(t,broken);
   assert.throws(()=>verify(run,profile,[entry]));
 }
});
test("Session completion requires a successful controller exit and bound calls, independent of what the model said",async t=>{
 for(const ok of [false,true]){
   const {run,entry,profile}=fixture(t);
   const raw={ask:async()=>({...entry,text:'{"final":"DONE"}'}),stop:()=>{},done:Promise.resolve({ok})};
   let finish;raw.done=new Promise(r=>finish=r);
   const m=monitor(raw,run,profile);
   await m.ask({id:"child",root:"root"},entry.agent,[{role:"user",content:"synthetic private task"}],128);
   finish({ok});const result=await m.stop();
   assert.equal(result.ok,ok);
   const cancelled=[],pool={jobs:new Map([["child",{id:"child",parent:"root",phase:"complete"}],
       ["root",{id:"root",phase:"review"}],["other",{id:"other",phase:"review"}]]),
       control:(id,op)=>cancelled.push({id,op})};
   const station={pool,archive:[{id:"child"}]};
   settle(station,m,result);
   assert.deepEqual(cancelled,ok?[]:[{id:"root",op:"cancel"}]);
   assert.equal(station.archive[0].sessions[0].status,ok?"released":"unconfirmed");
   assert.equal(pool.jobs.get("other").sessions,undefined);
   assert.doesNotMatch(JSON.stringify(station.archive),/synthetic private task/);
 }
});
