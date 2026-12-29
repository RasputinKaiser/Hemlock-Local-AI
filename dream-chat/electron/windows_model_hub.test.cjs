"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path");
const {listModels,workerPlan,recipeAdmission}=require("./windows_model_hub.cjs");
const base=path.resolve("cedar-lab-fixture");
test("only Maple and Cedar have Dream roles; other models can supply checked examples",()=>{
 const models=listModels(base,()=>true);
 assert.deepEqual(models.filter(x=>x.dream).map(x=>x.id).sort(),["cedar","maple"]);
 assert(models.filter(x=>x.role==="worker").every(x=>x.canSupplyTrainingData===true));
 assert.equal(recipeAdmission({reviewed:true,synthetic:true,modelId:"liquid3"}),true);
 assert.equal(recipeAdmission({reviewed:false,synthetic:true,modelId:"liquid3"}),false);
 assert.equal(recipeAdmission({reviewed:true,synthetic:false,modelId:"nanbeige"}),false);
});
test("worker commands are fixed, loopback-only and staged files are required",()=>{
 const args=workerPlan(base,"qwen4",()=>true);
 assert.equal(args.args[args.args.indexOf("--host")+1],"127.0.0.1");
 assert.equal(args.args[args.args.indexOf("-c")+1],"131072");
 assert.equal(args.args[args.args.indexOf("--n-cpu-moe")+1],"24");
 assert.throws(()=>workerPlan(base,"../unknown",()=>true),/not available/);
 assert.throws(()=>workerPlan(base,"nanbeige",()=>false),/not available/);
 assert.throws(()=>workerPlan(base,"loyal",()=>true),/not available/);
 assert.throws(()=>workerPlan(base,"cedar",()=>true),/not available/);
});
