"use strict";
const assert=require("node:assert/strict"),{test}=require("node:test");
const {DeskPool,rules,defaults}=require("./desk_pool.cjs");
const {newSession}=require("./desktop_actions.cjs");
const {interact}=require("./workspace_actions.cjs");
async function check({child="maple",cooperation={},command=null,grant}={}){
 const seen=[],host={data:newSession({records:{Bay:"approved=E3"}}),archive:[],catalog:[],documents:[],pinned:[],reviewed:[]};
 const answer=x=>({text:JSON.stringify(x),outputTokens:15,promptTokens:100,elapsedMs:1,finish:"stop"});
 const p=new DeskPool({infer:async(a,m,cap,id)=>{
   const t=p.jobs.get(id);seen.push({m,id,a});
   if(!t.parent)return answer(m.length===2?{delegate:[{agent:child,task:"Field",...(grant?{permissions:grant}:{})}]}:{final:"Parent observed child reply"});
   return answer(m.length===2?(command||{command:"library.read",input:{id:"Bay"}}):{final:"E3"});
 },execute:(a,t)=>interact(host,a,t)});
 const id=p.start({task:"Look up original approved fact",agent:"qwen4",permissions:["apps","delegate","writeNotes","plugins"],
     cooperation:{...defaults,...cooperation}});
 const rows=await p.wait();
 return {seen,root:p.jobs.get(id),child:rows.find(r=>r.parent),host};
}
test("Per-root policy is explicit and cannot grant a child more than the voting parent",()=>{
 assert.deepEqual(rules(undefined,[]),defaults);
 for(const x of [{shareRequest:true},{...defaults,sameModel:1},{...defaults,x:1},{...defaults,readOnly:true}])assert.throws(()=>rules(x,[]));
});
test("A mixed child receives only its own question by default",async()=>{
 const {root,child,seen}=await check();
 assert.equal(root.phase,"complete");assert.equal(child.agent,"maple");
 assert.doesNotMatch(JSON.stringify(seen.filter(r=>r.id===child.id)),/original approved/);
 assert.equal(child.output,"E3");
});
test("The user can limit a task to its own model, with no fallback to others",async()=>{
 const bad=await check({cooperation:{sameModel:true}});
 assert.ok(!bad.child);assert.equal(bad.root.phase,"failed");assert.match(bad.root.error,/parent's model/);
 const good=await check({child:"qwen4",cooperation:{sameModel:true}});
 assert.equal(good.child.output,"E3");assert.match(good.seen[0].m[0].content,/Available models: qwen4\./);
});
test("Optional brief and string hint are in the child request, separately reviewable and limited",async()=>{
 const {child,seen}=await check({cooperation:{readOnly:true,shareRequest:true,quoted:true}});
 const sent=seen.find(r=>r.id===child.id).m;
 assert.deepEqual(child.permissions,["plugins"]);assert.match(sent[1].content,/original approved/);
 assert.match(sent[0].content,/double quotes/);assert.doesNotMatch(sent[0].content,/physics.run|notebook.add|desktop.open/);
 assert.match(sent[1].content,/Your assignment:\nField$/);
});
test("Child edits are refused ahead of host action, including simulations and explicit privilege requests",async()=>{
 for(const command of ["notebook.add","physics.run","desktop.open","files.write"]){
   const r=await check({cooperation:{readOnly:true},command:{command,input:{}}});
   assert.match(r.child.error,/edits are disabled/);assert.equal(r.root.phase,"complete");assert.equal(r.host.data.events.length,0);
 }
 const explicit=await check({cooperation:{readOnly:true},grant:["writeNotes"]});
 assert.ok(!explicit.child);assert.equal(explicit.root.phase,"failed");
});
test("Child read-only discovery excludes current write and physics actions",async()=>{
 const r=await check({cooperation:{readOnly:true},command:{command:"desktop.list",input:{}}});
 const view=JSON.parse(r.seen.filter(z=>z.id===r.child.id).at(-1).m.at(-1).content.split("\n")[1]);
 assert.ok(view.value.actions.includes("calculator.add"));assert.ok(!view.value.actions.includes("physics.run"));assert.ok(!view.value.plugins.includes("physics"));
});
test("Numeric final stays literal and is diagnosed as a type error, never a permission failure or fake pass",async()=>{
 const {child,root}=await check({command:{final:42}});
 assert.equal(child.phase,"failed");assert.match(child.error,/quoted text/);assert.equal(child.turns[0].text,'{"final":42}');
 assert.equal(child.output,null);assert.equal(root.phase,"complete");
});
