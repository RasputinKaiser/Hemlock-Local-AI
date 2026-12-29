'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {answer,forms}=require('./boundary.cjs'),{interact,writes}=require('./lab_workspace.cjs'),{canonical}=require('./desktop_actions.cjs');
const {query}=require('./studio_query.cjs'),{DeskPool}=require('./desk_pool.cjs');
const q=(command,input)=>({command:'model.'+command,input});
function call(name,v){
 const r=answer(q(name,v));a.equal(r.code,'OK');a.ok(canonical(r).length<2800);
 a.deepEqual(JSON.parse(canonical(r)),r);return r.value;
}
test('All recorded commands require the inspection grant and a scoped child, without clinical or write capability',()=>{
 const h={data:{events:[]}};
 for(const [command,input] of Object.entries(forms)){
   const request={command,input};a.equal(writes.has(command),false);
   for(const permissions of [[],['proposeClinic','readClinic'],['editWeights'],['delegate'],undefined]){
    a.equal(interact(h,request,{id:'x',permissions}).ok,false);
   }
   const child={id:'c',parent:'r',root:'r',permissions:['readWeights']};
   a.deepEqual(interact(h,request,child),answer(request));a.deepEqual(query(JSON.stringify(request)),answer(request));
   a.equal(interact(h,request,{...child,root:null}).code,'NO_TASK_SCOPE');
 }
 a.equal(h.data.events.every(e=>Object.keys(e).length===3&&Object.keys(e.result).length===2),true);
});
test('Logging parity does not imply teacher-forced top-1 agreement',()=>{
 const v=call('marginSummary',{});
 a.equal(v.readout,'1c5751b11e03e638d2dc0cf918f6ed7396e8ffe28628918876a31244f2d13fc1');
 a.equal(v.arms.original.tableCount+v.arms.opened.tableCount,523);
 a.equal(v.arms.original.aligned,446);a.equal(v.arms.opened.aligned,70);
 a.deepEqual(v.arms.opened.different,[27,56,63,69,74]);a.deepEqual(v.arms.original.different,[27,373]);
 a.deepEqual(v.arms.opened.segments.map(v=>v.disagreements.length),[1,0,4]);a.equal(v.netLiveShift,null);
});
test('Same-prefix leader at 48 and missing baseline comparison stay separate',()=>{
 const x=call('margins',{arm:'opened',position:48});
 a.equal(x.phase,'first change');a.equal(x.liveGap,0.36449146270751953);a.ok(Math.abs(x.batchGapOnLivePair-.8)<1e-6);
 a.deepEqual([x.emitted.id,x.runnerUp.id],[5499,3381]);a.equal(x.live.length,12);a.equal(x.batch.length,6);
 const p=call('marginPair',{arm:'opened',position:48,first:5499,second:3381});
 a.equal(p.otherPair.live.firstRank,null);a.equal(p.otherPair.live.gap,null);a.equal(p.requestedMinusOther,null);
 const reverse=call('marginPair',{arm:'opened',position:48,first:3381,second:5499});
 a.equal(reverse.live.gap,-p.live.gap);
});
test('EOS at 74 is a free continuation and no cross-arm effect can be claimed',()=>{
 const x=call('margins',{arm:'opened',position:74});
 a.deepEqual([x.emitted.id,x.runnerUp.id,x.batchWinner.id],[151645,1084,1084]);
 a.equal(x.runnerUp.piece,' It');a.equal(x.liveGap,0.15276914834976196);
 a.equal(x.batchGapOnLivePair,-0.07020026807503399);a.equal(x.sharedPrefix,false);
 const pair=call('marginPair',{arm:'opened',position:74,first:151645,second:1084});
 a.equal(pair.other,null);a.equal(pair.requestedMinusOther,null);
 a.equal(call('margins',{arm:'original',position:74}).emitted.id,13);
});
test('Only the clipped diagnostic identifies both ranks. Its cap cannot be credited as a stop',()=>{
 const x=call('marginWide',{position:48});
 a.deepEqual([x.original.rank,x.opened.rank,x.k,x.cap],[20,1,512,49]);
 a.equal(x.original.gap,-2.1924877166748047);a.equal(x.measuredShift,2.556979179382324);
 a.equal(x.projectedShift,2.62734006294588);a.equal(x.naturalStop,false);a.equal(x.noneditedPairs,25016);
 a.deepEqual([x.pairedEarlier,x.missingEarlier],[22,26]);a.equal(x.maxOtherDrift,1.430511474609375e-6);
 a.equal(call('marginWide',{position:0}).measuredShift,null);
 a.equal(answer(q('marginWide',{position:49})).ok,false);
 a.equal(call('marginSummary',{}).orderedPair.original.live.gap,null);
});
test('Unsupported replays, invalid indices, equal IDs, extra fields and proxy inputs fail closed',()=>{
 for(const v of [{arm:'first',position:3},{arm:'thursday',position:48},{arm:'opened',position:75},
  {arm:'opened',position:48,url:'x'},{arm:'opened',position:'48'},{arm:'opened',position:-1},{arm:'original',position:448},
  new Proxy({arm:'opened',position:48},{})])a.equal(answer(q('margins',v)).ok,false);
 for(const ids of [[1,1],[1,-1],[151936,1],[1,Infinity]])a.equal(answer(q('marginPair',{arm:'opened',position:0,first:ids[0],second:ids[1]})).ok,false);
 a.equal(query('{"command":"model.marginWide","input":{"position":12,"position":48}}').ok,false);
});
const option=(text=' One step')=>({index:52,text,margin:.8,prediction:'This forecast stays in the session.'});
const span=options=>call('spanCheck',{earliest:50,latest:74,options});
test('Rejected spans get actionable counts and duplicate indices without exposing the attempted phrases',()=>{
 const x=span([option(' Six little clocks appeared at dawn'),option(' Five tall clocks struck twelve'),{...option(' Six little clocks appeared at dawn'),margin:1.1}]);
 a.equal(x.rejected,true);a.deepEqual(x.violations.filter(v=>v.words).map(v=>v.words),[6,5,6]);a.equal(x.violations.at(-1).duplicateOf,0);
 a.doesNotMatch(JSON.stringify(x),/clock|forecast stays/);a.equal(x.authority,'none');a.equal(x.measured,false);
});
test('Clean shape carries no authority. Malformed location, range, forecast and token syntax are flagged',()=>{
 const y=span([option()]);a.equal(y.rejected,false);a.equal(y.measured,false);a.equal(y.authority,'none');
 for(const v of [{text:'?!'},{text:'  space'},{margin:NaN},{margin:.1},{prediction:'😀'.repeat(141)},{index:49},{index:75}]){
   a.ok(span([{...option(),...v}]).violations.length);
 }
 a.equal(answer(q('spanCheck',{earliest:50,latest:49,options:[option()]})).ok,false);
 a.equal(answer(q('spanCheck',{earliest:0,latest:3,options:[{...option(),path:'x'}]})).ok,false);
});
test('A scripted desktop actor can correct an invalid span using only the exposed tool results',async()=>{
 const host={data:{events:[]}};let n=0;
 const pool=new DeskPool({execute:(a,t)=>interact(host,a,t),infer:(_agent,m)=>{
   const last=n?JSON.parse(m.at(-1).content.split('Hemlock tool result\n')[1]).value:null;
   const action=x=>q('spanCheck',{earliest:50,latest:74,options:[option(x)]});
   a.match(m[0].content,/model\.marginWide/);
   let v;
   if(n===0)v=action(' A line of the wrong length');
   if(n===1){a.equal(last.violations[0].words,6);v=action(' A short line')}
   if(n===2){a.equal(last.rejected,false);a.equal(last.authority,'none');v=q('margins',{arm:'opened',position:74})}
   if(n===3){a.equal(last.emitted.id,151645);v={final:'EOS, no action authorized.'}}
   n++;return {text:JSON.stringify(v),finish:'stop',outputTokens:12};
 }});
 pool.start({agent:'qwen4',task:'Check the structure and stop.',permissions:['readWeights']});
 await pool.wait(2200);const [j]=pool.snapshot();a.equal(j.phase,'complete',j.error);a.deepEqual(j.effects,[]);
 a.equal(host.data.events.length,3);a.equal(n,4);
});
