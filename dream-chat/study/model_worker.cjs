"use strict";
// Single development task in a disposable OS profile. Live transport can start only via --guarded and the frozen plan hash.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),assert=require("node:assert/strict");
const {Station}=require("../electron/station_host.cjs"),{terminal}=require("../electron/lab_agent_pool.cjs");
const {canonical}=require("../electron/desktop_actions.cjs"),{OUT}=require("../electron/lab_client.cjs");
const {invoke}=require("../electron/lab_workspace.cjs");
const root=path.resolve(__dirname,"../../local-model-lab/worker");
const wait=n=>new Promise(r=>setTimeout(r,n)),hex=b=>crypto.createHash("sha256").update(b).digest("hex");
const pin=file=>hex(fs.readFileSync(file));
const shelf=p=>path.resolve(__dirname,"../electron",p);
function plan(){
 const sources=Object.fromEntries(["station_host.cjs","desk_pool.cjs","lab_workspace.cjs","lab_agent_pool.cjs","clinic.cjs","clinic_access.cjs","clinic_review.cjs","clinic_request.cjs","lab_review.cjs","model_lab.py","activation-ledger.json","model_pilot.json","model_later.json","model_vocab.json","research-data.json","research_hooks.py","constraint_cases.json","passage_ledger.json","lab_service.py","response_profile.cjs","lab_models.json","../study/typed_runtime.py","../study/model_worker.cjs"].map(f=>[f,pin(shelf(f))]));
 return {version:1,agent:"qwen4",studyProfile:true,mode:"agent",permissions:["readWeights","editWeights"],sources,
  task:"Investigate whether a small scratch edit to Maple helps it stop repeating a sentence but keeps an intentional refrain. Start model.begin once. Read the trial with model.observe. Choose one model.propose edit from base, record your intent and prediction (advanceWins and retainWins out of 8). Test its id using model.test. Check model.evidence for that id or use model.xray to explain a limitation. Report the unrestricted correct first-token count and the limitation honestly. Leave the branch inactive. Do not open other apps.",
  limits:{turns:8,perCall:128,generated:1024,wallMs:210000},goal:"Model emitted begin, observe, one bounded proposal with forecast, test, evidence or xray, correct report, no activation. Score native and fixed-prefix separately. Record all errors and full cost. No user content or model substitution."};
}
function save(p,v){fs.writeFileSync(p,JSON.stringify(v,null,2)+"\n",{flag:"wx"});}
function freeze(){
 const p=plan(),hash=hex(canonical(p));fs.mkdirSync(root,{recursive:true});
 assert.equal(fs.realpathSync.native(root),root);
 const file=path.join(root,hash+".json");
 if(!fs.existsSync(file))save(file,p);
 assert.deepEqual(JSON.parse(fs.readFileSync(file)),p);return {hash,p};
}
function mask(q){return JSON.parse(JSON.stringify(q));}
async function launch(hash){
 const {hash:ref,p}=freeze();assert.equal(hash,ref);assert.equal(process.platform,"win32");assert.notEqual(process.env.CUDA_VISIBLE_DEVICES,"-1");
 const dir=fs.mkdtempSync(path.join(root,"live-"));const profile=path.join(dir,"profile");fs.mkdirSync(profile);
 const record={plan:hash,at:new Date().toISOString(),profile:"disposable",driver:"real Station + DeskPool + leased typed Qwen",actions:[],consent:[]};
 const h=new Station({profile,training:async()=>({runs:[],degraded:false}),confirm:async(m,d)=>{
    const allow=record.consent.length===0&&m.startsWith("Start Qwen locally?")&&d.includes("editWeights")&&d.includes("readWeights");
    record.consent.push({m,d,allow});return allow;
 }});
 const act=h.action.bind(h);
 h.action=(q,t)=>{const r=act(q,t);record.actions.push({task:t?.id,request:mask(q),result:mask(r),at:new Date().toISOString()});return r;};
 const start=Date.now();
 let id;
 try{
   const {agent,permissions,task,mode,studyProfile}=p;
   id=await h.command("start",{agent,permissions,task,mode,studyProfile});assert.ok(id);
   const t=h.pool.jobs.get(id);
   while(!terminal(t)&&Date.now()-start<p.limits.wallMs){
     if(t.phase==="review")h.pool.decide(t.review.ticket,false);
     await wait(80);
   }
   if(!terminal(t))h.pool.control(id,"cancel");
   await h.pool.wait(6000);
   if(h.backend)await h.backend.stop();
   if(h.draining)await h.draining;
   await wait(200);
   record.messages=mask(t.messages);record.job=h.pool.snapshot().find(x=>x.id===id);
   record.phase=t.phase;record.output=t.output||null;record.error=t.error||null;
   const receipt=t.sessions?.[0];record.sessions=mask(t.sessions||[]);
   if(receipt&&/^[0-9a-f]{32}$/.test(receipt.id)){
      const f=path.join(OUT,receipt.id,"gpu-health.json");
      if(fs.existsSync(f)){record.healthSha256=pin(f);record.health=JSON.parse(fs.readFileSync(f));}
   }
   const v=record.actions.find(x=>x.request.command==="model.begin"&&x.result.ok)?.result.value;
   if(v)record.trial=invoke({command:"model.inspect",input:{trial:v.trial}});
   record.qualified=!!(record.health?.calls>0&&record.health.exitCode===0&&record.health.events?.length===0&&record.health.diskFreeGiB>=24&&receipt?.status==="released"&&t.sessions.length===1);
 }finally{
   await h.shutdown();record.elapsedMs=Date.now()-start;
   save(path.join(dir,"trial.json"),record);
   console.log(JSON.stringify({dir,phase:record.phase,qualified:record.qualified,sessions:record.sessions,output:record.output,error:record.error,actions:record.actions.map(x=>[x.request.command,x.result.code])}));
 }
}
module.exports={plan,freeze};
if(require.main===module){
 if(process.argv[2]==="--plan")console.log(freeze().hash);
 else if(process.argv[2]==="--guarded")launch(process.argv[3]).catch(e=>{console.error(e.message);process.exitCode=1;});
 else throw Error("Use --plan first");
}
