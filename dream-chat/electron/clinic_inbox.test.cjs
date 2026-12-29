"use strict";
const test=require("node:test"),a=require("node:assert/strict"),crypto=require("node:crypto");
const {admit,MAX}=require("./clinic_inbox.cjs");
const {example,denied,command}=require("./clinic_inbox.fixture.cjs");
const bytes=t=>Uint8Array.from(Buffer.from(t)).buffer;
const hash=b=>crypto.createHash("sha256").update(Buffer.from(b)).digest("hex");
const wrap=b=>({bytes:b,sha256:hash(b)});
const send=t=>admit(wrap(bytes(t)));
const check=d=>send(JSON.stringify(d));
const changed=(edit,init=example)=>{const d=init();edit(d);return check(d);};
const reject=r=>{a.equal(r.accepted,false);a.deepEqual(Object.keys(r).sort(),["accepted","code","reason"]);};
test("Simulated replay exposes first token and Unicode text fork, separate holdouts and claimed outcome only",()=>{
 const out=check(example());a.ok(out.accepted,JSON.stringify(out));a.equal(out.kind,"local-report");a.equal(out.provenance,"unverified");
 a.equal(out.row.observed.firstDifference,1);a.equal(out.row.observed.firstTextDifference,2);
 a.deepEqual(out.row.binding,{acceptedProposals:1,proposalCall:1,decisionCall:2});
 a.equal(out.checks.preservation,1);a.equal(out.checks.firstMatched,true);
 a.equal(out.checks.blocks.length,0);a.equal(out.row.edited.text,"🌿 blue.");
 a.equal(out.status,"Needs independent prose review");
});
test("No command, malformed fence, abstain and rejected proposal retain separate meanings",()=>{
 const d=denied();const r=check(d);a.ok(r.accepted);a.equal(r.row.decision,null);a.equal(r.row.calls.length,12);
 a.equal(r.row.calls[0].input,null);a.equal(r.row.calls[0].reply.code,"ONE_JSON_COMMAND_REQUIRED");
 for(const decision of ["abstain","reject"]){
   d.decision=decision;d.agentDecision={decision,reason:"Synthetic decision."};
   d.replies[11]=command("model.decide",d.agentDecision,{recorded:decision});
   const x=check(d);a.ok(x.accepted);a.equal(x.row.decision,decision);a.equal(x.row.edited,null);a.equal(x.row.observed,null);
 }
 d.replies=[];d.requests=0;d.decision="no-valid-decision";d.agentDecision=null;d.diagnosis="";
 a.ok(check(d).accepted);
});
test("Digest, raw bytes and top-level shape are mandatory. No path or scanner capability",()=>{
 const w=wrap(bytes(JSON.stringify(example())));
 a.equal(admit({...w,sha256:w.sha256.toUpperCase()}).accepted,true);
 for(const x of [null,{},[],{path:"review.json",sha256:w.sha256},{...w,path:"review.json"},{...w,sha256:"x".repeat(64)},
    {...w,bytes:Buffer.from(w.bytes)},{...w,bytes:"review.json"},{...w,bytes:new SharedArrayBuffer(70)},
    {...w,sha256:"0".repeat(64)},wrap(new ArrayBuffer(0)),wrap(new ArrayBuffer(MAX+1))])reject(admit(x));
 const dirty=Uint8Array.from(new Uint8Array(w.bytes));dirty[7]^=1;
 a.equal(admit({...w,bytes:dirty.buffer}).code,"DIGEST_MISMATCH");
 reject(admit(wrap(new Uint8Array([0xc2]).buffer)));
});
test("Duplicate, nested injection keys, nonfinite values, oversized and malformed files remain inert",()=>{
 const s=JSON.stringify(example());for(const text of ["",s+" extra",s.replace('"promotion":false','"promotion":true,"p\\u0072omotion":false'),
   s.replace('"projectedBefore":12','"__proto__":{},"projectedBefore":12'),s.replace('"norm":0.3','"norm":1e999'),
   "[".repeat(26)+"]".repeat(26),'"'+"a".repeat(MAX)+'"'])reject(send(text));
 for(const edit of [x=>x.promotion=true,x=>x.requests=11,x=>x.holdouts=["PRIVATE"],x=>x.source="fake",x=>x.before.tokens.push(-1),
    x=>x.edited.stop="interrupt",x=>x.request="secret\n".repeat(1024),x=>x.diagnosis="bad\u0000",x=>x.request="\ud800",
    x=>x.replies[0].reply.value.hidden={"constructor":{}}])reject(changed(edit));
 const result=send('{"secret payload":');
 a.ok(!JSON.stringify(result).includes("secret payload"));
});
test("A replay needs a bound proposal and explicit final replay commit",()=>{
 for(const edit of [x=>x.agentDecision=null,x=>x.decision="reject",x=>x.edited=null,x=>x.candidate="",x=>x.projection.norm=0.11,
   x=>x.proposal.token=8,x=>x.replies[1].reply.value.recorded="reject",x=>x.replies[0].submitted.command="propose",
   x=>x.replies[0].reply.ok=false,x=>x.replies[1].submitted.input.reason="Other",x=>x.replies.reverse(),
   x=>{x.replies.push(denied().replies[0]);x.requests++;},
   x=>{const p=structuredClone(x.replies[0]);p.submitted.input.shift=2;p.reply.value.attempt=2;p.reply.value.remaining=0;x.replies.splice(1,0,p);x.requests++;}])reject(changed(edit));
 for(const edit of [x=>x.decision="replay",x=>x.edited=example().before,x=>x.proposal=example().proposal,x=>x.agentDecision={decision:"reject",reason:"X"}])reject(changed(edit,denied));
});
test("Declared flags, first difference, controls and forecast must agree, with genuine misses preserved",()=>{
 for(const edit of [x=>x.status="Hold",x=>x.blocks.push("forecast miss"),x=>x.predictionMatched=false,
    x=>x.actualFirstChange=0,x=>x.controls[0].identical=false,x=>x.controls[1].firstDifference=1,
    x=>x.controls[3].name="hold2",x=>x.controls.pop(),x=>x.editedScore.complete=false,x=>x.editedScore.longestRun=5,
    x=>x.editedScore.similarSequences.push({}),x=>x.originalScore.longestRun=0])reject(changed(edit));
 const held=changed(x=>{x.edited.tokens[0]=91;x.status="Hold";x.actualFirstChange=0;x.predictionMatched=false;
   x.controls[3].identical=false;x.controls[3].firstDifference=2;x.blocks=["forecast miss","control changed"];});
 a.ok(held.accepted);a.equal(held.row.observed.forecast.sameHistory,false);a.equal(held.checks.firstMatched,false);
 a.deepEqual(held.checks.blocks,["forecast miss","control changed"]);
});
test("An unchanged generation, a shorter generation and identical IDs with changed stop are representable",()=>{
 const h=changed(x=>{x.edited=structuredClone(x.before);x.editedScore=structuredClone(x.originalScore);
   x.predictionMatched=false;x.actualFirstChange=null;x.status="Hold";x.blocks=["forecast miss","cycle remains"];});
 a.ok(h.accepted);a.equal(h.row.observed.firstDifference,null);
 const m=changed(x=>{x.edited.tokens=[10];x.predictionMatched=false;x.status="Hold";x.blocks=["forecast miss","control changed"];x.controls[2].identical=false;});
 a.ok(m.accepted);a.equal(m.row.observed.forecast.after,null);a.equal(m.row.controls[2].firstDifference,null);
});
test("Literal sentence counts preserve intended copies, punctuation, intervening sentences and an incomplete ending",()=>{
 const held=changed(x=>{
   x.before.text="Again! Again! He left. Again!\n\nAgain.";
   x.edited.text="Again! Again!\n\nAgain. Again. Again. Again";
   x.editedScore.complete=false;x.blocks=["ending incomplete"];x.status="Hold";
 });
 a.ok(held.accepted);
 a.deepEqual(held.checks.literal,[{text:"Again!",before:3,after:2},{text:"Again.",before:1,after:3}]);
 const solo=changed(x=>{x.before.text="Echo. Echo. Echo";},denied);
 a.deepEqual(solo.checks.literal,[{text:"Echo.",before:2,after:null}]);
});
test("The observed token neighborhood and replay forecast must derive from the supplied passage and proposal",()=>{
 const put=cmd=>changed(d=>{d.replies.splice(1,0,cmd);d.requests++;});
 a.ok(put(command("model.tokens",{start:1,count:1},{columns:["index","id","piece"],rows:[[1,12," red"]]})).accepted);
 a.ok(put(command("model.outcome",{},example().projection)).accepted);
 for(const c of [command("model.tokens",{start:1,count:1},{columns:["index","id","piece"],rows:[[1,13," red"]]}),
  command("model.measure",{index:1},{index:1,emitted:81}),command("model.outcome",{},{status:"no proposal"}),
  command("model.case",{},{text:"another report"})])reject(put(c));
});
test("Operator-provided bytes never become agent tools or a notebook, and text is inert",()=>{
 const r=changed(x=>{x.diagnosis="<img onerror='X'>";x.request="secret example prompt for this local check";});
 a.ok(r.accepted);a.equal(r.row.diagnosis,"<img onerror='X'>");
 const desktop=require("./desktop_actions.cjs"),state=desktop.newSession();
 a.equal(Object.hasOwn(desktop.list(state).actions,"clinic-inbox"),false);
 a.ok(!JSON.stringify(state).includes("secret example"));
 a.ok(!require("./clinic.cjs").ids.includes("clinic-inbox"));
});
