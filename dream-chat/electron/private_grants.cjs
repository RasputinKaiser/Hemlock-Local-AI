'use strict';
// An advisory role is a separate, one-turn root with a closed command set.
// It never joins the incident reviewer or receives the source, its quoted spans or a free-form note.
const inc=require('./incident/access.cjs'),desk=require('./experiment.cjs');
const {readJSON,digest}=require('./desktop_actions.cjs');
const {need,shape,projection,enumOf}=require('./experiment_record.cjs');
const scope='readExperimentBrief',command='experiment.recommend';
const bound=new WeakMap(),grants=new WeakSet();
const mine=p=>Array.isArray(p)&&p.includes(scope);
const note='One limited review summary. No draft or quoted evidence. Claims are fallible. The forecast concerns the review, not a measured model change. An imported comparison is unverified.';
const instruction=note+' Choose a safe next step for the operator. Return only {"command":"experiment.recommend","input":{"next":"inspect","reason":"brief reason"}}. Choose next from leave, inspect, compare, hold. Use hold if evidence is insufficient. Maximum 320 characters for reason. Nothing is executed. No tools, writes, delegation or follow-up.';
function offer(h,x){
 need(shape(x,'source','review')&&x.source==='experiment'&&!h.approving,'EXPERIMENT_SCOPE');
 const r=desk.find(h,x.review,true),s=desk.room(h);
 need(!s.advice.has(r.sha256),'ALREADY_SHARED');
 const data=projection(r,desk.link(h,r)),task='Advise on one limited experiment summary · '+require('node:crypto').randomUUID().slice(0,12)+'. Return a next step only.';
 s.offer={h,r,data,task,scope};
 return {source:'Experiments · limited result',task,permissions:[scope]};
}
function live(h,b){
 const r=desk.find(h,b.r.sha256,true);
 need(b.h===h&&r===b.r&&digest(b.data)===digest(projection(r,desk.link(h,r))),'EXPERIMENT_CHANGED');
}
function ask(h,v,previous){
 if(!mine(v.permissions))return inc.ask(h,v,previous);
 const s=desk.room(h),b=s.offer;
 need(b&&v.task===b.task&&v.mode==='agent'&&v.permissions.length===1&&v.permissions[0]===scope&&
    v.studyProfile!==true&&v.continueId===undefined&&v.cooperation===undefined&&v.reviewTrial===undefined&&
    v.reviewExercise===undefined&&!s.advice.has(b.r.sha256),'EXPERIMENT_SCOPE');
 live(h,b);
 if(previous){
   need(b===previous&&!grants.has(b),'EXPERIMENT_CHANGED');
   b.agent=v.agent;s.offer=null;grants.add(b);
 }
 return b;
}
function confirmation(b){
 if(b?.scope!==scope)return inc.confirmation(b);
 return '\nShare this one limited result with the selected model? '+note+'\n'+
   JSON.stringify(b.data)+'\nNo other records, editing, training, delegation or deployment. One advisory reply only.';
}
function attach(t,b){
 if(b?.scope!==scope)return inc.attach(t,b);
 need(grants.delete(b)&&t.id===t.root&&!t.parent&&t.agent===b.agent&&t.task===b.task&&
    t.permissions?.length===1&&t.permissions[0]===scope,'EXPERIMENT_SCOPE');
 live(b.h,b);
 t.messages=[{role:'user',content:JSON.stringify(b.data)}];
 b.job=t;bound.set(t,b);desk.room(b.h).advice.set(b.r.sha256,b);
}
function validate(h,t){
 if(!bound.has(t))return inc.validateDispatch(h,t);
 const b=bound.get(t);
 live(h,b);
 need(t===b.job&&t.mode==='agent'&&t.agent===b.agent&&h.pool.jobs.get(t.id)===t&&t.root===t.id&&!t.parent&&
  t.task===b.task&&!t.children.length&&t.permissions?.length===1&&t.permissions[0]===scope&&
  !['failed','complete','cancelled'].includes(t.phase)&&!b.result&&t.messages.length===1&&
  t.messages[0].role==='user'&&t.messages[0].content===JSON.stringify(b.data),'EXPERIMENT_SCOPE');
}
function parse(text){
 let a;
 try{a=readJSON(text,2048)}catch{throw Error('ADVICE_JSON')}
 need(shape(a,'command','input')&&a.command===command&&shape(a.input,'next','reason')&&
    enumOf(a.input.next,['inspect','hold','compare','leave'])&&typeof a.input.reason==='string'&&
    a.input.reason.trim()&&a.input.reason.length<=320&&!/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(a.input.reason),'ADVICE_SCHEMA');
 return a;
}
async function finish(pool,t,r){
 if(!bound.has(t))return inc.finish(pool,t,r);
 const b=bound.get(t);
 validate(b.h,t);
 need(r.finish==='stop'&&t.turns.length===1&&t.turns[0].text===r.text,'ADVICE_INTERRUPTED');
 const a=parse(r.text);
 b.pending=a;
 try{const answer=await pool.command(t,a);need(answer.ok&&b.result,'ADVICE_REJECTED')}
 finally{b.pending=null}
 t.output='A private recommendation was returned. Open Experiments to check its release.';
 pool.event(t,'complete','Private recommendation returned');
}
function route(h,a,t){
 if(!bound.has(t)&&a?.command!==command&&!mine(t?.permissions))return inc.route(h,a,t);
 try{
    const b=bound.get(t);
    validate(h,t);
    need(b&&a===b.pending&&t.turns.length===1&&t.turns[0].finish==='stop'&&
      digest(a)===digest(parse(t.turns[0].text))&&!t.effects.length,'EXPERIMENT_SCOPE');
    b.result={...a.input,review:b.r.sha256,sharedDigest:digest(b.data),execution:'none'};
    return {ok:true,code:'OK',value:{received:true,execution:'none'}};
 }catch{return {ok:false,code:'EXPERIMENT_SCOPE',value:null}}
}
function redact(t,v){
 if(!bound.has(t))return inc.redact(t,v);
 return {...v,sources:[],turns:v.turns.map(x=>({...x,text:'[private advisory reply]'})),
    log:v.log.map(x=>({...x,detail:x.phase})),error:v.error?'Advisory unavailable':null};
}
module.exports={...inc,ask,attach,route,finish,redact,confirmation,
 mine:p=>mine(p)||inc.mine(p),one:p=>mine(p)?p.length===1:inc.one(p),
 has:t=>bound.has(t)||inc.has(t),taskFor:b=>b?.scope===scope?b.task:inc.taskFor(b),
 suggestion:(h,x)=>x.source==='experiment'?offer(h,x):inc.suggestion(h,x),
 validateDispatch(h,t){
   if(!bound.has(t))return inc.validateDispatch(h,t);
   validate(h,t);need(!t.turns.length,'ONE_ADVICE_ONLY');
 },
 commandFor:t=>bound.has(t)?command:inc.commandFor(t),isCommand:k=>k===command||inc.isCommand(k),
 prompt:t=>bound.has(t)?instruction:inc.prompt(t)};
