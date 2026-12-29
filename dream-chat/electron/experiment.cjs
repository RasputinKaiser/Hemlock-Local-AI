'use strict';
// Selected drafts are ephemeral. Saved records hold only typed fields and integrity bindings.
// No external data lookup, script execution, renderer-supplied path or training command.
const {randomUUID}=require('node:crypto');
const {digest}=require('./desktop_actions.cjs');
const {allowedName}=require('./workspace_actions.cjs');
const inc=require('./incident/access.cjs');
const record=require('./experiment_record.cjs');
const {need,hex,sha,shape}=record;
const comparison=require('./case_compare.cjs');
const sessions=new WeakMap();
function init(h,s){
 const db=s===undefined?{reviews:[],links:[],revoked:[]}:s;
 need(record.validStore(db),'Damaged experiment records. Workspace left intact.');
 h.research=db;sessions.set(h,{approved:new Set(),draft:null,requested:null,advice:new Map(),offer:null});
}
function room(h){const z=sessions.get(h);need(z,'RESEARCH_UNAVAILABLE');return z}
function locate(h,ref){
 need(shape(ref,'kind','key','revision'),'SOURCE');
 const {kind,key,revision}=ref;
 let text,title;
 if(kind==='import'){
    const x=inc.selectedTrial(h);
    need(x&&x.id===key&&revision===1,'SOURCE_CHANGED');text=x.text;title=x.title;
 }else if(kind==='file'){
   const d=typeof key==='string'&&allowedName(key)&&h.documents.find(d=>d.name===key);
   need(d&&d.versions.length===revision&&Number.isSafeInteger(revision),'SOURCE_CHANGED');
   text=d.versions.at(-1).text;title=d.name;
 }else{
   need((kind==='memory'||kind==='queue')&&Number.isSafeInteger(key)&&revision===1,'SOURCE');
   const n=h.data.notes.find(n=>n.id===key);
   need(n&&(kind==='memory'?h.pinned:h.reviewed).includes(key),'SOURCE_CHANGED');
   text=n.body;title=n.title;
 }
 need(typeof text==='string'&&typeof title==='string','SOURCE_CHANGED');
 return {text,title,origin:{kind,ref:digest({kind,key,title}),revision,draft:sha(text)}};
}
function resolve(h,o){
 const {kind,revision}=o;
 const keys=kind==='import'?[inc.selectedTrial(h)?.id]:kind==='file'?h.documents.map(x=>x.name):kind==='memory'?h.pinned:h.reviewed;
 for(const key of keys){
   try{
     const title=kind==='file'?key:kind==='import'?inc.selectedTrial(h)?.title:h.data.notes.find(n=>n.id===key)?.title;
     if(!title||digest({kind,key,title})!==o.ref)continue;
     const v=locate(h,{kind,key,revision});
     if(v.origin.ref===o.ref&&v.origin.draft===o.draft)return v;
   }catch{}
 }
 return null;
}
// Removing a pin or queue membership is a durable revocation. Re-pinning cannot
// resurrect a previous brief. A file revision is monotonic, even for identical text.
function invalidate(h){
 const s=room(h),d=s.draft;
 if(s.pending&&!resolve(h,s.pending.origin))s.pending.expired=true;
 if(s.requested?.origin&&!resolve(h,s.requested.origin))s.requested=null;
 if(d&&!resolve(h,d.origin))d.stale=true;
 for(const r of h.research.reviews){
   if(!h.research.revoked.includes(r.sha256)&&!resolve(h,r.origin))h.research.revoked.push(r.sha256);
 }
}
function fresh(h,r){
 return record.verify(r)&&!h.research.revoked.includes(r.sha256)&&!!resolve(h,r.origin);
}
function find(h,id,currentOnly=false){
 const r=hex(id)&&h.research.reviews.find(r=>r.sha256===id);
 need(r&&fresh(h,r),'SOURCE_CHANGED');
 need(!currentOnly||room(h).approved.has(id),'ARCHIVE_ONLY');
 return r;
}
function link(h,r){return h.research.links.find(a=>a.data.review===r.sha256)||null}
function release(h,t){
 if(h.provider){need(!t.sessions?.length,'MIXED_ORIGIN');return null}
 const s=t.sessions?.[0];
 need(t.sessions?.length===1&&s.status==='released'&&s.calls>=1&&hex(s.hash),'REVIEW_UNCONFIRMED');
 const restored=require('./session_receipt.cjs').restore([s]);
 need(restored.length===1&&restored[0].status==='released'&&restored[0].hash===s.hash&&
    restored[0].id===s.id&&restored[0].calls===s.calls,'REVIEW_UNCONFIRMED');
 return {id:s.id,hash:s.hash,calls:s.calls};
}
// Optional parent proposal. This tool has no review permission. Only the operator
// can adopt its closed vocabulary plan, provide the assignment and authorize a reviewer.
const proposed=new WeakSet();
const tools={'experiment.methods':{},'experiment.propose':{source:{kind:'file',key:'draft.txt',revision:1},
   plan:{method:'direct',intention:'coverage',forecast:'uncertain'}}};
