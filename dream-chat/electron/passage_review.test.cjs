"use strict";
const {test}=require("node:test"),a=require("node:assert/strict"),os=require("node:os");
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),{spawnSync}=require("node:child_process");
const api=require("./lab_workspace.cjs"),{Station}=require("./station_host.cjs");
const {newSession,canonical}=require("./desktop_actions.cjs");
const p=path.join(__dirname,"passage_ledger.json"),pinned=fs.readFileSync(p),ledger=JSON.parse(pinned);
const Q=(name,input={})=>({command:"model."+name,input});
const agent={id:"probe",permissions:["readWeights"]};
const host=()=>({data:newSession()});
const ask=(name,input,t=agent)=>api.interact(host(),Q(name,input),t);
const query=(name,input,t)=>{
 const r=ask(name,input,t);a.equal(r.ok,true,r.code);
 if(t!==null)a.ok(canonical(r).length<2600,"would truncate the agent transport");
 return r.value;
};
function scratch(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-Writing-QA-"));
 t.after(()=>{fs.rmSync(dir,{recursive:true});});return dir;
}
test("No trial needed. The writing index binds one parent and three distinct CPU adapters",()=>{
 const v=query("passages",{});a.equal(v.archiveSha256,crypto.createHash("sha256").update(pinned).digest("hex"));
 a.deepEqual(v.cases[0].rows,[["original",11,319,"limit","reference"],["start",79,285,"limit","regression"],
             ["protected",79,285,"limit","regression"],["ranking",109,335,"limit","regression"]]);
 a.deepEqual(v.cases[1].rows.map(r=>r.slice(1)),[[0,282,"eos","reference"],[0,293,"eos","hold"],[0,338,"eos","hold"],[0,208,"eos","hold"]]);
 a.equal(new Set(Object.values(ledger.runs).map(r=>r.adapterSha256)).size,4);
 a.equal(ledger.runs.original.adapterSha256,null);
});
test("All six pairs use the first actual generated-ID split and independent visible split. Excerpts are literal",()=>{
 for(const [key,c] of Object.entries(ledger.cases))for(const id of ["start","protected","ranking"]){
    const input={case:key,adapter:id},v=query("passage",input),w=query("passage",input,null);
    const {document,...compact}=w;a.deepEqual(compact,v);a.equal("document" in v,false);
    const x=c.arms.original,y=c.arms[id],d=v.divergence;
    const n=x.ids.findIndex((x,i)=>x!==y.ids[i]);
    a.deepEqual([d.sharedTokens,d.originalID,d.adapterID],[n,x.ids[n],y.ids[n]]);
    a.equal(d.sharedCodepoints,Array.from(x.text).findIndex((v,i)=>v!==Array.from(y.text)[i]));
    for(const [side,r] of [["original",x],["edited",y]]){
       const chars=Array.from(r.text);
       a.equal(v.splitExcerpt[side],chars.slice(v.splitExcerpt.offset,d.sharedCodepoints+84).join(""));
       a.equal(document[side].text,r.text);
       a.equal(v[side].quote,chars.slice(v[side].offset,v[side].offset+Array.from(v[side].quote).length).join(""));
       a.equal(r.repeats.length,r.metrics.unwanted);
    }
    a.deepEqual(v.sameOutputAs,key==="oar"&&id!=="ranking"?[id==="start"?"protected":"start"]:[]);
    a.equal(v.decision,key==="oar"?"regression":"hold");
    a.equal(v.original.tailCycle,key==="oar"?2:null);
    a.equal(v.edited.tailCycle,key==="oar"?(id==="ranking"?1:2):null);
    a.equal(v.original.newAfterFirst,key==="oar");a.equal(v.edited.newAfterFirst,false);
    a.equal(v.edited.resumed,false);
 }
});
test("A worker can page all eight outputs and reconstruct every marked span across slice boundaries",()=>{
 for(const [key,c] of Object.entries(ledger.cases))for(const [arm,r] of Object.entries(c.arms)){
    let text="",offset=0;const flagged=new Set();
    do{
       const v=query("excerpt",{case:key,arm,offset});a.equal(v.offset,offset);a.equal(v.rawSha256,r.sourceSha256);
       for(const [i,x,y,j] of v.flags){a.deepEqual([x,y],r.spans[i]);a.ok(j<i&&x<offset+480&&y>offset);flagged.add(i);}
       text+=v.text;offset=v.next;
       if(offset!==null)a.equal(offset,Array.from(text).length);
    }while(offset!==null);
    a.equal(text,r.text);a.equal(flagged.size,r.metrics.unwanted);
 }
});
test("Unrelated grants, missing task scopes and archive writes are denied, including children",()=>{
 for(const cmd of ["passage","passages","excerpt"]){
   for(const permissions of [undefined,[],["readVectors"],["editWeights"],["delegate"]]){
      a.equal(ask(cmd,{}, {id:"child",parent:"p",root:"p",permissions}).code,"PERMISSION_DENIED");
   }
   a.equal(ask(cmd,{}, {permissions:["readWeights"]}).code,"NO_TASK_SCOPE");
   a.equal(api.writes.has("model."+cmd),false);
 }
 const h=host(),r=api.interact(h,Q("passages"),{id:"child",parent:"p",root:"p",permissions:["readWeights"]});
 a.ok(r.ok);a.equal(h.labScopes.size,0);a.equal(h.labStatus,undefined);
 a.equal(api.interact(h,Q("begin"),agent).code,"PERMISSION_DENIED");
 a.equal(api.interact(h,Q("passages",{trial:"fake"}),agent).code,"TRIAL_NOT_SHARED");
 a.ok(!JSON.stringify(h.data.events).includes("knock"));
});
test("Archive cannot be used to choose a file, re-label a direct edit, forge metrics or inject a trial",()=>{
 for(const v of [{case:"oar",adapter:"original"},{case:"../oar",adapter:"ranking"},
   {case:"oar",adapter:"target"},{case:"oar",adapter:"qwen-half"},{case:"tins",adapter:"ranking",path:"x"},
   {case:"oar",adapter:"ranking",flags:0},{case:"oar",adapter:"ranking",trial:"abc"}]){
   a.ok(!api.invoke(Q("passage",v)).ok);
 }
 for(const offset of [-1,1.5,true,4000,"0",null]){
   a.equal(ask("excerpt",{case:"oar",arm:"ranking",offset}).code,"INVALID_OFFSET");
 }
 a.equal(ask("passages",{root:"C:\\"}).code,"INVALID_FIELDS");
});
test("Standalone copy requires the exact ledger. It reads without a profile or any trial files",t=>{
 const dir=scratch(t),py=path.join(dir,"model_lab.py"),copy=path.join(dir,path.basename(p));
 fs.copyFileSync(path.join(__dirname,"model_lab.py"),py);
 const invoke=()=>JSON.parse(spawnSync(process.env.HEMLOCK_TEST_PYTHON || (process.platform==="win32"?"python":"python3"),["-I","-B","-S",py],{cwd:dir,input:JSON.stringify(Q("passages")),
       windowsHide:true,encoding:"utf8",env:{SystemRoot:process.env.SystemRoot,Path:process.env.Path||process.env.PATH,CUDA_VISIBLE_DEVICES:"-1"}}).stdout);
 a.equal(invoke().code,"MISSING_ARTIFACT");fs.writeFileSync(copy,pinned);a.ok(invoke().ok);
 const f=JSON.parse(pinned);f.cases.oar.arms.ranking.metrics.unwanted=0;fs.writeFileSync(copy,JSON.stringify(f));
 a.equal(invoke().code,"PIN_MISMATCH");a.deepEqual(fs.readdirSync(dir).sort(),["model_lab.py","passage_ledger.json"]);
});
test("Scripted team uses real read-only records, joins the loop and story checks, and cannot write to a trial",async t=>{
 const profile=scratch(t);
 const respond=x=>({text:JSON.stringify(x),outputTokens:16,promptTokens:120,elapsedMs:2,finish:"stop"});
 const result=msgs=>JSON.parse(msgs.at(-1).content.split("Hemlock tool result\n")[1]);
 const provider=async(who,msgs)=>{
   a.ok(msgs[0].content.includes("model.passage"));a.ok(!msgs[0].content.includes("model.begin"));
   if(who==="qwen4"){
     if(msgs.length===2)return respond({delegate:[{agent:"maple",task:"Review the crossing"},{agent:"liquid3",task:"Read the ending"}]});
     const joined=result(msgs).children;a.deepEqual(joined.map(x=>x.phase),["complete","complete"]);return respond({final:joined.map(x=>x.output).join(" / ")});
   }
   if(msgs.length===2)return respond(who==="maple"?Q("passage",{case:"oar",adapter:"ranking"}):Q("excerpt",{case:"tins",arm:"ranking",offset:900}));
   const q=result(msgs);a.ok(q.ok,q.code);
   if(who==="maple")return respond({final:"More repeats "+q.value.additionalRepeats});
   a.ok(q.value.text.includes("She never knew what it was"));return respond({final:"No cause shown"});
 };
 const h=new Station({profile,provider,confirm:async()=>true,training:async()=>({runs:[]})});
 h.catalog=h.catalog.map(m=>({...m,staged:true})); // Scripted provider only.
 try{
    const before=h.labRevision;
    await a.rejects(async()=>h.command("suggest",{source:"passage",case:"oar",adapter:"target"}),/recorded passage/);
    await h.command("suggest",{source:"passage",case:"oar",adapter:"ranking"});
    a.deepEqual(h.suggestion.permissions,["readWeights"]);a.equal(h.pool.jobs.size,0);
    const id=await h.command("start",{agent:"qwen4",mode:"agent",task:"Check both",permissions:["readWeights","delegate"],
       cooperation:{readOnly:true,sameModel:false,shareRequest:false,quoted:false}});
    await h.pool.wait(9000);const root=h.pool.jobs.get(id);
    a.equal(root.phase,"complete",root.error);a.equal(root.output,"More repeats 98 / No cause shown");
    a.ok([...h.pool.jobs.values()].every(j=>!j.effects.length));a.equal(h.labRevision,before);a.equal(h.labScopes.size,0);
 }finally{await h.shutdown();}
});
