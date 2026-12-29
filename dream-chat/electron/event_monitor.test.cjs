"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),os=require("node:os"),path=require("node:path"),fs=require("node:fs/promises");
const {eventPage}=require("./event_monitor.cjs");
test("pages current journal newest first with no duplicates or execution; redacts secrets",async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"hemlock-monitor-")),file=path.join(dir,"events.jsonl");
 try{
  const rows=Array.from({length:66},(_,id)=>({id,type:"tool",payload:{path:"a",authorization:"never-show",reasoning_content:"not-viewable",tokens:id,text:"漢字"}}));
  await fs.writeFile(file,rows.map(x=>JSON.stringify(x)).join("\n")+"\n{\"torn");
  let before=null;const got=[];let skipped=0;
  do{const page=await eventPage(file,{before,limit:17});before=page.before;got.push(...page.items.map(x=>x.event));skipped+=page.skipped}while(before!==null);
  assert.equal(got.length,66);assert.equal(got[0].id,65);assert.equal(got.at(-1).id,0);assert.equal(got[2].payload.text,"漢字");
  assert(!JSON.stringify(got).includes("never-show"));assert(!JSON.stringify(got).includes("not-viewable"));assert.equal(skipped,1);
  await assert.rejects(()=>eventPage(file,{before:-1}),/cursor/);
 }finally{await fs.unlink(file);await fs.rmdir(dir);}
});
