"use strict";
// The only controller in this file is an isolated in-memory pipe fixture.
const {test}=require("node:test"),assert=require("node:assert/strict");
const {EventEmitter}=require("node:events");
const {PassThrough}=require("node:stream");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {createHash}=require("node:crypto"),cp=require("node:child_process");
const fake=(run={})=>{
 const x=new EventEmitter();x.stdin=new PassThrough();x.stdout=new PassThrough();
 const send=o=>x.stdout.write(JSON.stringify(o)+"\n");
 x.stdin.on("data",b=>queueMicrotask(()=>{
   const msg=JSON.parse(b.toString("utf8"));
   if(msg.stop){
     send({stage:"released"});x.stdout.end();x.emit("close",0);return;
   }
   run.packet=msg;
   send({stage:"answer",answer:{agent:run.reply||msg.agent,arm:msg.arm,pid:123,outputTokens:8,
      finish:"stop",text:'{"final":"OK"}'}});
 }));
 return x;
};
const hook={};const saved=cp.spawn;
// No real interpreter can be started by this in-memory transport test.
const guard=require.resolve("./runtime47.cjs");
const previous=require.cache[guard];
require.cache[guard]={id:guard,filename:guard,loaded:true,exports:{
 python(scope){assert.equal(scope,"guarded");return "fixture-python";}
}};
test.after(()=>{if(previous)require.cache[guard]=previous;else delete require.cache[guard];});
cp.spawn=(exe,args,options)=>{
 assert.equal(exe,"fixture-python");assert.equal(options.windowsHide,true);
 assert.deepEqual(args.slice(0,3),["-I","-B","-S"]);assert.equal(path.basename(args[3]),"typed_runtime.py");
 assert.equal(args[4],"--format-session");hook.args=args;
 return fake(hook);
};
const mode=require("./response_profile.cjs"),{DeskPool}=require("./desk_pool.cjs"),{Station}=require("./station_host.cjs");
cp.spawn=saved;
const controller="4d12facf8398f254e9acf42dfd94894229ea2f81459d3211049a5e59b890a66c";
const temp=t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-mode-"));
 t.after(()=>fs.rmSync(dir,{recursive:true}));
 const id="e".repeat(32);
 return {dir,id,header:{id,host:controller,kind:"workspace"}};
};
const m=[{role:"user",content:"test fixture"}];
test("Only explicit agent opt-in can request a measured response format",t=>{
 const run=temp(t);
 assert.equal(mode.config("agent",undefined),false);
 assert.equal(mode.target("qwen4",false),"standard");
 assert.equal(mode.target("maple",true),"maple-final");
 assert.throws(()=>mode.config("chat",true));assert.throws(()=>mode.config("agent","yes"));
 assert.throws(()=>mode.target("alien",true));assert.throws(()=>mode.launchPlan(run,"maple"));
 assert.throws(()=>mode.launchPlan({...run,header:{...run.header,host:"other"}},"qwen4"));
 assert.throws(()=>mode.launchPlan({...run,header:{...run.header,kind:"team"}},"liquid3"));
 assert.throws(()=>mode.packet(mode.launchPlan(run,"maple-final"),"maple",m,96));
});
test("Fake service consumes a fresh pin per engine, refuses mixed identity and writes no prompt to the plan",async t=>{
 for(const a of ["qwen4","liquid3","maple"]){
   const run=temp(t),engine=mode.target(a,true),svc=mode.openProfile(run,engine,()=>{});
   assert.equal(hook.args[5],run.id);assert.equal(hook.args[6],engine);
   const bytes=fs.readFileSync(path.join(run.dir,"format-plan.json"));
   assert.equal(createHash("sha256").update(bytes).digest("hex"),hook.args[7]);
   const p=JSON.parse(bytes);assert.equal(p.runtime.agent,a);assert.equal(p.runtime.engine,engine);
   assert.equal(p.runtime.template!==null,a==="maple");assert.doesNotMatch(bytes.toString(),/test fixture|messages/);
   assert.throws(()=>svc.ask("alien",m,128));
   const reply=await svc.ask(a,m,128);
   assert.deepEqual(hook.packet,{agent:a,arm:"object",messages:m,maxTokens:128,remainingMs:90000,prepare:false});
   assert.equal(reply.text,'{"final":"OK"}');
   assert.equal((await svc.stop()).ok,true);
   assert.throws(()=>mode.openProfile(run,engine,()=>{}),/EEXIST/);
 }
});
test("Wrong model in a simulated child response blocks further use with no substitution",async t=>{
 hook.reply="maple";
 try{
   const svc=mode.openProfile(temp(t),"qwen4",()=>{});
   await assert.rejects(svc.ask("qwen4",m,128),/Unexpected/);
   assert.equal((await svc.done).ok,false);
   assert.throws(()=>svc.ask("qwen4",m,128));
 }finally{delete hook.reply;}
});
test("Response cap stays within the opted-in parent and its children while another root keeps its own cap",async()=>{
 const calls=[];
 const pool=new DeskPool({infer:async(agent,msg,cap,id)=>{
   calls.push({id,agent,cap});
   const action=agent==="qwen4"&&msg.length===2?{delegate:[{agent:"liquid3",task:"Child"}]}:{final:"OK"};
   return {finish:"stop",text:JSON.stringify(action),outputTokens:15,promptTokens:85,elapsedMs:1};
 },execute:()=>assert.fail()});
 const root=pool.start({agent:"qwen4",task:"Parent",permissions:["delegate"],studyProfile:true});
 const other=pool.start({agent:"maple",task:"Unrelated",permissions:[]});
 await pool.wait();
 assert.equal(calls.length,4);
 assert.ok(calls.every(x=>x.cap===(x.id===other?192:128)));
 assert.ok(calls.some(x=>x.agent==="liquid3"&&pool.jobs.get(x.id).root===root));
});
test("The actual desktop host discloses the format change, and declining starts no task",async t=>{
 const {dir}=temp(t),prompts=[];
 const h=new Station({profile:dir,provider:()=>assert.fail(),confirm:async(a,b)=>{prompts.push(b);return false;}});
 h.catalog=h.catalog.map(m=>({...m,staged:true}));
 const request={mode:"agent",task:"Test prompt",agent:"maple",permissions:[],studyProfile:true};
 try{
   assert.equal(await h.command("start",request),null);
   assert.match(prompts[0],/JSON study settings.*128.*reasoning off/);
   await assert.rejects(h.command("start",{...request,mode:"chat"}),/agent tasks/);
   assert.equal(await h.command("start",{...request,studyProfile:false}),null);
   assert.doesNotMatch(prompts[1],/JSON study/);
   assert.equal(h.pool.jobs.size,0);
 }finally{await h.shutdown();}
});
