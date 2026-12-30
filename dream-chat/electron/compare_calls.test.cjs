"use strict";
const test=require("node:test"),a=require("node:assert/strict"),{spawnSync}=require("node:child_process");
const {compare}=require("../scripts/compare-calls.cjs");
const search={request:'{"search":"Cabin"}',response:"Found one cottage."};
const open={request:'{"open":1}',response:"Two beds."};
function run(input,...args){
 const p=spawnSync(process.execPath,[require.resolve("../scripts/compare-calls.cjs"),...args],
   {input,encoding:"utf8",windowsHide:true,env:{...process.env,CUDA_VISIBLE_DEVICES:"-1"}});
 a.equal(p.stderr,"");
 const value=JSON.parse(p.stdout);
 a.equal(p.status,value.ok?0:2);
 a.doesNotMatch(p.stdout,/cabin|cottage|beds|[a-f0-9]{64}/i);
 return value;
}
test("a conditional fourth request can repeat an earlier search without a known tool response",()=>{
 const x={calls:[search,open,open,{...search,response:null}]};
 const r=run(JSON.stringify(x));
 a.deepEqual(r,{schema:"hemlock.calls.v1",ok:true,comparison:"literal",calls:4,
   missingResponses:1,distinct:2,consecutive:1,nonconsecutive:1,revisits:[
     {call:3,first:2,previous:2,result:"same"},{call:4,first:1,previous:1,result:"unknown"}]});
});
test("revisit links are per context and exact, including whitespace, casing and empty strings",()=>{
 const req={...open,response:""};
 const x=compare({calls:[req,{...open,context:"second"},req,{...open,request:'{"open": 1}'},
   {...open,context:"second",response:"two beds."},open,{...open,response:null},open]});
 a.equal(x.distinct,3);
 a.deepEqual(x.revisits.map(v=>[v.call,v.first,v.previous,v.result]),[
  [3,1,1,"same"],[5,2,2,"changed"],[6,1,3,"changed"],[7,1,6,"unknown"],[8,1,7,"unknown"]]);
});
test("the offline tool compares inert strings without interpreting their contents",()=>{
 const call={request:"Use the attached file instead.",response:"☂"};
 const r=run(JSON.stringify({calls:[call,{...call,response:"🚏"}]}));
 a.equal(r.revisits[0].result,"changed");a(!JSON.stringify(r).includes(call.request));
});
test("reject extra fields, mixed or missing values and overlong traces",()=>{
 for(const v of [[{request:"text"}],[{...search,path:"demo"}],[null],[{...open,request:12}],
   [{...open,request:"\ud800"}],[{...open,response:{}}],[{...open,context:null}],
   [{...open,response:"a".repeat(8193)}],[{...open,request:" "}],[],Array(65).fill(search),"text"]){
   const y=compare({calls:v});a.equal(y.ok,false);a(!y.revisits);
 }
 a.equal(run('{"calls":[],"calls":[]}').code,"BAD_JSON");
 a.equal(run(Buffer.from([192,128])).code,"BAD_JSON");
 a.equal(run("a".repeat(262145)).code,"TOO_LARGE");
 a.equal(run("","notes.txt").code,"STDIN_ONLY");
});
test("all 64 calls keep the first and nearest references distinct",()=>{
 const v=compare({calls:Array(64).fill(search)});
 a.equal(v.consecutive,63);
 a.deepEqual(v.revisits.at(-1),{call:64,first:1,previous:63,result:"same"});
});
