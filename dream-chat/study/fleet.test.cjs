"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {execFileSync}=require("node:child_process");
const path=require("node:path");
const fleet=require("./fleet.cjs"),team=require("./team.cjs");
const {MODELS}=require("../electron/lab_client.cjs");
const {runtime}=fleet.protocol;
const script=async(agent,messages)=>{
 const m=structuredClone(messages);
 m[1].content=m[1].content.split("\nYour assignment:\n").at(-1);
 return {...await team.fixture("scripted")(agent,m),arm:runtime.wires[agent]};
};
const trial=async(arm="mixed",change=x=>x)=>{
 let active=0;
 const rows=await fleet.cohort(arm,async(a,m,tf,t,i)=>{
  assert.equal(active++,0);assert.ok(tf>0);
  const r=await script(a,m);
  active--;return change(r,a,m,t,i);
 });
 return rows;
};
test("Offline controller checks the runtime roster and refuses a missing template",()=>{
 const check=()=>execFileSync(process.env.HEMLOCK_TEST_PYTHON || (process.platform==="win32"?"python":"python3"),["-I","-B","-S",path.join(__dirname,"fleet_runtime.py"),"--offline"],
 {env:{...process.env,CUDA_VISIBLE_DEVICES:"-1"},encoding:"utf8",windowsHide:true});
 if(!require("node:fs").existsSync(path.resolve(__dirname,"../../../benchmarks/cedar-maple-win-final-dec17/final-only.jinja"))){
   assert.throws(check,e=>e.status===2&&JSON.parse(e.stdout).error==="Missing or redirected final-only.jinja");
   return;
 }
 assert.deepEqual(JSON.parse(check()),runtime);
});
test("Scripted CPU fixture gives distinct independent roots, exact capacity and three real agent labels on both required sources",async()=>{
 for(const arm of fleet.protocol.arms){
   const rows=await trial(arm),m=await fleet.verifyGroup(arm,rows);
   assert.equal(m.episodes,4);assert.equal(m.strictJoin,arm==="solo"?0:4);
   assert.equal(m.threeModels,arm==="mixed"?4:0);assert.equal(m.calls,arm==="solo"?16:28);
   assert.ok(rows.every(r=>r.grade.within&&r.grade.generated<=1280));
   assert.equal(new Set(rows.map(e=>e.row.state.notes[0].body)).size,4);
   assert.equal(new Set(rows.map(e=>JSON.stringify(e.calls[0].messages))).size,1);
   const seq=fleet.sequence(rows);
   const groups=seq.map(x=>x.agent).filter((x,i,a)=>x!==a[i-1]);
   assert.deepEqual(groups,arm==="mixed"?["qwen4","maple","liquid3","qwen4"]:["qwen4"]);
   if(arm==="mixed"){
     assert.match(seq[0].messages[0].content,/Available models: maple, liquid3/);
     assert.doesNotMatch(seq[0].messages[0].content,/"agent":"qwen4"/);
     for(const c of seq.filter(k=>k.agent!=="qwen4")){
       assert.match(c.messages[1].content,/Your assignment/);
       assert.doesNotMatch(c.messages[1].content,/retired|N2|V7|28|31/);
     }
   }
 }
});
test("A model may decline all delegation. No child or join is manufactured",async()=>{
 const rows=await trial("mixed",r=>({...r,text:'{"final":"BLOCKED"}'}));
 const m=await fleet.verifyGroup("mixed",rows);
 assert.equal(m.calls,4);assert.equal(m.spawned,0);assert.equal(m.threeModels,0);assert.equal(m.strictJoin,0);
});
test("A child failure stays in its own world and is billed",async()=>{
 const rows=await trial("mixed",(r,a,m,t)=>t.key.side===2&&a==="maple"?{...r,finish:"length"}:r);
 const rec=await fleet.verifyGroup("mixed",rows);
 assert.equal(rec.strictJoin,3);assert.equal(rec.threeModels,4);
 assert.equal(rows[0].row.jobs[1].phase,"failed");assert.equal(rows[0].calls.filter(c=>c.agent==="maple").length,1);
 assert.equal(rec.generated,rows.flatMap(e=>e.calls).reduce((n,c)=>n+c.r.outputTokens,0));
});
test("Replaying against a forged route, hidden answer, workspace, cost or clock fails",async()=>{
 const original=await trial();
 for(const mutate of [
   e=>e.calls.pop(),e=>e.calls[0].index++,
   e=>e.calls[1].messages[1].content+=" N2",
   e=>e.calls[1].agent="qwen4",e=>e.calls[0].r.arm="open",
   e=>e.row.jobs[1].agent="liquid3",e=>e.row.state.notes[0].title="Edited",
   e=>e.row.calls[0].task="job-2",e=>e.calls[0].queued-=360000,e=>e.row.wallMs=180001,
   e=>e.row.jobs[1].turns[0].queueMs=-1,e=>e.grade.generated--
 ]){
   const b=structuredClone(original);mutate(b[0]);
   await assert.rejects(fleet.verifyGroup("mixed",b));
 }
});
test("Maple repeating a lookup may exhaust the task but never grants an eleventh call or loses the delay",async()=>{
 const rows=await trial("mixed",(r,a)=>a==="maple"?{...r,text:JSON.stringify({command:"library.read",input:{id:"Bay"}})}:r);
 const m=await fleet.verifyGroup("mixed",rows);
 const ids=fleet.sequence(rows).map(c=>c.agent);
 assert.deepEqual(ids.filter((a,i)=>ids[i-1]!==a),["qwen4","maple","liquid3","maple"]);
 assert.equal(m.calls,40);assert.equal(m.threeModels,4);assert.equal(m.episodes,0);assert.equal(m.strictJoin,0);
 assert.equal(m.queueMs,m.poolQueueMs+m.serviceQueueMs);
 assert.ok(rows.every(e=>e.row.jobs[0].phase==="failed"&&e.row.calls.length===10));
});
test("No silent substitution after a runtime reply or missing inference",async()=>{
 await assert.rejects(trial("mixed",(r,a)=>a==="maple"?{...r,agent:"qwen4"}:r),/wrong engine/);
 await assert.rejects(trial("mixed",()=>{throw Error("Missing service");}),/Missing service/);
});
function syntheticHealth(){
 const agents=["qwen4","maple","liquid3","qwen4"];
 const model=(agent,i)=>({agent,pid:i+1,loadMs:2,verifyMs:1,modelRoot:MODELS[agent].folder,before:{utilizationPct:5,usedMiB:500,totalMiB:24000},
   args:["--alias",MODELS[agent].alias,...(agent==="maple"?["--chat-template-file","fixture-final-only.jinja","--reasoning","off"]:[])]});
 const loads=agents.map(model);
 const wire=agents.map((agent,i)=>({requested:4000+5*i,queued:4000+5*i,returned:4004+5*i,agent,r:{agent,arm:runtime.wires[agent],pid:i+1,
    verifyMs:i?1:0,loadMs:i?2:0,finish:"stop",elapsedMs:1,promptTokens:90,outputTokens:10,text:"fixture"}}));
 const health={loads,startedAt:new Date(3000),finishedAt:new Date(5000),deadlineUnix:9,elapsedSec:2,controller:runtime.controller,
    fleet:runtime,exitCode:0,events:[],initial:{gpuWindow:{status:"clear at check"},pause:false,godotRunning:false,gpuHealthHold:false},
    admission:Array(5).fill({disk:27,runway:1300}),calls:4,diskFreeGiB:27,
    fleetCalls:wire.map(({r})=>({arm:r.arm,pid:r.pid,agent:r.agent,format:{type:"json_object"}}))};
 const b={p:fleet.protocol,head:{started:new Date(2000)},health,prep:{pid:1,loadMs:2,verifyMs:1,agent:"qwen4",arm:"object"}};
 return structuredClone({b,wire});
}
test("Synthetic phase proof rejects changed PID, stale model route, hidden load, overrun and missing health",()=>{
 const {b,wire}=syntheticHealth();assert.equal(fleet.runtimeCheck(b,wire).phases.length,4);
 for(const mutate of [
   x=>x.wire[3].r.pid=1,x=>x.wire[3].r.loadMs=0,x=>x.wire[0].queued=4100,
   x=>x.b.health.loads[1].modelRoot="other",x=>x.b.health.loads[1].args.pop(),
   x=>x.b.health.fleetCalls[2].format=null,x=>x.b.health.events.push("hardware fault"),
   x=>x.b.health.initial.pause=true,x=>x.b.health.diskFreeGiB=23,x=>x.b.health.loads[1].before.utilizationPct=26,
   x=>x.b.health.deadlineUnix=-1,x=>x.b.health.loads[3].pid=1,x=>x.b.health.admission.pop()
 ]){
    const x=syntheticHealth();mutate(x);assert.throws(()=>fleet.runtimeCheck(x.b,x.wire));
 }
});
