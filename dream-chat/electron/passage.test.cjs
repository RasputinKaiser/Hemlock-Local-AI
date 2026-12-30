"use strict";
const test=require("node:test"),a=require("node:assert/strict"),{spawnSync}=require("node:child_process");
const {join}=require("node:path");
const {checkPassage,comparePassage,passageSchema,exampleWindow,checkWindow}=require("../src/station/editWindow.js");
const maple=require("../src/station/mapleWindow.json");
const example=(through=1)=>({schema:passageSchema,plan:exampleWindow(),name:"Draft",through});
const query=(through,strength=0.4,name="Passage A")=>({schema:passageSchema,plan:{...maple,strength},name,through});
const go=(raw,extras=[])=>{
 const s=spawnSync(process.execPath,[join(__dirname,"../scripts/check-passage.cjs"),...extras],{input:raw,encoding:"utf8",windowsHide:true,timeout:10000});
 a.equal(s.stderr,"");a.equal(s.signal,null);a.equal(s.stdout.trim().split("\n").length,1);
 return [s.status,JSON.parse(s.stdout)];
};
test("through includes the boundary and never assumes an endpoint",()=>{
 const table=[0,40,41,43,44,447].map(n=>checkPassage(query(n)));
 a.deepEqual(table.map(v=>v.answer),["no","no","unknown","unknown","yes","yes"]);
 for(const v of table){
   a(v.ok&&!v.nativeRun&&!v.approved);a.equal(v.firstPossible,41);a.equal(v.firstCertain,44);
   a.equal(v.unchangedSteps,41);a.equal(v.comparison,null);
 }
 a.equal(checkPassage(query(41,0.4,"Requested callback")).answer,"yes");
 a.equal(checkPassage(query(7,0.55,"Requested callback")).answer,"no");
 a.equal(checkPassage(query(8,0.55,"Requested callback")).answer,"yes");
});
test("checks include supplied rows after an earlier target window",()=>{
 const v=example(3);
 const draft=v.plan.cases[0];
 draft.window=[0,1];
 a.equal(checkWindow(v.plan).cases[0].firstPossible,null);
 const r=checkPassage(v);
 a.equal(r.firstCertain,2);a.equal(r.answer,"yes");a.deepEqual(r.limit.possible,{at:2,strength:0.2999});
 const q=checkPassage({...v,through:1});
 a.equal(q.answer,"no");a.equal(q.limit.possible.at,0);
});
test("null, onset, exact tie and unobserved rival never become a false decisive answer",()=>{
 const packet=example(1),d=packet.plan.cases[0];
 d.rows[0].known=[[2,1]];d.rows[0].rest=[0.2,1];
 const r=checkPassage(packet);
 a.deepEqual([r.firstPossible,r.firstCertain,r.answer,r.limit.certain],[0,2,"unknown",null]);
 for(const [s,choice] of [[0,"no"],[0.1998,"no"],[0.1999,"unknown"],[0.5,"unknown"]]){
    packet.plan.strength=s;a.equal(checkPassage(packet).answer,choice);
 }
 const v=query(45,0.07),a1=checkPassage(v);
 a.deepEqual([a1.firstPossible,a1.firstCertain,a1.answer],[44,null,"unknown"]);
 a.equal(checkPassage(query(162,0,"Missed refrain")).unchangedSteps,163);
});
test("reject wrong record, invalid step, malformed plan and path-like parameters",()=>{
 for(const [change,code] of [[{schema:0},"INPUT"],[{plan:null},"PLAN"],[{name:"draft"},"DRAFT"],
   [{path:"file"},"INPUT"],[{through:.5},"STEP"],[{through:true},"STEP"],[{through:"3"},"STEP"],
   [{through:4},"STEP"],[{through:-1},"STEP"],[{report:null},"REPORT"],[{report:{command:"test"}},"REPORT"]]){
   const v=checkPassage({...example(),...change});a(!v.ok&&!v.nativeRun&&!v.approved);a.equal(v.code,code);
 }
 const p=example();p.plan.cases[1].bounds[1][0]=3;
 const v=checkPassage(p);a.deepEqual([v.code,v.issue,v.case,v.at],["PLAN","ORDER",1,1]);
});
test("decision and numbers are judged independently",()=>{
 const q=example(2),good={firstPossible:2,firstCertain:2,answer:"yes"};
 for(const [e,b,d] of [[{},true,true],[{firstCertain:null},false,true],[{answer:"unknown"},true,false],[{firstPossible:0,answer:"no"},false,false]]){
   const report={...good,...e},v=comparePassage(q,JSON.stringify(report));
   a.deepEqual(v.comparison,{matches:b&&d,boundsMatch:b,answerMatches:d});
   a.deepEqual(v,checkPassage({...q,report}));
 }
 for(const x of [{firstCertain:4},{firstPossible:-1},{firstCertain:"2"},{firstCertain:0.1},{answer:true},{extra:0}]){
   a.equal(comparePassage(q,JSON.stringify({...good,...x})).code,"REPORT");
 }
 a.equal(comparePassage(q,'{"answer":"yes","ans\\u0077er":"yes","firstPossible":2,"firstCertain":2}').code,"BAD_JSON");
 a.equal(comparePassage(q,"x".repeat(1025)).code,"TOO_LARGE");
});
test("bounded independent prefix calculation agrees on every step of mixed tables",()=>{
 let state=209173;
 const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)%11)/10;
 for(let k=0;k<80;k++){
   const q=example();
   const bounds=Array.from({length:13},(_,i)=>{
     const a=rand(),b=rand();return [i,Math.min(a,b),rand()<.4?null:Math.max(a,b)];
   });
   q.plan.cases[0]={name:"Draft",window:[3,6],length:13,bounds};
   q.plan.strength=rand();
   for(let i=0;i<bounds.length;i++){
     const p=bounds.slice(0,i+1),s=q.plan.strength;
     const expected=p.some(([,l,h])=>h!==null&&s>h)?"yes":s>0&&p.some(([,l])=>s>=l)?"unknown":"no";
     const v=checkPassage({...q,through:i});
     a.equal(v.answer,expected);
     a.equal(v.limit.possible.strength,Math.min(...p.map(x=>x[1])));
   }
 }
});
test("public stdin entry point separates errors from disagreed reports",()=>{
 const q=example(),other={...q,report:{answer:"yes",firstPossible:2,firstCertain:2}};
 a.deepEqual(go(JSON.stringify(q)),[0,checkPassage(q)]);
 a.deepEqual(go(JSON.stringify(other)),[3,checkPassage(other)]);
 other.report.answer="no";a.deepEqual(go(JSON.stringify(other)),[0,checkPassage(other)]);
 for(const [body,args,code] of [['{"through":0,"through":0}',[],"BAD_JSON"],["{}",["file"],"STDIN_ONLY"],[Buffer.from([255]),[],"BAD_JSON"],
    [".".repeat(264193),[],"TOO_LARGE"],["{}",[],"INPUT"]]){
   const [status,value]=go(body,args);a.equal(status,2);a.equal(value.code,code);a.equal(value.schema,passageSchema);
 }
});

test("a rounded decimal or underflow cannot impersonate an integer step",()=>{
 const packet=example(2);
 for(const spelling of ["2.0000000000000001","2e0","1e-500","-0"]){
   const pasted='{"answer":"yes","firstCertain":2,"first\\u0050ossible":'+spelling+'}';
   a.equal(comparePassage(packet,pasted).code,"BAD_JSON");
   for(const body of [JSON.stringify(packet).replace('"through":2','"through":'+spelling),
     JSON.stringify(packet).slice(0,-1)+',"report":'+pasted+'}']){
     const [status,v]=go(body);a.equal(status,2);a.equal(v.code,"BAD_JSON");
   }
 }
});
