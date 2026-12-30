"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const {query}=require("./studio_query.cjs");
const {permitted,interact,ACTIONS,grants}=require("./lab_workspace.cjs");
const {DeskPool}=require("./desk_pool.cjs");
const {wire,LIMIT}=require("./result_pages.cjs");
const {checkWindow,exampleWindow}=require("../src/station/editWindow.js");
const maple=require("../src/station/mapleWindow.json");
const q=(trace="maple",strength=1)=>({command:"model.editWindow",input:{trace,strength}});
const config={agent:"qwen4",task:"Compare the built-in forecasts.",permissions:["readEditForecast"]};
const root={...config,id:"owner",parent:null};
const host=()=>({data:{events:[]}});

test("one root can check the two fixed traces and nothing else",()=>{
 const h=host();
 a.deepEqual(Object.keys(ACTIONS).filter(k=>permitted(k,root.permissions,root)),["model.editWindow"]);
 a(!grants.includes("readEditForecast"));
 for(const permissions of [[],["readWeights"],["readEditStudy"],[...grants],[...root.permissions,"delegate"],[...root.permissions,"readWeights"]]){
   a(!permitted(q().command,permissions,root));a.equal(interact(h,q(),{...root,permissions}).code,"PERMISSION_DENIED");
 }
 a.equal(interact(h,q(),{...root,parent:"parent"}).code,"PERMISSION_DENIED");
 for(const command of ["model.editEffects","model.begin","files.read","desktop.list","delegate","training.status"]){
    a.equal(interact(h,{command,input:{}},root).code,"PERMISSION_DENIED");
 }
 for(const bad of [q("custom"),q("../../local"),q("constructor"),q("maple",true),q("maple","1"),q("maple",1.1),
    {...q(),input:{...q().input,cases:maple.cases}}, {...q(),path:"not-allowed"}]){
   a.equal(interact(h,bad,root).code,"INVALID_INPUT");
   a(!query(JSON.stringify(bad)).ok);
 }
 a(!JSON.stringify(h.data.events).includes("cases"));a.deepEqual(Object.keys(h),["data"]);
});
test("static source, transport and per-draft facts agree with the desktop",()=>{
 for(const [trace,packet] of [["maple",maple],["sample",exampleWindow()]]){
   for(const strength of [0,0.000425,0.5,1]){
     const r=checkWindow({...packet,strength}),out=query(JSON.stringify(q(trace,strength)));
     a(out.ok);a.deepEqual(interact(host(),q(trace,strength),root),out);
     a.equal(out.value.status,r.status);a.deepEqual(out.value.range,r.range);
     a.equal(out.value.approved,false);a.equal(out.value.nativeRun,false);
     a.equal(out.value.origin,trace==="maple"?"recorded thresholds":"fictional");
     for(const [i,c] of r.cases.entries()){
       const d=out.value.cases[i];
       for(const k of ["name","window","firstPossible","firstCertain","status"])a.deepEqual(d[k],c[k]);
       a.equal(d.alone,c.inIsolation?.kind??null);a.deepEqual(d.protectBy,c.protect.certain);
       a.deepEqual(d.targetFrom,c.target?.possible??null);
     }
     a(wire(out).length<=LIMIT);a.deepEqual(JSON.parse(wire(out)),out);
   }
 }
});
async function session(sequence,options={}){
 const h=host(),prompts=[];
 const p=new DeskPool({infer:async(_,m)=>{
    prompts.push(m);
    const response=sequence.shift();
    return {text:JSON.stringify(response),finish:"stop",outputTokens:25,promptTokens:85};
 },execute:async(cmd,t)=>interact(h,cmd,t),...options});
 for(const v of [{mode:"chat"},{permissions:[...config.permissions,"readFiles"]},{history:[{role:"user",content:"prior"}]}])a.throws(()=>p.start({...config,...v}));
 const id=p.start(config);await p.wait();
 const record=p.snapshot().find(t=>t.id===id);
 return {record,prompts};
}
test("a returned forecast needs an actual next prompt, verified on reload",async()=>{
 const {record,prompts}=await session([q(),q("sample",0.4),{final:"Example report"}]);
 const api=require("./edit_forecast.cjs");
 a.equal(record.phase,"complete");a.deepEqual(record.effects,[]);
 a.match(prompts[0][0].content,/model\.editWindow/);
 a.doesNotMatch(prompts[0][0].content,/model\.editText|files\.read|model\.begin/);
 a.deepEqual(record.forecast.steps.map(s=>[s.call,s.status,s.seen]),[[1,"protected-change",true],[2,"projected",true]]);
 a.equal(prompts[1].at(-1).content,"Hemlock tool result\n"+wire(query(JSON.stringify(q()))));
 const saved=JSON.parse(JSON.stringify(record));
 a.deepEqual(api.checked(saved).forecast,record.forecast);
 for(const bad of [t=>t.id+="abc",t=>t.task+="!",t=>t.forecast.steps.reverse(),t=>t.forecast.steps.pop(),
   t=>t.turns[0].text="{}",t=>t.turns.pop(),t=>t.forecast.steps[0].seen=false,
   t=>t.forecast.steps[0].status="projected",t=>t.forecast.steps[0].cases[0].firstCertain=150,t=>t.forecast.steps[0].strength=0.01]){
   const altered=structuredClone(saved);bad(altered);
   a.deepEqual(api.checked(altered).forecast,{invalid:true});
 }
});
test("unsupported, invalid and out-of-scope replies carry no successful evidence",async()=>{
 for(const sequence of [[{final:"trust me"}],[q("local"),{final:"already done"}],[{command:"model.test",input:{}}]]){
   const {record}=await session(sequence);
   a.equal(record.forecast.steps.length,0);a.deepEqual(record.effects,[]);
 }
});
test("no proof of delivery when the provider stops before a second reply",async()=>{
 let calls=0;
 const {record}=await session([], {infer:async()=>{
   if(calls++)throw Error("stopped");
   return {text:JSON.stringify(q()),finish:"stop",outputTokens:14,promptTokens:20};
 }});
 a.equal(record.phase,"failed");a.equal(record.forecast.steps.length,1);
 a.equal(record.forecast.steps[0].seen,false);
});
test("fail before dispatch if the final adapted provider packet no longer contains the exact result",()=>{
 const api=require("./edit_forecast.cjs");
 const t={...root,turns:[{text:JSON.stringify(q()),finish:"stop"}]};
 const out=api.answer(q()),body="Hemlock tool result\n"+wire(out);
 api.begin(t);api.returned(t,q(),body,out);
 a.throws(()=>api.observed(t));
 a.throws(()=>api.dispatched(t,[{role:"assistant",content:t.turns[0].text},{role:"user",content:body+" "}]));
 a.throws(()=>api.dispatched(t,[{role:"assistant",content:"{}"},{role:"user",content:body}]));
 a.equal(t.forecast.steps[0].seen,false);
});
test("a changed data file cannot stand in for the built-in Maple trace",()=>{
 const fs=require("node:fs"),vm=require("node:vm");
 const bytes=Buffer.from(JSON.stringify({...maple,strength:0.4}));
 const temp={exports:{}};
 vm.runInNewContext(fs.readFileSync(require.resolve("./edit_forecast.cjs"),"utf8"),
  {__dirname,module:temp,require:k=>k==="node:fs"?{...fs,readFileSync:()=>bytes}:require(k)});
 a.equal(temp.exports.answer(q()).code,"EVIDENCE_UNAVAILABLE");
 a.throws(()=>temp.exports.suggestion({source:"edit-window",trace:"maple",strength:1}));
 a(temp.exports.answer(q("sample")).ok);
});
