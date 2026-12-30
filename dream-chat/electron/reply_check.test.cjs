"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const {Station}=require("./station_host.cjs");
const {checkReply}=require("./reply_check.cjs");
const {repeatedAnswer,oneCopy,replyDraft}=require("../src/station/replyText.js");
const line='“A bell – 午後.” 📖',text=line+'\n</think>\r\n  '+line+'\n';
const make=(s=text)=>({id:"c",mode:"chat",effects:[],children:[],phase:"complete",output:s,
 turns:[{text:s,finish:"stop",outputTokens:20}]});
const ref={id:"c",single:true};

test("literal marker and identical whole text only, without guessing intent",()=>{
 a.equal(repeatedAnswer(make()),line);a.equal(oneCopy(make()),line);
 for(const s of [null,42,"","</think>","  </think>  ","yes</think>no","x</think>x!","x</THINK>x",
  "x</think>x</think>x"," x y</think>x  y","<think>x</think><think>x",
  "x</think>","x\nx","x\u0007</think>x\u0007","<|im_end|></think><|im_end|>",
  "e\u0301</think>é","X</think>x","\udc00</think>\udc00","x".repeat(4093)+"</think>"+"x".repeat(4093)])
   a.equal(repeatedAnswer(make(s)),null);
 a.equal(checkReply({},make("x</think>y")).marker,true);
 a.equal(checkReply({},make("x</think>y")).identical,false);
 a.equal(oneCopy({...make(),mode:"direct"}),line);
});

test("exclude mixed provenance, incomplete calls, side effects and mismatching raw text",()=>{
 const t=make();
 for(const x of [{parent:"other"},{effects:[{}]},{children:["c"]},{error:"closed"},{mode:"task"},
  {failure:{call:1}},{turns:[null]},{turns:null},{turns:{0:t.turns[0],length:1}},{turns:[...t.turns,...t.turns]},
  {phase:"failed"},{turns:[{finish:"length",text}]},{turns:[{finish:"stop",text:line}]}]){
    a.equal(oneCopy({...t,...x}),null);
    a.equal(replyDraft([{...t,...x}],[],ref),null);
 }
});

test("opening a copy creates unsaved text, handles collisions and leaves saved records intact",()=>{
 const t=make(),archive=[t],docs=[{name:"Single-answer-copy.TXT"}];
 const before=structuredClone({archive,docs});
 a.deepEqual(replyDraft(archive,docs,ref),{name:"single-answer-copy-2.txt",base:0,text:line,dirty:true});
 a.deepEqual(replyDraft(archive,docs,{...ref,single:false}),{name:"answer-copy.txt",base:0,text,dirty:true});
 a.deepEqual(replyDraft([{...t,phase:"failed"}],[],{...ref,single:false}),{name:"fragment-copy.txt",base:0,text,dirty:true});
 a.deepEqual({archive,docs},before);
 for(const x of [[],[t,t],null,[{...t,id:"b"}],[{...t,phase:"running"}]])a.equal(replyDraft(x,docs,ref),null);
 a.equal(replyDraft([t],[],{id:"c",single:"false"}),null);
 a.equal(replyDraft([make("")],[],{id:"c",single:false}),null);
});

test("empty visible content differs from an unsaved response and from an incomplete output",()=>{
 const empty={...make(),phase:"failed",output:null,turns:[{text:"",outputTokens:128,finish:"length"}]};
 const r=checkReply({},empty);
 a.equal(r.visible,"empty");a.equal(r.generated,128);a.equal(r.finish,"length");a.equal(r.repeats,null);
 a.equal(checkReply({},{...empty,turns:[]}).visible,"unavailable");
 a.equal(checkReply({},{...empty,output:"The bell"}).visible,"fragment");
 for(const x of [null,make(""),make(42),make("\u0000"),make("\udc00"),make("a".repeat(8193)),{...empty,phase:"paused"}])
   a.equal(checkReply({},x),null);
});

test("sentence groups and runs are independent, exact offsets count UTF-16 units",()=>{
 const s="📖 The boat waited. The boat waited. The boat waited. "+("up the stair ".repeat(5)).trim()+".";
 const {repeats:r}=checkReply({},make(s));
 a.equal(r.runs,1);a.equal(r.strongest.width,3);a.equal(r.strongest.copies,5);
 a.equal(s.slice(r.strongest.start,r.strongest.end),"up the stair ".repeat(5).trim());
 a.doesNotMatch(JSON.stringify(r),/boat|stair/);
 const b=checkReply({},make("The yellow boat waited beside the wall. The yellow boat waited beside the wall."));
 a.equal(b.repeats.sentenceGroups,1);a.equal(b.repeats.runs,0);
 a.deepEqual(b.repeats.firstGroup,[1,2]);a.equal(b.repeats.firstSize,2);
 a.equal(checkReply({},make("End. ".repeat(330))).repeats,null);
});

test("only readThreads gets counts, quote occurrences may overlap and stale evidence fails closed",async t=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-check-"));
 const raw='“ana” "banana" "missing" “broken';
 const host=new Station({profile,training:async()=>({runs:[]}),confirm:()=>true,
   provider:async()=>({text:raw,finish:"stop",outputTokens:12,promptTokens:94,elapsedMs:3})});
 t.after(async()=>{await host.shutdown();fs.rmSync(profile,{recursive:true,maxRetries:5})});
 host.catalog=host.catalog.map(m=>({...m,staged:true}));
 const name="desk.txt";
 await host.command("tool",{command:"files.write",input:{name,base:0,text:"📖 banana banana."}});
 await host.command("review-set",{files:[{name,version:1}],agents:["maple"],task:"Do you hear it?",delivery:"direct",studyProfile:false});
 await host.pool.wait();host.captureResults();
 const row=host.archive[0],id=row.id;
 const get=(permissions=["readThreads"],input={id})=>host.action({command:"threads.check",input},{agent:"liquid3",permissions});
 for(const p of [[],["readFiles"],["oneFile"],["writeFiles"]])a.equal(get(p).code,"PERMISSION_DENIED");
 a.equal(get(undefined,{id,raw:true}).code,"INVALID_INPUT");
 a.equal(get(undefined,{id:"unknown"}).code,"THREAD_UNAVAILABLE");
 const {value}=get();
 a.equal(value.visible,"answer");a.equal(value.fixture,true);a.equal(value.singleCopy,false);
 a.deepEqual(value.quotes,{version:1,copies:[4,2,0],incomplete:true});
 a.doesNotMatch(JSON.stringify(value),/ana|desk|missing|maple|broken|hear/);
 a.deepEqual(await host.command("tool",{command:"threads.check",input:{id}}),value);
 const v=host.documents.find(x=>x.name===name).versions[0];v.text+="?";
 a.equal(get().value.quotes,null);
 host.archive.push(row);a.equal(get().code,"THREAD_UNAVAILABLE");
});
