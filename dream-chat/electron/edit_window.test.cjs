"use strict";
const test=require("node:test"),a=require("node:assert/strict"),{spawnSync}=require("node:child_process");
const {checkWindow,readWindow,exampleWindow}=require("../src/station/editWindow.js");
const recorded=require("../src/station/mapleWindow.json");
const plain=()=>JSON.stringify(exampleWindow());
const row=(gap,gain,rest=null)=>({at:0,known:[[gap,gain]],rest});
const source=(cases,strength=0.5)=>({schema:"hemlock.edit-window.v1",cases,strength});
const trace=(rows,window,name="Draft")=>({name,window,length:rows.length,
 bounds:rows.map(([l,h],i)=>[i,l,h])});
const full=(rows,window,name="Draft")=>({name,window,length:rows.length,
 rows:rows.map((v,i)=>({...v,at:i}))});
const expect=(p,code)=>{
 const r=checkWindow(p);
 a.equal(r.ok,false);
 a.equal(r.code,code);
 a.equal(r.nativeRun,false);
};
test("a protected case can block an otherwise usable strength",()=>{
 const t=trace([[0.75,0.9],[0.2,0.4],[0.1,0.5]],[1,3]);
 const c=trace([[0.02,0.03]],null,"Callback");
 const one=checkWindow(source([t]));
 a(one.ok);a.equal(one.status,"projected");a.equal(one.range.kind,"available");
 a.equal(one.range.above,0.4);a.equal(one.range.below,0.75);
 a.equal(one.range.midpoint,0.575);
 const q=checkWindow(source([t,c]));
 a.equal(q.status,"protected-change");a.equal(q.range.kind,"blocked");
 a.deepEqual(q.cases[0].inIsolation,one.range);
 a.equal(q.cases[1].inIsolation,null);
 a.equal(q.protect.certain.case,1);a.equal(q.protect.certain.at,0);
 a.equal(q.nativeRun,false);a.equal(q.approved,false);
});
test("require a common strength for ALL targets and ignore positions beyond each window",()=>{
 const m=trace([[null,null],[0.1,0.2],[0,0]], [1,2]);
 const n=trace([[0.6,0.7],[0.5,0.55]],[1,2],"Second");
 const plan=source([m,n]);
 const v=checkWindow(plan);a.equal(v.range.kind,"available");
 a.equal(v.range.above,0.55);a.equal(v.range.below,0.6);
 a.equal(v.status,"uncertain");
 a.equal(checkWindow({...plan,strength:v.range.midpoint}).status,"projected");
 a.equal(checkWindow({...plan,strength:0}).status,"no-change");
 a.equal(checkWindow({...plan,strength:0.25}).status,"short");
 a.equal(checkWindow({...plan,strength:0.6}).status,"uncertain");
});
test("the earliest possible change and a known change may be different steps",()=>{
 const q=source([trace([[0.01,null],[0.02,0.04],[0.3,0.4]],[2,3])]);
 const v=checkWindow(q);
 a.equal(v.cases[0].firstPossible,0);a.equal(v.cases[0].firstCertain,1);
 a.equal(v.status,"early");a.equal(v.range.kind,"blocked");
});
test("partial observations and exact ties never earn an optimistic verdict",()=>{
 const t=full([row(9,1,[4,12]),row(1,4)],[1,2]);
 const q=checkWindow(source([t]));
 a.equal(q.status,"uncertain");
 a.equal(q.range.kind,"available");a(q.range.below<=1/3);
 const v=checkWindow(source([full([row(1,0),row(1,1)],[1,2])],1));
 a.equal(v.status,"uncertain");a.equal(v.range.kind,"uncertain");
 const w=checkWindow(source([full([row(1,0),row(1,-1)],[1,2])]));
 a.equal(w.range.kind,"blocked");a.equal(w.status,"short");
 const tied=checkWindow(source([trace([[0.2,0.5],[0.5,0.7]],[1,2])]));
 a.equal(tied.range.kind,"uncertain");a.equal(tied.status,"uncertain");
});
test("recorded thresholds reproduce a rejected projection, never a completed edit",()=>{
 const x=checkWindow(recorded);
 a(x.ok);a.equal(x.range.kind,"blocked");
 a.equal(x.steps,834);
 a.deepEqual(x.cases.map(c=>c.firstCertain),[21,8,2]);
 a.equal(x.cases[0].inIsolation.kind,"blocked");
 a.deepEqual(x.cases[0].protect.certain,{at:44,strength:0.070292});
 a.equal(x.cases[0].status,"early");
 a.equal(x.cases[1].status,"protected-change");
 a.equal(x.cases[2].status,"protected-change");
 a.equal(x.nativeRun,false);a.equal(x.approved,false);
 a.equal(checkWindow(source(recorded.cases.slice(0,1))).range.kind,"blocked");
});
test("refuse missing rows, mixed representations, unknown data and invalid bounds",()=>{
 const c=trace([[0.1,0.2],[0.4,null]],[1,2]);
 for(const [key,v,code] of [["length",3,"COVERAGE"],["name","x\n","NAME"],["name"," ","NAME"],["name","x\u202ey","NAME"],
  ["window",[2,2],"WINDOW"],["window",[-1,1],"WINDOW"],["window",[1,3],"WINDOW"],["rows",[],"CASE"],
  ["bounds",[[0,0,1],[0,0,1]],"ORDER"],["bounds",[[0,null,0.1],[1,0,1]],"BOUNDS"],
  ["bounds",[[0,0.5,0.4],[1,0,1]],"BOUNDS"],["bounds",[[0,0,1],[1,0,'0.9']],"BOUNDS"]])
   expect(source([{...c,[key]:v}]),code);
 expect(source([{...c,window:null}]),"NO_TARGET");
 expect(source([c,c]),"NAME");
 expect({...source([c]),path:"test"},"INPUT");
 for(const v of [NaN,Infinity,null,"",true,1.2,-0.1])expect(source([c],v),"STRENGTH");
 expect(source([full([row(-1,2)],[0,1])]),"RIVAL");
 expect(source([full([row(0,2,[2,-Infinity])],[0,1])]),"RIVAL");
 expect(source([full([{known:[],rest:null}],[0,1])]),"RIVAL");
 expect(source([full([{known:[[1,0]]}],[0,1])]),"ROW");
});
test("pasted data and stdin agree and reject ambiguous input",()=>{
 const run=(text,...args)=>{
   const r=spawnSync(process.execPath,[require.resolve("../scripts/check-edit-window.cjs"),...args],
      {input:text,encoding:"utf8",timeout:5000,windowsHide:true});
   a.equal(r.stderr,"");const value=JSON.parse(r.stdout);
   a.equal(r.status,value.ok?0:2);return value;
 };
 const source=plain();
 const check=checkWindow(exampleWindow());
 a.equal(check.range.kind,"available");
 a.deepEqual(readWindow(source),check);a.deepEqual(run(source),check);
 for(const s of [source.replace('{"','{"strength":0.6,"'),source.replace('{"','{"str\\u0065ngth":0.5,"'),"not json",'{\"x\":{}']){
   a.equal(readWindow(s).ok,false);
   a.equal(run(s).ok,false);
 }
 a.equal(readWindow("a".repeat(262145)).code,"TOO_LARGE");
 a.equal(run("{}","--path").code,"STDIN_ONLY");
 a.equal(run(JSON.stringify(recorded)).range.kind,"blocked");
});

