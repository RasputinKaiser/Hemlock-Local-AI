'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const {canonical}=require('./desktop_actions.cjs');
const studio=require('./studio.cjs'),lab=require('./lab_workspace.cjs');
const {query}=require('./studio_query.cjs'),{DeskPool}=require('./desk_pool.cjs');
const data=n=>JSON.parse(fs.readFileSync(path.join(__dirname,'studio',n+'.json'),'utf8'));
const Q=(name,input={})=>({command:'model.'+name,input});
const host=()=>({data:{events:[]}}),root={id:'root',permissions:['readWeights']};
const execute=(name,input={},h=host(),t=root)=>lab.interact(h,Q(name,input),t);
function get(name,input={}){
 const got=execute(name,input);assert.equal(got.code,'OK');assert.equal(got.ok,true);
 const encoded=canonical(got);
 assert.ok(encoded.length<2800,'would clip an agent observation');assert.deepEqual(JSON.parse(encoded),got);
 return got.value;
}
test('Both sources pin one shared proposal list and one assessed reference before different selections',()=>{
 const d=get('studioDesign'),r=get('studio');
 assert.equal(d.diagnoses,1);assert.equal(d.proposals.length,3);assert.deepEqual(d.selections,[1,0]);
 const prior=data('v1').report.observations,next=data('v2').report.observations;
 assert.deepEqual(prior.design,next.design);assert.equal(d.diagnosis,prior.design.diagnosis);
 assert.deepEqual(prior.null.actual,next.null.actual);
 assert.deepEqual(d.proposals.map(p=>[p.v1,p.v2]),[['UNCHANGED_FIRST','offered'],['offered','ALREADY_OFFERED_IN_V1'],['UNCHANGED_FIRST','offered']]);
 assert.equal(r.approved,false);assert.deepEqual(r.budget,{min:130,max:200});
 assert.equal(get('studioEvidence',{arm:'thursday'}).source,'a1524784f237947e929a6ffb0cd927ce3ad307e7e53c29ad4d36f493640f47cf');
 assert.equal(get('studioEvidence',{arm:'opened'}).source,'3f87dac5f857de4b1e8333a095c4e5a44ec6683d0e062093a92a595cbda18b45');
});
test('Archived draft text, word boundaries, natural stop and paged IDs equal the original reports for every arm',()=>{
 const expected={original:[1,'null',359,448],first:[1,'first',304,448],thursday:[1,'full',273,435],opened:[2,'full',62,75]};
 for(const [arm,[n,key,words,count]] of Object.entries(expected)){
   const sample=data('v'+n).report.observations[key].actual,read=get('studioDraft',{arm}),all=[];
   assert.equal(read.text,sample.text);assert.equal(read.stop,sample.stop);
   assert.equal(read.words,words);assert.equal(read.emitted,count);
   assert.equal([...new Intl.Segmenter('en',{granularity:'word'}).segment(read.text)].filter(s=>s.isWordLike).length,words);
   let start=0;
   do{
    const page=get('studioTokens',{arm,start});assert.equal(page.start,all.length);assert.equal(page.count,count);
    assert.ok(page.ids.length>0&&page.ids.length<=96);all.push(...page.ids);start=page.next;
   }while(start!==null&&all.length<=count);
   assert.deepEqual(all,sample.tokens);assert.equal(all.at(-1)===151645,read.endId);
   assert.equal(execute('studioTokens',{arm,start:count}).code,'OUT_OF_RANGE');
 }
});
test('Prefix, row support and full-hit forecast are distinct from passing length and control preservation',()=>{
 const a=get('studioEvidence',{arm:'opened'}),f=a.forecast;
 assert.deepEqual([f.requested,f.priorEnglishWords,f.retained,a.firstChange],[47,39,1,48]);
 assert.deepEqual(f.expected,[358,5499,8930]);assert.deepEqual(f.observed,f.expected);
 assert.deepEqual(f.previous,[358,3381,7196]);assert.deepEqual(a.proof.rows,[5499,8930]);
 assert.deepEqual(a.proof.coefficients,[2048,0]);assert.deepEqual(a.nonzeroRows,[5499]);assert.equal(a.spanHit,true);
 assert.equal(a.checks.length,false);assert.equal(a.shortBy,68);assert.equal(a.comparisons.length,6);
 assert.ok(a.comparisons.every(([,same,diff])=>same&&diff===null));assert.equal(a.controls,6);
 assert.equal(a.checks.controls,true);assert.equal(a.endId,true);assert.equal(a.patternSentences,0);
});
test('The single-row probe is not the Thursday full replay and has no control or full-phrase credit',()=>{
 const f=get('studioEvidence',{arm:'first'}),t=get('studioEvidence',{arm:'thursday'});
 assert.equal(f.forecast.firstHit,true);assert.equal(f.spanHit,false);assert.equal(t.spanHit,true);
 assert.deepEqual(f.nonzeroRows,[3216]);assert.deepEqual(t.nonzeroRows,[3216,7794]);
 assert.deepEqual(f.comparisons,[]);assert.equal(f.controls,null);assert.equal(f.checks,null);
 assert.equal(f.comparisonStatus,'not measured');assert.equal(t.comparisons.length,6);
 assert.equal(f.endId,false);assert.equal(t.endId,true);
});
test('Raw contiguous offsets explain a long replacement pattern missed by all five historical detectors',()=>{
 for(const [arm,cnt] of [['original',39],['first',52],['thursday',47],['opened',0]]){
  const v=get('patterns',{arm}),draft=get('studioDraft',{arm});
  if(!cnt){assert.equal(v.span,null);continue}
  assert.equal(v.span.sentences,cnt);assert.equal(draft.text.slice(v.span.start,v.span.end),v.span.text);
 }
 const row=get('patterns',{arm:'thursday'}),m=get('studioEvidence',{arm:'thursday'});
 assert.deepEqual([row.exactRepeats,row.englishWords,row.span.start,row.span.end],[0,273,194,1581]);
 assert.equal(row.span.frames[0].slots[0].finalValue,'');assert.equal(row.span.sentences,47);
 assert.equal(Object.keys(m.detectors).length,5);assert.deepEqual(m.oldAlerts,[]);
 assert.equal(m.overBy,73);assert.equal(get('patterns',{arm:'first'}).span.frames[0].slots.some(v=>v.finalSame===25),true);
});
test('Every comparison uses the specified reference and actual first token divergence, including reversal',()=>{
 for(const left of studio.ids)for(const right of studio.ids){
  const x=get('studioCompare',{left,right}),y=get('studioCompare',{left:right,right:left});
  assert.equal(x.left.arm,left);assert.equal(x.right.arm,right);assert.equal(x.firstDifferentIDIndex,y.firstDifferentIDIndex);
  if(left===right){assert.equal(x.firstIDs,null);continue}
  assert.deepEqual(x.firstIDs,y.firstIDs.reverse());
  const a=get('studioTokens',{arm:left,start:0}).ids,b=get('studioTokens',{arm:right,start:0}).ids;
  assert.equal(x.firstDifferentIDIndex,a.findIndex((v,i)=>v!==b[i]));
 }
 const z=get('studioCompare',{left:'original',right:'thursday'});
 assert.equal(z.delta.exactRepeats,-24);assert.equal(z.delta.patternSentences,8);
 assert.equal(z.fewerExactButMorePatternedSentences,true);assert.deepEqual(z.missedByOldChecks,['thursday']);
});
test('Read weights is required for every action, no clinic, missing scope or writes, no passage in activity',()=>{
 const h=host();
 for(const [command,input] of Object.entries(studio.forms)){
   assert.equal(lab.writes.has(command),false);assert.ok(Object.hasOwn(lab.ACTIONS,command));
   for(const permissions of [undefined,[],['delegate'],['readVectors'],['editWeights'],['readClinic','proposeClinic']]){
     assert.equal(lab.interact(h,{command,input},{id:'a',permissions}).ok,false);
   }
   assert.equal(lab.interact(h,{command,input},{...root,parent:'abc'}).code,'NO_TASK_SCOPE');
   assert.equal(lab.interact(h,{command,input},{...root,id:'leaf',parent:'a',root:'a'}).ok,true);
 }
 assert.equal(lab.interact(h,Q('begin'),root).code,'PERMISSION_DENIED');
 assert.equal(h.data.events.every(e=>JSON.stringify(e).length<135),true);
 assert.deepEqual(Object.keys(h),['data']);
});
test('Renderer receives a bounded full study, tasks receive only requested observations, cache stays private',()=>{
 const h=host(),desk=lab.interact(h,Q('studio')).value;
 assert.equal(desk.arms.opened.tokens.length,75);desk.arms.opened.tokens.length=0;desk.arms.opened.summary.words=1;
 const idx=get('studio');assert.ok(idx.arms.every(v=>!v.tokens&&!v.text));assert.equal(idx.arms.at(-1).words,62);
 assert.equal(get('studioTokens',{arm:'opened',start:0}).ids.length,75);
 assert.equal(get('studioEvidence',{arm:'opened'}).comparisons.every(row=>row.length===3),true);
});
test('Bad data never opens a file selector, passes dynamic text, or falls back to the editable lab',()=>{
 const inherited=Object.create({arm:'opened'}),trap={};
 Object.defineProperty(trap,'arm',{enumerable:true,get(){throw Error('must not read')}});
 for(const input of [inherited,trap,null,[],{arm:'other'},{arm:'opened',path:'x'},{view:'before'},{text:'anything'},new Proxy({arm:'opened'}, {})]){
   assert.equal(studio.answer(Q('patterns',input)).code,'INVALID_INPUT');
 }
 for(const start of [false,null,'0',NaN,Infinity,1.2,-1])assert.equal(execute('studioTokens',{arm:'first',start}).ok,false);
 for(const raw of ['{"command":"model.begin","input":{}}','{"command":"model.patterns","input":{"arm":"opened","arm":"original"}}',
   '{"command":"model.studio","input":{},"__proto__":{}}',JSON.stringify(Q('studio',{path:'X'})),JSON.stringify(Q('studio'))+' '.repeat(1050)]){
   assert.equal(query(raw).ok,false);
 }
});
test('Standalone stdin uses the same read-only task registry and rejects arguments and unrelated commands',()=>{
 const file=path.join(__dirname,'studio_query.cjs');
 for(const [args,q,code] of [[[],Q('studioEvidence',{arm:'opened'}),0],[['legacy'],Q('studio'),2],[[],Q('rollback'),2]]){
  const r=spawnSync(process.execPath,[file,...args],{input:JSON.stringify(q),encoding:'utf8',windowsHide:true,timeout:4000});
  assert.equal(r.status,code);const o=JSON.parse(r.stdout);assert.equal(o.ok,!code);
  if(!code)assert.deepEqual(o,query(JSON.stringify(q)));
 }
});
test('Hot-cache corruption and missing evidence fail closed in disposable unlinked copies',t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'hemlock-post-test-'));
 t.after(()=>{if(path.dirname(tmp)===os.tmpdir()&&path.basename(tmp).startsWith('hemlock-post-test-'))fs.rmSync(tmp,{recursive:true,force:true})});
 const box=path.join(tmp,'electron');
 fs.mkdirSync(box);
 for(const name of ['studio.cjs','frozen_assets.cjs'])fs.copyFileSync(path.join(__dirname,name),path.join(box,name));
 fs.cpSync(path.join(__dirname,'studio'),path.join(box,'studio'),{recursive:true});
 const clone=require(path.join(box,'studio.cjs')),read=()=>clone.answer(Q('studio'));
 assert.equal(read().ok,true);
 for(const name of ['v1.json','v2.json','row-audit.json','patterns-v1/patterns.cjs','writing-doctor-v1/analysis.js']){
  const f=path.join(box,'studio',name),b=fs.readFileSync(f);
  fs.appendFileSync(f,' ');assert.equal(read().code,'STUDIO_UNVERIFIED');
  fs.writeFileSync(f,b);assert.equal(read().ok,true);fs.unlinkSync(f);
  assert.equal(read().code,'STUDIO_UNVERIFIED');fs.writeFileSync(f,b);
 }
});
test('Scripted DeskPool rejoin uses real read-only tools for both children and the parent, with no inference',async()=>{
 const h=host(),steps={},tape=[],pool=new DeskPool({execute:(q,t)=>lab.interact(h,q,t),infer:(agent,msgs)=>{
   const n=steps[agent]||0;steps[agent]=n+1;
   for(const command of Object.keys(studio.forms))assert.ok(msgs[0].content.includes(command+' '),command);
   assert.ok(!msgs[0].content.includes('model.rollback '));
   const last=n?JSON.parse(msgs.at(-1).content.split('Hemlock tool result\n')[1]):null;
   let action;
   if(agent==='qwen4'){
     if(!n)action={delegate:[{agent:'maple',task:'Find the repeating pattern.'},{agent:'liquid3',task:'Count changed rows.'}]};
     if(n===1){assert.deepEqual(last.children.map(v=>v.output),['47 sentences','5499']);action=Q('studioCompare',{left:'thursday',right:'opened'})}
     if(n===2){assert.equal(last.value.right.shortBy,68);action={final:'68 words short'}}
   }else if(agent==='maple'){
     action=!n?Q('patterns',{arm:'thursday'}):{final:last.value.span.sentences+' sentences'};
   }else action=!n?Q('studioEvidence',{arm:'opened'}):{final:last.value.nonzeroRows.join(',')};
   tape.push(action);return {text:JSON.stringify(action),outputTokens:12,finish:'stop'};
 }});
 const id=pool.start({agent:'qwen4',task:'Inspect both records.',permissions:['readWeights','delegate'],
  cooperation:{sameModel:false,shareRequest:false,readOnly:true,quoted:false}});
 await pool.wait(2500);const jobs=pool.snapshot();assert.equal(jobs.length,3);
 for(const t of jobs){
  assert.equal(t.phase,'complete',t.error);assert.deepEqual(t.effects,[]);assert.equal(t.root,id);
  if(t.parent)assert.deepEqual(t.permissions,['readWeights']);
 }
 assert.equal(jobs.find(t=>t.id===id).output,'68 words short');assert.equal(tape.length,7);
 assert.equal(h.data.events.length,3);assert.equal(pool.pending.size,0);
});
