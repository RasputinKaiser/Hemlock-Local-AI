"use strict";
const {test}=require("node:test"),a=require("node:assert/strict"),os=require("node:os");
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const api=require("./lab_workspace.cjs"),{Station}=require("./station_host.cjs");
const {newSession,canonical}=require("./desktop_actions.cjs");
const Q=(name,input={})=>({command:"model."+name,input});
const raw=(name,input)=>api.invoke(Q(name,input));
function ask(name,input){const r=raw(name,input);a.ok(r.ok,r.code);return r.value;}
const base=()=>ask("begin").trial;
const propose=(trial,strength=.5,parent="base",mode="target")=>ask("propose",{trial,parent,mode,strength});
const out=trial=>path.resolve(__dirname,"../../local-model-lab/trials",trial);
const stamp=trial=>fs.readdirSync(out(trial)).sort().map(name=>{
 const p=path.join(out(trial),name);return [name,fs.statSync(p).mtimeMs,crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex")];
});
const obs=(s,permissions=["readWeights"])=>({id:"child",root:s,agent:"maple",permissions});
const wire=v=>({text:JSON.stringify(v),outputTokens:18,promptTokens:200,elapsedMs:2,finish:"stop"});
const result=msgs=>JSON.parse(msgs.at(-1).content.split("Hemlock tool result\n")[1]);
async function station(t,provider,confirm){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-Research-QA-"));
 const host=new Station({profile,provider,confirm,training:async()=>({runs:[]})});
 host.catalog=host.catalog.map(m=>({...m,staged:true})); // Scripted provider only.
 t.after(async()=>{await host.shutdown();await new Promise(r=>setTimeout(r,64));fs.rmSync(profile,{recursive:true});});
 return host;
}
test("Original-only development opportunity distinguishes ceilings, actual first-token wins and an unavailable advance",()=>{
 const trial=base(),snap=stamp(trial);
 const p=ask("opportunity",{trial,goal:"all",depth:2}),q=ask("opportunity",{trial,goal:"m5-2-advance",depth:1});
 a.deepEqual([p.id,p.measured,p.pathsChecked,p.correctOriginal,p.bestObservedPreview,p.upperBound],["base",false,3306,2,6,10]);
 a.equal(Object.keys(p.fixed).length,6);a.deepEqual(p.suggested.path,["target@1","target@1"]);
 a.equal(q.upperBound,0);a.equal(q.suggested,null);a.equal(q.fixed["m5-2-advance"].uneditableWinner,151645);
 a.deepEqual(stamp(trial),snap);
 const first=propose(trial,1);ask("test",{trial,id:first.id});
 const second=propose(trial,1,first.id);const preview=ask("test",{trial,id:second.id});
 a.equal(p.suggested.id,second.candidateSha256);a.equal(preview.metrics.fullWins,p.bestObservedPreview);
 a.equal(ask("evidence",{trial,id:second.id}).measured,false);
 a.equal(raw("divergence",{trial,id:second.id,case:"chalk"}).code,"NO_NATIVE_MEASUREMENT");
 ask("branch",{trial,id:first.id});
 const active=stamp(trial);
 a.deepEqual(ask("opportunity",{trial,goal:"all",depth:2}),p);
 a.deepEqual(stamp(trial),active);
});
test("Qwen half uses exact archived token IDs including identical chalk and three changed recordings",()=>{
 const trial=base(),patch=propose(trial),id=patch.id;
 a.equal(raw("divergence",{trial,id,case:"bench"}).code,"TEST_FIRST");
 ask("test",{trial,id});
 const snap=stamp(trial);
 for(const [name,n] of Object.entries({oar:22,bench:91,tins:195,chalk:127})){
  const d=ask("divergence",{trial,id,case:name});
  a.equal(d.measured,true);a.equal(d.measuredArm,"qwen-half");a.equal(d.reference,"base");
  a.equal(d.candidateSha256,patch.candidateSha256);
  a.equal(d.modelSha256,"06720b7778d718623af6726b132a8b89633e382f1baaf06b545ea72be668369c");
  a.equal(d.sharedTokens,n);a.equal(d.kind,name==="chalk"?"same":"token");
  if(d.kind==="same"){a.equal(d.touchesEditedRow,null);a.equal(d.original.firstDifferentId,null);a.equal(d.edited.count,n);}
  else{a.equal(d.touchesEditedRow,true);a.notEqual(d.original.firstDifferentId,d.edited.firstDifferentId);}
  a.notEqual(d.receiptSha256,d.baseReceiptSha256);a.ok(d.limit.includes("No causal attribution"));
 }
 a.deepEqual(stamp(trial),snap);
 const second=propose(trial,.5,id);ask("test",{trial,id:second.id});
 a.equal(raw("divergence",{trial,id:second.id,case:"tins"}).code,"NO_NATIVE_MEASUREMENT");
});
test("Strict fields, original-identity, no caller data, unsupported case and blind-panel boundaries",()=>{
 const trial=base(),p={trial,goal:"all",depth:2};
 for(const extra of [{id:"base"},{path:"file"},{trial:"../"},{depth:0},{depth:true},{depth:"1"},{depth:3},{goal:"silk"},{goal:["all"]}]){
  a.equal(raw("opportunity",{...p,...extra}).ok,false);
 }
 a.equal(raw("divergence",{trial,id:"base",case:"bench"}).code,"EDIT_REQUIRED");
 a.equal(raw("divergence",{trial,id:"base",case:"relay"}).code,"UNKNOWN_PROSE_CASE");
 a.equal(raw("divergence",{trial,id:"base",case:"bench",tokens:[]}).code,"INVALID_FIELDS");
 a.equal(raw("divergence",{trial,id:"0".repeat(24),case:"bench"}).code,"UNKNOWN_CANDIDATE");
});
test("Read tool discovery, no ungranted access and no cross-root trial impersonation",()=>{
 const host={data:newSession()},agent=obs("mine",["readWeights","editWeights"]);
 const trial=api.interact(host,Q("begin"),agent).value.trial;
 const q=Q("opportunity",{trial,goal:"retain",depth:1});
 for(const command of ["model.opportunity","model.divergence"]){
  a.equal(api.writes.has(command),false);
  for(const perms of [[],["editWeights"],["apps"],["selectWeights"],["readWeights"]]){
   const active=obs("mine",perms);
   const v=api.interact(host,{command:"desktop.list",input:{}},active);
   a.equal(v.value.actions.includes(command),perms.includes("readWeights"));
   if(!perms.includes("readWeights"))a.equal(api.interact(host,{command,input:q.input},active).code,"PERMISSION_DENIED");
  }
 }
 a.equal(api.interact(host,q,{id:"mine"}).code,"PERMISSION_DENIED");
 a.equal(api.interact(host,q,obs("other")).code,"TRIAL_NOT_SHARED");
 const opportunity=api.interact(host,q,obs("mine")).value;
 a.deepEqual([opportunity.bestObservedPreview,opportunity.denominator,opportunity.suggested.full],[1,8,3]);
 a.equal(api.interact(host,Q("rollback",{trial}),obs("mine")).code,"PERMISSION_DENIED");
});
test("A busy trial is unavailable and an altered FP16 patch cannot borrow a real measurement",()=>{
 const trial=base(),id=propose(trial).id;ask("test",{trial,id});
 const busy=path.join(out(trial),"busy");fs.writeFileSync(busy,"test lock",{flag:"wx"});
 try{
   a.equal(raw("opportunity",{trial,goal:"all",depth:1}).code,"TRIAL_BUSY");
   a.equal(raw("divergence",{trial,id,case:"chalk"}).code,"TRIAL_BUSY");
   a.equal(fs.readFileSync(busy,"utf8"),"test lock");
 }finally{fs.unlinkSync(busy);}
 // Only the fresh synthetic trial is fault-injected. Restore exactly afterwards.
 const f=path.join(out(trial),id+".f16"),old=fs.readFileSync(f),flipped=Buffer.from(old);flipped[7]^=1;
 try{
   fs.writeFileSync(f,flipped);
   a.equal(raw("divergence",{trial,id,case:"chalk"}).code,"PATCH_DRIFT");
 }finally{fs.writeFileSync(f,old);}
});
test("Scripted Station parent and two read-only children use real queries and rejoin under one explicit review grant",async t=>{
 let trial,id;
 const seen=[],prompts=[];
 const provider=async(agent,messages)=>{
  const prompt=messages[0].content;
  a.ok(prompt.includes("model.opportunity")&&prompt.includes("model.divergence"));
  a.ok(!prompt.includes("model.begin")&&!prompt.includes("model.propose")&&!prompt.includes("model.branch"));
  a.ok(prompt.includes("Authorized Model Lab trial "+trial));
  if(agent==="qwen4"){
   if(messages.length===2)return wire({delegate:[{agent:"maple",task:"Check the ceiling"},{agent:"liquid3",task:"Check divergence"}]});
   const r=result(messages).children;
   a.deepEqual(r.map(c=>c.phase),["complete","complete"]);return wire({final:r.map(c=>c.output).join(" + ")});
  }
  if(messages.length===2)return wire(agent==="maple"?Q("opportunity",{trial,goal:"all",depth:2}):Q("divergence",{trial,id,case:"oar"}));
  const got=result(messages);a.ok(got.ok,got.code);
  a.ok(canonical(got).length<2600);seen.push(got.value);
  return wire({final:agent==="maple"?"Preview "+got.value.bestObservedPreview:"Shared "+got.value.sharedTokens});
 };
 const h=await station(t,provider,async(_,msg)=>{prompts.push(msg);return true;});
 trial=(await h.command("tool",Q("begin"))).trial;
 id=(await h.command("tool",Q("propose",{trial,parent:"base",mode:"target",strength:.5}))).id;
 await h.command("tool",Q("test",{trial,id}));
 const snap=stamp(trial),rev=h.labRevision,shared=h.labStatus;
 const root=await h.command("start",{agent:"qwen4",mode:"agent",task:"Review",permissions:["readWeights","delegate"],reviewTrial:trial,
    cooperation:{readOnly:true,sameModel:false,shareRequest:false,quoted:false}});
 await h.pool.wait(15000);const t0=h.pool.jobs.get(root);
 a.equal(t0.phase,"complete",t0.error);a.equal(t0.output,"Preview 6 + Shared 22");
 a.equal(prompts.length,1);a.ok(prompts[0].includes("Share Model Lab trial "+trial+" read-only"));
 a.equal(seen.length,2);a.deepEqual(stamp(trial),snap);a.equal(rev,h.labRevision);a.deepEqual(h.labStatus,shared);
 a.ok([...h.pool.jobs.values()].every(t=>!t.effects.length));
});
test("Station refuses stale, denied and cross-trial sharing before any inference",async t=>{
 let count=0,consent=false,h;
 h=await station(t,async()=>{count++;throw Error("No invocation allowed")},async()=>{
  if(consent)await h.command("tool",Q("begin"));
  return consent;
 });
 const old=(await h.command("tool",Q("begin"))).trial;
 const trial=(await h.command("tool",Q("begin"))).trial;
 const request={agent:"qwen4",mode:"agent",task:"Review",permissions:["readWeights"],reviewTrial:trial};
 for(const bad of [{reviewTrial:old},{reviewTrial:"../"},{mode:"chat"},{permissions:[]},{permissions:["readWeights","editWeights"]}]){
   await a.rejects(()=>h.command("start",{...request,...bad}),/read-only access/);
 }
 a.equal(await h.command("start",request),null);consent=true;
 await a.rejects(()=>h.command("start",request),/changed during approval/);
 a.equal(count,0);a.equal(h.pool.jobs.size,0);
});
