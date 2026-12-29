'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const path=require('node:path'),{spawnSync}=require('node:child_process');
const {feedback}=require('./repair_feedback.cjs'),{createRepairSession}=require('./repair_session.cjs');
const {createClinicSession,valid}=require('./clinic.cjs');
const yes=value=>({ok:true,code:'OK',value}),bad={ok:false,code:'INVALID_INPUT',value:null};
const action=(command,input={})=>({command,input});
const prop=(mods={})=>action('model.propose',{index:2,token:7,protect:'both',shift:3,prediction:'public prediction',...mods});
const step=(submitted,reply=bad)=>({submitted,reply});
const fail=(mods={})=>step(prop({token:151645,...mods}));
const measure=step(action('model.measure',{index:2}),yes({index:2,ranked:[[151645,'END',0],[42,'secret',-2]],approxMaxAbsoluteShift:{both:2}}));
const draft={text:'Once upon a day',tokens:[1,2,3,4],pieces:['Once',' upon',' a',' day']};
const base={...draft,wordBudget:{min:3,max:10}};
const run=(steps,opts={})=>feedback({...base,...opts,steps});
const data=(extra={})=>({status:'projected',attempt:1,remaining:1,norm:.4,actualShift:3,worstProjectionError:0,emitted:3,projectedBefore:3,projectedAfter:7,maxEarlierShift:.01,maxCalibrationShift:.002,...extra});
const published=(extra={},input={})=>step(prop(input),yes(data(extra)));
const tags=x=>x.notes.map(s=>s.split(':')[0]);
const visible=step(action('model.case'),yes({text:draft.text,request:'139 to 199 words. Confidential sample',generated:4}));
const rows=step(action('model.tokens',{start:0,count:4}),yes({rows:draft.tokens.map((v,i)=>[i,v,draft.pieces[i]])}));
test('stop marker remains an invalid edit even if ranked first, no alternative leaked',()=>{
 const x=run([measure,fail()],{words:true});
 assert.deepEqual(x.ranked,{editable:1,total:2});assert.equal(x.code,'INVALID_INPUT');
 assert.deepEqual(x.prefix,{emittedIds:2,englishWords:2,insideWord:false,ifEndedHere:{shortBy:1,overBy:0}});
 assert.ok(tags(x).includes('END'));assert.ok(tags(x).includes('CAPACITY'));assert.equal(x.measured,null);
 assert.ok(x.inspect.at(-1).includes('model.words'));assert.doesNotMatch(JSON.stringify(x),/secret|Once|public prediction|model\.decide|\b42\b/);
});
test('rephrasing one invalid edit is still four consecutive failures, distinct fields reset',()=>{
 const s=Array.from({length:4},(_,i)=>fail({prediction:String(i)}));assert.equal(run(s).invalidStreak,4);
 for(const diff of [{index:1},{token:151644},{shift:-3},{protect:'none'}])assert.equal(run([...s,fail(diff)]).invalidStreak,1);
 assert.equal(run([...s,measure,fail()]).invalidStreak,1);
 assert.equal(run([fail()]).repeatedProposal,false);
});
test('diagnostics track the frozen edit validator at each boundary',()=>{
 for(const [k,entries] of Object.entries({index:[0,447,448,-1,1.5,'1'],token:[0,151642,151643,151645,151935,151936,'7',-1,1.5],
  shift:[-16,16,16.1,-16.1,0,'3',1e-6],protect:['prefix','both','controls','none','other'],prediction:['','  ','x'.repeat(400),'x'.repeat(401)],extra:[123]})){
  for(const v of entries){const q=prop({[k]:v}),x=run([step(q)]);
   const field={index:'INDEX',token:'TOKEN',shift:'SHIFT',protect:'PROTECT',prediction:'PREDICTION',extra:'FIELDS'}[k];
   assert.equal(tags(x).some(a=>[field,...(k==='token'?['END','SPECIAL']:[])].includes(a)),!valid(q.command,q.input),k+': '+v)}
 }
});
test('numeric budget comes only from the host, no extraction or model override',()=>{
 const f=feedback({steps:[visible,rows,fail({wordBudget:{min:5,max:9}})]});
 assert.equal(f.wordBudget,null);assert.equal(f.prefix.englishWords,2);assert.ok(!f.prefix.ifEndedHere);
 for(const b of [{min:2,max:1},{min:0,max:'3'},{min:-1,max:30},{min:1,max:1,source:'from prompt'},'1-2'])
   assert.throws(()=>run([fail()],{wordBudget:b}),/INVALID_FEEDBACK/);
});
test('word-like segmentation, not emitted IDs, including EOS and a split word',()=>{
 const pieces=[...Array(189).fill(' aa'),...Array(43).fill('.'),'⟨END⟩'];
 const x=run([fail({index:232})],{text:pieces.slice(0,-1).join(''),tokens:pieces.map((_,i)=>i===232?151645:1),pieces});
 assert.deepEqual(x.original,{emittedIds:233,englishWords:189});assert.equal(x.prefix.englishWords,189);
 assert.equal(x.prefix.ifEndedHere.overBy,179);
 const y=run([fail({index:1})],{pieces:['Wash','ing','ton'],text:'Washington',tokens:[32,9,12]});
 assert.equal(y.prefix.insideWord,true);assert.ok(tags(y).includes('PARTIAL_WORD'));
 assert.deepEqual(run([fail({index:0})]).prefix.ifEndedHere,{shortBy:3,overBy:0});
});
test('missing, broken, conflicting and out-of-range observations stay unavailable',()=>{
 assert.equal(feedback({steps:[visible,fail()]}).prefix,null);
 assert.equal(run([fail()],{pieces:['Once','bad',' a',' day']}).prefix,null);
 assert.equal(run([fail()],{pieces:['Once','\uFFFD',' a',' day']}).prefix,null);
 assert.equal(run([fail({index:4})]).prefix,null);
 assert.throws(()=>run([rows,fail()],{tokens:[999,2,3,4]}),/INVALID_FEEDBACK/);
 assert.throws(()=>run([visible,fail()],{text:'corrupt'}),/INVALID_FEEDBACK/);
});
test('a successful call can still fail norm, drift, or shift accuracy independently',()=>{
 const x=run([published({status:'over budget or inconsistent',norm:1.259,worstProjectionError:.0001,actualShift:3.1})]);
 assert.equal(x.code,'OK');assert.equal(x.measured.norm,1.259);assert.equal(x.measured.remaining,1);
 for(const name of ['NORM','PROTECTION','ACCURACY','NOT_PROJECTED'])assert.ok(tags(x).includes(name));
 assert.ok(!tags(run([published({norm:.60,worstProjectionError:.000099})])).includes('NORM'));
 assert.throws(()=>run([published({norm:.60001})]),/INVALID_FEEDBACK/);
 assert.ok(tags(run([step(prop(),yes({status:'singular'}))])).includes('SINGULAR'));
});
test('conditional flips and uncertain positions are visible, never substituted for replay evidence',()=>{
 const predictedCalibration={positions:8,matchedFlips:1,uncertain:1,calibration:3,affectedPrompts:1,conditional:true,firstCrossings:['hidden']};
 const x=run([published({predictedCalibration,projectedBefore:7},{protect:'none'})]);
 for(const name of ['BASE_MISMATCH','UNCHANGED','CALIBRATION','UNCERTAIN','PREFIX','UNPROTECTED'])assert.ok(tags(x).includes(name));
 assert.equal(x.measured.calibration.uncertain,1);assert.doesNotMatch(JSON.stringify(x),/hidden/);
 assert.equal(run([published()]).measured.calibration,null);
 assert.throws(()=>run([published({predictedCalibration:{...predictedCalibration,uncertain:8}})]));
});
test('same edit parameters differ from same projected winner and from a duplicate text',()=>{
 const x=run([published(),published({actualShift:4},{shift:4})]);
 assert.ok(x.measured.repeatedWinner);assert.equal(x.repeatedProposal,false);
 assert.equal(run([published()],{prior:[prop().input]}).repeatedProposal,true);
 assert.equal(run([published(),published({}, {prediction:'other'})]).repeatedProposal,true);
 assert.equal(run([published({},{index:1}),published()]).measured.repeatedWinner,false);
});
test('word lookup is optional and is never advertised after four registered reads',()=>{
 assert.equal(run([fail()]).inspect.length,2);
 const q=step(action('model.words',{index:1,pieces:['test']}),yes({queried:[]}));
 assert.equal(run([q,q,q,q,fail()],{words:true}).inspect.length,2);
});
function trial(handler){
 return {rootId:'root',permissions:['readClinic','proposeClinic','delegate'],clinic:{handle:handler}};
}
test('real clinic authority, replies and call count unchanged, including failed receipts',()=>{
 let count=0;const answer=k=>{count++;if(k==='model.case')return visible.reply.value;if(k==='model.tokens')return rows.reply.value;return data()};
 const a=createRepairSession(trial(answer),{wordBudget:base.wordBudget}),b=createClinicSession(trial(answer));
 for(const q of [visible.submitted,rows.submitted,fail().submitted,prop()]){
  const x=a.dispatch(q);assert.deepEqual(x.reply,b.dispatch(q));if(q.command==='model.propose')assert.equal(x.feedback.prefix.englishWords,2);
 }
 assert.equal(count,6);a.close();b.close();assert.equal(a.dispatch(prop()).feedback,null);
 const z=createRepairSession(trial(()=>({bad:NaN})));
 assert.equal(z.dispatch(prop()).reply.code,'INVALID_CLINIC_RECEIPT');assert.equal(z.dispatch(prop()).reply.code,'CLINIC_CLOSED');
});
test('task isolation, permission denial, no child decision, no inherited observations',()=>{
 const a=createRepairSession(trial(k=>k==='model.case'?visible.reply.value:rows.reply.value));
 const child={id:'reader',parent:'root',root:'root',permissions:['readClinic']};
 a.dispatch(visible.submitted);a.dispatch(rows.submitted);
 const deny=a.dispatchFor(fail().submitted,child);assert.equal(deny.reply.code,'PERMISSION_DENIED');assert.equal(deny.feedback,null);
 const worker={...child,id:'worker',permissions:['readClinic','proposeClinic']};
 assert.equal(a.dispatchFor(fail().submitted,worker).feedback.prefix,null);
 assert.equal(a.dispatchFor(action('model.decide',{decision:'replay',reason:'x'}),worker).reply.code,'PERMISSION_DENIED');
 assert.equal(a.dispatchFor(prop(),{...worker,parent:'other'}).feedback,null);
 assert.equal(a.dispatch(fail().submitted).feedback.invalidStreak,1);
 assert.equal(a.dispatch(fail().submitted).feedback.prefix.englishWords,2);a.close();
});
test('off-schema accessors never fire and mutable replies cannot rewrite agent history',()=>{
 let calls=0;const s=createRepairSession(trial(k=>k==='model.case'?visible.reply.value:rows.reply.value));
 const q=prop();Object.defineProperty(q.input,'protect',{get(){calls++;throw Error('forbidden')}});
 assert.equal(s.dispatch(q).feedback,null);assert.equal(calls,0);
 const e=s.dispatch(visible.submitted);e.reply.value.text='changed';
 const r=s.dispatch(rows.submitted);r.reply.value.rows[0][2]='changed';
 assert.equal(s.dispatch(fail().submitted).feedback.prefix.englishWords,2);s.close();
});
test('data-only CLI matches API and fails safely on malformed constraints',()=>{
 const run=input=>spawnSync(process.execPath,[path.join(__dirname,'repair_feedback.cjs')],{input:JSON.stringify(input),encoding:'utf8',windowsHide:true});
 const x={...base,steps:[fail()]},a=run(x);assert.equal(a.status,0);assert.deepEqual(JSON.parse(a.stdout),feedback(x));
 const b=run({...x,wordBudget:'131 to 200'});assert.equal(b.status,2);assert.equal(b.stdout,'');assert.equal(b.stderr.trim(),'INVALID_FEEDBACK_EVIDENCE');
});
