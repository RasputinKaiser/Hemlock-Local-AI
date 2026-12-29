'use strict';
// The beta is byte-identical to the stdin checker. Only the selected incident can supply source data.
const {randomUUID}=require('node:crypto');
const api=require('./milestones.cjs');
const directional=require('./directional.cjs');
const {shape}=require('./contract.cjs');
const scope='readWritingMilestones',command='writing.milestones';
const need=(ok,code='CHECK_SCOPE')=>{if(!ok)throw Error(code)};
const active=t=>t&&!['complete','failed','cancelled'].includes(t.phase);
function parse(input){return api.parse(Buffer.from(JSON.stringify(input),'utf8'))}
function validStrings(a,limit,chars){
 if(!Array.isArray(a)||!a.length||a.length>limit||Object.keys(a).length!==a.length)return false;
 for(let i=0;i<a.length;i++)if(!Object.hasOwn(a,i)||typeof a[i]!=='string'||a[i].length>chars)return false;
 return true;
}
function options(v){
 need(v&&typeof v==='object'&&Object.keys(v).every(k=>['must','words','refrain','draftFinish'].includes(k))&&
    Object.hasOwn(v,'must')&&shape(v,...Object.keys(v)),'CHECK_OPTIONS');
 need(validStrings(v.must,4,500),'REQUIREMENTS');
 const out={must:[...v.must]};
 if(Object.hasOwn(v,'draftFinish')){
   need(typeof v.draftFinish==='string','DRAFT_FINISH');out.draftFinish=v.draftFinish;
 }
 if(Object.hasOwn(v,'words')){
   need(Array.isArray(v.words)&&v.words.length===2&&Object.keys(v.words).length===2&&
     Number.isSafeInteger(v.words[0])&&Number.isSafeInteger(v.words[1]),'WORD_RANGE');
   out.words=[v.words[0],v.words[1]];
 }
 if(Object.hasOwn(v,'refrain')){
   const r=v.refrain;
   need(shape(r,'sentence','times')&&typeof r.sentence==='string'&&r.sentence.length<=400&&Number.isSafeInteger(r.times),'REFRAIN');
   out.refrain={sentence:r.sentence,times:r.times};
 }
 return out;
}
function create(x,v){
 need(shape(v,'op','id','options')&&!x.milestones,'CHECK_EXISTS');
 const setup={...options(v.options),incident:api.binding(x.record),request:x.request,text:x.text};
 const p=parse({op:'prepare',...setup});
 need(p.ok,p.code);
 const id=randomUUID();
 return {id,incident:x.id,setup,record:p.value,scope,
   task:'Read one private draft against '+p.value.requirements.length+' stated requirements and return evidence in Model Lab. Review '+id.slice(0,12)+'.'};
}
// Different model instruction and check digest. Same incident, exact user data,
// task identity, approval, finish checks and controller budget. No format fallback.
function modelPacket(m){
 const p=directional.parse(Buffer.from(JSON.stringify({op:'prepare',...m.setup}),'utf8'));
 need(p.ok,p.code);
 const v=p.value,manual=m.record;
 need(v.schema==='hemlock.writing.milestones.directional1'&&
    v.incidentSha256===manual.incidentSha256&&v.incidentSha256===m.setup.incident.incidentSha256&&
    v.requestSha256===manual.requestSha256&&v.textSha256===manual.textSha256&&
    v.messages[1].content===manual.messages[1].content&&v.checkSha256!==manual.checkSha256&&
    (!m.modelRecord||v.checkSha256===m.modelRecord.checkSha256),'CHECK_CHANGED');
 return v;
}
function offerModel(m){m.modelRecord=modelPacket(m)}
function issued(m){
 need(m.modelRecord,'CHECK_EXPIRED');
 const packet=modelPacket(m);
 need(packet.messagesSha256===m.modelRecord.messagesSha256,'CHECK_CHANGED');
 return packet;
}
function assess(m,reply,manual=false){
 need(typeof reply==='string'&&reply.length<=16384,'REPLY_SIZE');
 if(manual)return parse({op:'review',...m.setup,checkSha256:m.record.checkSha256,reviewFinish:'manual',reply});
 const packet=issued(m);
 return directional.parse(Buffer.from(JSON.stringify({op:'review',...m.setup,checkSha256:packet.checkSha256,
    reviewFinish:'stop',reply}),'utf8'));
}
function manual(x,v){
 const m=x.milestones;
 need(shape(v,'op','id','check','reply')&&m&&v.check===m.id&&!m.job&&!m.result,'CHECK_EXPIRED');
 const r=assess(m,v.reply,true);
 m.fault=r.ok?null:r.code;
 m.partial=r.ok?null:r.value;
 if(r.ok){m.result=r.value;m.reply=v.reply;m.manual=true;m.offered=false}
 return r;
}
function confirmed(h,m){
 if(m.manual||h.provider)return true;
 const ss=m.job?.sessions;
 return ss?.length===1&&ss[0].status==='released'&&/^[a-f0-9]{64}$/.test(ss[0].hash);
}
function describe(h,m,stale){
 if(!m)return null;
 const t=m.job;
 const state=stale?'stale':m.manual?'reviewed':!t?'ready':active(t)?'running':t.phase==='cancelled'?'cancelled':
   !h.provider&&t.sessions?.some(s=>s.status==='pending')?'verifying':
   !confirmed(h,m)?'unconfirmed':t.phase==='complete'&&m.result?'reviewed':'failed';
 const done=state==='reviewed',issue=state==='failed'||state==='ready';
 const record=t?m.modelRecord:m.record;
 const {requirements,checkSha256,observations,textSha256,incidentSha256}=record;
 return {id:m.id,state,agent:t?.agent||null,job:t?.id||null,
    source:m.manual?'manual':t?(h.provider?'scripted-fixture':'desktop-session'):null,
    schema:record.schema,messagesSha256:record.messagesSha256,manualCheckSha256:m.record.checkSha256,
    modelCheckSha256:t?record.checkSha256:null,
    checkSha256,incidentSha256,textSha256,requirements,observations,reviewTokens:t?.turns?.[0]?.outputTokens??null,
    fault:issue?m.fault||(t?.turns?.length&&t.turns[0].finish!=='stop'?'INCOMPLETE_REVIEW':null):null,
    result:done?m.result:null,partial:issue?m.partial||null:null,reply:done?m.reply:null};
}
function confirmation(m){
 const {checkSha256,requirements,observations:o}=issued(m);
 return '\nOne private requirements review · model claims · '+checkSha256.slice(0,12)+' · '+o.words+' visible words.'+
   '\nShares the exact draft, request, stated requirements and reading measurements with this local model. No edits, other files or delegation.'+
   '\nDraft finish · '+o.draftFinish+(o.range?' · requested '+o.range.join('–')+' words':'')+
   '\nQuoted data follows.'+(o.refrain?'\nRefrain ×'+o.refrain.times+' · '+JSON.stringify(o.refrain.sentence):'')+
   '\n'+requirements.map(r=>r.id+'. '+JSON.stringify(r.requirement)).join('\n')+
   '\nWriting request · '+JSON.stringify(m.setup.request.slice(0,240))+'\nDraft opening · '+JSON.stringify(m.setup.text.slice(0,240));
}
module.exports={scope,command,active,create,assess,manual,describe,confirmation,offerModel,issued};
