"use strict";
// Archive reader for two specific *open*, already-completed Cedar CPU diagnostics.
// Passing means that the local records and scoring inputs match the checked copies.
// It never opens training weights or proves a new model run.
const {readJSON,digest}=require("./desktop_actions.cjs");
const fs=require("node:fs"),path=require("node:path"),{createHash}=require("node:crypto");
const roster={
  panel:"1c17f886695e3677055ebced97dd4dfe2566f7d2ef823c0c2bd1f789e6842f42",
  "step-1500":"33dca8f792edc50c830310c24abe0cca4192a0569326461a35a7436551a530ba",
  "step-3200":"15baa890ae328a1f7b3620a8d474df4ff5df98cd8015051535fe5e5209f183ce"
};
const need=(ok,msg)=>{if(!ok)throw Error(msg);};
function read(dir,name){
 const p=path.join(dir,name+".json"),s=fs.lstatSync(p);
 need(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.size<=100000&&path.relative(p,fs.realpathSync.native(p))==="","Unsafe archive file");
 const bytes=fs.readFileSync(p);
 need(createHash("sha256").update(bytes).digest("hex")===roster[name],"Changed "+name+" receipt");
 return readJSON(bytes.toString("utf8"),100000);
}
function summarize(x,step,depth){
 const a=x.results.rows.map(row=>{
    const arm=row.arms[depth],g=arm.generation,loss=arm.suffix;
    need(g.ids.length===g.forwards.length&&g.ids.length===8&&!g.natural_eos&&g.stop==="cap"&&
      !g.ids.includes(x.eos)&&g.forwards.every(p=>p.executed===depth&&!p.early),"Unexpected generation or loop profile");
    let nats=null;
    if(loss&&loss.nll_nats){
      need(loss.tokens===row.reference_ids.length&&loss.tokens===loss.nll_nats.length&&loss.nll_nats.every(z=>Number.isFinite(z)&&z>=0),"Bad token losses");
      nats=loss.nll_nats.reduce((a,b)=>a+b,0)/loss.tokens;
      need(Math.abs(nats-loss.mean_nats)<1e-10,"Suffix mean mismatch");
    }else need(row.id==="play","Missing suffix evidence");
    return {id:row.id,score:row.score,prompt:row.prompt,reference:row.reference,ids:g.ids,text:g.text,nats,
      tokens:loss?.tokens??null,stop:g.stop,executed:g.forwards.reduce((n,p)=>n+p.executed,0),
      hit:g.stopped_match,eligible:g.stopped_match!==null};
 });
 const summary=x.results.summary[depth];
 const eligible=a.filter(row=>row.eligible).length,hits=a.filter(row=>row.hit).length,passes=a.reduce((v,r)=>v+r.executed,0);
 need(eligible===summary.eligible&&hits===summary.rule_and_eos&&passes===summary.actual_loop_passes&&summary.natural_eos===0,"Wrong historical aggregates");
 return {step,seen:x.checkpoint.seen,depth,eligible,hits,passes,rows:a};
}
function compare(panel,A,B){
 for(const [i,x] of [A,B].entries()){
   const c=x.checkpoint;
   need(x.format==="cedar3_cpu_xray_1"&&x.status==="OPEN_DIAGNOSTIC"&&x.mode==="evaluate"&&
       !x.cuda&&x.weights_loaded&&c.weights_verified&&!c.optimizer_loaded&&x.protocol.device==="cpu"&&
       c.panel===roster.panel&&digest(x.policy)===digest(panel.comparison)&&c.step===[1500,3200][i]&&
       c.seen===c.step*16384&&c.seed===20261228,"Incompatible checkpoint receipt");
   need(x.results.rows.length===6&&x.panel.length===6&&panel.cases.length===6&&panel.cases.every((p,i)=>{
     const r=x.results.rows[i];
     return Object.keys(p).every(k=>p[k]===r[k])&&Object.keys(x.panel[i]).every(k=>digest(x.panel[i][k])===digest(r[k]));
   }),"Panel roster or tokenization changed");
 }
 for(const k of ["tokenizer","trainer","class_ids","config","code","layout","total_params","seed"])need(digest(A.checkpoint[k])===digest(B.checkpoint[k]),"Different "+k);
 for(const k of ["protocol","software","panel","executed_scale","eos"])need(digest(A[k])===digest(B[k]),"Different "+k);
 const entries=[A,B].map(x=>({checkpoint:x.checkpoint.checkpoint,manifest:x.checkpoint.manifest,step:x.checkpoint.step,
   seen:x.checkpoint.seen,arms:[1,2].map(d=>summarize(x,x.checkpoint.step,d))}));
 return {source:"archived-open-cpu",roster,entries,tokenizer:A.checkpoint.tokenizer,seed:A.checkpoint.seed,
   model:A.executed_scale,params:A.executed_params,unsupported:A.unsupported,cap:A.policy.maxNewTokens};
}
function inspectArchive(dir=path.resolve(__dirname,"../../local-evidence")){
 return compare(...Object.keys(roster).map(file=>read(dir,file)));
}
function summary(a){
 return {source:a.source,seed:a.seed,cap:a.cap,entries:a.entries.flatMap(e=>e.arms.map(({rows,...arm})=>({...arm,
   meanNatsByPrompt:Object.fromEntries(rows.map(row=>[row.id,row.nats]))})))};
}
module.exports={inspectArchive,summary,compare,roster};
if(require.main===module){
 try{console.log(JSON.stringify(summary(inspectArchive()),null,2));}
 catch(e){console.error(JSON.stringify({status:"unavailable",reason:e.message}));process.exitCode=2;}
}
