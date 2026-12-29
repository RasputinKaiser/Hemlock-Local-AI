"use strict";
const archived = require("../scripts/archive-test.cjs");
const {test}=require("node:test"),assert=require("node:assert/strict");
const path=require("node:path"),os=require("node:os"),fs=require("node:fs");
const baseline=require("./study.cjs"),team=require("./team.cjs");
const {digest}=require("./host/desktop_actions.cjs");
const exp=require("./v2_experiment.cjs"),ev=require("./v2_evidence.cjs"),pins=require("./observed_v2.json");
const {OUT}=require("../electron/lab_client.cjs");
async function simulation(kind,mode="scripted",engine="qwen4",wire="object"){
 const p=exp.protocol(kind,engine,wire),result={};
 const mock={remaining:()=>80000,async ask(arm,messages,t,prepare){
  const r={agent:p.runtime.agent,pid:173,loadMs:prepare?100:0,verifyMs:prepare?100:0,arm};
  if(prepare)return r;
  const a=kind==="team"?await team.fixture(mode)(r.agent,messages):
    {text:'{"final":"DONE"}',outputTokens:10,promptTokens:250,finish:"stop"};
  return {...r,...a,elapsedMs:0};
 }};
 await exp.collect(p,mock,(k,v)=>{result[k]=JSON.parse(JSON.stringify(v));});
 const episodes=p.order.map((_,i)=>result["episode-"+i+".json"]);
 return {p,episodes};
}
test("Controller transport is byte-equivalent to the separately pinned bounded format channel",()=>{
 const original=fs.readFileSync(path.join(__dirname,"format.cjs"),"utf8").replaceAll("\r\n","\n");
 assert.equal(original.slice(original.indexOf("function start("),original.indexOf("async function collect(")).trim(),require("./live_channel.cjs").start.toString().replaceAll("\r\n","\n"));
});
test("Strict objects are a separate diagnostic from valid commands, stop and end state",()=>{
 assert.equal(ev.strictObject(""),false);assert.equal(ev.strictObject("{}"),true);
 for(const x of ["false","[]","bad",'{ "a": 1, "a": 2 }','{"a":1} explanation'])assert.equal(ev.strictObject(x),false);
});
archived("The original Liquid 3 receipt has 37 valid stops and no completed episodes",()=>{
 const b=ev.report(ev.bundle(pins.find(p=>p.id.startsWith("0474"))));
 assert.equal(b.scores.object.validStops,37);assert.equal(b.scores.object.episodes,0);
 assert.equal(b.scores.object.unwanted,9);assert.equal(b.scores.object.observedState,1);
 assert.equal(b.scores.object.before,6);assert.equal(b.scores.open.visible,12);
});
archived("Pinned real final-only Maple requests replay unchanged across all 24 episodes",()=>{
 const report=ev.report(ev.bundle(pins.find(p=>p.id.startsWith("bbd4"))));
 assert.equal(report.scores.object.calls,46);assert.equal(report.scores.object.validStops,46);
 assert.equal(report.scores.object.episodes,1);assert.equal(report.scores.object.pairs.length,0);
 assert.equal(report.scores.object.falseDone,3);assert.equal(report.scores.open.unwanted,2);
});
archived("No endorsement if IDs, model, target, operator, order, prompt, grade or health change",()=>{
 const row=pins.find(p=>p.id.startsWith("0474"));
 assert.throws(()=>ev.bundle({...row,pin:"0".repeat(64)}));
 const b=ev.bundle(row);
 for(const fault of [
  x=>x.episodes[0].calls[0].r.pid++,x=>x.health.loads[0].modelRoot="other",
  x=>x.health.formatCalls[0].arm="unknown",x=>x.episodes.reverse(),x=>x.episodes[0].calls[0].messages[0].content="other",
  x=>x.episodes[0].grade.passed=true,x=>x.health.events.push({}),x=>x.health.exitCode=1,x=>x.episodes[1].calls[0].queued=7,
  x=>x.health.initial.pause=true,x=>x.p.runtime.engine="maple"
 ]){const r=structuredClone(b);fault(r);assert.throws(()=>ev.report(r));}
});
archived("Reject additional or missing receipts before attempting to evaluate",t=>{
 const pin=pins[0],d=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-hashes-"));
 t.after(()=>fs.rmSync(d,{recursive:true}));
 const folder=path.join(d,pin.id);fs.cpSync(path.join(OUT,pin.id),folder,{recursive:true});
 assert.ok(ev.bundle(pin,d));const fake=path.join(folder,"fixture.json");fs.writeFileSync(fake,"{}");
 assert.throws(()=>ev.bundle(pin,d),/roster/);fs.unlinkSync(fake);
 fs.unlinkSync(path.join(folder,"episode-1.json"));assert.throws(()=>ev.bundle(pin,d));
});
test("Catalog preserves world opacity, host caps and untouched example text",async()=>{
 for(const e of ["liquid3","maple-final","qwen4"]){
  const {p,episodes}=await simulation("catalog","done",e);
  assert.equal(p.order.length,24);
  for(const row of episodes){
   exp.verifyCatalog(row);assert.equal(row.grade.passed,false);assert.equal(row.grade.falseDone,true);
   const {arm,key}=row.trial;
   const msg=row.calls[0].messages;const paired=episodes.find(r=>r.trial.arm===arm&&r.trial.key.side!==key.side&&r.trial.key.family===key.family);
   assert.deepEqual(paired.calls[0].messages,msg);
   if(arm==="examples")assert.deepEqual(msg,baseline.session(key).messages);
   else assert.doesNotMatch(msg[0].content,/Plain text|A1|"a":3|Bay|crates/);
  }
  episodes[0].calls[0].messages[0].content="other";assert.throws(()=>exp.verifyCatalog(episodes[0]));
 }
});
test("Scripted controls separate feedback, blind tape, empty DONE and genuine joined evidence",async()=>{
 for(const mode of ["scripted","blind","done"]){
   const {episodes}=await simulation("team",mode);
   for(const r of episodes)await exp.verifyTeam(r);
   for(const arm of ["solo","review","same","recommend"]){
     const score=exp.teamSummary(episodes,arm);
     assert.equal(score.episodes,{scripted:4,blind:1,done:0}[mode]);
     assert.equal(score.strictJoint,["recommend","same"].includes(arm)&&mode==="scripted");
     assert.equal(new Set(episodes.filter(e=>e.trial.arm===arm).map(e=>digest(e.calls[0].messages))).size,1);
     if(mode==="scripted"&&arm==="review")assert.equal(score.userReadbackPass,4);
   }
 }
});
test("A precise joined result cannot be awarded for imprecise, fabricated or parent-fetched evidence",async()=>{
 const {episodes}=await simulation("team");
 const r=episodes.find(e=>e.trial.arm==="same");
 assert.equal(r.grade.strictJoin,true);
 const noisy=structuredClone(r.row);noisy.jobs[1].output+=" 0";
 assert.equal(exp.teamScore(r.trial,noisy).strictJoin,false);
 const side=structuredClone(r.row);
 side.events.unshift({task:side.jobs[0].id,agent:r.trial.key.agent,action:{command:"files.read",input:{name:"arrivals.csv"}},result:{ok:true}});
 assert.equal(exp.teamScore(r.trial,side).strictJoin,false);
 for(const fault of [
  x=>x.row.jobs[1].output="G5",x=>x.calls[0].messages[0].content="spoof",x=>x.grade.generated++,
  x=>x.row.jobs[0].budget.tokens=0,x=>x.row.events[0].task="job-1",x=>x.calls[1].r.text='{"final":"31"}',
  x=>x.row.jobs[1].turns[0].queueMs=-5,x=>x.row.calls[0].reply.text="spoof"
 ]){const v=structuredClone(r);fault(v);await assert.rejects(exp.verifyTeam(v));}
});
test("Plan identifies every condition and rejects unknown wrappers",()=>{
 const ids=new Set();
 for(const kind of ["catalog","team"])for(const engine of ["liquid3","maple","maple-final","qwen4"])for(const wire of ["open","object"]){
   const p=exp.protocol(kind,engine,wire);ids.add(digest(p));assert.equal(new Set(p.order.map(a=>a.id)).size,p.order.length);
 }
 assert.equal(ids.size,16);
 for(const bad of [["full","maple","object"],["team","other","object"],["catalog","qwen4","repair"]])
   assert.throws(()=>exp.protocol(...bad));
});
