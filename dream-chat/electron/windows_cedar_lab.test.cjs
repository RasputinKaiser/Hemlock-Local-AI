"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const os=require("node:os");
const path=require("node:path");
const fs=require("node:fs/promises");
const {runTrial}=require("./windows_cedar_lab.cjs");
test("requested correction is measured; only two synthetic records are exported", async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"hemlock-test-"));
 try{
  const sample=await runTrial({chat:async messages=>{
   assert.equal(messages.length,2);
   assert.match(messages[1].content,/correction/i);
   return {model:"fixture",answer:'{"section":"backup","threshold":27}'};
  },sandboxHome:root});
  assert.equal(sample.passed,true);
  const rows=(await fs.readFile(sample.file,"utf8")).trim().split("\n").map(JSON.parse);
  assert.equal(rows.length,2);
  assert.equal(rows[0].threadId,sample.id);
  assert.equal(rows[1].role,"assistant");
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test("malformed and scope-widening replies fail and are not exported verbatim",async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"hemlock-test-"));
 try{
  for(const answer of ['{"section":"primary","threshold":27}','{"section":"backup","threshold":27,"other":1}','not a plan secret']){
   const x=await runTrial({chat:async()=>({model:"fixture",answer}),sandboxHome:root});
   assert.equal(x.passed,false);
   assert.doesNotMatch(await fs.readFile(x.file,"utf8"),/not a plan secret/);
  }
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
