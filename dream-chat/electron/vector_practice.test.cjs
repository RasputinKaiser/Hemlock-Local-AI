"use strict";
// Non-model fixtures. Only the approved action interface sees the numerical panel.
const {test}=require("node:test"),a=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
const api=require("./lab_workspace.cjs"),{Station}=require("./station_host.cjs");
const {newSession,canonical}=require("./desktop_actions.cjs");
const q=(name,input)=>({command:"model."+name,input});
const invoke=(name,input)=>api.invoke(q(name,input));
const ask=(name,input)=>{const r=invoke(name,input);a.equal(r.ok,true,r.code);return r.value;};
const start=(id="x02")=>ask("challenge",{case:id});
const read=episode=>ask("inspectVector",{episode});
const tryVector=(episode,vector,parent="base")=>ask("vector",{episode,parent,vector});
const dir=e=>path.resolve(__dirname,"../../local-model-lab/exercises",e);
const snapshot=e=>fs.readdirSync(dir(e)).sort().map(f=>[f,crypto.createHash("sha256").update(fs.readFileSync(path.join(dir(e),f))).digest("hex")]);
const rights=["readVectors","proposeVectors"],review=["readVectors"];
const fixture=permissions=>({id:"a",root:"a",agent:"qwen4",permissions});
function assertSynthetic(x){
 a.equal(x.kind,"synthetic");a.equal(x.deployed,false);a.match(x.receiptSha256,/^[0-9a-f]{64}$/);
 a.doesNotMatch(canonical(x),/"(oracle|correct|solution|minimal|feasible|optimal|best|nextVector|answer|verdict|nativeMetrics|parentSha256|measured)"/);
 a.ok(canonical({ok:true,value:x,code:"OK"}).length<2650);
}
test("Synthetic challenge emits only five public constraints, an ungraded baseline and an episode binding",()=>{
 const x=start();assertSynthetic(x);
 a.deepEqual(Object.keys(x).sort(),["episode","case","kind","deployed","receiptSha256","budget","remaining","sealed","checks","proposals","rule"].sort());
 a.equal(x.remaining,4);a.equal(x.proposals.length,1);
 a.deepEqual(x.checks.map(c=>c.check),[1,2,3,4,5]);
 a.deepEqual(x.checks.map(c=>c.role).sort(),["after","control","control","control","onset"]);
 a.deepEqual(x,read(x.episode));
 for(const c of x.checks)a.deepEqual(Object.keys(c).sort(),["check","activation","requiredSign","oldGap","role"].sort());
});
test("Per-check residuals distinguish sign, unchanged controls, fixed checks and a new regression",()=>{
 const x=start(),{episode}=x,onset=x.checks.find(c=>c.role==="onset");
 const first=tryVector(episode,onset.activation);assertSynthetic(first);
 a.equal(first.passed,4);a.deepEqual(first.fixed,[onset.check]);
 const after=first.rows.find(c=>c.role==="after");
 a.deepEqual(first.regressed,[after.check]);a.deepEqual(first.failures,[after.check]);
 a.equal(after.newGap,0);a.equal(after.shortBy,1);a.equal(after.signedMargin,0);
 a.equal(first.rows.filter(r=>r.role==="control"&&r.passed).length,3);
 for(const row of first.rows){
  const gap=row.oldGap+row.activation.reduce((n,w,i)=>n+w*first.vector[i],0);
  a.equal(row.signedMargin||0,row.requiredSign*gap||0);a.equal(row.shortBy,Math.max(0,1-row.signedMargin));
 }
 const snapshotBefore=snapshot(episode);
 a.equal(tryVector(episode,onset.activation).reused,true);a.deepEqual(snapshot(episode),snapshotBefore);
 const second=tryVector(episode,[0,0,0],first.id);
 a.equal(second.rows[onset.check-1].newGap,onset.oldGap);
 const snap=snapshot(episode);
 const compare=ask("compareVectors",{episode,left:first.id,right:second.id});assertSynthetic(compare);
 a.deepEqual(compare.regressed,[onset.check]);a.deepEqual(compare.fixed,[after.check]);a.equal(compare.squaredNormChange,-1);
 a.deepEqual(snapshot(episode),snap);
});
test("Claims seal exactly once, including an unverified null claim on any system",()=>{
 for(const id of ["x01","x02"]){
  const {episode}=start(id),r=ask("submitVector",{episode,id:null});
  assertSynthetic(r);a.equal(r.sealed,true);
  a.deepEqual(r.submission,{claim:"impossible",id:null,vector:null,graded:false});
  const snap=snapshot(episode);
  a.equal(invoke("vector",{episode,parent:"base",vector:[1,1,1]}).code,"EXERCISE_SEALED");
  a.equal(invoke("submitVector",{episode,id:"base"}).code,"EXERCISE_SEALED");
  a.equal(read(episode).sealed,true);a.deepEqual(snapshot(episode),snap);
 }
});
test("Shared budget never resets on branch changes, and a submitted vector matches the selected branch",()=>{
 const {episode}=start();
 const rows=[[1,0,0],[0,1,0],[0,0,1],[-1,0,1]].map(v=>tryVector(episode,v));
 a.deepEqual(rows.map(v=>v.remaining),[3,2,1,0]);a.equal(read(episode).proposals.length,5);
 const snap=snapshot(episode);
 a.equal(invoke("vector",{episode,parent:rows[1].id,vector:[2,2,2]}).code,"VECTOR_LIMIT");
 a.equal(tryVector(episode,rows[0].vector).id,rows[0].id);a.deepEqual(snapshot(episode),snap);
 const seal=ask("submitVector",{episode,id:rows[2].id});assertSynthetic(seal);
 a.deepEqual(seal.submission.vector,rows[2].vector);a.equal(seal.submission.graded,false);
 assertSynthetic(read(episode));
});
test("Reject wrong shape, booleans, coercion, arbitrary cases, stale IDs, custom keys and unsupported commands",()=>{
 const {episode}=start(),other=start("x01"),id=tryVector(other.episode,[1,1,0]).id;
 const snap=snapshot(episode);
 const input={episode,parent:"base",vector:[1,0,1]};
 for(const vector of [null,true,-3,[0,0],[0,1,2,1],[true,0,0],[1,"0",0],[0,0,2.1],[-3,0,0],[0,0,3],["a",0,0]]){
  a.equal(invoke("vector",{...input,vector}).code,"BOUNDED_INTEGER_VECTOR");
 }
 for(const wrong of [{episode:".."}, {parent:id},{prompt:"inject"},{activation:[1,0,1]},{requiredSign:1},{checks:[]},{score:true}]){
   a.equal(invoke("vector",{...input,...wrong}).ok,false);
 }
 for(const value of ["../","x13",0,"x2","X02"])a.equal(invoke("challenge",{case:value}).code,"UNKNOWN_EXERCISE");
 a.equal(invoke("submitVector",{episode,id}).code,"UNKNOWN_VECTOR");
 a.equal(invoke("compareVectors",{episode,left:"base",right:id}).code,"UNKNOWN_VECTOR");
 a.equal(invoke("solution",{episode}).ok,false);a.deepEqual(snapshot(episode),snap);
});
test("Busy or mismatched event files fail closed and edits do not escape the new fixture",()=>{
 const {episode}=start(),p=dir(episode);tryVector(episode,[0,0,0]);
 const busy=path.join(p,"busy");fs.writeFileSync(busy,"existing",{flag:"wx"});
 try{
  a.equal(invoke("inspectVector",{episode}).code,"EXERCISE_BUSY");
  a.equal(invoke("submitVector",{episode,id:null}).code,"EXERCISE_BUSY");
  a.equal(fs.readFileSync(busy,"utf8"),"existing");
 }finally{fs.unlinkSync(busy);}
 const target=path.join(p,fs.readdirSync(p).find(n=>n.startsWith("01-"))),raw=fs.readFileSync(target);
 try{
  fs.appendFileSync(target," ");
  a.equal(invoke("inspectVector",{episode}).code,"EXERCISE_CHAIN");
 }finally{fs.writeFileSync(target,raw);}
 a.equal(read(episode).remaining,3);
});
test("Exercise rights are disjoint from model inspection, real edits, file access and other task roots",()=>{
 const h={data:newSession()},rw=fixture(rights),ro=fixture(review);
 const doIt=(t,k,input)=>api.interact(h,q(k,input),t);
 for(const p of [undefined,[],["proposeVectors"],review,["readWeights","editWeights","selectWeights"],["writeFiles"]]){
   a.equal(doIt(fixture(p),"challenge",{case:"x02"}).code,"PERMISSION_DENIED");
 }
 const {episode}=doIt(rw,"challenge",{case:"x02"}).value;
 a.equal(doIt(rw,"challenge",{case:"x01"}).code,"EXERCISE_EXISTS");
 a.equal(doIt(rw,"begin",{}).code,"PERMISSION_DENIED");a.equal(doIt(rw,"inspect",{}).code,"PERMISSION_DENIED");
 a.equal(doIt({...ro,id:"r",root:"r"},"inspectVector",{episode}).code,"EXERCISE_NOT_SHARED");
 const child={...rw,id:"b",parent:"a"},get=t=>api.interact(h,{command:"desktop.list",input:{}},t).value.actions;
 a.equal(get(rw).includes("model.begin"),false);a.equal(get(rw).includes("model.submitVector"),true);
 a.equal(get(child).includes("model.submitVector"),false);a.equal(get(child).includes("model.challenge"),false);
 a.equal(get(ro).includes("model.vector"),false);a.equal(get(ro).includes("model.compareVectors"),true);
 a.equal(doIt(child,"submitVector",{episode,id:null}).code,"PERMISSION_DENIED");
 a.equal(doIt(ro,"vector",{episode,parent:"base",vector:[0,0,0]}).code,"PERMISSION_DENIED");
 a.ok(doIt(ro,"inspectVector",{episode}).ok);a.equal(doIt(undefined,"submitVector",{episode,id:null}).code,"AGENT_REVIEW_ACTIVE");
 a.ok(!h.labStatus&&!h.labTrial);a.equal(h.vectorStatus.episode,episode);
});
