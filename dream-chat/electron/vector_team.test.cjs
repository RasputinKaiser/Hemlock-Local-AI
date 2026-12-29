"use strict";
// Three scripted adapters exercise the actual permission gate, jobs, messages,
// serialized writes, failure handling and evidence. No models run here.
const {test}=require("node:test"),a=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {Station}=require("./station_host.cjs"),api=require("./lab_workspace.cjs");
const permissions=["readVectors","proposeVectors"];
const q=(key,input)=>({command:"model."+key,input});
const ask=(key,input)=>{const r=api.invoke(q(key,input));a.ok(r.ok,r.code);return r.value;};
const reply=value=>({text:JSON.stringify(value),finish:"stop",outputTokens:20,promptTokens:320,elapsedMs:1});
function read(messages,i){
 const wire=messages[i].content.split("Hemlock tool result\n")[1];
 const result=JSON.parse(wire);a.ok(wire.length<2600);a.ok(result.children||result.ok,result.code);
 return result.children||result.value;
}
async function host(t,provider,confirm=async()=>true){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-vector-tests-"));
 const h=new Station({profile,provider,confirm,training:async()=>({runs:[]})});
 h.catalog=h.catalog.map(m=>({...m,staged:true})); // Scripted provider only.
 t.after(async()=>{await h.shutdown();await new Promise(r=>setTimeout(r,50));fs.rmSync(profile,{recursive:true});});
 return h;
}
const run={agent:"qwen4",mode:"agent",task:"Synthetic practice",permissions:[...permissions,"delegate"]};
const auth=m=>m[0].content.match(/Authorized synthetic exercise ([0-9a-f]{24})\./)?.[1];
test("Scripted mixed tree compares child proposals, repairs an observed regression and seals only the selected vector",async t=>{
 const seen=[],records=[];let shared;
 const h=await host(t,async(agent,m)=>{
   const prompt=m[0].content;
   a.ok(!prompt.includes("model.begin")&&!prompt.includes("model.propose")&&!prompt.includes("model.read "));
   const n=m.length;
   if(agent!=="qwen4"){
     a.equal(auth(m),shared);a.ok(!prompt.includes("model.challenge")&&!prompt.includes("model.submitVector"));
     if(n===2)return reply(q("inspectVector",{episode:shared}));
     if(n===4){
        const inspect=read(m,3),onset=inspect.checks.find(x=>x.role==="onset");
        // The two proposals are computed independently from the visible input.
        const direction=agent==="maple"?1:-1;
        const vector=onset.activation.map(a=>a*direction);
        return reply(q("vector",{episode:inspect.episode,parent:"base",vector}));
     }
     const got=read(m,5);records.push(got);
     return reply({final:got.id});
   }
   if(n===2){a.equal(auth(m),undefined);return reply(q("challenge",{case:"x02"}));}
   const start=read(m,3);shared=start.episode;a.equal(auth(m),shared);
   if(n===4)return reply({delegate:[{agent:"maple",task:"Try the onset direction"},{agent:"liquid3",task:"Try the reversed direction"}]});
   const kids=read(m,5);a.ok(kids.every(c=>c.phase==="complete"),JSON.stringify(kids));
   if(n===6)return reply(q("compareVectors",{episode:shared,left:kids[1].output,right:kids[0].output}));
   const diff=read(m,7);
   if(n===8){
      const failure=diff.rows.find(r=>r.role==="after"&&r.shortBy>0);
      const after=start.checks.find(r=>r.check===failure.check);
      const onset=start.checks.find(r=>r.role==="onset");
      const vector=diff.right.vector.map((x,i)=>onset.activation[i]?x:x+after.requiredSign*after.activation[i]*failure.shortBy);
      seen.push(diff);
      return reply(q("vector",{episode:shared,parent:diff.right.id,vector}));
   }
   const revision=read(m,9);
   if(n===10){
      a.equal(revision.passed,5);a.equal(revision.regressed.length,0);seen.push(revision);
      return reply(q("submitVector",{episode:shared,id:revision.id}));
   }
   const final=read(m,11);
   a.equal(final.submission.id,revision.id);a.equal(final.submission.graded,false);
   return reply({final:"Five constraints satisfied. Submitted one synthetic update. Optimality ungraded."});
 });
 const id=await h.command("start",run);
 await h.pool.wait(16000);
 const top=h.pool.jobs.get(id);a.equal(top.phase,"complete",top.error);
 a.equal(top.children.length,2);a.equal(top.budget.calls,12);a.equal(records.length,2);
 a.deepEqual(records.map(r=>r.remaining).sort(),[2,3]);
 const final=ask("inspectVector",{episode:shared});
 a.equal(final.proposals.length,4);a.equal(final.remaining,1);a.ok(final.sealed);
 a.equal(final.submission.id,seen[1].id);a.equal(final.proposals.at(-1).parent,seen[0].right.id);
 a.deepEqual(final.proposals.at(-1).failures,[]);a.equal(h.labStatus,undefined);
 h.captureResults();a.equal(h.vectorScopes.has(id),false);
});
test("A read-only child cannot write, a sibling may still check, and a separate root keeps an isolated budget",async t=>{
 let assigned,other;
 const h=await host(t,async(agent,m)=>{
  const n=m.length;
  if(m[1].content==="Separate task"){
    if(n===2)return reply(q("challenge",{case:"x03"}));
    other=read(m,3).episode;a.notEqual(assigned,other);
    if(n===4)return reply(q("vector",{episode:other,parent:"base",vector:[0,0,0]}));
    return reply({final:"Independent root completed"});
  }
  if(agent!=="qwen4"){
   a.equal(auth(m),assigned);a.ok(!m[0].content.includes("model.vector "));
   if(agent==="liquid3")return reply(q("vector",{episode:assigned,parent:"base",vector:[1,0,1]}));
   if(n===2)return reply(q("inspectVector",{episode:assigned}));
   return reply({final:"Checks "+read(m,3).checks.length});
  }
  if(n===2)return reply(q("challenge",{case:"x01"}));
  assigned=read(m,3).episode;
  if(n===4)return reply({delegate:[{agent:"maple",task:"Only inspect"},{agent:"liquid3",task:"Test denial"}]});
  const children=read(m,5);
  a.deepEqual(children.map(x=>x.phase),["complete","failed"]);a.equal(children[0].output,"Checks 5");
  return reply({final:"The unauthorized write was blocked."});
 });
 const root=await h.command("start",{...run,cooperation:{readOnly:true,sameModel:false,quoted:false,shareRequest:false}});
 const peer=await h.command("start",{...run,agent:"maple",task:"Separate task",permissions});
 await h.pool.wait(15000);
 for(const id of [root,peer]){const job=h.pool.jobs.get(id);a.equal(job.phase,"complete",job.error);}
 a.equal(ask("inspectVector",{episode:assigned}).remaining,4);
 a.equal(ask("inspectVector",{episode:other}).remaining,3);
});
test("A non-integer number cannot be rounded silently into an admissible proposal by JSON.parse",async t=>{
 const h=await host(t,async(_,m)=>{
    if(m.length===2)return reply(q("challenge",{case:"x04"}));
    const episode=read(m,3).episode;
    return {...reply({}),text:'{"command":"model.vector","input":{"episode":"'+episode+'","parent":"base","vector":[1.0000000000000001,1e-500,0]}}'};
 });
 const id=await h.command("start",run);await h.pool.wait(9000);
 const job=h.pool.jobs.get(id);
 a.equal(job.phase,"failed");a.match(job.error,/integer literals/);
 a.equal(ask("inspectVector",{episode:h.vectorStatus.episode}).remaining,4);
});
test("Inspecting a shared synthetic exercise is explicit, revision-bound, temporary and independent of weight permissions",async t=>{
 let episode,called=0,approve="deny";
 const h=await host(t,async(_,m)=>{
   called++;a.equal(auth(m),episode);a.ok(!m[0].content.includes("model.challenge"));a.ok(!m[0].content.includes("model.vector "));
   if(m.length===2)return reply(q("inspectVector",{episode}));
   return reply({final:"Remaining "+read(m,3).remaining});
 },async(_,message)=>{
   a.ok(message.includes("Share synthetic exercise "+episode));
   if(approve==="alter")await h.command("tool",q("vector",{episode,parent:"base",vector:[0,0,0]}));
   return approve!=="deny";
 });
 episode=(await h.command("tool",q("challenge",{case:"x03"}))).episode;
 const request={...run,permissions:["readVectors"],reviewExercise:episode};
 a.equal(await h.command("start",request),null);
 for(const wrong of [{reviewExercise:"0".repeat(24)},{permissions:["readWeights"]},{permissions},{mode:"chat"}])
   await a.rejects(()=>h.command("start",{...request,...wrong}),/read-only vector/);
 approve="alter";
 await a.rejects(()=>h.command("start",request),/changed during approval/);
 a.equal(called,0);
 approve="allow";
 const id=await h.command("start",request);
 await h.pool.wait(12000);a.equal(h.pool.jobs.get(id).output,"Remaining 3");
 h.captureResults();a.equal(h.vectorScopes.has(id),false);
 a.equal(called,2);
});
