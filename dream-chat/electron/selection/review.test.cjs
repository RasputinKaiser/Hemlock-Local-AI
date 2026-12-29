'use strict';
const test=require('node:test'),a=require('node:assert/strict'),review=require('./review.cjs');
const {DeskPool}=require('../desk_pool.cjs'),lab=require('../lab_workspace.cjs');
const pick=(choice=null,reason='Fixture only')=>({command:'model.chooseDraft',input:{choice,reason}});
const task=(round='mended')=>({agent:'qwen4',mode:'agent',...review.suggestion({source:'draft-review',round})});
function fixture(engine){
 const h={data:{events:[]},dispatch:[],prompts:[]};
 h.pool=new DeskPool({
   infer:async(agent,messages,limit,id)=>{
     h.prompts.push({agent,messages,limit,id});const v=await engine(h.prompts.length,id);
     return {text:typeof v==='string'?v:JSON.stringify(v),finish:'stop',promptTokens:12,outputTokens:10,elapsedMs:1};
   },
   execute:(x,t)=>{h.dispatch.push(x);return lab.interact(h,x,t)}
 });
 return h;
}
test('positional equality alone has no authority and identity is bound to one active task',async()=>{
 let yieldReply;const h=fixture(()=>new Promise(r=>{yieldReply=r}));
 const id=h.pool.start(task()),t=h.pool.jobs.get(id);
 const board={command:'model.compareDrafts',input:{}};
 while(!yieldReply)await new Promise(r=>setImmediate(r));
 const info=lab.interact(h,board,t);a(info.ok);
 a.deepEqual(info.value.candidates.map(v=>v.measured.totalEnglishWords),[149,174,181]);
 a.deepEqual(info.value.candidates.map(v=>v.forecast.changedRows.length),[1,1,1]);
 a.equal(info.value.spanStartIndex,104);
 a(!lab.interact(h,board,{...t}).ok);a(!lab.interact(h,pick(),t).ok);
 for(const cmd of ['model.boundDraft','model.branch','model.bookInteraction','model.bookProof','desktop.open','model.chooseDraft']){
    a(!lab.interact(h,{command:cmd,input:{}},t).ok);
 }
 a(!review.desktop(h,{op:'agent',id}).ok);
 const op=review.desktop(h,{op:'open',round:'mended'}).value;
 a(!review.desktop(h,{op:'stop',session:op.session}).ok);
 h.pool.control(id,'cancel');yieldReply(pick(0));await h.pool.wait();
 a(!lab.interact(h,board,t).ok);a(!h.dispatch.length);
 a.equal(review.desktop(h,{op:'agent',id}).value.submission.decision,null);
 a(review.desktop(h,{op:'stop',session:op.session}).ok);
});
test('decision only, two fresh packets, no embedded extraction or hand-written fallback',async()=>{
 const invalid=['I think '+JSON.stringify(pick(1)),'~~~json\n'+JSON.stringify(pick(1))+'\n~~~',
    JSON.stringify({command:'final',input:{final:'x'}}),JSON.stringify({final:'x'}),
    '{"command":"model.chooseDraft","input":{"choice":1,"choice":2,"reason":"duplicate"}}',
    JSON.stringify(pick(false)),JSON.stringify(pick('1')),JSON.stringify(pick(1,' ')),
    JSON.stringify(pick(1,'x'.repeat(501))),JSON.stringify({...pick(1),path:'x'}),
    JSON.stringify(pick(0)).replace('"choice":0','"choice":1e-500')];
 for(const bad of invalid){
    const h=fixture(()=>bad),id=h.pool.start(task());
    await h.pool.wait();const t=h.pool.jobs.get(id);
    a.equal(t.phase,'failed',bad);a.equal(t.turns.length,2);a.equal(t.turns[0].text,bad);
    a.equal(t.draftReview.decision,undefined);a(!h.dispatch.length);
 }
});
test('an ineligible nomination remains an observed mistake. Abstaining requires a real decision',async()=>{
 const h=fixture((n,id)=>n===1?pick(0):pick(null));
 const x=h.pool.start(task('earlier'));await h.pool.wait();
 const y=h.pool.start(task('letter'));await h.pool.wait();
 const p=review.desktop(h,{op:'agent',id:x}).value;
 a.equal(p.submission.decision.choice,0);a(p.outcomes.every(o=>o.failed.includes('length')));
 const z=review.desktop(h,{op:'agent',id:y}).value;
 a.equal(z.submission.decision.choice,null);a.equal(z.record.preserved,6);
 a(z.outcomes[0].failed.includes('continuation'));a(z.outcomes[2].failed.includes('ending'));
});
test('no mixed grant, inherited child, profile, prior transcript or chat mode',()=>{
 const h=fixture(()=>pick(0));
 for(const cfg of [{permissions:['readMendedTrials','delegate']},{permissions:['readMendedEarlier','readWeights']},{permissions:['readLetterTrials','readLetterRows']},{mode:'chat'},{history:[{role:'user',content:'x'}]},{studyProfile:true}])a.throws(()=>h.pool.start({...task(),...cfg}));
 a.equal(h.pool.jobs.size,0);
});
test('independent concurrent roots never receive judgments or evidence from the other story',async()=>{
 const h=fixture(()=>pick(0)),x=h.pool.start(task()),y=h.pool.start(task('letter'));await h.pool.wait();
 const msg=id=>JSON.stringify(h.prompts.find(p=>p.id===id).messages);
 a(!msg(x).includes('blue envelope'));a(!msg(y).includes('wet wool'));
 for(const p of h.prompts){
   a.equal(p.limit,192);
   a(!/5\/6|hold2|unparsed-message|preserved|c83f662620|selectedPilot|resolvedChoice|no local candidate/.test(JSON.stringify(p.messages)));
 }
});