function permits(k,p,t){
 return !!t&&!t.parent&&t.id===t.root&&Array.isArray(p)&&p.includes('prepareExperiment')&&
   (k==='experiment.methods'||(k==='experiment.propose'&&(p.includes('readFiles')||p.includes('readNotes'))));
}
function recommend(h,q,t){
 const s=room(h),status={ok:false,code:'EXPERIMENT_PERMISSION',value:null};
 try{
   const k=q.command,v=q.input;
   need(shape(q,'command','input')&&Object.hasOwn(tools,k)&&permits(k,t?.permissions,t)&&
      h.pool.jobs.get(t.id)===t&&!['complete','cancelled','failed'].includes(t.phase)&&t.mode==='agent','EXPERIMENT_PERMISSION');
   if(k==='experiment.methods'){
     need(shape(v),'INVALID_EXPERIMENT');
     return {ok:true,code:'OK',value:{methods:record.methods,intentions:record.intentions,forecasts:record.forecasts,
      sources:'file = Files name + current revision. memory or queue = note id + revision 1. One plan only. A human chooses whether to review.'}};
   }
   need(shape(v,'source','plan')&&record.planOk(v.plan)&&shape(v.source,'kind','key','revision'),'INVALID_EXPERIMENT');
   const file=v.source.kind==='file';
   need((file||['memory','queue'].includes(v.source.kind))&&t.permissions.includes(file?'readFiles':'readNotes'),'EXPERIMENT_PERMISSION');
   need(!s.pending&&!proposed.has(t),'EXPERIMENT_PENDING');
   const {origin}=locate(h,v.source);
   const id=randomUUID();
   s.pending={id,t,origin,source:structuredClone(v.source),plan:structuredClone(v.plan)};
   proposed.add(t);
   return {ok:true,code:'OK',value:{id,status:'proposed',reviewStarted:false,execution:'none',next:'Finish. The user can inspect the plan in Experiments.'}};
 }catch(e){if(/^[A-Z_]+$/.test(e.message))status.code=e.message;return status}
}
function pending(h){
 const p=room(h).pending;if(!p)return null;
 const t=p.t,brief={id:p.id,agent:t.agent};
 if(p.expired||!resolve(h,p.origin))return {...brief,status:'stale'};
 if(t.phase!=='complete'||t.sessions?.some(v=>v.status==='pending'))return {...brief,status:t.phase==='complete'?'verifying':t.phase};
 try{
   const m=h.catalog.find(m=>m.id===t.agent);
   return {...brief,status:'ready',source:p.source,plan:p.plan,originator:{agent:t.agent,job:t.id,
      revision:h.provider?null:m.revision,permission:'prepareExperiment',source:h.provider?'scripted-fixture':'desktop-session',release:release(h,t)}};
 }catch{return {...brief,status:'unconfirmed'}}
}
function issue(h,d,check,at){
 need(d&&!d.record&&!d.stale&&resolve(h,d.origin),'SOURCE_CHANGED');
 const {v,t}=inc.readExperiment(h,d.id,check);
 const model=h.catalog.find(m=>m.id===t.agent);
 need(model&&model.staged&&v.textSha256===d.origin.draft&&v.result?.semanticVerdict===null&&
   v.result?.promotion===false&&v.result?.executed===false,'REVIEW_UNCONFIRMED');
 const row={schema:record.protocols.record,at,plan:d.plan,origin:d.origin,incident:v.incidentSha256,
   check:v.modelCheckSha256,receipt:v.result.receiptSha256,claims:v.result.rows.map(r=>r.status),
   words:v.observations.words,length:v.observations.length,
   originator:d.originator||null,reviewer:{agent:t.agent,revision:h.provider?null:model.revision,job:t.id,permission:'readWritingMilestones',
     source:v.source,release:release(h,t)},execution:'none'};
 const r={...row,sha256:digest(row)};
 need(record.verify(r),'RECORD_INVALID');return r;
}
function persist(h,k,x){
 const old=h.research;
 need(old[k].length<64,'LIMIT');
 const next={...old,[k]:[...old[k],x]};
 need(record.validStore(next),'INVALID_LEDGER');
 try{h.research=next;h.save()}catch{h.research=old;throw Error('SAVE_FAILED')}
}
async function approve(h,title,detail,scope,apply){
 need(!h.approving&&h.enabled&&h.mode!=='confirming','BUSY');
 h.approving=true;
 try{
  need(await h.confirm(title,detail,scope)===true&&h.enabled,'DECLINED');
  return apply();
 }finally{h.approving=false}
}
function view(h){
 const s=room(h);
 return {methods:record.methods,intentions:record.intentions,forecasts:record.forecasts,
   pending:pending(h),selection:s.requested,draft:s.draft&&{id:s.draft.id,plan:s.draft.plan,origin:s.draft.origin,
     title:s.draft.title,stale:s.draft.stale,record:s.draft.record||null},
   records:h.research.reviews.map(r=>{
     const valid=fresh(h,r),attached=link(h,r);
     const a=s.advice.get(r.sha256),t=a?.job;
     let status=t?.phase||null;
     if(status==='complete'){
       if(!valid||!a.result)status='stale';
       else if(t.sessions?.some(v=>v.status==='pending'))status='verifying';
       else if(!a.checked){try{a.proof=release(h,t);a.checked=true}catch{status='unconfirmed'}}
     }
     return {r,valid,session:s.approved.has(r.sha256),observed:record.claimClass(r.claims),
       attached,handout:record.projection(r,attached),advice:t?{job:t.id,agent:t.agent,source:h.provider?'scripted-fixture':'desktop-session',
        status,result:status==='complete'?a.result:null,release:a.proof||null}:null};
   }).reverse()};
}
function refresh(h){
 const d=room(h).draft;
 if(d&&!inc.ownsExperiment(h,d.id))room(h).draft=null;
}
async function desktop(h,x){
 const s=room(h);refresh(h);
 const done=v=>{h.touch();return v};
 if(shape(x,'op')&&x.op==='view')return structuredClone(view(h));
 need(!h.approving,'BUSY');
 if(shape(x,'op','id')&&(x.op==='adopt'||x.op==='dismiss')){
    const p=pending(h);need(p&&x.id===p.id,'SOURCE_CHANGED');
    if(x.op==='adopt'){
      need(p.status==='ready'&&!s.draft,'ACTIVE_REVIEW');
      s.requested={key:randomUUID(),source:p.source,plan:p.plan,origin:s.pending.origin,originator:p.originator};
    }
    s.pending=null;return done(true);
 }
 if(shape(x,'op','source')&&x.op==='select'){
    need(!s.draft,'ACTIVE_REVIEW');locate(h,x.source);s.requested={key:randomUUID(),source:structuredClone(x.source)};
    h.place('dream','open');return done(true);
 }
 if(shape(x,'op','source','plan','request')&&x.op==='begin'){
    need(!s.draft,'ACTIVE_REVIEW');
    const {text,title,origin}=locate(h,x.source);
    need(record.planOk(x.plan)&&typeof x.request==='string'&&x.request.length<=1600,'PLAN');
    const d={title,origin,plan:structuredClone(x.plan),stale:false};
    if(s.requested?.originator&&digest(s.requested.plan)===digest(d.plan)&&digest(s.requested.origin)===digest(d.origin))
      d.originator=s.requested.originator;
    const current=()=>!d.stale&&!!resolve(h,d.origin);
    if(origin.kind==='import'){
      need(x.request===inc.selectedTrial(h).request,'SOURCE_CHANGED');
      d.id=inc.bindTrial(h,x.source.key,current);
    }else d.id=inc.beginExperiment(h,x.request,text,current);
    s.draft=d;s.requested=null;return done({id:d.id});
 }
 if(shape(x,'op','id','check')&&x.op==='keep'){
    const d=s.draft;
    need(d&&d.id===x.id,'SOURCE_CHANGED');
    const r=issue(h,d,x.check,Date.now());
    const detail='Review '+r.check.slice(0,12)+' · '+r.reviewer.source+' · '+r.reviewer.agent+
      '\n'+JSON.stringify(record.projection(r,null))+
      (r.originator?'\nOriginal plan proposed by '+r.originator.agent+' · task '+r.originator.job.slice(0,12)+'.':'')+
      '\nKeep the review identifiers, task and release references, word count, plan and claims in this workspace. No text, quotes or filenames. Sharing requires a separate approval.';
    return approve(h,'Keep this limited result?',detail,'experiment',()=>{
       need(d===s.draft&&issue(h,d,x.check,r.at).sha256===r.sha256,'SOURCE_CHANGED');
       persist(h,'reviews',r);inc.markKept(h,d.id);s.approved.add(r.sha256);d.record=r.sha256;
       return done({review:r.sha256});
    });
 }
 if(shape(x,'op','review')&&x.op==='case-query'||shape(x,'op','review','packet')&&x.op==='case-read'){
    const r=find(h,x.review,true);
    need(s.draft?.record===r.sha256&&!s.draft.stale&&inc.ownsExperiment(h,s.draft.id),'SOURCE_CHANGED');
    const q=comparison.challenge(r,inc.caseReference(h));
    return x.op==='case-query'?q:comparison.read(x.packet,q);
 }
 if(shape(x,'op','review')&&x.op==='export')return record.outgoing(find(h,x.review));
 if(shape(x,'op','review','packet')&&x.op==='link'){
    const r=find(h,x.review);
    need(!link(h,r)&&!s.advice.has(r.sha256),'ALREADY_LINKED');
    const a=record.parse(x.packet,r);
    return approve(h,'Keep an unverified comparison?',JSON.stringify(a.data)+
      '\nThe import names a base and rollback target. Hemlock has not verified the claimed effect, artifacts or control runs. Only this local history entry is saved.','link',()=>{
      need(find(h,x.review)===r&&!link(h,r)&&!s.advice.has(r.sha256),'SOURCE_CHANGED');
      persist(h,'links',a);s.offer=null;return done({sha256:a.sha256});
    });
 }
 if(shape(x,'op','review')&&x.op==='revoke'){
   const r=find(h,x.review);
   return approve(h,'Revoke future access?', 'Block new shares and exports for '+r.sha256.slice(0,12)+'. This cannot recall a message already sent. The limited history remains.','revoke',()=>{
    need(find(h,x.review)===r,'SOURCE_CHANGED');
    persist(h,'revoked',r.sha256);s.offer=null;return done(true);
   });
 }
 throw Error('EXPERIMENT_INPUT');
}
module.exports={tools,permits,recommend,init,room,invalidate,view,desktop,find,fresh,link,release,refresh};