test("a weak rival, uncertain margins and zero strength stay conservative",()=>{
 const single=(pair,amount)=>checkWindow(source([full([row(...pair)],[0,1])],amount));
 a.equal(single([0,0],1).status,"uncertain");
 a.equal(single([0.00001,1],0).status,"no-change");
 a.equal(single([0.00001,1],0.01).status,"projected");
 a.equal(single([0.5,1],0.5001).status,"uncertain");
 a.equal(single([0.5,1],0.5002).status,"projected");
 a.equal(single([0.1,0,[0.1,1]],1).status,"uncertain");
 a.equal(single([0.1,0,[0.1,-1]],1).status,"short");
 a.equal(single([0.1,Number.MIN_VALUE],1).status,"short");
});
test("the 256 KiB envelope counts bytes and rejects unknown fields without echo",()=>{
 a.deepEqual(readWindow("\ufeff"+plain()),readWindow(plain()));
 a.equal(readWindow("木".repeat(88000)).code,"TOO_LARGE");
 a.equal(readWindow("[".repeat(25)+"1"+"]".repeat(25)).code,"BAD_JSON");
 a.equal(readWindow(plain().replace('{"','{"__proto__":{},"')).code,"INPUT");
 const data=full([row(0.8,1)],[0,1],"Private contents");
 for(const bad of [null,[1,2,3],"Infinity",[-1,1],[1,1e7],[1,"1"]]){
   const r=checkWindow(source([{...data,rows:[{at:0,known:[bad],rest:null}]}]));
   a.equal(r.code,"RIVAL");a.equal(r.case,0);a.equal(r.at,0);
   a(!JSON.stringify(r).includes(data.name));
 }
 const t=trace(Array(2050).fill([0.1,0.2]),[1,2]);
 expect(source([t,{...t,name:"Second"}]),"COVERAGE");
 expect(source(Array(13).fill(data)),"CASES");
 expect(source([{...data,name:"\ud800"}]),"NAME");
});
// A separately computed full-vocabulary oracle. Hide a variable number of
// rivals on every step and provide only their extreme gap and gain.
test("compare partial claims with exhaustive rival scores on deterministic tapes",()=>{
 let seed=21459;
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
 const tally={available:0,blocked:0,uncertain:0};
 for(let n=0;n<600;n++){
   const tapes=Array.from({length:2+(n%2)},(_,i)=>{
     const window=i===1?null:[2,5];
     const steps=Array.from({length:6},(_,step)=>{
       const low=n%3===0?(window&&step>=2?0.04:0.82):rand()*0.94;
       return Array.from({length:6},()=>[low+rand()*0.4,rand()*1.3-0.25]);
     });
     const rows=steps.map(pairs=>{
       const cut=2+Math.floor(rand()*5),hidden=pairs.slice(cut);
       return {known:pairs.slice(0,cut),rest:hidden.length?
         [Math.min(...hidden.map(p=>p[0])),Math.max(...hidden.map(p=>p[1]))]:null};
     });
     return {steps,case:full(rows,window,"Story "+i)};
   });
   function exact(s){
     return tapes.map(t=>t.steps.slice(0,t.case.window?.[1]??6).findIndex(
       candidates=>candidates.some(([gap,gain])=>gain*s>gap)));
   }
   const success=changes=>changes.every((at,i)=>i===1?at===-1:at>=2&&at<5);
   const p=source(tapes.map(t=>t.case),rand()),r=checkWindow(p);
   a(r.ok);tally[r.range.kind]++;
   const changes=exact(p.strength);
   if(r.status==="projected")a(success(changes));
   r.cases.forEach((c,i)=>{
     if(c.firstCertain!==null)a(changes[i]>=0&&changes[i]<=c.firstCertain);
     if(changes[i]!==-1)a(c.firstPossible!==null&&c.firstPossible<=changes[i]);
   });
   if(r.range.kind==="available"){
     a(success(exact(r.range.midpoint)));
     a.equal(checkWindow({...p,strength:r.range.midpoint}).status,"projected");
   }
   if(r.range.kind==="blocked"){
     // Enumerate every distinct constant-ranking interval, including endpoints.
     const cuts=[0,1,...tapes.flatMap(t=>t.steps.flat().map(([gap,gain])=>gap/gain)).filter(x=>x>0&&x<1)].sort((a,b)=>a-b);
     for(let j=1;j<cuts.length;j++){
       a(!success(exact((cuts[j-1]+cuts[j])*0.5)));
       a(!success(exact(cuts[j])));
     }
   }
 }
 a(Object.values(tally).every(c=>c>20));
});
