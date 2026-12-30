"use strict";
const a=require("node:assert/strict"),{test}=require("node:test");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{createHash}=require("node:crypto");
const {Station}=require("./station_host.cjs");
const {taskOutcome}=require("../src/station/taskOutcome.js");
const {version,apply}=require("./lookup_guide.cjs");
const sha=text=>createHash("sha256").update(text).digest("hex");
const stock={readNotes:"847394742acb49db87ed7f8b33527538ab9a9e72bbde78bae82a5b4760207b6e",
 readThreads:"cd8af918911517498886073d7469273b393a9383e58f0e30d934cec3a3112ab9"};
const guided={readNotes:"fc93abac3ee638ca514be8a00d632d9f5f3cfd4da823ac8eaffeccf9e5629e08",
 readThreads:"94db94d481193b05690e6d4f84dae95be9921a0ac1195f811b21738d5d29a62c"};
const base={agent:"qwen4",mode:"agent",studyProfile:true,lookupGuide:true,task:"Which ferry?",permissions:["readNotes"]};
function setup(t){
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-Q-"));
 const confirmations=[],calls=[],script=[];
 const h=new Station({profile,training:async()=>({runs:[]}),
   confirm:async(title,info)=>{confirmations.push(info);return true},
   provider:(agent,messages,limit,id)=>{
     const text=script.shift();a(text,"unplanned model call");
     calls.push({id,agent,messages,limit});return {text,finish:"stop",outputTokens:12};
   }});
 h.catalog=h.catalog.map(m=>({...m,staged:true}));
 h.data.notes=[{id:1,title:"News",body:"The ferry is Mallard."}];
 h.archive=[{mode:"chat",agent:"maple",id:"older",phase:"complete",task:"Who wrote back?",output:"The ferry is Mallard.",fixture:true,
    turns:[],children:[],effects:[],ended:1655500000000}];
 t.after(async()=>{a(!h.backend);await h.shutdown();fs.rmSync(profile,{recursive:true,maxRetries:5})});
 async function run(x,...responses){
   script.push(...responses);const id=await h.command("start",{...base,...x});
   await h.pool.wait();h.captureResults();
   a.equal(script.length,0);
   const row=h.archive.find(v=>v.id===id);a(row);return row;
 }
 return {h,run,confirmations,calls};
}
for(const grant of Object.keys(stock))test("one reviewed question in "+grant+" changes only the first paragraph",async t=>{
 const initial=setup(t),guidedDesk=setup(t),{h}=guidedDesk;
 const sent=grant==="readNotes"?['{"command":"notebook.search","input":{"query":"ferry"}}',
   '{"command":"notebook.read","input":{"id":1}}']:['{"command":"threads.search","input":{"query":"ferry"}}',
   '{"command":"threads.passage","input":{"id":"older","field":"output","offset":0}}'];
 const turn=[...sent,'{"final":"Mallard"}'];
 const normal=await initial.run({permissions:[grant],lookupGuide:undefined},...turn);
 const task=await guidedDesk.run({permissions:[grant],pauseReads:true},...turn);
 const calls=initial.calls.concat(guidedDesk.calls),confirmations=initial.confirmations.concat(guidedDesk.confirmations);
 a.equal(normal.phase,"complete");a.equal(task.phase,"complete");
 a.equal(calls.length,6);a.equal(confirmations.length,2);
 a.doesNotMatch(confirmations[0],/Qwen lookup/);a.match(confirmations[1],/Qwen lookup/);
 a.match(confirmations[1],grant==="readNotes"?/pins and the review queue/:/up to 40/i);
 a.equal(task.lookupProof.guide,version);a.equal(normal.lookupProof.guide,undefined);
 for(let i=0;i<3;i++){
    const before=calls[i],after=calls[i+3];
    a.equal(after.limit,128);a.equal(after.agent,"qwen4");
    a.equal(sha(before.messages[0].content),stock[grant]);a.equal(sha(after.messages[0].content),guided[grant]);
    a.deepEqual(after.messages.slice(1),before.messages.slice(1));
    a.equal(after.messages.length,2+i*2);
    if(!i)a.deepEqual(after.messages[1],{role:"user",content:base.task});
 }
 const r=h.action({command:"threads.result",input:{id:task.id}},{permissions:["readThreads"],agent:"maple"});
 a.equal(r.value.lookup.guide,version);a.equal(r.value.lookup.delivered,1);
 a.equal(r.value.lookup.pauseEnabled,true);a.equal(r.value.fixture,true);
 a.doesNotMatch(JSON.stringify(r),/ferry|Mallard|older|Which|question/);
 a(!task.effects.length&&!task.children.length);
});
test("reject incompatible modes and excess grants before review, queue or inference",async t=>{
 const {h,confirmations,calls}=setup(t);
 for(const v of [{studyProfile:false},{studyProfile:"true"},{lookupGuide:1},{lookupGuide:"qwen-lookup-v1"},
    {mode:"chat"},{agent:"maple"},{agent:"liquid3"},{permissions:[]},{permissions:["plugins"]},
    {permissions:["readNotes","readNotes"]},{permissions:["readNotes","readThreads"]},
    {permissions:["readNotes","delegate"]},{permissions:["readNotes","writeNotes"]},
    {permissions:["readNotes","editWeights"]},{continueId:"prior"},{history:[{role:"user",content:"private"}]}]){
   a.throws(()=>h.pool.start({...base,...v}));await a.rejects(h.command("start",{...base,...v}));
 }
 a.equal(confirmations.length,0);a.equal(calls.length,0);a.equal(h.pool.jobs.size,0);
});
test("full question disclosed before approval, cancellation leaves no job or access",async t=>{
 const {h,calls}=setup(t);
 let description;
 h.confirm=async(_,text)=>{description=text;return false};
 const task="What happened? ".repeat(60)+"End.";
 a.equal(await h.command("start",{...base,task}),null);
 a(description.endsWith(task));a.equal(calls.length,0);a.equal(h.pool.jobs.size,0);
});
test("a refusal remains a refusal and malformed actions are never repaired",async t=>{
 const {run,calls,h}=setup(t);
 const first=await run({},'{"final":"I cannot look that up."}');
 a(taskOutcome(first).flags.includes("noLookup"));
 const invalid=await run({},'{"tool":"notebook.read","input":{"id":1}}');
 a.equal(invalid.phase,"failed");a.equal(invalid.lookupProof.steps.length,0);
 const denied=await run({},'{"command":"notebook.add","input":{"title":"Try","body":"write"}}');
 a.equal(denied.phase,"failed");a.equal(h.data.notes.length,1);a.equal(calls.length,3);
});
test("guide refuses changed system text, wrong source, mismatched host or child",async t=>{
 const {calls,run,h}=setup(t);
 const row=await run({lookupGuide:false},'{"final":"No answer."}');
 const job=h.pool.jobs.get(row.id),m=calls[0].messages;
 job.lookupProof.guide=version;
 const applyTo=(x,y=x,z=m)=>apply(x,y,z);
 a.equal(sha(applyTo(job)[0].content),guided.readNotes);
 a.equal(sha(m[0].content),stock.readNotes);
 a.throws(()=>applyTo(job,job,[{...m[0],content:m[0].content+"\nExtra"}]));
 a.throws(()=>applyTo({...job,permissions:["readThreads"]}));
 a.throws(()=>applyTo({...job,parent:"t"}));
 a.throws(()=>applyTo({...job},job));
});
test("inconsistent guided metadata cannot masquerade as a qualified read",async t=>{
 const {run}=setup(t);
 const task=await run({},'{"final":"None."}');
 for(const change of [v=>v.studyProfile=false,v=>v.agent="maple",v=>v.parent="p",v=>v.effects.push({}),
    v=>v.lookupProof.threads=true,v=>v.lookupProof.schema=1,v=>v.lookupProof.guide="qwen-v2"]){
   const v=structuredClone(task);change(v);
   const r=taskOutcome(v);a(!r.lookup);a(r.flags.includes("lookupUnknown"));
 }
});
