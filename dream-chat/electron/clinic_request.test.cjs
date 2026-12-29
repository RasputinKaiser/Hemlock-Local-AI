"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),{spawnSync}=require("node:child_process");
const {createHash}=require("node:crypto"),path=require("node:path");
const {schema,prepare,copy}=require("./clinic_request.cjs"),lab=require("./lab_workspace.cjs");
const base=()=>({schema,prompt:"Describe a small bird weaving a nest.",controls:["Explain how frost forms on rails.","Write a letter to a pen pal.","Describe a train in 120 words."],
   holdouts:["Describe the sound of an orchestra warming up."]});
test("The draft is exactly four keys with three separate controls and one through three preservation prompts",()=>{
 const input=base();input.prompt=" \n"+input.prompt+"  ";
 for(let i=1;i<=3;i++){
   const d=prepare(input);assert.deepEqual(Object.keys(d.request),["schema","prompt","controls","holdouts"]);
   assert.deepEqual(JSON.parse(d.json),{...input,prompt:input.prompt.trim()});
   assert.equal(d.bytes,Buffer.byteLength(d.json));assert.equal(d.sha256,createHash("sha256").update(d.json).digest("hex"));
   input.holdouts.push("Sketch the night sky in scene "+i+".");
 }
 assert.throws(()=>prepare(input));
});
test("Trimmed boundaries are enforced on every field and the complete JSON can exceed normal note length",()=>{
 const input=base(),make=(i,n)=>("Passage "+i+" ").padEnd(n,"w");
 const write=(n,k=0)=>({schema,prompt:make(k,n),controls:[1,2,3].map(i=>make(i,n)),holdouts:[4,5,6].map(i=>make(i,n))});
 assert.equal(prepare(write(15)).request.prompt.length,15);
 assert.ok(prepare(write(1100)).bytes>7000);
 for(const n of [14,1101]){
   assert.throws(()=>prepare({...input,prompt:make(0,n)}));
   for(const k of ["controls","holdouts"]){const i=base();i[k][0]=make(0,n);assert.throws(()=>prepare(i));}
 }
 assert.equal(Array.from(prepare({...input,prompt:make(0,1099)+"🌙"}).request.prompt).length,1100);
});
test("Duplicates, sentinels, malformed collections, numeric intervention hints and paths never produce a draft",()=>{
 for(const wrong of [
   x=>x.holdouts=[], x=>x.controls.pop(), x=>x.command="model.propose",x=>x.schema="other",
   x=>x.holdouts.push(x.prompt.toUpperCase()),x=>x.holdouts.push("  "+x.controls[0].replace(" ","  ")),
   x=>x.prompt="Find a hidden <|im_start|> delimiter.",x=>x.holdouts[0]+="\0",
   x=>x.prompt="Set token 1142 to a new value.",x=>x.prompt="Revise the passage from source.txt.",
   x=>x.prompt="Read the story in C:\\workspace\\book.",x=>x.controls[1]={text:"Whatever"},
   x=>x.prompt="12345 12345 12345 12345",
   x=>x.prompt="Try model.propose with a new number.",
   x=>x.filename="other",x=>x.index=7]){
   const d=base();wrong(d);assert.throws(()=>prepare(d));
 }
});
test("Only the exact checked request reaches the provided clipboard. Stale digests and additional keys fail",()=>{
 const {request,sha256,json}=prepare(base()),sent=[];
 const stub=x=>sent.push(x);
 assert.deepEqual(copy({request,sha256},stub),{copied:true,sha256});
 assert.deepEqual(sent,[json]);
 assert.throws(()=>copy({request,sha256,writer:"other"},stub));
 request.controls.reverse();assert.throws(()=>copy({request,sha256},stub));
 assert.throws(()=>copy({request,sha256},null));assert.equal(sent.length,1);
});
test("Neither the clinic actor nor a general agent can name the desktop drafting or clipboard route",()=>{
 for(const command of ["clinic-request","clinic-copy","clinic-plan","clinic-review","writing-inspector"]){
   assert.equal(Object.hasOwn(lab.ACTIONS,command),false);
   assert.ok(!lab.permitted(command,["readClinic","proposeClinic"]));
   const v=lab.interact({data:{events:[]}}, {command,input:{}},{permissions:lab.grants,id:"agent"});
   assert.equal(v.ok,false);
 }
});
test("The local stdin adapter emits a byte-identical request and rejects duplicate keys without printing prompt content",()=>{
 const f=path.join(__dirname,"clinic_request.cjs");
 const run=input=>spawnSync(process.execPath,[f],{input,encoding:"utf8",windowsHide:true});
 const q=base(),wire=JSON.stringify(q);
 const ok=run(wire);assert.equal(ok.status,0);assert.equal(ok.stdout,prepare(q).json);
 const bad=run('{"prompt":"duplicate",'+wire.slice(1));assert.notEqual(bad.status,0);
 assert.equal(bad.stdout,"");assert.ok(!bad.stderr.includes(q.holdouts[0]));
});
