"use strict";
const {test}=require("node:test"),a=require("node:assert/strict"),{createHash}=require("node:crypto");
const {validate,review}=require("./clinic_review.cjs"),{createClinicSession}=require("./clinic.cjs");
const fixture=()=>{
 const pin="d".repeat(64);
 const p={index:1,token:111,shift:1.75,protect:"none",prediction:"Scripted hypothesis"};
 const decision={decision:"replay",reason:"Fixture only"};
 const calls=[],s=createClinicSession({rootId:"mock-review",permissions:["readClinic","proposeClinic"],clinic:{handle:(k,v)=>k==="model.propose"?{status:"projected",projectedBefore:12,projectedAfter:11,norm:0.3}:{k}}});
 for(const [command,input] of [["model.case",{}],["model.tokens",{start:-1,count:3}],["model.propose",p],["model.decide",decision]])
    calls.push({command,input,reply:s.dispatch({command,input})});
 const shared={request:"Test only",original:{text:"🌿 red",stop:"limit",tokens:[10,12,13]},diagnosis:"Test hypothesis",
    calls,decision:decision.decision,reason:decision.reason,candidate:{...p,norm:0.3,projectedBefore:12,projectedAfter:11,sha256:pin},
    controls:[{name:"Same",identical:true,firstDifference:null},{name:"Changed",identical:false,firstDifference:0}],
    verdict:"Simulated only",caveat:"No model invoked"};
 return {schema:"hemlock.clinic.review.v1",label:"Scripted fixture",actor:"mock",transport:"test",scope:"no deployment",
   cases:[{...shared,id:"short",edited:{text:"🌿 blue",stop:"eos",tokens:[10,11,151645]}},
          {...shared,id:"failed",edited:null,calls:calls.slice(0,2),decision:null,reason:null,candidate:null,controls:[]}],
   sourcePins:{source:pin}};
};
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const admit=v=>{const b=Buffer.from(JSON.stringify(v));return validate(b,hash(b));};
test("A scripted review fixture binds the exact proposal, denial, decision, token fork and independent Unicode text fork",()=>{
 const d=admit(fixture());a.equal(d.cases[0].calls[1].reply.code,"INVALID_INPUT");
 a.deepEqual(d.cases[0].observed,{firstDifference:1,originalID:12,editedID:11,firstTextDifference:2,sameStop:false,requestedByAgent:true,position:{index:1,originalID:12,editedID:11,relation:"at"},forecast:{before:true,after:true,both:true,sameHistory:true}});
 a.equal(d.cases[1].observed,null);a.equal(d.cases[1].candidate,null);
 a.deepEqual(d.cases[0].controls.map(x=>x.firstDifference),[null,0]);
});
test("An identical trajectory, a strict prefix and a rejected replay recommendation remain distinguishable",()=>{
 const d=fixture(),r=d.cases[0];
 r.edited=structuredClone(r.original);a.equal(admit(d).cases[0].observed.firstDifference,null);
 r.edited.tokens.pop();const o=admit(d).cases[0].observed;a.equal(o.editedID,null);a.equal(o.firstDifference,2);
 r.decision="reject";r.calls.at(-1).input.decision="reject";a.throws(()=>admit(d),/Replay not committed/);
});
test("Replay positions distinguish a changed history, delayed differences, no effect and an unreached proposed index",()=>{
 const d=fixture(),r=d.cases[0];
 for(const [tokens,relation] of [[[15,13,14],"before"],[[10,12,19],"after"],[[10,12,13],"same"],[[10],"outside"]]){
    r.edited.tokens=tokens;
    const x=admit(d).cases[0].observed.position;
    a.equal(x.relation,relation);a.equal(x.editedID,tokens[1]??null);
 }
});
test("Only the latest successfully submitted projection is eligible, despite older proposals or repeated claims",()=>{
 const d=fixture(),r=d.cases[0],proposal=r.calls.at(-2);
 const later=structuredClone(proposal);later.input.token=122;
 r.calls.splice(-1,0,later);
 a.throws(()=>admit(d),/latest accepted proposal/);
 r.candidate.token=122;
 a.deepEqual(admit(d).cases[0].binding,{acceptedProposals:2,proposalCall:4,decisionCall:5});
 r.calls.splice(-1,0,{command:"propose",input:proposal.input,reply:{ok:false,code:"INVALID_REQUEST",value:null}});
 a.deepEqual(admit(d).cases[0].binding,{acceptedProposals:2,proposalCall:4,decisionCall:6});
 for(const [k,value] of [["norm",.4],["projectedBefore",99],["projectedAfter",93],["status","denied"]]){
   const mutated=structuredClone(d);mutated.cases[0].calls[3].reply.value[k]=value;
   a.throws(()=>admit(mutated),/Projection/);
 }
});
test("Uncommitted replays, unaccepted requests and success after a decision are rejected",()=>{
 for(const change of [r=>r.calls.pop(),r=>r.calls.splice(2,1),r=>r.calls.push(structuredClone(r.calls[0])),
    r=>r.calls.push(structuredClone(r.calls.at(-2))),r=>r.calls.at(-1).reply={ok:false,code:"INVALID_REQUEST",value:null},
    r=>{r.decision="abstain";r.calls.at(-1).input.decision="abstain";}]){
   const f=fixture();change(f.cases[0]);a.throws(()=>admit(f));
 }
 const d=fixture();d.cases[0].calls.push({command:"decide",input:{},reply:{ok:false,code:"INVALID_REQUEST",value:null}});
 a.equal(admit(d).cases[0].binding.decisionCall,4);
});
test("A wrong projection is measurable evidence. Mismatches do not disappear and missing IDs never score as correct",()=>{
 const d=fixture(),r=d.cases[0];
 r.original.tokens[1]=100;
 a.deepEqual(admit(d).cases[0].observed.forecast,{before:false,after:true,both:false,sameHistory:true});
 r.original.tokens[1]=12;r.edited.tokens[1]=77;
 a.deepEqual(admit(d).cases[0].observed.forecast,{before:true,after:false,both:false,sameHistory:true});
 r.edited.tokens=[10];a.deepEqual(admit(d).cases[0].observed.forecast,{before:true,after:null,both:null,sameHistory:false});
 r.edited.tokens=[40,11];a.deepEqual(admit(d).cases[0].observed.forecast,{before:true,after:true,both:true,sameHistory:false});
 r.original.tokens[1]=9;r.edited.tokens[1]=8;
 a.deepEqual(admit(d).cases[0].observed.forecast,{before:false,after:false,both:false,sameHistory:false});
});
test("A bare propose or decide stays a literal refusal, even if the arguments would otherwise be legal",()=>{
 const d=fixture(),failure=d.cases[1];let n=0;
 const session=createClinicSession({rootId:"fixture",permissions:["readClinic","proposeClinic"],clinic:{handle(){n++;return {};}}});
 for(const item of d.cases[0].calls.slice(-2)){
    const command=item.command.slice(6),input=item.input;
    const reply=session.dispatch({command,input});a.equal(reply.code,"INVALID_REQUEST");
    failure.calls.push({command,input,reply});
 }
 const r=admit(d).cases[1];a.deepEqual(r.calls.slice(-2).map(x=>x.command),["propose","decide"]);
 a.equal(n,0);a.equal(r.candidate,null);a.equal(r.decision,null);a.equal(r.observed,null);
 failure.calls.at(-1).reply={ok:true,code:"OK",value:{}};a.throws(()=>admit(d),/Unsupported/);
});
test("Evidence digest, duplicate keys, type, model limits, conflicting controls and unbound decisions fail closed",()=>{
 const bytes=Buffer.from(JSON.stringify(fixture()));a.throws(()=>validate(bytes,"a".repeat(64)),/Unverified/);
 const other=Buffer.from('{"schema":"unused",'+bytes.toString().slice(1));a.throws(()=>validate(other,hash(other)),/Duplicate key/);
 for(const edit of [d=>d.cases[1].id="short",d=>d.sourcePins={},d=>d.sourcePins.source="bad",d=>d.cases[0].candidate.prediction="changed",
   d=>d.cases[0].candidate.norm=-1,d=>d.cases[0].candidate=null,d=>d.cases[0].decision="reject",
   d=>d.cases[0].edited.tokens=[-1],d=>d.cases[0].controls[0].firstDifference=1,
   d=>d.cases[0].calls[0].input.path="x",d=>d.cases[0].calls[0].reply.value="x".repeat(12000),
   d=>d.cases[1].calls[1].reply.value=1,d=>d.cases[0].controls.push(d.cases[0].controls[0])]){
    const f=fixture();edit(f);a.throws(()=>admit(f));
 }
});
test("No fixture becomes desktop evidence by validation or by supplying a path",()=>{
 const f=admit(fixture()),d=review({path:"other",fixture:f});a.notEqual(f.reviewSha256,d.reviewSha256);
 a.ok(["pending","verified"].includes(d.status));if(d.status==="verified")a.notEqual(d.actor,"mock");
});
