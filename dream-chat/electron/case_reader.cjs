'use strict';
// Trusted workstation host, deliberately outside the renderer and public tool registry.
// Bind exactly one operator-selected intake before handing a read function to a worker.
const path=require('node:path'),fs=require('node:fs'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const {installed,decode}=require('./operator_gate.cjs');
const boundary=require('./boundary.cjs'),{only}=boundary;
const {readJSON,canonical}=require('./desktop_actions.cjs');
const PY='C:\\Python314\\python.exe',DIR=path.resolve(__dirname,'../../operator');
const base='2fad7b4903781aca6b1171881f2d273989fe1735b6b3ea704bc486b472d98039';
const fail=code=>({ok:false,code,value:null}),ok=value=>structuredClone({ok:true,code:'OK',value});
const need=b=>{if(!b)throw Error('CASE_NOT_VERIFIED')};
const bnd=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
function backend(body){
 installed();
 const keys=['SYSTEMROOT','WINDIR','COMSPEC','PROGRAMFILES','PROGRAMFILES(X86)','PROGRAMDATA','SYSTEMDRIVE','OS','PATHEXT','PROCESSOR_ARCHITECTURE','TEMP','TMP','USERPROFILE','LOCALAPPDATA','APPDATA','NUMBER_OF_PROCESSORS','HOMEDRIVE','HOMEPATH'];
 const env=Object.fromEntries(keys.filter(k=>typeof process.env[k]==='string').map(k=>[k,process.env[k]]));
 Object.assign(env,{CUDA_VISIBLE_DEVICES:'-1',PATH:'C:\\Windows\\System32;C:\\Windows;C:\\Python314',OMP_NUM_THREADS:'1',OPENBLAS_NUM_THREADS:'1'});
 const input=Buffer.from(JSON.stringify(body));need(input.length<=65536);
 const result=spawnSync(PY,['-I','-S','-B',path.join(DIR,'verify_case.py')],{cwd:DIR,env,input,shell:false,windowsHide:true,timeout:330000,maxBuffer:1200000});
 need(result.status===0&&!result.error&&result.stdout.length);
 return result.stdout;
}
function check(input){
 need(only(input,['request','mode'])&&['diagnose','repair'].includes(input.mode));
 const plan=readJSON(backend({check:input.request,mode:input.mode}).toString('utf8'));
 need(plan.checked&&plan.mode===input.mode&&!plan.started&&!Object.hasOwn(plan,'approval')&&!plan.deployment);
 return plan;
}
function parcel(input){
 need(only(input,['ticket','parcelSha256']));
 const r=readJSON(backend(input).toString('utf8'));
 need(r.reviewOnly&&r.sha===input.parcelSha256&&r.promotion===false);
 return r;
}
function verified(ticket){
 const entry=decode(backend({ticket})).review;
 need(entry?.accepted&&entry.kind==='operator-intake'&&entry.provenance==='checked-local-chain'&&entry.intake.sha===ticket.sha&&
    entry.intake.result===ticket.result&&entry.intake.reportSha===ticket.reportSha&&entry.intake.transaction===ticket.transaction);
 return entry;
}
function permissions(t){
 return t&&typeof t.id==='string'&&t.id.length>0&&Array.isArray(t.permissions)&&t.permissions.includes('readWeights')&&
   t.permissions.every(k=>['readWeights','delegate'].includes(k));
}
function budgetOK(b){return b===null||(only(b,['min','max'])&&bnd(b.max,100000)&&bnd(b.min,b.max)&&b.min>0)}
function bindSession(spec,owner){
 need(permissions(owner)&&!owner.parent&&(!owner.root||owner.root===owner.id));
 need(only(spec,['ticket','share','budget'])&&['metrics','target'].includes(spec.share)&&budgetOK(spec.budget));
 const ownerId=owner.id,canDelegate=owner.permissions.includes('delegate'),target=spec.share==='target',budget=structuredClone(spec.budget);
 const e=verified(spec.ticket),r=e.row,meta=e.intake,has=!!r.edited;
 // Reuse the pinned frame reader, but never combine archived and operator data.
 const impl=path.resolve(__dirname,'studio/patterns-v1/patterns.cjs');
 need(fs.realpathSync.native(impl)===impl&&fs.lstatSync(impl).nlink===1&&crypto.createHash('sha256').update(fs.readFileSync(impl)).digest('hex')==='f6fab0e1888101d6ec6b38760ff89768e72ecd0ba414fa114ef8393578c53ed3');
 const {inspect}=require(impl);
 const data={original:r.original,replay:r.edited},scan={};
 const summarize=k=>{
  const v=data[k];if(!v)return null;
  let z;try{z=inspect({text:v.text,stop:v.stop})}catch{z=null}
  scan[k]=z;
  const words=[...new Intl.Segmenter('en',{granularity:'word'}).segment(v.text)].filter(t=>t.isWordLike).length;
  return {words,ids:v.tokens.length,stop:v.stop,inRange:budget?words>=budget.min&&words<=budget.max:null,
    exactRepeats:z?.exactRepeats??null,patternSentences:z?(z.span?.sentences||0):null,cue:z?.cue??'unavailable'};
 };
 const original=summarize('original'),replay=summarize('replay');
 const controls=r.controls.map(c=>[c.name,c.identical,c.firstDifference]);
 const summary={schema:'hemlock.bound.v1',scope:spec.share,mode:meta.mode,screen:meta.vote,decision:r.decision,
  status:e.status,blocks:e.checks.blocks,requestBudget:budget,budgetSource:budget?'supplied separately by host':'not supplied',
  original,replay,forecastMatched:e.checks.firstMatched,firstChanged:r.observed?.firstDifference??null,
  controls:has?controls:null,calibrationIdentical:has?controls.slice(0,3).filter(c=>c[1]).length:null,
  preservationIdentical:has?controls.slice(3).filter(c=>c[1]).length:null,
  caution:'One request. Missing checks are unknown. Review intent, deliberate repeats, factual continuity and the ending. No rank tables on this route.',
  authority:'read-only',promotion:false};
 const ref={caseSha256:meta.sha,reportSha256:meta.reportSha,candidateSha256:r.candidate?.sha256??null,
   baseSha256:has?base:null,reviewOnly:true,installed:false,canExecute:false,controlFailures:controls.filter(c=>!c[1]),
   disposition:e.status,blocks:e.checks.blocks,
   transfer:has?'The human can reopen Verify a result with the original receipt, then select Review copy in the native operator. No automatic delivery.':'No authorized replay. No adapter to transfer.',
   rollback:'No base change. If separately evaluated, close only the isolated process. Restore a fresh verified base with no active adapters. Compare original IDs before use.'};
 const forms={
  'model.caseSummary':{},'model.caseEvidence':{},'model.handoff':{},'model.patterns':{arm:'original'},
  ...(target?{'model.spanCheck':boundary.forms['model.spanCheck'],'model.caseDraft':{arm:'original',start:0},'model.caseText':{field:'request',start:0}}:{})
 };
 function page(s,start){
   if(typeof s!=='string'||!s.length)return fail('UNAVAILABLE');
   if(!bnd(start,s.length-1)||/[\uDC00-\uDFFF]/.test(s[start]))return fail('OUT_OF_RANGE');
   let end=Math.min(s.length,start+800);if(/[\uD800-\uDBFF]/.test(s[end-1]))end--;
   return ok({units:'UTF-16',start,text:s.slice(start,end),next:end===s.length?null:end});
 }
 function handle(q,task){
  const parent=task?.parent;
  if(!permissions(task)||!(parent?canDelegate&&parent===ownerId&&task.root===ownerId&&task.id!==ownerId&&task.permissions.length===1:
      task.id===ownerId&&(!task.root||task.root===ownerId)))return fail('PERMISSION_DENIED');
  if(!only(q,['command','input'])||typeof q.command!=='string'||!Object.hasOwn(forms,q.command))return fail('OUT_OF_SCOPE');
  const k=q.command,v=q.input;
  if(!only(v,Object.keys(forms[k])))return fail('INVALID_INPUT');
  if(k==='model.caseSummary')return ok(summary);
  if(k==='model.handoff')return ok(ref);
  if(k==='model.caseEvidence'){
    const c=r.candidate;
    return ok({caseSha256:ref.caseSha256,source:ref.reportSha256,baseSha256:ref.baseSha256,projection:c?{
      index:c.index,token:c.token,norm:c.norm,projectedBefore:c.projectedBefore,projectedAfter:c.projectedAfter,
      observedBefore:r.original.tokens[c.index]??null,observedAfter:r.edited.tokens[c.index]??null,sha256:c.sha256}:null,
      firstChange:summary.firstChanged,forecastMatched:summary.forecastMatched,stop:replay?.stop??null,
      logging:'No per-position log probabilities recorded. Replay IDs alone cannot establish margins.',
      changedControls:ref.controlFailures,checks:summary.blocks,reviewOnly:true});
  }
  if(k==='model.spanCheck'){
     const chosen=has?data.replay:data.original;
    if(!bnd(v.latest,Math.min(447,chosen.tokens.length-1-(chosen.tokens.at(-1)===151645?1:0))))return fail('OUTSIDE_NONSTOP_IDS');
    return boundary.answer(q);
  }
  if(k==='model.caseText'){
    if(!['request','screen','diagnosis','prediction','reason'].includes(v.field))return fail('INVALID_INPUT');
    return page(({request:r.request,screen:meta.rationale,diagnosis:r.diagnosis,prediction:r.candidate?.prediction,reason:r.reason})[v.field],v.start);
  }
  if(!['original','replay'].includes(v.arm))return fail('INVALID_INPUT');
  if(!data[v.arm])return fail('UNAVAILABLE');
  if(k==='model.caseDraft')return page(data[v.arm].text,v.start);
  const z=scan[v.arm];if(!z)return fail('UNAVAILABLE');const b=z.span;
  return ok({arm:v.arm,cue:z.cue,source:z.source,units:z.units,exactRepeats:z.exactRepeats,span:b?{
    start:b.start,end:b.end,sentences:b.sentences,cycles:b.cycles,sentencesPerCycle:b.sentencesPerCycle,
    excerpt:target?b.text.slice(0,640):null,more:target&&b.text.length>640}:null,meaning:'Structural cue only. Do not infer intent.'});
 }
 let closed=false;
 return Object.freeze({commands:structuredClone(forms),close:()=>{closed=true},query:(q,t)=>{
   if(closed)return fail('SESSION_CLOSED');
   try{const r=handle(q,t);return canonical(r).length<2800?r:fail('RESULT_TOO_LARGE')}catch{return fail('INVALID_INPUT')}
 }});
}
function invoke(verb,x){
 if(verb==='check')return ok(check(x));
 if(verb==='verify-copy')return ok(parcel(x));
 need(verb==='review'&&only(x,['ticket','share','budget','queries'])&&Array.isArray(x.queries)&&x.queries.length>0&&x.queries.length<=12);
 const owner={id:'receipt-reader',permissions:['readWeights']};
 const session=bindSession({ticket:x.ticket,share:x.share,budget:x.budget},owner);
 try{
  const replies=x.queries.map(q=>session.query(q,owner));
  return {ok:replies.every(r=>r.ok),code:replies.every(r=>r.ok)?'OK':'QUERY_REJECTED',value:replies};
 }finally{session.close()}
}
module.exports=Object.freeze({bindSession,check,parcel});
if(require.main===module){
 const parts=[];let size=0;
 process.stdin.on('data',b=>{size+=b.length;if(size<=65536)parts.push(b)});
 process.stdin.on('end',()=>{
   let r;
   try{need(size<=65536&&process.argv.length===3);r=invoke(process.argv[2],readJSON(new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(parts)),65536))}
   catch{r=fail('CASE_NOT_VERIFIED')}
   process.stdout.write(JSON.stringify(r)+'\n');if(!r.ok)process.exitCode=2;
 });
}
