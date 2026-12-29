'use strict';
// Pure data boundary. A digest binds bytes. It does not authenticate an imported observation.
const {createHash}=require('node:crypto');
const {digest,readJSON}=require('./desktop_actions.cjs');
const models=require('./lab_models.json');
const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const enumOf=(v,values)=>typeof v==='string'&&values.includes(v);
const integer=(x,n,m)=>Number.isSafeInteger(x)&&x>=n&&x<=m;
const object=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
function shape(x,...keys){
 if(!object(x)||Reflect.ownKeys(x).length!==keys.length)return false;
 return keys.every(k=>Object.hasOwn(x,k)&&Object.getOwnPropertyDescriptor(x,k).enumerable&&Object.hasOwn(Object.getOwnPropertyDescriptor(x,k),'value'));
}
const need=(x,c='INVALID_EXPERIMENT')=>{if(!x)throw Error(c)};
const methods={
 memory:['Memory','Use a pinned note for review. This desktop can pin or unpin it. No change to weights.'],
 dream:['Dream','A review queue is available. The separate MLX Dream trainer is outside this Windows desktop.'],
 direct:['Direct weights','Model Lab has isolated Maple row trials and local branch rollback. This brief cannot apply or deploy a change.'],
 lora:['LoRA','Adapter planning only. The older MLX workflow is separate. No Windows adapter trainer here.'],
 rl:['RL','Planning only. No reward environment, policy update or evaluation runner is connected.'],
 posttrain:['Post-training','Planning only. Training Desk can show local progress. No fine-tune starts here.']
};
const intentions={coverage:'Restore missing details',preserve:'Preserve correct details',drift:'Check a suspected regression',repeat:'Investigate repeated passages'};
const forecasts={support:'All requirements supported',gap:'At least one gap or absence',uncertain:'Uncertain evidence'};
const protocols={record:'hemlock.experiment.review.v1',input:'hemlock.experiment.link.v1',output:'hemlock.experiment.request.v1'};
const statuses=['located','counterevidence','absent_claim','unknown'];
const planOk=p=>shape(p,'method','intention','forecast')&&enumOf(p.method,Object.keys(methods))&&
 enumOf(p.intention,Object.keys(intentions))&&enumOf(p.forecast,Object.keys(forecasts));
const claimClass=claims=>claims.some(c=>c==='counterevidence'||c==='absent_claim')?'gap':claims.includes('unknown')?'uncertain':'support';
const sourceOk=o=>shape(o,'kind','ref','revision','draft')&&enumOf(o.kind,['file','memory','queue','import'])&&hex(o.ref)&&hex(o.draft)&&
 integer(o.revision,1,o.kind==='file'?100:1);
const taskId=x=>typeof x==='string'&&/^[a-f0-9-]{32,36}$/.test(x);
function actor(m,permission){
 return shape(m,'agent','revision','job','permission','source','release')&&enumOf(m.agent,Object.keys(models))&&
  taskId(m.job)&&m.permission===permission&&
  (m.source==='scripted-fixture'?m.revision===null&&m.release===null:
   m.source==='desktop-session'&&m.revision===models[m.agent].revision&&
    shape(m.release,'id','hash','calls')&&typeof m.release.id==='string'&&/^[a-f0-9]{32}$/.test(m.release.id)&&
    hex(m.release.hash)&&integer(m.release.calls,1,10000));
}
function verify(row){
 if(!shape(row,'schema','at','plan','origin','incident','check','receipt','claims','words','length','reviewer','originator','execution','sha256'))return false;
 const {sha256,...base}=row,m=row.reviewer;
 return row.schema===protocols.record&&integer(row.at,1,Number.MAX_SAFE_INTEGER)&&planOk(row.plan)&&sourceOk(row.origin)&&
  [row.incident,row.check,row.receipt].every(hex)&&Array.isArray(row.claims)&&integer(row.claims.length,1,4)&&
  Array.from(row.claims).every(x=>enumOf(x,statuses))&&integer(row.words,0,12000)&&
  enumOf(row.length,['below','inside','above','no_explicit_range'])&&
  actor(m,'readWritingMilestones')&&(row.originator===null||actor(row.originator,'prepareExperiment')&&
    row.originator.job!==m.job&&row.originator.source===m.source)&&
  row.execution==='none'&&hex(sha256)&&sha256===digest(base);
}
function outgoing(r){
 need(verify(r),'BROKEN_RECORD');
 return {schema:protocols.output,review:r.sha256,draft:r.origin.draft,...r.plan,execution:'none'};
}
function matches(x,r){
 return shape(x,'schema','review','draft','method','base','artifact','report','revertTo','effect','identical','total','installed')
   &&x.schema===protocols.input&&x.review===r.sha256&&x.draft===r.origin.draft&&x.method===r.plan.method
   &&[x.base,x.artifact,x.report,x.revertTo].every(hex)&&x.revertTo===x.base&&x.artifact!==x.base&&x.installed===false
   &&enumOf(x.effect,['improved','unchanged','regressed','inconclusive'])&&
   ((x.identical===null&&x.total===null)||(integer(x.total,1,10000)&&integer(x.identical,0,x.total)));
}
function parse(packet,r){
 let x;
 try{x=readJSON(packet,2048)}catch{throw Error('LINK_JSON')}
 need(verify(r)&&matches(x,r),'LINK_MISMATCH');
 return {at:Date.now(),data:x,sha256:digest(x),unverified:true};
}
function validStore(s){
 if(!shape(s,'reviews','links','revoked')||![s.reviews,s.links,s.revoked].every(a=>Array.isArray(a)&&a.length<=64))return false;
 const ids=s.reviews.map(r=>r?.sha256);
 if(!s.reviews.every(verify)||new Set(ids).size!==ids.length||!s.revoked.every(x=>ids.includes(x))||
    new Set(s.revoked).size!==s.revoked.length)return false;
 const seen=new Set();
 for(const link of s.links){
   if(!shape(link,'at','data','sha256','unverified')||link.unverified!==true||!integer(link.at,1,Number.MAX_SAFE_INTEGER))return false;
   const r=s.reviews.find(a=>a.sha256===link.data?.review);
   if(!r||!matches(link.data,r)||digest(link.data)!==link.sha256||seen.has(link.sha256))return false;
   seen.add(link.sha256);
 }
 return true;
}
// This exact projection is the only content an advisory agent receives. No digest of
// private text, names, document IDs, free text, prompt, quotes, reasons or controls.
function projection(r,link){
 need(verify(r),'BROKEN_RECORD');
 if(link)need(link.unverified===true&&matches(link.data,r)&&digest(link.data)===link.sha256,'LINK_MISMATCH');
 return {source:r.origin.kind,revision:r.origin.revision,method:r.plan.method,intention:r.plan.intention,
   forecast:r.plan.forecast,reviewerSource:r.reviewer.source,reviewer:r.reviewer.agent,
   claims:r.claims.map((s,i)=>({requirement:i+1,claim:({located:'support',counterevidence:'gap',absent_claim:'absent',unknown:'uncertain'})[s]})),
   length:r.length,reportedComparison:link?{verified:false,effect:link.data.effect,identical:link.data.identical,total:link.data.total}:null,
   execution:'none'};
}
module.exports={sha,hex,need,shape,enumOf,methods,intentions,forecasts,protocols,verify,validStore,planOk,outgoing,parse,projection,claimClass};
