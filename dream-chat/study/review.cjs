"use strict";
// This offline reviewer performs no inference and never executes text from a receipt.
// The frozen manifest identifies one observed run. It does not authenticate a new
// run or establish the semantics of a runtime's finish reason.
const fs=require("node:fs"),path=require("node:path"),{createHash}=require("node:crypto");
const {plan,audit,session,score}=require("./study.cjs");
const {pin,freeze}=require("./measure.cjs");
const {OUT,replay,MODELS,verify}=require("../electron/lab_client.cjs");
const {digest,readJSON}=require("./host/desktop_actions.cjs");
const FINGERPRINT="fa1a4c68aaa956f6339b2688bb47a35d0bcd763cf0952b58de5ca823ac6f3225";
const sha=x=>createHash("sha256").update(x).digest("hex");
const need=(x,msg)=>{if(!x)throw Error(msg);};
const same=(a,b,msg)=>need(digest(a)===digest(b),msg);
const raw=fs.readFileSync(require('../electron/frozen_assets.cjs').file('study/observed.json'));
need(sha(raw)===FINGERPRINT,"Study reference changed");
const observed=readJSON(raw.toString("utf8"),100000);

function readBundle(dir){
 const stat=fs.lstatSync(dir);
 need(stat.isDirectory()&&!stat.isSymbolicLink()&&!path.relative(dir,fs.realpathSync.native(dir)),"Redirected study");
 const files=Object.keys(observed.files);
 same(fs.readdirSync(dir).sort(),files.sort(),"Incomplete or changed study roster");
 const read=file=>{
   const p=path.join(dir,file),s=fs.lstatSync(p);
   need(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.size<=1024*1024,"Invalid receipt "+file);
   const bytes=fs.readFileSync(p),hash=sha(bytes);
   need(hash===observed.files[file],"Changed receipt "+file);
   return {hash,value:readJSON(bytes.toString("utf8"),1024*1024)};
 };
 return Object.fromEntries(files.map(file=>[file.slice(0,-5),read(file)]));
}
function check(bundle){
 const read=id=>bundle[id].value;
 const g=read("gpu-health"),final=read("final");
 need(pin===observed.protocol&&digest(read("study-plan"))===pin,"Wrong plan or source pins");
 need(g.controller===freeze.pins["../electron/lab_service.py"]&&g.loads.length===5,"Controller or load mismatch");
 const report=replay({header:bundle.header,plan:bundle.plan,health:bundle["gpu-health"],final:bundle.final,
     arms:Object.fromEntries(freeze.order.map(id=>[id,bundle[id]]))},observed.id);
 let standardCalls=0,supplemental=0,latest=Date.parse(read("header").started); // The host can queue before Python admits the slot.
 for(const agent of ["maple","liquid3","qwen4"]){
   const arm=read(agent),turns=arm.rows.flatMap(row=>row.turns);
   turns.forEach((turn,i)=>{
     const timing=arm.calls[i],queued=Date.parse(timing.queued),received=Date.parse(timing.received);
     same(read(agent+"-call-"+(i+1)),{turn,timing},"Unmatched short-panel call");
     need(received>=queued&&queued>=latest&&received>=Date.parse(g.startedAt),"Short-panel call order");
     latest=received;standardCalls++;
   });
 }
 const study={};
 for(const [j,agent] of freeze.order.entries()){
    const load=g.loads[j+2],batch=read("batch-"+agent),a=audit(batch);
    need(batch.kind==="reported-local"&&batch.agent===agent&&batch.run.seed===freeze.seed&&batch.run.cold===false&&
      batch.run.loadMs===load.loadMs&&batch.run.sourceSha256===g.controller&&load.agent===agent&&
      load.modelRoot===MODELS[agent].folder&&load.args[1]===MODELS[agent].alias,"Wrong study runtime");
    same(a,read("audit-"+agent),"Changed aggregate");
    const keys=plan.order.filter(k=>k.agent===agent),records=[];
    for(const [i,key] of keys.entries()){
      const e=read("study-"+agent+"-"+i),t=session(key);
      same(key,e.key,"Wrong task");same(batch.rows[i],e.row,"Episode mismatch");
      same(score(key,e.row),e.grade,"Incorrect state or grade");
      need(e.calls.length===e.row.turns.length,"Missing model call");
      const transcript=[];
      for(const [n,call] of e.calls.entries()){
        const {queued,returned,pid,messages,...turn}=call;
        need(pid===load.pid&&Number.isSafeInteger(queued)&&Number.isSafeInteger(returned)&&
          queued>=latest&&returned>=queued&&returned<=Date.parse(g.finishedAt),"Call ownership or ordering");
        same(messages,t.messages,"Prompt or tool response mismatch");
        const receipt={request:digest(messages),...turn};
        same(receipt,e.row.turns[n],"Unmatched emitted text or counters");
        latest=returned;supplemental++;
        t.step(receipt);
        transcript.push({...turn,tool:t.messages.length>messages.length?t.messages.at(-1).content:null});
      }
      same(t.grade(e.row.wallMs),e.grade,"Replay discrepancy");
      records.push({...a.records[i],prompt:e.calls[0].messages[1].content,transcript});
    }
    study[agent]={metrics:a.metrics,choice:a.developmentChoice,panel:a.panel,records};
 }
 need(standardCalls===26&&supplemental===224&&supplemental===final.supplementalCalls&&standardCalls+supplemental===g.calls,
   "Coverage does not match runtime");
 return {...report,study,provenance:{kind:"observed-development",files:Object.keys(observed.files).length,
     pin:FINGERPRINT,standardCalls,supplemental,loads:g.loads.map(({agent,pid,verifyMs,loadMs,before})=>({agent,pid,verifyMs,loadMs,before}))}};
}
function loadReport(id){
 if(id!==observed.id)return {...verify(id),study:{},provenance:{kind:"unpinned-local"}};
 return check(readBundle(path.join(OUT,observed.id)));
}
if(require.main===module){
 const r=loadReport(observed.id);
 console.log(JSON.stringify({id:r.id,final:r.digest,pin:r.provenance.pin,files:r.provenance.files,
  short:r.provenance.standardCalls,study:r.provenance.supplemental,
  agents:r.results.map(x=>({name:x.agent,smoke:x.passed,joint:Object.fromEntries(Object.entries(r.study[x.agent].metrics).map(([k,v])=>[k,v.joint]))}))},null,2));
}
module.exports={loadReport,observed,readBundle,check,FINGERPRINT};
