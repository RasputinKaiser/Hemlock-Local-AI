"use strict";
const archived = require("../scripts/archive-test.cjs");
const assert=require("node:assert/strict"),{test}=require("node:test"),fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {inspectArchive,summary,compare,roster}=require("../electron/cedar_archive.cjs");
const {controls,fixture,episode,matrix,aggregate,grade}=require("./team.cjs");
const {compare:measureQueue}=require("./scheduler.cjs");

archived("Two exact historical receipts, two loop caps, no EOS, no loss for the ungraded sample",()=>{
 const evidence=inspectArchive(),results=summary(evidence);
 assert.equal(results.entries.length,4);
 assert.equal(evidence.entries[0].seen,24576000);
 assert.equal(evidence.entries[1].seen,52428800);
 for(const r of results.entries){
   assert.deepEqual([r.passes,r.eligible,r.hits],[r.depth*48,4,0]);
   assert.equal(r.meanNatsByPrompt.play,null);
 }
 assert.equal(results.entries[3].meanNatsByPrompt.arithmetic,1.6763306305225187);
 assert.doesNotMatch(JSON.stringify(results),/prompt_ids|prompt"|reference"/);
});
archived("Archive reader fails on mismatched model setup, seed, prompt, stop, means, counts and file roster",t=>{
 const home=path.resolve(__dirname,"../../local-evidence");
 const [p,A,B]=Object.keys(roster).map(file=>JSON.parse(fs.readFileSync(path.join(home,file+".json"))));
 for(const mutation of [r=>r.checkpoint.seed++,r=>r.checkpoint.tokenizer="other",r=>r.results.rows[0].prompt+=" ",
  r=>r.results.rows[2].arms[2].suffix.mean_nats++,r=>r.results.rows[1].arms[1].generation.stop="EOS",r=>r.results.summary[1].eligible=5]){
   const changed=structuredClone(B);mutation(changed);assert.throws(()=>compare(p,A,changed));
 }
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"Cedar-history-"));t.after(()=>fs.rmSync(dir,{recursive:true}));
 assert.throws(()=>inspectArchive(dir));
 fs.cpSync(home,dir,{recursive:true});
 fs.appendFileSync(path.join(dir,"step-1500.json")," ");
 assert.throws(()=>inspectArchive(dir),/Changed/);
});
test("Locality queue reduces run segments while the stronger no-starvation bound remains two",async()=>{
 const {fifo,warm,bound}=await measureQueue();
 assert.deepEqual([fifo.starts,warm.starts,bound.maxOvertaken],[9,4,2]);
});
test("Three scripted policies cross all roles and all worlds with the real agent runtime",async()=>{
 const report=await controls();
 for(const [policy,expected] of [["scripted",4],["blind",1],["done",0]]){
   const entries=Object.values(report.summary[policy]);assert.equal(entries.length,12);
   assert.ok(entries.every(x=>x.episodes===expected&&x.joint===(expected===4)));
 }
});
test("Reject mixed family aggregation and reject correct state with no observed data",async()=>{
 const key=matrix[0],row=await episode(key,fixture("scripted"));
 assert.ok(row.grade.passed);
 assert.throws(()=>aggregate([row,row,row,row]));
 const other=await episode(matrix[1],fixture("scripted"));
 assert.throws(()=>aggregate([row,row,other,other]));
 const blind={...row,events:row.events.filter(e=>e.action.command==="notebook.add")};
 assert.equal(grade(key,blind).passed,false);
 const late={...row,wallMs:180001};
 assert.equal(grade(key,late).passed,false);
});
