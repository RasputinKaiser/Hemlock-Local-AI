"use strict";
const {test}=require("node:test"),a=require("node:assert/strict");
const {guide}=require("./command_guide.cjs");
const {DeskPool,defaults}=require("./desk_pool.cjs");
const {permitted,grants}=require("./lab_workspace.cjs");
const {groups,toggleAccess,describeAccess,needsSource,invalidAccess}=require("../src/station/taskAccess.js");
const names=items=>items.map(x=>x.name).sort();
const summary=(g,readOnly=false,disabled=[])=>describeAccess(guide(),g,readOnly,disabled);
test("all standard grants are selectable and prerequisite toggles are closed for every reachable combination",()=>{
 const all=groups.flatMap(([,keys])=>keys);a.deepEqual([...all].sort(),[...grants].sort());
 const valid=g=>(!g.includes("readHistory")||g.includes("readFiles"))&&
   (!g.includes("proposeVectors")||g.includes("readVectors"))&&
   (!g.includes("editWeights")||g.includes("readWeights"))&&
   (!g.includes("selectWeights")||g.includes("editWeights"));
 let seen=0;
 for(let n=0;n<1<<all.length;n++){
   const g=all.filter((_,i)=>(1<<i)&n);if(!valid(g))continue;
   for(const k of all){const result=toggleAccess(g,k);a(valid(result));a.equal(result.includes(k),!g.includes(k))}
   seen++;
 }
 a(seen>5000);
});
test("experiments ask the user which source to share, and private grants are never approximated",()=>{
 a.equal(summary(["prepareExperiment"]),null);
 a.deepEqual(toggleAccess([],"prepareExperiment"),["prepareExperiment"]);
 for(const source of ["readNotes","readFiles"]){
   const g=["prepareExperiment",source,"delegate"],r=summary(g);
   a(!needsSource(g));a(needsSource(toggleAccess(g,source)));
   a(names(r.parent).includes("experiment.propose"));a(!names(r.child).includes("experiment.propose"));
 }
 for(const g of [["readEditStudy"],["oneFile"],["proposeClinic"],["readNotes","unrecognized"]])a.equal(summary(g),null);
});
test("invalidated plugins remain visible as disabled and review overlaps do not change the action count",()=>{
 const x=summary(grants,true,["physics","calculator"]);
 a(names(x.off).includes("physics.run"));a(names(x.off).includes("calculator.subtract"));
 a(names(x.approval).includes("model.branch"));a(names(x.trial).includes("model.branch"));
 a(!x.child.some(t=>t.trial||t.review||t.parentOnly));a(names(x.child).includes("calculator.add"));
 const base=summary([]);a.equal(base.parent.length,12);a.equal(base.child,null);a(!base.approval.length);
});
test("projected parent commands equal the runtime resolver on each valid one, two and three-grant route",()=>{
 const check=(g,start)=>{
   if(!invalidAccess(g)){
     const expected=guide().filter(c=>permitted(c.name,g,{id:"parent",root:"parent",parent:null}));
     a.deepEqual(names(summary(g).parent),names(expected));
   }
   if(g.length<3)for(let i=start;i<grants.length;i++)check([...g,grants[i]],i+1);
 };
 check([],0);
});
test("match exact parent and child command signatures in real pool prompts with a scripted provider",async()=>{
 const cases=[[],["apps","plugins"],["plugins","writeNotes","readNotes"],["readFiles","writeFiles","readHistory"],
   ["prepareExperiment","readNotes","readThreads"],["readWeights","editWeights","selectWeights"],
   ["readVectors","proposeVectors"],grants.filter(x=>x!=="delegate")];
 for(const keys of cases)for(const readOnly of [false,true]){
   const permissions=[...keys,"delegate"];
   const commands=summary(permissions,readOnly);
   const first=new Map();
   const pool=new DeskPool({execute:()=>{throw Error("no action")},infer:async(agent,msgs,cap,id)=>{
     const child=!!pool.jobs.get(id).parent;
     if(!first.has(child))first.set(child,msgs[0].content);
     const action=!child&&msgs.length===2?{delegate:[{task:"A bounded fictional question",agent:"maple"}]}:{final:"Recorded"};
     return {text:JSON.stringify(action),finish:"stop",elapsedMs:1,outputTokens:15,promptTokens:120};
   }});
   const id=pool.start({agent:"qwen4",task:"Check the sample",permissions,cooperation:{...defaults,readOnly}});
   await pool.wait();a.equal(pool.jobs.get(id).phase,"complete");
   for(const [child,expected] of [[false,commands.parent],[true,commands.child]]){
     const raw=first.get(child).split("\nPermitted tools and field types:\n");
     a.equal(raw.length,2);
     const actual=raw[1].split("\n");
     if(readOnly)a.match(actual.pop(),child?/^This subtask has read-only access\./:/^Children can only inspect or calculate\./);
     a.deepEqual(actual.sort(),expected.map(x=>x.signature).sort(),JSON.stringify({keys,readOnly,child}));
   }
 }
});

