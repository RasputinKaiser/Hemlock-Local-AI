"use strict";
const {test}=require("node:test"),a=require("node:assert/strict"),crypto=require("node:crypto");
const fs=require("node:fs"),path=require("node:path");
const api=require("./lab_workspace.cjs");
const {DeskPool}=require("./desk_pool.cjs");
const {newSession}=require("./desktop_actions.cjs");
const q=(k,input={})=>({command:"model."+k,input});
const raw=(k,input)=>api.invoke(q(k,input));
const ask=(k,input)=>{const x=raw(k,input);a.equal(x.ok,true,x.code);return x.value;};
const make=()=>ask("begin").trial;
const request=(trial,mode="target",parent="base",strength=1)=>({trial,mode,parent,strength,intent:"Protect intentional refrains",prediction:{advanceWins:6,retainWins:6}});
const testOne=(trial,id)=>ask("test",{trial,id});
test("Model Lab checks the full vocabulary and telemetry against real base receipts",()=>{
 const trial=make(),o=ask("observe",{trial}),e=ask("evidence",{trial,id:"base"}),x=ask("xray",{trial,id:"base"});
 a.equal(o.rows.length,16);a.equal(o.metrics.fullWins,2);a.equal(o.metrics.eosCount,12);
 a.equal(x.blocked.length,6);a.ok(x.pairOnly.length);a.equal(x.rows.length,16);
 a.equal(e.measured,true);a.equal(e.nativeMetrics.retainWins,4);a.equal(e.firstMatches,16);
 a.equal(e.childSha256,ask("inspect").parentSha256);a.equal(e.prose.length,4);
 a.ok(ask("read",{trial,id:"base",case:"tins"}).case.text.length>100);
});
test("Write exact disjoint FP16 patches, projected and native results separate",()=>{
 const trial=make();
 for(const [mode,n] of [["target",3],["reverse",1],["sham",2]]){
   const c=ask("propose",request(trial,mode)),id=c.id;
   a.equal(raw("branch",{trial,id}).code,"TEST_FIRST");
   const t=testOne(trial,id),e=ask("evidence",{trial,id}),x=ask("xray",{trial,id});
   a.equal(t.forecast.advanceWins,6);a.equal(e.nativeMetrics.fullWins,n);
   a.equal(x.disagreements.length,mode==="reverse"?1:0);a.equal(e.measuredArm,mode);
   a.equal(e.candidateSha256,c.candidateSha256);a.equal(t.metrics.changedRows,2);
   const bytes=fs.readFileSync(path.join(__dirname,"../../local-model-lab/trials",trial,id+".f16"));a.equal(bytes.length,8192);
   c.rows.forEach((r,i)=>a.equal(crypto.createHash("sha256").update(bytes.subarray(4096*i,4096*(i+1))).digest("hex"),r.afterSha256));
   const both=ask("compare",{trial,left:"base",right:id});
   a.equal(both.left.id,"base");a.equal(both.right.id,id);a.equal(both.delta.fullWins,t.metrics.fullWins-2);
 }
});
test("Half plus half rounds differently and never inherits full-strength native evidence",()=>{
 const trial=make(),one=ask("propose",request(trial)),half=ask("propose",request(trial,"target","base",.5));
 a.equal(raw("propose",request(trial,"target",half.id,.5)).code,"TEST_PARENT_FIRST");testOne(trial,half.id);
 const twice=ask("propose",request(trial,"target",half.id,.5));testOne(trial,twice.id);
 a.notEqual(twice.candidateSha256,one.candidateSha256);
 a.equal(ask("evidence",{trial,id:twice.id}).measured,false);
 a.equal(raw("read",{trial,id:twice.id,case:"chalk"}).code,"NO_NATIVE_MEASUREMENT");
 a.equal(raw("propose",request(trial,"target",twice.id)).code,"DEPTH_LIMIT");
 for(const c of [half,twice])a.equal(ask("branch",{trial,id:c.id}).active,c.id);
 for(const c of [half.id,"base"])a.equal(ask("rollback",{trial}).active,c);
 a.equal(raw("rollback",{trial}).code,"AT_BASE");
});
test("A later native witness binds only to the exact half proposal and composed case",()=>{
 const trial=make(),c=ask("propose",request(trial,"target","base",.5));
 testOne(trial,c.id);const half=ask("evidence",{trial,id:c.id});
 a.equal(half.measuredArm,"qwen-half");a.match(half.regime,/after Qwen/);a.equal(half.nativeMetrics.fullWins,2);
 a.equal(half.candidateSha256,"3215c5b04a1603eb315e70c329448a9d62af286e58d3ab0dfe454fa322b7402f");
 const first=ask("propose",request(trial));testOne(trial,first.id);
 const next=ask("revise",{trial,parent:first.id,case:"m7-1-retain",strength:1});testOne(trial,next.id);
 const branch=ask("evidence",{trial,id:next.id});a.equal(branch.measuredArm,"case-branch");a.equal(branch.nativeMetrics.fullWins,4);
 const diag=ask("xray",{trial,id:next.id});a.equal(diag.parent,first.id);a.equal(diag.gained.length,1);
});
test("Correction of a named failure protects its matched opposite and exposes collateral regressions",()=>{
 const trial=make(),c=ask("revise",{trial,parent:"base",case:"m5-2-advance",strength:1});testOne(trial,c.id);
 const v=ask("observe",{trial,id:c.id}).rows;
 a.ok(v.find(x=>x.id==="m5-2-advance").shift>1.98);a.ok(Math.abs(v.find(x=>x.id==="m5-2-retain").shift)<.01);
 a.equal(ask("evidence",{trial,id:c.id}).measured,false);
 a.ok(ask("xray",{trial,id:c.id}).blocked.includes("m5-2-advance"));
});

