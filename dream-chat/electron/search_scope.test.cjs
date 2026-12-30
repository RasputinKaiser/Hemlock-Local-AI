"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {searchArea,sameArea}=require("../src/station/searchArea.js");

function workspace(){
 return {
   documents:[
     {name:"tide",versions:[{text:"prior",at:1},{text:"🌰 Ferry",at:2}]},
     {name:"bell",versions:[{text:"RING",at:3}]}],
   notes:[{id:1,at:1,title:"One",body:"Blue"},{id:2,at:7,title:"Two",body:"Gold"}],
   archive:[{id:"a",task:"What?",output:"Blue",ended:1234,fixture:true,phase:"done",agent:"maple",calls:["private"]}],
   drafts:[{name:"tide",text:"private"}],progress:1,
 };
}
test("keep only the current scope's visible fields",()=>{
 const trap={get private(){throw Error("unrelated read")}};
 const s=workspace();
 const area=searchArea("workspace",{documents:s.documents,notes:s.notes,get archive(){throw Error("threads")}});
 assert.deepEqual(area.files,[{name:"tide",version:2,text:"🌰 Ferry",at:2},{name:"bell",version:1,text:"RING",at:3}]);
 assert.deepEqual(area.notes,s.notes);
 const thread=s.archive[0];
 const history=searchArea("threads",{get documents(){throw Error("files")},get notes(){throw Error("notes")},archive:[{...thread,get calls(){return trap.private}}]});
 assert.deepEqual(history,{archive:[{id:"a",task:"What?",output:"Blue",ended:1234,fixture:true,phase:"done",agent:"maple"}]});
});
test("ignore fresh copies, progress, hidden versions and other collections",()=>{
 for(const mode of ["workspace","threads"]){
   const s=workspace(),old=searchArea(mode,s);
   s.progress++;s.documents[0].versions[0].text="draft";s.archive[0].calls.push("hidden");
   if(mode==="threads")s.notes=[];
   else s.archive=[];
   assert(sameArea(old,searchArea(mode,structuredClone(s))));
 }
});
test("same title, size, timestamp and version do not stand in for content",()=>{
 for(const mode of ["workspace","threads"]){
   const x=searchArea(mode,workspace());
   for(const name of Object.keys(x)){
     const other=structuredClone(x);
     other[name].pop();
     assert(!sameArea(x,other));assert(!sameArea(other,x));
     if(x[name].length>1){
       const changed=structuredClone(x);changed[name].reverse();
       assert(!sameArea(x,changed));
     }
     for(const key of Object.keys(x[name][0])){
       const copy=structuredClone(x),v=x[name][0][key];
       copy[name][0][key]=typeof v==="number"?v+1:typeof v==="boolean"?!v:v.slice(0,-1)+"!";
       assert(!sameArea(x,copy),name+" "+key);
     }
   }
 }
 assert(!sameArea(searchArea("threads",workspace()),searchArea("workspace",workspace())));
});
test("read both phases of a rolling thread and a new saved file version",()=>{
 const s=workspace(),view=searchArea("workspace",s),before=searchArea("threads",s);
 s.documents[0].versions.push({...s.documents[0].versions.at(-1)});
 s.notes[0].body="Glue";
 s.archive[0].output=null;
 assert(!sameArea(view,searchArea("workspace",s)));
 assert.equal(view.notes[0].body,"Blue");
 assert(!sameArea(before,searchArea("threads",s)));
 s.archive[0].output="Blue";
 assert(sameArea(before,searchArea("threads",s)));
});

const {finder,localFinder}=require("../src/station/passageFinder.js");
function snapshot(make,rows,query,mode="terms",required=[]){
 const s=make(query,mode,required);
 if(!s)return null;
 const summary=s.summary();
 const items=rows.map(row=>{
   const info=s.find(row,["body","title"],summary);
   return info&&{info,hits:s.occurrences(row,info)};
 });
 return {items,summary};
}
test("incremental and one-shot matching agree after extending, changing, moving and removing terms",()=>{
 const rows=[
   {title:"First",body:"Čaj cart card car Cat ?.*+| {1} @"},
   {title:"Car",body:"cAR Keykeeper İ kilobyte 🐳𐐀👨‍🌾"},
   {title:"first car",body:"~$^/[]22 223 2 *()+."},
   {title:"İ 🐳",body:"ſ K Å äÿ ıΣςσ \u0301 𐐨 x\ny"}
 ];
 const make=localFinder();
 for(const q of ["","  ","n","no","missing.","Missing","card","car","card","cart","t","t ca","t car","t cart","car t","cart card cart car","t K t K","t İ","s K","Key","* ","+","?","[","]","{","{1","{1}","👨","👨‍🌾","𐐨","𐐀","1 2 3 4 5 6 7 8 9","\ud800","ß","1 2 3 4 5 6 7 8","1 2 3 4 5 6 7 89","fIrSt","first CA","first cAr","car t first","car t İ","? .*"]){
   for(const mode of ["terms","phrase"]){
     assert.deepEqual(snapshot(make,rows,q,mode),snapshot(finder,rows,q,mode));
     if(!q.trim()||mode==="phrase")continue;
     const need=q.trim().split(/\s+/).slice(0,1);
     assert.deepEqual(snapshot(make,rows,q,mode,need),snapshot(finder,rows,q,mode,need));
   }
 }
});
test("a row can change in place, swap fields, or reappear under the same id",()=>{
 const make=localFinder();
 const row={id:7,title:"no",body:"yes"};
 for(const v of [{}, {body:"yes indeed",title:"yes"}, {body:"YES",title:"no"}, {body:"no",title:"Yes yes"}, {body:"",title:""}, {body:"yes",title:"yes"}]){
   Object.assign(row,v);
   const rows=[row,{id:7,title:"no",body:"? yes"}];
   assert.deepEqual(snapshot(make,rows,"yes no"),snapshot(finder,rows,"yes no"));
 }
});
test("an older returned finder stays correct if another render compiled a new search",()=>{
 const make=localFinder(),row={title:"Aa aa",body:"café ſong two"};
 const a=make("Aa s","terms"),b=make("last","terms");
 const old=a.find(row,["body","title"]);assert(old);
 assert.equal(b.find(row,["title","body"]),null);
 assert.deepEqual(a.find(row,["body","title"]),old);
 assert.equal(a.occurrences(row,old).length,3);
});
test("growing a hit must still rescan when its earliest occurrence moves",()=>{
 const make=localFinder(),rows=[{body:"car cart carpet A+B",title:""}];
 for(const query of ["c","ca","car","cart","carp","carpe","carpet","A+","A+B","A+C"]){
   assert.deepEqual(snapshot(make,rows,query),snapshot(finder,rows,query));
 }
});
