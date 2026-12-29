"use strict";
const test=require("node:test"),a=require("node:assert/strict"),crypto=require("node:crypto");
const {operatorGate,installed,handover,decode}=require("./operator_gate.cjs");
const {prepare}=require("./clinic_request.cjs");
const {box,wire}=require("./intake_review.fixture.cjs");
const {list,newSession}=require("./desktop_actions.cjs");
const raw={schema:"hemlock.clinic.request.v1",prompt:"Describe a snowy day at a quiet port.",
 controls:["Tell a story about the first train.","Explain how a leaf unfolds.","What does a rafter see on the river?"],
 holdouts:["Describe the sound of cold rain in a barn."]};
const checked=prepare(raw),ticket={request:raw};
function fixture(){return wire(box("repair","REFER",true));}
test("The operator is unavailable without a complete private installation",()=>{
 const op=require("node:path").resolve(__dirname,"../../operator");
 if(require("node:fs").existsSync(op))a.ok(installed());
 else a.throws(installed);
});
test("Only an empty window request or one checked draft can cross the boundary",()=>{
 a.equal(handover({}).length,0);a.equal(handover(ticket).toString(),checked.json);
 for(const p of [null,[],{path:"request.json"},{command:"run"},{job:"run"},{...ticket,file:"X"},{...ticket,confirmed:true},
    {...ticket,sha256:checked.sha256},{...ticket,mode:"repair"},{...ticket,approval:"0".repeat(64)},{...ticket,reportSha:"0".repeat(64)},{...ticket,request:{...raw,program:"worker"}},{...ticket,request:{...raw,prompt:"Change the token index 12 and shift by 8."}}])a.throws(()=>handover(p));
});
test("Malformed and conflicting native responses cannot enter the inbox",()=>{
 const b=fixture();a.ok(decode(b).review.accepted);a.equal(decode(Buffer.alloc(0)).review,null);
 for(const x of [Buffer.concat([b,b]),Buffer.concat([b,Buffer.from(" ")]),Buffer.from("HEMLOCK_INTAKE ../../run\n"),
  Buffer.from(b.toString().replace(/[0-9a-f]{64}/,"0".repeat(64))),Buffer.alloc(780000)])a.throws(()=>decode(x));
});
test("Identical fixture gate permits one active window and carries no extra fields",async()=>{
 let called=0,end;
 const g=operatorGate({show:false,qaOperator:arg=>{called++;a.equal(arg.toString(),checked.json);return new Promise(r=>end=r);}});
 const task=g.open(ticket);a.equal(g.busy(),true);await a.rejects(g.open({}));
 end(fixture());const val=await task;
 a.equal(val.offlineFixture,true);a.equal(val.review.accepted,true);a.equal(g.busy(),false);a.equal(called,1);
});
test("No dialog, no foreground or explicit refusal prevents any production launch",async()=>{
 let asks=0;
 const g=operatorGate({show:false});await a.rejects(g.open(ticket));
 const dialog={showMessageBox:async(w,o)=>{asks++;a.equal(o.defaultId,0);a.equal(o.cancelId,0);a.ok(!JSON.stringify(o).includes(raw.prompt));return {response:0};}};
 const win={isFocused:()=>false,isDestroyed:()=>false};
 const focused=operatorGate({show:true,win,dialog});
 await a.rejects(focused.open(ticket));a.equal(asks,0);win.isFocused=()=>true;
 a.equal((await focused.open(ticket)).opened,false);a.equal(asks,1);
 a.equal(focused.busy(),false);a.equal(focused.open.length,1);
});
test("The operator is absent from both agent registries",()=>{
 a.equal(Object.hasOwn(list(newSession()).actions,"clinic-operator"),false);
 a.equal(require("./clinic.cjs").ids.includes("clinic-operator"),false);
});
