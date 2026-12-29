'use strict';
const test=require('node:test'),a=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs');
const {bindArchive,bindRecorded}=require('./preflight.cjs');
const access=require('./access.cjs'),lab=require('../lab_workspace.cjs');
const {DeskPool}=require('../desk_pool.cjs');
const h=x=>crypto.createHash('sha256').update(x).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
function fakeFrame(tokens,spans){
  const f={schema:'hemlock.measured.spans.v1',modelSha256:'1'.repeat(64),tokenizerSha256:'2'.repeat(64),key:'synthetic',
    stream:h(pack(tokens.map(t=>t[0]))),finish:'limit',tape:tokens};
  f.spans=spans.map(([targetIndex,text,ids])=>({draftSha256:f.stream,targetIndex,text,ids,roundTripText:text}));
  return f;
}
const example=()=>fakeFrame([[1,' A'],[2,' B'],[3,' C']],[[0,' A B',[1,2]],[0,' A X',[1,4]],[2,' C X',[3,4]]]);
const fixture=f=>bindRecorded(pack(f),h(pack(f)));
const letter=bindArchive('letter'),cellar=bindArchive('cellar');
test('real cellar, whitespace and full no-op are preserved',()=>{
 const c=cellar.test({targetIndex:182,text:' She'});a.deepEqual(c.value.actualIDs,[2932]);a.deepEqual(c.value.proposedIDs,[2932]);
 a.equal(c.value.actualText,' She');a.equal(c.value.whitespaceVisible,'␠She');a.equal(c.value.commonIDs,1);
 a.equal(c.ok,false);a.equal(c.code,'NO_NEW_CONTENT');a.equal(c.value.firstDifferentIndex,null);
 a.equal(c.value.measurementAuthorized,false);a.equal(c.value.replayLaunchedByPreflight,false);
 for(const text of ['She','  She',' She ',' She\n',' she','\u00a0She'])a.equal(cellar.test({targetIndex:182,text}).code,'UNBOUND_TEXT');
});
test('recorded multi-ID change at EOS has no manufactured suffix',()=>{
 const x=letter.test({targetIndex:74,text:' I put it'});
 a(x.ok);a.equal(x.value.status,'DIFFERENT_IDS');a.deepEqual(x.value.actualIDs,[151645]);
 a.deepEqual(x.value.proposedIDs,[358,2182,432]);a.equal(x.value.actualText,'');a.equal(x.value.firstDifferentIndex,74);
 a(x.value.actualEndsAtEOS&&!x.value.measurementAuthorized);a.equal(letter.test({targetIndex:73,text:' I put it'}).code,'UNBOUND_TEXT');
});
test('reject unbound IDs, ambiguous inputs, special tokens and forged source fields',()=>{
 for(const extra of [{index:182},{ids:[2932]},{actual:[1]},{command:'run'},{path:'x'},{grant:'all'},{draft:'letter'}]){
   a.equal(cellar.test({targetIndex:182,text:' She',...extra}).code,'INVALID_INPUT');
 }
 for(const n of [-0,-1,'182',182.5,Infinity,448,1e50])a.equal(cellar.test({targetIndex:n,text:' She'}).code,'INVALID_INPUT');
 for(const text of ['','\x00','<|im_end|>','\ud800',null])a.equal(cellar.test({targetIndex:182,text}).code,'INVALID_INPUT');
 a.equal(cellar.test({targetIndex:182,text:' I put it'}).code,'UNBOUND_TEXT');
 a.throws(()=>bindArchive('constructor'));a.throws(()=>bindArchive('../cellar'));
});
test('synthetic host evidence handles shared first token and truncated suffix',()=>{
 const e=fixture(example());
 const same=e.test({targetIndex:0,text:' A B'}),near=e.test({targetIndex:0,text:' A X'}),cut=e.test({targetIndex:2,text:' C X'});
 a(!same.ok&&same.value.commonIDs===2);a(near.ok&&near.value.firstDifferentIndex===1&&near.value.commonIDs===1);
 a.equal(cut.code,'INCOMPLETE_SUFFIX');a.equal(cut.value.firstDifferentIndex,null);
});
test('synthetic substitution, duplicate spans, missing pins and stale context fail',()=>{
 const bytes=pack(example());a.throws(()=>bindRecorded(bytes,'0'.repeat(64)));a.throws(()=>bindRecorded(bytes));
 for(const fn of [f=>f.tape[0][0]=9,f=>f.spans[0].draftSha256='0'.repeat(64),f=>f.spans[0].roundTripText='A B',
   f=>f.spans[0].ids=[151645],f=>f.spans[0].ids=[-1],f=>f.spans.push(f.spans[0]),f=>f.path='x']){
    const f=example();fn(f);a.throws(()=>fixture(f));
 }
});
const q=(command,input={})=>({command:'model.'+command,input});
const reply=content=>({text:JSON.stringify(content),finish:'stop',elapsedMs:1,promptTokens:1,outputTokens:8});
const sleep=n=>new Promise(r=>setTimeout(r,n));
async function scripted(grants,script){
 const prompts=[],responses=[];
 const host={data:{events:[]}};
 host.pool=new DeskPool({execute:(a,t)=>{const res=lab.interact(host,a,t);responses.push(res);return res;},
   infer:async(agent,m,limit,id)=>{prompts.push({agent,m});return reply(script(agent,m,id,host));}});
 const id=host.pool.start({agent:'qwen4',mode:'agent',task:'Inspect supplied evidence only.',permissions:grants});
 const t=host.pool.jobs.get(id);for(let i=0;i<200&&!['complete','failed','cancelled'].includes(t.phase);i++)await sleep(5);
 return {host,t,prompts,responses};
}
test('every stage routes real archived data, hides later facts and returns parseable agent-sized JSON',()=>{
 for(const role of access.grants){
   const root={id:'r',parent:null,root:'r',phase:'running',permissions:[role]};
   const host={pool:{jobs:new Map([['r',root]])},data:{events:[]}};
   access.attach(root);
   const scope=access.phase(root.permissions);
   for(const [command,spec] of Object.entries(access.actions)){
     const input=command==='model.spanPreflight'?(scope==='cellar'?{targetIndex:182,text:' She'}:{targetIndex:74,text:' I put it'}):JSON.parse(spec);
     const r=lab.interact(host,{command,input},root);
     if(!access.allowed(command,scope)){a.equal(r.code,'WORKSHOP_SCOPE');continue}
     a(r.ok||r.code==='NO_NEW_CONTENT',[role,command,r.code].join('/'));
     a(JSON.stringify(r).length<=2770);a.doesNotMatch(JSON.stringify(r),/hold[123]|cal[123]/);
     if(command==='model.bookBrief'&&['plan','pilots'].includes(scope))a(!r.value.agenda.afterReading&&r.value.agenda.afterReading!==0);
     if(command==='model.bookOption'&&scope==='plan')a(!r.value.observed);
   }
   a.equal(lab.interact(host,q('bookBrief'),{...root}).code,'WORKSHOP_SCOPE');
   root.permissions=['readLetterRows'];root.phase='cancelled';a.equal(lab.interact(host,q('bookBrief'),root).code,'WORKSHOP_SCOPE');
 }
});
test('clinic and stock grants do not gain letter access. Mixed scopes and non-host commands fail',()=>{
 a(!lab.permitted('model.bookBrief',lab.grants));a(lab.permitted('model.studio',lab.grants));a(!lab.permitted('model.studio',['readLetterPlan']));
 a(!lab.permitted('model.bookInteraction',['readLetterPlan']));a(!lab.permitted('model.bookBrief',['readWeights']));
 for(const p of [['readLetterPlan','readWeights'],['readCellarDraft','readLetterPlan'],['readLetterPlan','readLetterPlan']])a.throws(()=>access.describe(p));
 for(const k of ['model.propose','model.test','model.begin','model.inspect','desktop.list','files.write'])a(!lab.permitted(k,['readLetterRows']));
});
test('scripted desk walk with delegated reader shares only the assigned pilot boundary',async()=>{
 const x=await scripted(['readLetterPilots','delegate'],(agent,m)=>{
   if(agent==='qwen4')return m.length===2?{delegate:[{agent:'maple',task:'Compare option 1 only.'}]}:
     m.length===4?q('bookSource',{quote:'feeling the weight of her absence'}):{final:'Reviewed'};
   return m.length===2?q('bookOption',{choice:1}):{final:'68 words'};
 });
 a.equal(x.t.phase,'complete',x.t.error);a.equal(x.t.children.length,1);a.equal(x.responses.length,2);
 a.equal(x.responses[0].value.observed.words,68);a.equal(x.responses[1].value.hits[0].source,'inactive');
 for(const {m} of x.prompts){
  a.doesNotMatch(m[0].content,/bookInteraction|bookContrast|model\.propose|model\.studio/);
  for(const z of m)if(z.content.startsWith('Hemlock tool result\n'))JSON.parse(z.content.slice('Hemlock tool result\n'.length));
 }
 a.equal(x.t.effects.length,0);a.equal(access.route(x.host,q('bookBrief'),x.t).code,'WORKSHOP_SCOPE');
});
test('scripted desk preserves structured negative evidence on a blocked no-op',async()=>{
 const x=await scripted(['readCellarDraft'],(agent,m)=>m.length===2?q('spanPreflight',{targetIndex:182,text:' She'}):{final:'No change'});
 a.equal(x.t.phase,'complete',x.t.error);a.equal(x.responses[0].code,'NO_NEW_CONTENT');a.equal(x.t.effects.length,0);
 const delivered=JSON.parse(x.prompts[1].m.at(-1).content.split('\n').slice(1).join('\n'));
 a(!delivered.ok);a.deepEqual(delivered.value.actualIDs,[2932]);a.equal(delivered.value.firstDifferentIndex,null);
});
test('all 72 authorized ordered draft pairs fit a complete host envelope',()=>{
 const roster=['active','original','inactive','trial0','trial1','trial2','null','first','full'];
 let n=0;
 for(const left of roster){
   const t={id:'r-'+left,root:'r-'+left,permissions:['readLetterRows'],parent:null,phase:'running'};
   const host={pool:{jobs:new Map([[t.id,t]])},data:{events:[]}};access.attach(t);
   for(const right of roster)if(left!==right){
      const r=lab.interact(host,q('bookCompare',{left,right}),t);a(r.ok&&JSON.stringify(r).length<2800);
      a.equal(r.value.left.id,left);a.equal(r.value.right.id,right);n++;
   }
 }
 a.equal(n,72);
});
test('child cannot expand stage, alter current grant or keep access after parent cancellation',()=>{
 const parent={id:'r',root:'r',parent:null,phase:'running',children:['c'],permissions:['readLetterPlan','delegate']};
 const child={id:'c',root:'r',parent:'r',phase:'running',permissions:['readLetterPlan']};
 const host={pool:{jobs:new Map([['r',parent],['c',child]])},data:{events:[]}};
 access.attach(parent);a.throws(()=>access.attach({...child,permissions:['readLetterPick']},parent));
 access.attach(child,parent);
 const read=()=>lab.interact(host,q('bookBrief'),child);
 a.equal(read().value.stage,'plan');child.permissions=['readLetterPick'];a.equal(read().code,'WORKSHOP_SCOPE');
 child.permissions=['readLetterPlan'];parent.phase='cancelled';a.equal(read().code,'WORKSHOP_SCOPE');
});
test('scripted future access fails at command boundary with no effects',async()=>{
 const x=await scripted(['readLetterPlan'],()=>q('bookInteraction'));
 a.equal(x.t.phase,'failed');a.equal(x.responses.length,0);a.equal(x.t.effects.length,0);
});
