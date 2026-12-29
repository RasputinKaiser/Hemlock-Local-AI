"use strict";
const archived = require("../scripts/archive-test.cjs");
const {test}=require("node:test"),assert=require("node:assert/strict");
const os=require("node:os"),fs=require("node:fs"),path=require("node:path");
const {explain,source}=require("./headroom.cjs"),{Station}=require("./station_host.cjs");
const sample=Date.parse("2026-12-29T04:56:59.223Z");
const ready={controller:source,game:false,owner:false,contender:false,admission:true,ready:true,pause:false,hold:false,
  sample:new Date(sample).toISOString(),disk:26,runway:798,total:24564,used:1500,utilization:13};
test("A clear scheduler does not overrule the 24 GiB Hemlock floor or an existing owner",()=>{
 assert.equal(explain(ready,sample).state,"clear");
 assert.match(explain({...ready,disk:23.999},sample).reasons[0],/24 GiB/);
 for(const v of [{admission:false},{owner:true},{contender:true},{game:true},{hold:true},{ready:false},{pause:true},
    {runway:779},{used:3000},{total:21800},{utilization:16}]){
    assert.equal(explain({...ready,...v},sample).state,"defer");
 }
});
test("Stale, missing, future-dated or wrong-source status cannot return a clear slot",()=>{
 for(const v of [{controller:"wrong"},{owner:null},{game:undefined},{sample:new Date(sample+3000).toISOString()},
   {disk:NaN},{utilization:120},{runway:null}]){
   assert.equal(explain({...ready,...v},sample).state,"unavailable");
 }
 assert.equal(explain(ready,sample+15000).state,"unavailable");assert.equal(explain(null).state,"unavailable");
});
test("Capacity IPC accepts no paths or control flags and makes no inference request",async t=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-guard-"));
 const h=new Station({profile,provider:()=>assert.fail("No GPU call"),training:async()=>({runs:[]})});
 t.after(async()=>{await h.shutdown();fs.rmSync(profile,{recursive:true});});
 await assert.rejects(h.command("capacity",{command:"run"}),/No arguments/);
 const [a,b]=await Promise.all([h.command("capacity"),h.command("capacity")]);
 assert.deepEqual(a,b);assert.ok(a.fixture&&a.state==="defer");
 assert.equal(h.backend,null);assert.equal(h.pool.busy(),false);assert.equal(h.mode,"idle");
});
archived("The disallowed release is independently pinned and cannot be registered as a successful model run",()=>{
 const {rejected}=require("../study/excluded_v2.cjs");
 const {bundle}=require("../study/v2_evidence.cjs");
 const exclusion=rejected();assert.equal(exclusion.status,"Unscored");assert.equal(exclusion.exit,1);
 assert.equal(exclusion.modelCalls,152);assert.ok(!("scores" in exclusion));
 assert.ok(require("../study/observed_v2.json").every(x=>x.id!==exclusion.id));
 assert.throws(()=>bundle({id:exclusion.id,kind:"team",pin:exclusion.roster}));
});
