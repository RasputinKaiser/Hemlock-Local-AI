'use strict';
const {randomUUID}=require('node:crypto');
const {readJSON,digest}=require('../desktop_actions.cjs');
const {handle,shape,instruction}=require('./contract.cjs');
const {allowedName}=require('../workspace_actions.cjs');
const scope='readWritingIncident',command='writing.assess';
const checks=require('./checks.cjs');
const {parseTrial}=require('./trial.cjs');
const {inspectRuns}=require('./phrase_review.cjs');
const task='Judge one private writing incident against the supplied request. Report your decision in Model Lab only.';
const mine=p=>Array.isArray(p)&&(p.includes(scope)||p.includes(checks.scope));
const one=p=>mine(p)&&p.length===1;
const slots=new WeakMap(),issued=new WeakSet(),bound=new WeakMap();
const need=(ok,code='INCIDENT_SCOPE')=>{if(!ok)throw Error(code)};
const no=code=>({ok:false,code,value:null}),yes=value=>({ok:true,code:'OK',value});
const terminal=t=>!t||['failed','complete','cancelled'].includes(t.phase);
const fresh=(h,x)=>x.currentRevision?x.currentRevision():!x.doc||h.documents.some(d=>d.name===x.doc&&d.versions.length===x.rev&&d.versions.at(-1).text===x.text);
function checked(h,id){
 const x=slots.get(h);
 need(x&&x.id===id,'INCIDENT_EXPIRED');
 need(fresh(h,x),'SOURCE_CHANGED');return x;
}
function taskFor(x){return x?.scope===checks.scope?x.task:task}
function commandFor(x){return x?.scope===checks.scope?checks.command:command}
function current(h,x){
 if(x?.scope===checks.scope)return checked(h,x.incident).milestones===x;
 return checked(h,x?.id)===x;
}
function suggestion(h,v){
 if(v.source==='milestones'){
   need(shape(v,'source','id','check'));
   const x=checked(h,v.id),m=x.milestones;
   need(m&&m.id===v.check&&!m.job&&!m.result&&!m.fault&&!checks.active(x.job)&&!h.approving,'CHECK_EXPIRED');
   checks.offerModel(m);m.offered=true;
   return {source:'Private requirements review',task:m.task,permissions:[checks.scope]};
 }
 need(shape(v,'source','id')&&v.source==='incident');
 const x=checked(h,v.id);need(!x.job&&!x.result&&!checks.active(x.milestones?.job));
 x.offered=true;
 return {source:'Private writing review',task,permissions:[scope]};
}
function ask(h,v,previous){
 const root=slots.get(h),scoped=v.permissions?.[0]===checks.scope;
 const x=scoped?root?.milestones:root;
 need(x&&x.offered&&!x.job&&!x.result&&fresh(h,root)&&(!previous||previous===x)&&one(v.permissions)&&
    !(scoped?checks.active(root.job):checks.active(root.milestones?.job))&&
    v.mode==='agent'&&v.task===taskFor(x)&&!v.continueId&&!v.reviewTrial&&!v.reviewExercise&&!v.studyProfile&&
    (!scoped||(!v.cooperation&&!x.fault)),
    'Prepare a fresh private incident in Model Lab');
 if(previous){x.offered=false;issued.add(x)}
 return x;
}
function attach(t,x){
 need(issued.delete(x)&&!x.job&&t.root===t.id&&!t.parent&&one(t.permissions)&&t.task===taskFor(x)&&
   t.permissions[0]===(x.scope||scope));
 x.job=t;x.agent=t.agent;x.jobID=t.id;bound.set(t,x);
 const record=x.scope===checks.scope?checks.issued(x):x.record;
 t.messages=[structuredClone(record.messages[1])];
}
function redact(t,v){
 if(!bound.has(t))return v;
 return {...v,sources:[],turns:v.turns.map(a=>({...a,text:'[private reply · view in Model Lab]'})),
   log:v.log.map(r=>({...r,detail:r.phase==='failed'?'Private review failed':r.phase})),
   error:v.error?'Review unavailable. Check the incident in Model Lab.':null};
}
function route(h,a,t){
 try{
   const x=bound.get(t);
   need(x&&current(h,x)&&x.job===t&&x.jobID===t.id&&x.agent===t.agent&&t.mode==='agent'&&one(t.permissions)&&
     t.id===t.root&&!t.parent&&!t.children.length&&h.pool.jobs.get(t.id)===t&&!terminal(t)&&
     x.pending===a&&a.command===commandFor(x)&&t.permissions[0]===(x.scope||scope)&&!x.result&&t.turns.length===1&&t.turns[0].finish==='stop');
   const reply=t.turns[0].text,review=assess(x,reply);
   need(review.ok&&digest(a.input)===digest(pick(x,review.value)));
   x.result=review.value;x.reply=reply;x.pending=null;
   // No verdict or author text enters generic effects, outputs or logs.
   return yes({recorded:true,executed:false});
 }catch{return no('INCIDENT_SCOPE')}
}
function pick(x,v){
 if(x.scope===checks.scope)return {receiptSha256:v.receiptSha256};
 const {decision,sentences,reason}=v;return {decision,sentences,reason};
}
function assess(x,reply){
 if(x.scope===checks.scope)return checks.assess(x,reply);
 return handle({op:'review',request:x.request,text:x.text,incidentSha256:x.record.incidentSha256,finish:'stop',reply});
}
async function finish(pool,t,r){
 const x=bound.get(t);
 need(x&&!x.result&&r.finish==='stop'&&t.turns.length===1&&t.turns[0].text===r.text);
 const evaluation=assess(x,r.text);
 if(!evaluation.ok){x.fault=evaluation.code;if(x.scope===checks.scope)x.partial=evaluation.value}
 need(evaluation.ok,'Invalid writing assessment');
 const action={command:commandFor(x),input:pick(x,evaluation.value)};
 x.pending=action;let result;
 try{result=await pool.command(t,action)}finally{x.pending=null}
 need(result.ok&&!terminal(t));
 t.output=x.scope===checks.scope?'Private requirement check returned. Open Model Lab → Check a draft.':'Private assessment received. Open Model Lab → Check a draft.';
 pool.event(t,'complete','Private review returned');
}
function status(h,x){
 const t=x.job;
 if(!fresh(h,x))return 'stale';
 if(x.saved)return 'recorded';
 if(!t)return x.result?'opinion':'ready';
 if(!terminal(t))return 'running';
 if(t.phase!=='complete'||!x.result)return t.phase==='cancelled'?'cancelled':'failed';
 if(h.provider)return 'opinion';
 if(t.sessions?.some(s=>s.status==='pending'))return 'verifying';
 return t.sessions?.length===1&&t.sessions[0].status==='released'&&/^[a-f0-9]{64}$/.test(t.sessions[0].hash)?'opinion':'unconfirmed';
}
function phraseView(text){
 // A missing supplement must not grant a capability or invalidate the original incident.
 try{return inspectRuns(text)}catch{return null}
}
function describe(h,x,full){
 const state=status(h,x),active=state==='opinion'||state==='recorded';
 const source=x.imported?'external-reply':x.job?(h.provider?'scripted-fixture':'desktop-session'):null;
 return {id:x.id,state,source,agent:x.job?.agent||null,job:x.job?.id||null,doc:x.doc,rev:x.rev,
    incidentSha256:x.record.incidentSha256,fault:x.fault||null,milestone:checks.describe(h,x.milestones,state==='stale'),
    result:active?x.result:null,reply:active?x.reply:null,handoff:x.saved||null,
    ...(full?{request:x.request,text:x.text,evidence:x.record.evidence,phraseRuns:phraseView(x.text),
      ...(x.trial?{trial:structuredClone(x.trial)}:{})}:{})};
}
const choices=['investigate','leave','hold'];
const validDispo=(d,decision)=>choices.includes(d)&&(d!=='investigate'||decision==='repair');
function verifyHandoff(row){
 const obj=(v,...k)=>shape(v,...k);
 const sha=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
 if(!obj(row,'schema','at','draftSha256','incidentSha256','decisionSha256','source','decision','disposition','execution','sha256'))return false;
 const {sha256,...v}=row;
 return v.schema==='hemlock.writing.decision.v1'&&Number.isSafeInteger(v.at)&&v.at>0&&
  [v.draftSha256,v.incidentSha256,v.decisionSha256].every(sha)&&['external-reply','scripted-fixture','desktop-session'].includes(v.source)&&
  ['repair','intentional','uncertain','clear','decline'].includes(v.decision)&&validDispo(v.disposition,v.decision)&&
  v.execution==='none'&&sha256===digest(v);
}
async function save(h,x,v){
 need(shape(v,'op','id','decisionSha256','disposition')&&!h.approving&&h.mode!=='confirming');
 const check=()=>need(checked(h,v.id)===x&&status(h,x)==='opinion'&&x.result?.decisionSha256===v.decisionSha256&&
   validDispo(v.disposition,x.result.decision)&&assess(x,x.reply).value?.decisionSha256===v.decisionSha256);
 check();
 const detail=describe(h,x,false),d=x.result;
 const row={schema:'hemlock.writing.decision.v1',at:Date.now(),draftSha256:d.textSha256,incidentSha256:d.incidentSha256,
   decisionSha256:d.decisionSha256,source:detail.source,decision:d.decision,disposition:v.disposition,execution:'none'};
 h.approving=true;
 try{
   const ok=await h.confirm('Keep a private diagnosis?', 'Review '+d.incidentSha256.slice(0,12)+' · '+detail.source+
    '\nOpinion · '+d.decision+'\nYour decision · '+v.disposition+
    '\nSave only the decision, source type, time and hashes. No draft or reason in the receipt. No job, model or file edits.','diagnosis');
   if(ok!==true)return no('DENIED_BY_USER');
   check();const old=h.writingReceipts;
   const sealed={...row,sha256:digest(row)};
   need(verifyHandoff(sealed)&&old.length<128,'RECEIPT_LIMIT');
   try{h.writingReceipts=[...old,sealed];h.save()}
   catch{h.writingReceipts=old;return no('WORKSPACE_SAVE_FAILED')}
   x.saved=sealed;return yes(describe(h,x,false));
 }finally{h.approving=false}
}
function releaseCheck(h,x){
 const m=x?.milestones;if(!m)return;
 need(terminal(m.job)&&!h.approving,'ACTIVE_REVIEW');
 if(m.job){
   m.job.messages=[];for(const r of m.job.turns)r.text='[private reply removed]';
   bound.set(m.job,{expired:true});
 }
 if(h.suggestion?.permissions?.includes(checks.scope)){h.suggestion=null;h.touch()}
 delete x.milestones;
}
function clear(h,x){
 if(!x)return;
 need(terminal(x.job)&&!h.approving,'ACTIVE_REVIEW');
 releaseCheck(h,x);
 if(x.job){
    // A terminal incident has no later turns or continuation grant.
    x.job.messages=[];for(const t of x.job.turns)t.text='[private reply removed]';
    bound.set(x.job,{expired:true});
 }
 if(h.suggestion?.permissions?.includes(scope)){h.suggestion=null;h.touch()}
 slots.delete(h);
 // Refresh every open reader even when the composer already cleared its invitation.
 h.touch();
}
async function desktop(h,v){
 try{
   const prior=slots.get(h);
   if(shape(v,'op')&&v.op==='current')return yes(prior?describe(h,prior,true):null);
   if(shape(v,'op')&&v.op==='history')return yes(h.writingReceipts.filter(verifyHandoff).slice().reverse());
   if(shape(v,'op','packet')&&v.op==='paste-trial'){
      need(!prior&&!h.approving,'TRIAL_SLOT');
      const {request,text,options,origin}=parseTrial(v.packet);
      const p=handle({op:'prepare',request,text});if(!p.ok)return p;
      const x={id:randomUUID(),request,text,doc:null,rev:null,record:p.value};
      x.milestones=checks.create(x,{op:'requirements',id:x.id,options});
      x.trial={...origin,initialCheck:x.milestones.id};
      const description=describe(h,x,true);
      slots.set(h,x);h.touch();return yes(description);
   }
   const paste=shape(v,'op','request','text')&&v.op==='prepare';
   const file=shape(v,'op','request','name','version')&&v.op==='file';
   if(paste||file){
      const d=file&&allowedName(v.name)&&h.documents.find(d=>d.name===v.name);
      need(!file||d&&d.versions.length===v.version&&Number.isSafeInteger(v.version),'SOURCE_CHANGED');
      const request=v.request,text=file?d.versions.at(-1).text:v.text;
      const p=handle({op:'prepare',request,text});if(!p.ok)return p;
      need(!prior?.currentRevision,'ACTIVE_REVIEW');
      clear(h,prior);
      const x={id:randomUUID(),request,text,doc:file?d.name:null,rev:file?v.version:null,record:p.value};
      slots.set(h,x);return yes(describe(h,x,true));
   }
   if(shape(v,'op','id')&&prior&&v.id===prior.id){
     if(v.op==='status')return yes(describe(h,prior,false));
     if(v.op==='clear'){clear(h,prior);return yes(null)}
   }
   const x=checked(h,v?.id);
   if(['requirements','manual','forget-check'].includes(v.op)){
     need(!h.approving,'ACTIVE_REVIEW');
     if(v.op==='requirements')x.milestones=checks.create(x,v);
     if(v.op==='manual'){
       const r=checks.manual(x,v);
       if(!r.ok)return no(r.code);
       if(h.suggestion?.permissions?.includes(checks.scope)){h.suggestion=null;h.touch()}
     }
     if(v.op==='forget-check'){
       need(!x.experimentKept,'CHECK_EXPIRED');
       need(shape(v,'op','id','check')&&x.milestones&&v.check===x.milestones.id,'CHECK_EXPIRED');
       releaseCheck(h,x);
     }
     return yes(describe(h,x,false));
   }
   if(v.op==='record')return await save(h,x,v);
   if(v.op==='import'&&shape(v,'op','id','packet')&&typeof v.packet==='string'&&v.packet.length<16384&&!x.job&&!x.result&&!h.approving){
     const p=readJSON(v.packet,32768);
     need(shape(p,'schema','incidentSha256','finish','reply','decisionSha256')&&p.schema==='hemlock.writing.return.v1'&&
       p.incidentSha256===x.record.incidentSha256&&p.finish==='stop','INPUT_MISMATCH');
     const r=assess(x,p.reply);
     need(r.ok&&p.decisionSha256===r.value.decisionSha256,'RESULT_MISMATCH');
     x.reply=p.reply;x.result=r.value;x.imported=true;x.offered=false;
     return yes(describe(h,x,false));
   }
   return no('UNAVAILABLE');
 }catch(e){return no(/^[A-Z_]{3,32}$/.test(e.message)?e.message:'INCIDENT_UNAVAILABLE')}
}
// Internal host capability only. The renderer has no API for supplying a record,
// validation function, approval token, task identity or released session.
function selectedTrial(h){
 const x=slots.get(h);
 if(!x?.trial)return null;
 return {id:x.id,title:'Unverified import · '+x.trial.role,text:x.text,request:x.request};
}
// Host-only reference to the currently selected non-authoritative import.
// Never forwarded to an agent. Dereferencing this identity from the desktop is forbidden.
function caseReference(h){
 const t=slots.get(h)?.trial;
 return t?{ticket:t.ticket,head:t.report,parent:t.role==='Original'}:null;
}
function bindTrial(h,id,currentRevision){
 const x=checked(h,id),m=x.milestones;
 need(!h.approving&&x.trial&&!x.currentRevision&&m&&m.id===x.trial.initialCheck&&
   ![x,m].some(b=>b.offered||b.result||b.fault||b.imported||b.job||b.manual)&&currentRevision(),'SOURCE_CHANGED');
 x.currentRevision=currentRevision;
 return id;
}
function beginExperiment(h,request,text,currentRevision){
 need(!slots.has(h)&&!h.approving,'ACTIVE_REVIEW');
 need(typeof currentRevision==='function'&&currentRevision(),'SOURCE_CHANGED');
 const p=handle({op:'prepare',request,text});need(p.ok,p.code);
 const x={id:randomUUID(),request,text,doc:null,rev:null,record:p.value,currentRevision};
 slots.set(h,x);return x.id;
}
function validateDispatch(h,t){
 if(!bound.has(t))return;
 const x=bound.get(t);
 need(x&&current(h,x)&&x.job===t&&t.id===t.root&&!t.parent&&!t.children.length&&t.agent===x.agent&&
  one(t.permissions)&&t.permissions[0]===(x.scope||scope)&&!terminal(t)&&!x.result&&!t.turns.length,'SOURCE_CHANGED');
}
function readExperiment(h,id,check){
 const x=checked(h,id),m=x.milestones,t=m?.job;
 need(x.currentRevision&&m&&m.id===check&&!m.manual&&m.result&&t&&t.id===m.jobID&&bound.get(t)===m&&
   t.phase==='complete'&&m.agent===t.agent&&t.root===t.id&&!t.parent&&!t.children.length&&!t.effects.length&&
   t.turns.length===1&&t.turns[0].finish==='stop'&&t.turns[0].text===m.reply&&
   one(t.permissions)&&t.permissions[0]===checks.scope,'REVIEW_REQUIRED');
 const v=checks.describe(h,m,false),replay=checks.assess(m,m.reply);
 need(v.state==='reviewed'&&replay.ok&&digest(v.result)===digest(replay.value)&&
   v.modelCheckSha256===m.modelRecord.checkSha256&&v.incidentSha256===x.record.incidentSha256,'REVIEW_UNCONFIRMED');
 return {v,t};
}
module.exports={markKept:(h,id)=>{checked(h,id).experimentKept=true},selectedTrial,caseReference,bindTrial,ownsExperiment:(h,id)=>slots.get(h)?.id===id,beginExperiment,readExperiment,validateDispatch,mine,one,task,scope,command,instruction,
 isCommand:k=>k===command||k===checks.command,taskFor,
 commandFor:t=>commandFor(bound.get(t)),
 prompt:t=>{const x=bound.get(t);return x?.scope===checks.scope?checks.issued(x).messages[0].content:
   x?.record?.messages[0]?.content||instruction},
 confirmation:x=>x?.scope===checks.scope?checks.confirmation(x):null,
 has:t=>bound.has(t),suggestion,ask,attach,redact,route,finish,desktop,verifyHandoff};
