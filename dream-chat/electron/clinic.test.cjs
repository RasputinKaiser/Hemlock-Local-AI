"use strict";
// Scripted contracts only. No local model service, model load or desktop startup.
const {test}=require("node:test"),a=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {createHash}=require("node:crypto");
const C=require("./clinic.cjs"),{startClinicTask,makePlan}=require("./clinic_kernel.cjs");
const lab=require("./lab_workspace.cjs"),{Station}=require("./station_host.cjs");
const Q=(key,input={})=>({command:"model."+key,input});
const grants=["readClinic","proposeClinic"];
const session=(handle,p=grants,rootId="R1")=>C.createClinicSession({clinic:{handle},rootId,permissions:p});
const change={index:14,token:410,shift:-2.5,protect:"controls",prediction:"Private fixture hypothesis"};
const decision={decision:"abstain",reason:"Scripted contract check"};
const requests=[Q("case"),Q("tokens",{start:447,count:64}),Q("measure",{index:447}),Q("propose",change),Q("outcome"),Q("decide",decision)];
function raw(t){return {text:t,outputTokens:20,promptTokens:250,elapsedMs:1,finish:"stop"};}
function packet(v){return raw(JSON.stringify(v));}
const obs=m=>JSON.parse(m.at(-1).content.split("Hemlock tool result\n")[1]);
function run(infer,options={}){
 const trace=[];const plan=makePlan({scope:"proposal",children:"none"});
 const job=startClinicTask({plan,rootId:"scripted-control",request:"Inspect",firstReport:"SEALED_INITIAL",infer,
    clinic:{handle:(command,input)=>{trace.push({command,input});return {step:trace.length};}},...options});
 return {job,trace};
}
test("The shim used by the independent operator is byte-pinned and accepts exactly six actions",()=>{
 const file=fs.readFileSync(path.join(__dirname,"clinic.cjs"));
 a.equal(createHash("sha256").update(file).digest("hex"),"de9c5c7dbc977abc1624abf8bf1757e5948ea0eb36710f11db1e2bb2dcec49b0");
 const calls=[],s=session((command,input)=>{calls.push({command,input});return {seen:calls.length}});
 for(const [i,q] of requests.entries())a.deepEqual(s.dispatch(q),{ok:true,code:"OK",value:{seen:i+1}});
 a.deepEqual(calls,requests);a.deepEqual(C.ids,requests.map(x=>x.command));
 a.ok(Object.isFrozen(s)&&Object.isFrozen(s.permissions));
});
test("Boundary values, protection modes and decisions retain literal signed inputs",()=>{
 const s=session((_k,v)=>v);
 for(const protect of ["none","prefix","controls","both"])for(const shift of [-16,0.25,16]){
    const v={...change,index:0,token:151642,prediction:"x".repeat(400),shift,protect};
    a.deepEqual(s.dispatch(Q("propose",v)).value,v);
 }
 for(const d of ["abstain","replay","reject"])a.ok(s.dispatch(Q("decide",{decision:d,reason:"x".repeat(500)})).ok);
 a.ok(s.dispatch(Q("measure",{index:0})).ok);a.ok(s.dispatch(Q("tokens",{start:0,count:1})).ok);
});
test("Invalid integers, nonfinite or zero shifts, empty text and extra fields never reach the adapter",()=>{
 let n=0;const s=session(()=>{n++;return {};});
 const reject=q=>a.ok(!s.dispatch(q).ok);
 for(const q of requests){
    reject({...q,root:"other"});reject({...q,input:{...q.input,filename:"whatever"}});
    reject({...q,input:null});reject({...q,input:[]});
 }
 for(const x of [-1,448,0.4,"1",true,null,NaN,Infinity]){reject(Q("tokens",{start:x,count:1}));reject(Q("measure",{index:x}));reject(Q("propose",{...change,index:x}));}
 for(const x of [0,65,-1,null,3.3])reject(Q("tokens",{start:0,count:x}));
 for(const x of [-1,151643,0.3,NaN,undefined,true,"3"])reject(Q("propose",{...change,token:x}));
 for(const x of [0,-0,Infinity,-Infinity,NaN,-16.1,16.1,"3",{},null])reject(Q("propose",{...change,shift:x}));
 for(const x of [""," \t",3,[],"x".repeat(401)])reject(Q("propose",{...change,prediction:x}));
 for(const x of [""," \t",3,[],"x".repeat(501)])reject(Q("decide",{...decision,reason:x}));
 reject(Q("decide",{...decision,decision:"activate"}));reject(Q("propose",{...change,protect:"all"}));
 reject(Q("begin"));reject({command:"notebook.add",input:{}});a.equal(n,0);
});
test("Accessors, proxies, hidden fields and prototype injections fail without running user code",()=>{
 let n=0;const s=session(()=>{n++;return {};});
 const getter=()=>{n++;return 0;};
 const bad=[Object.create({index:1}),Object.defineProperty({},"index",{enumerable:true,get:getter}),
    Object.defineProperty({index:1},"filename",{value:"x"}),new Proxy({index:1},{get:getter}),
    JSON.parse('{"index":0,"__proto__":{"value":1}}'),{index:1,[Symbol("grant")]:true}];
 for(const input of bad)a.ok(!s.dispatch(Q("measure",input)).ok);
 a.ok(!s.dispatch(Object.defineProperty({input:{}},"command",{enumerable:true,get:getter})).ok);a.equal(n,0);
});
test("10,000 UTF-8 bytes is a hard response limit. Receipts detach recursively and never silently coerce invalid data",()=>{
 const reply=x=>session(()=>x).dispatch(Q("case"));
 a.ok(reply("x".repeat(9998)).ok);a.equal(reply("x".repeat(9999)).code,"INVALID_CLINIC_RECEIPT");
 a.ok(reply("é".repeat(4999)).ok);a.equal(reply("é".repeat(5000)).ok,false);
 const circular={};circular.c=circular;
 for(const invalid of [undefined,NaN,Infinity,new Date(),()=>0,2n,circular,{nan:[undefined]},new Array(3),Promise.resolve({})])a.equal(reply(invalid).ok,false);
 const mutable=[{a:1}];const got=reply(mutable);mutable[0].a=9;a.equal(got.value[0].a,1);
 a.throws(()=>session(async()=>({})),/INVALID_CLINIC_BINDING/);
});
test("Reentrancy fails, exceptions stay private, incomplete write evidence seals the session",()=>{
 let s;s=session(()=>s.dispatch(Q("case")).code);a.equal(s.dispatch(Q("case")).value,"CLINIC_BUSY");
 a.deepEqual(session(()=>{throw Error("host detail");}).dispatch(Q("case")),{ok:false,code:"CLINIC_REFUSED",value:null});
 let unsafe=session(()=>{throw Object.assign(Error("private"),{code:"CLINIC_EXHAUSTED"});});
 a.equal(unsafe.dispatch(Q("case")).code,"CLINIC_EXHAUSTED");
 const invalid=session(()=>undefined);a.equal(invalid.dispatch(Q("propose",change)).code,"INVALID_CLINIC_RECEIPT");
 a.equal(invalid.dispatch(Q("case")).code,"CLINIC_CLOSED");
 s.close();a.equal(s.dispatch(Q("case")).code,"CLINIC_CLOSED");
});
test("The ordinary weight editor and isolated proposal cannot alias. Child authority never exceeds its parent",()=>{
 const host={data:{events:[]}};
 const ro=session(()=>({}),["readClinic"]);
 a.equal(ro.dispatch(Q("propose",change)).code,"PERMISSION_DENIED");
 const task={id:"C1",root:"R1",parent:"R1",permissions:["readClinic"]};
 a.equal(ro.dispatchFor(Q("case"),task).code,"CLINIC_SCOPE");
 const team=session(()=>({}),[...grants,"delegate"]);
 a.ok(team.dispatchFor(Q("case"),task).ok);
 a.equal(team.dispatchFor(Q("propose",change),task).code,"PERMISSION_DENIED");
 a.equal(team.dispatchFor(Q("decide",decision),{...task,permissions:grants}).code,"PERMISSION_DENIED");
 a.equal(team.dispatchFor(Q("case"),{...task,root:"another"}).code,"CLINIC_SCOPE");
 a.equal(team.dispatchFor(Q("case"),{...task,parent:"nested"}).code,"CLINIC_SCOPE");
 a.equal(lab.interact(host,Q("propose",change),task).code,"CLINIC_UNAVAILABLE");
 a.ok(!lab.permitted("model.begin",grants));a.ok(!lab.permitted("model.passage",grants));
 a.ok(!lab.permitted("model.propose",["editWeights","readWeights",...grants]));
 a.ok(lab.permitted("model.propose",["readWeights","editWeights"]));
 a.equal(host.labScopes,undefined);
});
test("No task begins with a missing independent report or altered permission plan",()=>{
 let n=0;const infer=async()=>{n++;return packet({final:"unexpected"});};
 const p=makePlan({scope:"read",children:"none"});
 a.throws(()=>run(infer,{firstReport:" "}),/FIRST_REPORT/);
 a.throws(()=>run(infer,{plan:{...p,permissions:grants}}),/PLAN_CHANGED/);
 a.throws(()=>makePlan({scope:"proposal",children:"read",path:"bad"}));
 a.throws(()=>session(()=>({}),["readClinic","readWeights"]));
 a.equal(n,0);
});
test("The real DeskPool transport passes all six commands and a 9000-character observation intact to a scripted Qwen",async()=>{
 let n=0;
 const {job}=run(async(agent,msg,limit)=>{
    a.equal(agent,"qwen4");a.ok(limit>0);a.ok(msg[0].content.includes("model.measure"));
    a.ok(!/preview|m7-|strength|advanceWins|readWeights|activation|answer key/i.test(msg[0].content));
    a.ok(msg[1].content.includes("SEALED_INITIAL"));a.ok(msg.slice(1).every((m,i)=>m.role===(i%2?"assistant":"user")));
    if(n===1)a.equal(obs(msg).value.observed.length,9000);
    return n<requests.length?packet(requests[n++]):packet({final:"Script completed"});
 },{clinic:{handle:(k,x)=>k==="model.case"?{observed:"A".repeat(9000)}:{k,x}}});
 const r=await job.wait();a.equal(r.jobs[0].phase,"complete",r.jobs[0].error);
 a.deepEqual(r.calls.map(x=>x.request),requests);a.equal(r.jobs[0].effects.length,2);
 a.deepEqual(r.jobs[0].effects.map(x=>x.command),["model.propose","model.decide"]);
 a.equal(r.jobs[0].turns.length,7);a.equal(r.jobs[0].output,"Script completed");
});
test("Scripted children inherit read access and no first report, return results and cannot decide",async()=>{
 const plan=makePlan({scope:"proposal",children:"read"});
 const {job}=run(async(_a,msg,_n,id)=>{
   if(id==="scripted-control"){
     if(msg.length===2)return packet({delegate:[{agent:"qwen4",task:"A"},{agent:"qwen4",task:"B"}]});
     const joined=obs(msg).children;a.deepEqual(joined.map(c=>c.phase),["complete","failed"]);
     return packet({final:joined[0].output});
   }
   a.ok(!JSON.stringify(msg).includes("SEALED_INITIAL"));
   a.ok(!/model\.propose|model\.decide/.test(msg[0].content));
   if(id.endsWith("/2"))return packet(Q("decide",decision));
   return msg.length===2?packet(Q("measure",{index:33})):packet({final:"Read "+obs(msg).value.step});
 },{plan});
 const r=await job.wait();a.equal(r.jobs[0].output,"Read 1",r.jobs[0].error);
 a.deepEqual(r.calls.map(c=>c.command),["model.measure"]);a.deepEqual(r.calls[0].permissions,["readClinic"]);
});
test("An out-of-scope action, repeated input key and a canceled in-flight reply cannot reach the host",async()=>{
 for(const x of ['{"command":"files.read","input":{"name":"x"}}','{"command":"model.measure","input":{"index":0,"index":1}}']){
   const {job,trace}=run(async()=>raw(x));const r=await job.wait();a.equal(r.jobs[0].phase,"failed");a.equal(trace.length,0);
 }
 let resolve,go;const began=new Promise(r=>go=r),hold=new Promise(r=>resolve=r);
 const {job,trace}=run(async()=>{go();await hold;return packet(Q("propose",change));});
 await began;job.cancel();resolve();const r=await job.wait();a.equal(trace.length,0);a.equal(r.jobs[0].phase,"cancelled");
});
test("The normal renderer can only prepare plans and review. It cannot bind a clinic grant or silently start inference",async t=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-Clinic-"));let approvals=0;
 const host=new Station({profile,provider:async()=>{throw Error("Unexpected inference");},confirm:async()=>{approvals++;return true;},training:async()=>({runs:[]})});
 host.catalog=host.catalog.map(m=>({...m,staged:true})); // Scripted provider only.
 t.after(async()=>{await host.shutdown();fs.rmSync(profile,{recursive:true});});
 const p=await host.command("clinic-plan",{scope:"proposal",children:"read"});
 a.deepEqual(p.permissions,["readClinic","proposeClinic","delegate"]);a.equal(p.deploy,false);
 a.ok(!p.childCommands.includes("model.propose"));a.ok(!p.childCommands.includes("model.decide"));
 await a.rejects(()=>host.command("clinic-review",{path:"x"}));
 await a.rejects(()=>host.command("start",{agent:"qwen4",mode:"agent",task:"Not allowed",permissions:grants}),/isolated host/);
 a.equal(approvals,0);a.equal(host.pool.jobs.size,0);
});
test("The exact offline Writing Inspector snapshot offers only explicit JSON save actions",()=>{
 const inspect=require("./writing_window.cjs"),html=inspect.readInspector();
 a.equal(createHash("sha256").update(html).digest("hex"),inspect.hash);
 a.ok(html.includes("Paste your writing"));a.ok(html.includes("connect-src 'none'"));
 const save=(name,mime="application/json",url="blob:null/00000000-0000-0000-0000-000000000000")=>inspect.canSave({getURL:()=>url,getMimeType:()=>mime,getFilename:()=>name});
 a.ok(save("writing-review.json"));a.ok(save("maple-experiment.json"));a.ok(!save("other.json"));
 a.ok(!save("writing-review.json","text/plain"));a.ok(!save("writing-review.json","application/json","file:///something"));
});
