"use strict";
const a=require("node:assert/strict"),test=require("node:test");
const {readerIndex,locate,readerHits,editorSpan,initialMatch}=require("../src/station/readerText.js");
const {editorOffset}=require("../src/station/fileText.js");
const text="Dawn\r\n\r\nİ · 👩🏽‍🔬 waits.\nCafe\u0301\r<a> {2} Dawn",index=readerIndex(text);
test("line addresses keep the original CRLF, empty and trailing lines",()=>{
 a.equal(index.lines.length,5);
 for(const [i,title] of ["Dawn","","İ · 👩🏽‍🔬 waits.","Cafe\u0301","<a> {2} Dawn"].entries()){
   const p=locate(index,"line",String(i+1));
   a.equal(p.line,i+1);a.equal(text.slice(p.start,p.end),title);
 }
 const final=locate(readerIndex("a\r\n"),"line","2");
 a.deepEqual([final.start,final.end],[3,3]);
});
test("original offsets and literal search retain grapheme boundaries",()=>{
 const r=readerHits(index,"DAWN",false);
 a.deepEqual(r.map(h=>h.start),[0,text.lastIndexOf("Dawn")]);
 a.equal(r[1].line,5);a.equal(readerHits(index,"DAWN",true).length,0);
 a.equal(readerHits(index,"{2}")[0].start,text.indexOf("{2}"));
 for(const unit of ["👩","🏽","e","🔬","\ud800"])a.equal(readerHits(index,unit).length,0);
 const start=text.indexOf("👩");
 a.equal(locate(index,"offset",String(start)).end,start+"👩🏽‍🔬".length);
 for(const bad of [start+1,start+2,start+5,text.indexOf("\n")])a.equal(locate(index,"offset",String(bad)),null);
 a.equal(readerHits(readerIndex("banana"),"ana").length,2);
});
test("a chosen second copy round-trips from normalized file selection to source and back",()=>{
 const start=text.lastIndexOf("Dawn"),end=start+4;
 const span=editorSpan(text,editorOffset(text,start),editorOffset(text,end));
 a.deepEqual(span,{start,end});
 a.equal(initialMatch(index,span)?.position,1);
 a.equal(initialMatch(index,{...span,match:"dawn"}),null);
 a.equal(initialMatch(index,{start:6,end:11}),null);
 a.equal(editorSpan(text,0,0),null);a.equal(editorSpan(text,1,999),null);
 a.equal(initialMatch(index,{start:text.indexOf("👩"),end:text.indexOf("👩")+2}),null);
});
test("location validation rejects unsupported and out-of-range addresses",()=>{
 for(const raw of ["-1","1e1","1.1"," 2","",2,"1234567890123456789012","01"]){
   for(const key of ["line","offset"])a.equal(locate(index,key,raw),null);
 }
 a.equal(locate(index,"line","0"),null);a.equal(locate(index,"line","6"),null);
 a.equal(locate(index,"offset",String(text.length)),null);a.equal(locate(index,"file","0"),null);
 a.equal(readerHits(index,"a".repeat(241)).length,0);
 a.equal(initialMatch(index,null),null);
});
test("even a long unbroken page keeps every code unit and the last valid result",()=>{
 const s="a".repeat(12000)+"🌲",i=readerIndex(s);
 a.equal(i.text,s);a.equal(readerHits(i,"a").length,12000);
 a.deepEqual(locate(i,"offset","12000"),{start:12000,end:12002,line:1});
});

test("Files and the reader both search punctuation literally without expanding brace counts",()=>{
 const {findSpans}=require("../src/station/fileText.js");
 for(const q of ["{","}","{2}","a{2}","a{0}","[a-z]","(a+)","a.*","#","\\"]){
   const body="aa @" + q.toUpperCase() + "!";
   const ranges=findSpans(body,q,false);
   a.deepEqual(ranges,[{start:4,end:4+q.length}]);
   a.deepEqual(readerHits(readerIndex(body),q),[{...ranges[0],line:1}]);
 }
});
test("normalizing CR and CRLF is reversible at every valid editor boundary",()=>{
 for(const s of ["\r\n\r\n","İ\r\n🚏\rtest","C\nD\r\nE\rF"]){
   const e=s.replace(/\r\n?/g,"\n");
   for(let i=0;i<e.length;i++)for(let j=i+1;j<=e.length;j++){
     const span=editorSpan(s,i,j);
     a.equal(editorOffset(s,span.start),i);a.equal(editorOffset(s,span.end),j);
     a.equal(s.slice(span.start,span.end).replace(/\r\n?/g,"\n"),e.slice(i,j));
   }
 }
});
