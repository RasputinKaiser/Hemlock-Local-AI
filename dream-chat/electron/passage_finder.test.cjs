"use strict";
const test=require("node:test"),a=require("node:assert/strict"),{spawnSync}=require("node:child_process");
const {finder}=require("../src/station/passageFinder.js");
const {literalSearch}=require("../src/station/searchText.js");
const {find}=require("../scripts/find-passages.cjs");
const note=(id,body,title="Log")=>({id,title,body});
const request={scope:"notes",records:[note(8,"Check the bus."),note(5,"Rockport is served by bus 637."),note(1,"No update.")],
 query:"bus leaves Rockport",mode:"phrase"};
test("phrase is literal and independent of explicit term ranking",()=>{
 const r=find(request);
 a(r.ok);a.equal(r.matchingItems,0);
 const words=find({...request,mode:"terms"});
 a.deepEqual(words.results.map(v=>[v.source.id,v.field,v.match,v.termsMatched]),[
  [5,"body","Rockport",2],[5,"body","bus",2],[8,"body","bus",1]]);
 a.equal(words.matchingItems,2);a.equal(words.terms,3);a.equal(words.next,null);
});
test("phrase mode agrees with the desktop literal engine on punctuation and Unicode",()=>{
 for(const q of ["İ","A+b","[","]","{2}","{","(a)","^","$","C:\\new\\","💡","q?","foo|bar","K","𐐀"]){
   const row=note(5,"İ · 🚏 — "+q+" "+q),f=finder(q);
   const result=f.find(row,["body","title"]);
   const {match,...pos}=result.first;
   a.deepEqual(pos,literalSearch(q)(row,["body","title"]));
   const hits=f.occurrences(row,result);
   a.deepEqual(hits[0],result.first);
   for(const v of hits){a.equal(row[v.field].slice(v.start,v.end),v.match);a(v.match.isWellFormed())}
 }
});
test("term coverage ignores duplicates and longest wins a shared start",()=>{
 const v=find({scope:"notes",mode:"terms",query:"  cart  CAR Car cART t K k",records:[note(1,"car cart","K")]});
 a.equal(v.terms,4);a.equal(v.results[0].termsMatched,4);
 a.deepEqual(v.results.map(r=>[r.field,r.match,r.start]),[["body","car",0],["body","cart",4],["body","t",7],["title","K",0]]);
 a.equal(finder("a b c d e f g h i","terms"),null);
});
test("source priority and per-field matches never bridge fields",()=>{
 const records=[{id:"older",task:"Rockport bus",output:"bus"}];
 const base={scope:"threads",mode:"phrase",query:"bus Rockport",records};
 a.equal(find(base).matchingItems,0);
 const out=find({...base,mode:"terms"});
 a.deepEqual(out.results.map(r=>r.field),["task","task","output"]);
 a.equal(find({...base,records:[{id:"x",task:"bus Rockport",output:null}]}).results[0].field,"task");
 const file=find({scope:"files",mode:"phrase",query:"bill",records:[{name:"Bill.md",version:2,text:"Billing\nbill"}]});
 a.deepEqual(file.results.map(v=>v.field),["text","text","name"]);
 a.deepEqual(file.results[2].source,{version:2,name:"Bill.md"});
});
test("multiple pages preserve original occurrences and reject changed input",()=>{
 const query="🚏",body=("Site "+query+" ").repeat(48);
 const x={...request,records:[note(3,body)],query};
 const all=[];
 let out=find(x);
 while(true){
  a.equal(out.ok,true);a(out.results.length<=20);
  for(const hit of out.results){
    a.equal(body.slice(hit.start,hit.end),query);a(hit.before.isWellFormed()&&hit.after.isWellFormed())
  }
  all.push(...out.results);
  if(!out.next)break;
  for(const change of [{mode:"terms"},{query:"Site"},{records:[note(3,body+"x")]}])
    a.equal(find({...x,...change,cursor:out.next}).code,"RESTART_SEARCH");
  out=find({...x,cursor:out.next});
 }
 a.equal(all.length,48);a.equal(new Set(all.map(v=>v.start)).size,48);a.equal(all.at(-1).position,48);
 a.equal(find({...x,cursor:{after:60,stamp:out.stamp}}).code,"RESTART_SEARCH");
});
test("refuse mixed records, duplicates, invalid inputs or extra data",()=>{
 for(const v of [{mode:"near"},{query:" "},{mode:["terms"]},{scope:"all"},{query:"x".repeat(241)},
   {records:[note(2,"a"),note(2,"b")]},{records:[note(1,"\ud800")]},{records:[{...note(1,""),draft:"x"}]},
   {records:[null]},{records:Array.from({length:101},(_,i)=>note(i+1,"text"))},{path:"private"},{cursor:null}])
    a.equal(find({...request,...v}).ok,false);
});
function cli(input,extra=[]){
 const s=spawnSync(process.execPath,[require.resolve("../scripts/find-passages.cjs"),...extra],{
   windowsHide:true,input,encoding:"utf8",env:{...process.env,CUDA_VISIBLE_DEVICES:"-1"}});
 a.equal(s.stderr,"");return {status:s.status,...JSON.parse(s.stdout)};
}
test("stdin contract returns offsets in the original file and never reads paths",()=>{
 const text="İ🚏\r\nBUS 637";
 const q={scope:"files",mode:"phrase",query:"bus",records:[{name:"log",version:7,text}]};
 const r=cli(JSON.stringify(q));a.equal(r.status,0);a.equal(r.results[0].start,text.indexOf("BUS"));a.equal(r.units,"UTF-16");
 a.equal(cli("",["log"]).code,"STDIN_ONLY");
 for(const raw of ['{"scope":42,"scope":3}',Buffer.from([0xc3,0x28]),"x".repeat(262145)]){
   const fail=cli(raw);a.equal(fail.status,2);a.equal(fail.ok,false);a.equal(fail.results,undefined);
 }
});
