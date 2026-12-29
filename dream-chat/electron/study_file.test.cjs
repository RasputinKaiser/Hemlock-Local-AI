"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {project,emit,save}=require("./study_file.cjs");
const {stats}=require("./workspace_actions.cjs");
const scores={episodes:8,calls:37,toolCalls:25,promptTokens:13458,wallMs:16449,generated:586,unwanted:0,falseDone:0,before:12,pairs:["a","b","c"]};
const run={kind:"format",engine:"qwen4",pin:"a".repeat(64),scores:{open:scores,object:{...scores,episodes:11,calls:40}}};
test("The study file contains stable numeric columns understood by Tables and no literal outputs",()=>{
 const projected=project([{...run,rows:[{text:"=sensitive response"}]}]),csv=emit(projected,"format");
 assert.match(csv.base,/^study-format-[a-f0-9]{8}$/);assert.doesNotMatch(csv.text,/sensitive|^=/m);
 assert.equal(stats(csv.text,"model_calls").value.sum,77);
 assert.equal(stats(csv.text,"episodes").value.sum,19);
 assert.equal(stats(csv.text,"wall_ms").value.count,2);
 assert.equal(stats(csv.text,"generated_tokens").value.sum,1172);
 assert.equal(stats(csv.text,"complete_pairs").value.sum,6);
 assert.ok(csv.text.startsWith("engine,condition,complete_pairs,evidence_first"));
 assert.throws(()=>emit(projected,"team"));assert.throws(()=>emit(projected,"../format"));
});
test("Unexpected numbers, names, formula-looking identifiers and private raw fields cannot flow into cells",()=>{
 for(const engine of ["../path","=L1","+", "-formula","@x","x,y","x\ny"])assert.throws(()=>project([{...run,engine}]));
 for(const v of [undefined,NaN,1.1,-1,"=foo"])assert.throws(()=>project([{...run,scores:{open:{...scores,generated:v}}}]));
 assert.throws(()=>project([{...run,pin:"x"}]));
});
test("Save is idempotent, preserves human changes and never supplies a file path",()=>{
 const h={studySheets:project([run]),documents:[],action({command,input:{name,base,text}}){
   assert.equal(base,0);assert.equal(command,"files.write");assert.ok(!name.includes("/"));
   this.documents.push({name,versions:[{text}]});return {ok:true};
 }};
 const first=save(h,"format");assert.equal(first.created,true);
 assert.equal(save(h,"format").created,false);assert.equal(h.documents.length,1);
 h.documents[0].versions.push({text:"My changes"});
 const second=save(h,"format");assert.notEqual(second.name,first.name);
 assert.equal(h.documents[0].versions.at(-1).text,"My changes");
});