test("Unspecified permission, read-only root, different trial and arbitrary files fail closed",()=>{
 const host={data:newSession()},agent={id:"s",root:"s"},read={...agent,permissions:["readWeights"]},rw={...agent,permissions:["readWeights","editWeights"]};
 for(const t of [agent,read,{...agent,permissions:["editWeights"]}])a.equal(api.interact(host,q("begin"),t).code,"PERMISSION_DENIED");
 a.equal(api.interact(host,q("inspect"),agent).code,"PERMISSION_DENIED");
 const begin=api.interact(host,q("begin"),rw);a.ok(begin.ok);
 a.equal(api.interact(host,q("begin"),rw).code,"TRIAL_EXISTS");
 for(const command of ["branch","rollback"]){
   a.equal(api.interact(host,q(command,{trial:begin.value.trial,id:"base"}),rw).code,"PERMISSION_DENIED");
   a.equal(api.permitted("model."+command,["selectWeights","editWeights","readWeights"]),true);
 }
 const trial=begin.value.trial;
 a.equal(api.interact(host,q("observe",{trial}),{...read,root:"other"}).code,"TRIAL_NOT_SHARED");
 a.equal(api.interact(host,q("observe",{trial}),read).ok,true);
 for(const extra of [{mode:"anything"},{strength:1.01},{intent:""},{prediction:{advanceWins:9,retainWins:2}},{path:"x"},{trial:".."}])a.equal(raw("propose",{...request(trial),...extra}).ok,false);
 a.equal(raw("inspect",{trial:"../"}).ok,false);a.equal(raw("propose",{...request(trial),strength:true}).ok,false);
});
test("Twelve-proposal trial budget and immutable branch writes",()=>{
 const trial=make();
 for(let j=1;j<=12;j++)a.equal(ask("propose",request(trial)).budget,12-j);
 a.equal(raw("propose",request(trial)).code,"BUDGET_EXHAUSTED");
});
test("Scripted OS actor uses real model edit commands with a scoped trial and fails to escalate",async()=>{
 const host={data:newSession()},permissions=["readWeights","editWeights"];
 const answer=v=>({text:JSON.stringify(v),outputTokens:16,promptTokens:300,elapsedMs:1,finish:"stop"});
 const seen=[];let trial,id;
 const pool=new DeskPool({execute:(action,t)=>api.interact(host,action,t),infer:async(agent,messages)=>{
    const last=messages.at(-1).content;
    a.ok(messages[0].content.includes("model.propose"));a.ok(!messages[0].content.includes("model.branch"));
    if(messages.length===2)return answer(q("begin"));
    const value=JSON.parse(last.split("Hemlock tool result\n")[1]);a.equal(value.ok,true);seen.push(value.value);
    if(messages.length===4){trial=value.value.trial;return answer(q("observe",{trial}));}
    if(messages.length===6)return answer(q("propose",request(trial)));
    if(messages.length===8){id=value.value.id;return answer(q("test",{trial,id}));}
    if(messages.length===10)return answer(q("xray",{trial,id}));
    if(messages.length===12)return answer(q("evidence",{trial,id}));
    return answer({final:"Native full "+value.value.metrics.fullWins});
 }});
 const root=pool.start({agent:"qwen4",task:"Scripted control",permissions});
 await pool.wait(14000);const result=pool.jobs.get(root);
 a.equal(result.phase,"complete",result.error);a.equal(result.output,"Native full 3");
 a.equal(seen[4].blocked.length,6);a.equal(ask("inspect",{trial}).active,"base");
 a.equal(api.permitted("model.propose",["readWeights"]),false);
});