const cli=require("node:path").join(__dirname,"../scripts/plan-access.cjs");
const {spawnSync}=require("node:child_process");
const scenario={permissions:["plugins","readNotes","writeNotes","delegate","prepareExperiment"],readOnlyChildren:true,disabledPlugins:["library"],check:[]};
function run(input,status){
 const res=spawnSync(process.execPath,[cli],{input:typeof input==="string"?input:JSON.stringify(input),timeout:8000,
    windowsHide:true,encoding:"utf8",env:{...process.env,CUDA_VISIBLE_DEVICES:"-1"}});
 a.equal(res.status,status,res.stderr);a.equal(res.stderr,"");
 const r=JSON.parse(res.stdout);
 a.equal(r.authorization,false);a.equal(r.execution,false);a.equal(r.schema,"hemlock.access.v1");
 return r;
}
const check=(command,by="parent")=>({command,by});
test("the stdin planner separates visibility, trial, review, plugin and delegation boundaries",()=>{
 const r=run({...scenario,check:[
   check("memory.pin"),check("memory.pin","child"),check("physics.run","child"),
   check("library.read"),check("experiment.propose","child"),check("tables.stats"),
   check("model.editEffects"),check("unknown.action")
 ]},3);
 a.equal(r.ok,true);a.equal(r.allInScope,false);
 a.deepEqual(r.results.map(x=>x.code),["IN_SCOPE","READ_ONLY_CHILD","READ_ONLY_CHILD","PLUGIN_OFF","PARENT_ONLY",
   "MISSING_ACCESS","SPECIAL_SCOPE","UNKNOWN_COMMAND"]);
 a.equal(r.results[0].review,true);a.deepEqual(r.results[5].missingAnyOf,[["readFiles"]]);
 a(r.listed.parent.includes("library.read"));a(r.listed.disabled.includes("library.read"));
 const none=run({...scenario,permissions:[],readOnlyChildren:false,check:[check("desktop.list","child")]},3);
 a.equal(none.results[0].code,"NO_DELEGATION");a.equal(none.listed.childCeiling,null);
 const valid=run({...scenario,permissions:["delegate","readWeights","editWeights","selectWeights"],
   check:[check("model.inspect","child"),check("model.begin"),check("model.branch")]},0);
 a.equal(valid.allInScope,true);a.equal(valid.results[1].trial,true);a.equal(valid.results[1].review,false);
 a.equal(valid.results[2].review,true);a.equal(valid.results[2].trial,true);
 a.equal(run(scenario,0).allInScope,null);
});
test("an invalid access plan never becomes a standard summary or echoes text",()=>{
 for(const [input,code] of [
   [{...scenario,permissions:["readHistory","delegate"]},"MISSING_PREREQUISITE"],
   [{...scenario,permissions:["prepareExperiment","delegate"]},"CHOOSE_SOURCE"],
   [{...scenario,permissions:["oneFile"]},"INVALID_GRANTS"],
   [{...scenario,disabledPlugins:["unspecified"]},"PLUGIN_LIST"],
   [{...scenario,permissions:[]},"CHILD_MODE"]
 ]){
   const p=run(input,2);a.equal(p.ok,false);a.equal(p.code,code);a(!p.listed);
 }
 for(const input of ['{"check":[],"check":["private"]}',{...scenario,task:"private"},
    {...scenario,check:[{...check("memory.pin"),input:"private"}]}," ".repeat(8192)+"private"]){
   const p=run(input,2);a.equal(p.ok,false);a(!JSON.stringify(p).includes("private"));
 }
});

test("desktop.list excludes disabled plugins for each role after the model sees their signatures",async()=>{
 const {interact}=require("./lab_workspace.cjs");
 const {newSession}=require("./desktop_actions.cjs");
 const disabled=["library","physics"];
 for(const readOnly of [true,false]){
   const view=summary(grants,readOnly,disabled);
   const lists=new Map();
   const host={data:newSession({disabled}),archive:[],catalog:[],documents:[],pinned:[],reviewed:[]};
   const pool=new DeskPool({execute:(q,t)=>interact(host,q,t),infer:async(agent,messages,cap,id)=>{
     const t=pool.jobs.get(id),role=t.parent?"child":"parent";
     let row={command:"desktop.list",input:{}};
     if(messages.length>2){
       if(messages.length===4)lists.set(role,JSON.parse(messages[3].content.split("\n")[1]));
       row=!t.parent&&!t.children.length?{delegate:[{agent:"liquid3",task:"List available tools."}]}:{final:"Observed"};
     }
     return {text:JSON.stringify(row),finish:"stop",elapsedMs:1,promptTokens:82,outputTokens:17};
   }});
   const id=pool.start({agent:"qwen4",task:"Compare tools",permissions:grants,cooperation:{...defaults,readOnly}});
   await pool.wait();a.equal(pool.jobs.get(id).phase,"complete");
   for(const role of ["parent","child"]){
     const r=lists.get(role);a(r?.ok);a(!r.truncated);
     a.deepEqual([...r.value.actions].sort(),names(view[role].filter(c=>!view.off.includes(c))));
   }
 }
});
