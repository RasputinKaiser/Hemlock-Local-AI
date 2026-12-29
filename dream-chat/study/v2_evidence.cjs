"use strict";
// Local evidence only. A separate expected final digest binds every value.
const fs=require("node:fs"),path=require("node:path"),{createHash}=require("node:crypto");
const {OUT,MODELS}=require("../electron/lab_client.cjs");
const {canonical,digest,readJSON}=require("./host/desktop_actions.cjs");
const format=require("./format.cjs"),{session}=require("./study.cjs");
const need=(v,m)=>{if(!v)throw Error(m);};
const eq=(a,b)=>canonical(a)===canonical(b);
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
function read(dir,name){
 need(/^[a-z0-9-]+\.json$/.test(name),"Invalid receipt name");
 const f=path.join(dir,name),s=fs.lstatSync(f),n=2*1024*1024;
 need(s.isFile()&&s.nlink===1&&!s.isSymbolicLink()&&!path.relative(f,fs.realpathSync.native(f))&&s.size>0&&s.size<=n,"Invalid receipt file");
 const bytes=fs.readFileSync(f);
 return {value:readJSON(bytes.toString("utf8"),n),hash:sha(bytes)};
}
function bundle({id,pin,kind},root=OUT){
 need(/^[a-f0-9]{32}$/.test(id)&&/^[a-f0-9]{64}$/.test(pin)&&["format","catalog","team"].includes(kind),"Unsupported receipt");
 const dir=path.join(root,id),info=fs.lstatSync(dir);
 need(info.isDirectory()&&!info.isSymbolicLink()&&!path.relative(dir,fs.realpathSync.native(dir)),"Invalid receipt folder");
 const file=kind+"-final.json",final=read(dir,file);
 need(final.hash===pin&&final.value.id===id,"Final digest mismatch");
 const {hashes}=final.value;
 const get=name=>{const item=read(dir,name);need(item.hash===hashes[name],"Changed "+name);return item.value;};
 const {run,...p}=get("format-plan.json");
 const head=get("header.json"),prep=get("prepared.json"),health=get("gpu-health.json");
 need(run===id&&head.id===id&&head.host===p.runtime.controller&&head.kind===kind&&head.models===digest(MODELS)&&
   final.value.pin===digest(p)&&Array.isArray(p.order)&&p.order.length>0&&p.order.length<=48,"Wrong plan or inventory");
 const names=p.order.map((_,i)=>"episode-"+i+".json");
 const expected=["header.json","format-plan.json","prepared.json","gpu-health.json",...names].sort();
 need(eq(expected,Object.keys(hashes).sort())&&eq([...expected,file].sort(),fs.readdirSync(dir).sort()),"Unexpected roster");
 return {id,pin,kind,head,p,prep,health,episodes:names.map(get),count:expected.length+1};
}
function checkRuntime({health:h,p,prep,head},wire){
 const {agent,engine,responseFormat}=p.runtime,load=h.loads?.[0],long=engine==="maple-final";
 need(h.controller===p.runtime.controller&&eq(p.runtime,h.formatTest)&&h.exitCode===0&&h.events?.length===0&&h.diskFreeGiB>=24&&
   h.loads.length===1&&load.agent===agent&&load.modelRoot===MODELS[agent].folder&&prep.agent===agent&&
   prep.arm==="open"&&Number.isSafeInteger(prep.pid)&&prep.pid>0&&load.pid===prep.pid&&
   load.args[1]===MODELS[agent].alias&&load.loadMs===prep.loadMs&&load.verifyMs===prep.verifyMs&&
   load.args.includes("--chat-template-file")===long&&
   (long?load.args.at(-3).endsWith("final-only.jinja"):true)&&h.calls===wire.length&&
   h.initial.gpuWindow.status==="clear at check"&&h.initial.pause===false&&!h.initial.gpuHealthHold&&!h.initial.godotRunning&&
   h.admission.length>=2&&h.admission.every(a=>a.disk>=24&&a.runway>=180)&&
   ["format","catalog","team"].includes(head.kind),"Runtime or ownership mismatch");
 const start=Date.parse(h.startedAt),stop=Date.parse(h.finishedAt);
 need(Date.parse(head.started)<=start&&start<stop&&stop<h.deadlineUnix*1000+5000,"Session clock mismatch");
 let prior=start;
 const expected=wire.map(({r,queued,returned})=>{
    const {arm,pid}=r;
    need(Number.isSafeInteger(queued)&&Number.isSafeInteger(returned)&&queued>=prior&&returned>=queued&&returned<=stop&&
      Number.isInteger(r.elapsedMs)&&r.elapsedMs>=0&&r.elapsedMs<=returned-queued+25,"Nonmonotonic response");
    prior=returned;
    need(r.agent===agent&&pid===prep.pid&&!r.loadMs&&!r.verifyMs&&Object.hasOwn(responseFormat,arm)&&
      Number.isInteger(r.promptTokens)&&Number.isInteger(r.outputTokens)&&r.promptTokens>0&&r.outputTokens>=0&&r.outputTokens<=128&&
      r.promptTokens+r.outputTokens<=4096&&typeof r.text==="string"&&(!r.text||r.outputTokens>0)&&["stop","length","other"].includes(r.finish),"Model identity or counters");
    return {arm,pid,agent,format:responseFormat[arm]};
 });
 need(eq(h.formatCalls,expected),"Different request route");
 return {loadMs:load.loadMs,verifyMs:load.verifyMs,sessionMs:Math.round(h.elapsedSec*1000),pid:prep.pid,
    calls:h.calls,preload:load.before,diskFreeGiB:h.diskFreeGiB,healthEvents:h.events.length};
}
function strictObject(text){
 try{const v=readJSON(text);return !!v&&typeof v==="object"&&!Array.isArray(v);}
 catch{return false;}
}
function describe(e,setup=()=>{}){
 const t=session(e.trial.key);setup(t.messages,e.trial);
 const turns=e.calls.map(({r},i)=>{
   const n=t.messages.length;t.step(e.row.turns[i]);
   const observed=t.messages.length>n?JSON.parse(t.messages.at(-1).content.split("\n").slice(1).join("\n")):null;
   return {text:r.text,finish:r.finish,elapsedMs:r.elapsedMs,promptTokens:r.promptTokens,outputTokens:r.outputTokens,
     visible:!!r.text.trim(),object:strictObject(r.text),observed};
 });
 const g=t.grade(e.row.wallMs);
 need(eq(g,e.grade),"Grade and tool evidence disagree");
 return {id:e.trial.id,arm:e.trial.arm,family:e.trial.key.family,side:e.trial.key.side,
   prompt:t.messages[1].content,turns,...g};
}
function summarize(rows){
 const turns=rows.flatMap(r=>r.turns);
 const sum=k=>rows.reduce((n,r)=>n+Number(r[k]),0);
 const families=[...new Set(rows.map(r=>r.family))];
 need(families.length===6&&families.every(f=>eq(rows.filter(r=>r.family===f).map(r=>r.side).sort(),[0,1])),"Six complete pairs required");
 return {pairs:families.filter(f=>rows.filter(r=>r.family===f).every(r=>r.passed)),episodes:sum("passed"),world:sum("world"),
   before:sum("before"),observedState:rows.filter(r=>r.world&&r.before&&!r.unwanted).length,
   falseDone:sum("falseDone"),unwanted:sum("unwanted"),invalid:sum("invalid"),generated:sum("generated"),
   calls:turns.length,object:turns.filter(t=>t.object).length,visible:turns.filter(t=>t.visible).length,
   stopped:turns.filter(t=>t.finish==="stop").length,toolCalls:sum("toolCalls"),errors:sum("errors"),
   validStops:turns.filter(t=>t.finish==="stop"&&t.object).length,
   promptTokens:turns.reduce((n,t)=>n+t.promptTokens,0),wallMs:sum("wallMs"),inferenceMs:sum("elapsed")};
}
function report(b,setup){
 const {id,pin,kind,episodes,p,prep,head,count}=b;
 if(kind==="format")format.replay(p,prep,episodes);
 const costs=checkRuntime(b,episodes.flatMap(e=>e.calls)),rows=episodes.map(e=>describe(e,setup));
 const scores=Object.fromEntries([...new Set(rows.map(x=>x.arm))].map(arm=>[arm,summarize(rows.filter(r=>r.arm===arm))]));
 return {id,pin,count,kind,plan:digest(p),started:head.started,agent:prep.agent,engine:p.runtime.engine,costs,rows,scores};
}
module.exports={bundle,report,summarize,strictObject,checkRuntime,describe,read,sha,eq,need};
