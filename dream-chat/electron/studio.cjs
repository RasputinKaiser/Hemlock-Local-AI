'use strict';
// One recorded study. Fixed local data, never a renderer-selected path,
// arbitrary input passage, live runner or a replacement for a private clinic.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {types,isDeepStrictEqual:equal}=require('node:util');
const root=path.join(__dirname,'studio');
const hashes=Object.freeze({
 'v1.json':'a1524784f237947e929a6ffb0cd927ce3ad307e7e53c29ad4d36f493640f47cf',
 'v2.json':'3f87dac5f857de4b1e8333a095c4e5a44ec6683d0e062093a92a595cbda18b45',
 'row-audit.json':'b532670f475de831bc3d360d7913d3e760dd2a205211204439bed40d4c529fc8',
 'patterns-v1/patterns.cjs':'f6fab0e1888101d6ec6b38760ff89768e72ecd0ba414fa114ef8393578c53ed3',
 'patterns-v1/pattern_tool.cjs':'52ca1b5808208b21a36623c9c4bc4266757299035e3dbc7ff69fdf5f0c5bcde9',
 'writing-doctor-v1/analysis.js':'26bb3d7899dda18f50959340f7ce1491f473f653d5f1165aaef09c8cf5c571a8',
 'writing-doctor-v1/package.json':'eb5f3182658b0282ad147e535c62d2b788d2baabc44448b74fe5dc1f66821fad'
});
const forms=Object.freeze({
 'model.studio':{},'model.studioDesign':{},'model.studioDraft':{arm:'opened'},
 'model.studioTokens':{arm:'opened',start:0},'model.studioEvidence':{arm:'opened'},
 'model.patterns':{arm:'thursday'},'model.studioCompare':{left:'thursday',right:'opened'}
});
const ids=Object.freeze(['original','first','thursday','opened']);
const only=(o,keys)=>o&&typeof o==='object'&&!types.isProxy(o)&&!Array.isArray(o)&&
 [Object.prototype,null].includes(Object.getPrototypeOf(o))&&Reflect.ownKeys(o).length===keys.length&&
 keys.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d?.enumerable&&Object.hasOwn(d,'value')});
const need=x=>{if(!x)throw Error('STUDIO_UNVERIFIED')};
const reject=code=>({ok:false,code,value:null});
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const startIndex=(a,b)=>{let n=0;while(n<Math.min(a.length,b.length)&&a[n]===b[n])n++;return n===a.length&&n===b.length?null:n};
const values=o=>Object.values(o);
const triggers=o=>Object.keys(o).filter(k=>o[k]);
const scope='One reused open prompt. No promotion. Controls test preservation, not generalization. Patterns are descriptive.';
const budget={min:130,max:200};
let cache;
function verified(){
 // Recheck the small bundle on each request, even after warming the derived view.
 const sources={};
 for(const [file,hash] of Object.entries(hashes)){
  const f=file.endsWith('.json')&&!file.includes('/')?require('./frozen_assets.cjs').local('studio/'+file):path.join(root,file),s=fs.lstatSync(f);
  need(!s.isSymbolicLink()&&s.isFile()&&s.nlink===1&&s.size<64000&&fs.realpathSync.native(f)===f);
  const b=fs.readFileSync(f);need(digest(b)===hash);
  if(!cache&&file.endsWith('.json')&&!file.includes('/'))sources[file]=JSON.parse(b.toString('utf8'));
 }
 if(!cache)cache=derive(sources);
 return cache;
}
function derive(src){
 const {createReader}=require('./studio/patterns-v1/pattern_tool.cjs');
 const reports=[src['v1.json'],src['v2.json']],audit=src['row-audit.json'];
 const [a,b]=reports.map(d=>d.report.observations);
 need(equal(a.design,b.design)&&a.design.decision.options.length===3&&equal(a.null.actual,b.null.actual));
 need(a.pick.diagnosis===null&&b.pick.diagnosis===null&&a.pick.decision.choice===1&&b.pick.decision.choice===0);
 need(audit.v1.request===audit.v2.request);
 for(const [i,d] of reports.entries()){
   const version='v'+(i+1),r=d.report,proof=audit[version],o=r.observations;
   need(proof.source===hashes[version+'.json']&&d.latest===proof.chain&&d.experiment===proof.experiment);
   need(!r.promote&&!r.approved&&!r.mechanical&&r.case==='post'&&r.checks.length===false);
   need(equal(o.null.actual,o.null.comparisons.original.actual)&&o.projections.every((p,j)=>p.choice===j&&equal(p.request,a.design.decision.options[j])));
 }
 const base=a.null.actual;
 function read(id,label,version,arm){
   const r=reports[version==='v1'?0:1].report,source=r.observations,raw=source[arm],p=audit[version].arms[arm];
   const {text,stop,tokens}=raw.actual,m=raw.measures;
   const result=createReader({before:{text,stop}})({command:'model.patterns',input:{view:'before'}});
   need(result.ok);const scan=result.value;
   const endId=tokens.at(-1)===151645,change=startIndex(base.tokens,tokens);
   need(p.sha256===raw.adapter&&!raw.promote&&raw.firstChange===change&&m.emitted===tokens.length&&m.stop===stop);
   need(scan.englishWords===m.words&&endId===(stop==='eos')&&m.inRange===(m.words>=budget.min&&m.words<=budget.max));
   need(m.loopFree===!values(m.detectors).some(Boolean));
   const controls=raw.allControls;need(controls.length===(arm==='first'?0:6)&&controls.every(c=>c.identical&&c.firstDifference===null));
   const choice=arm==='null'?null:source.pick.decision.choice,pr=choice===null?null:source.projections[choice];
   const aligned=pr?.commonIDs||0,requested=pr?.request.index??null,expected=pr?.vocabularyIDs??[];
   const observed=pr?tokens.slice(requested,requested+expected.length):[];
   const hit=pr?expected.every((t,k)=>t===observed[k]):null;
   if(pr){
    need(hit===raw.spanForecastHit&&requested+aligned===change&&expected[aligned]===tokens[change]&&raw.firstForecastHit);
    need(tokens.slice(requested,change).every((t,j)=>t===expected[j]));
   }
   const summary={arm:id,label,version,words:m.words,emitted:tokens.length,stop,endId,
     shortBy:Math.max(0,budget.min-m.words),overBy:Math.max(0,m.words-budget.max),firstChange:change,
     exactRepeats:scan.exactRepeats,patternSentences:scan.span?.sentences||0,patternWords:scan.span?.englishWords||0,
     oldAlerts:triggers(m.detectors),controls:controls.length?controls.filter(c=>c.identical).length:null,
     nonzeroRows:p.nonzeroRows,spanHit:hit};
   const trace=pr?{choice,forecast:pr.request.prediction,phrase:pr.request.text,
     selection:source.pick.decision.reason,requested,priorEnglishWords:pr.priorEnglishWords,retained:aligned,
     expected,observed,previous:base.tokens.slice(requested,requested+expected.length),firstHit:raw.firstForecastHit,
     fullHit:hit,freeIDsAfterSpan:raw.freeIDsAfterSpan,appliedScope:arm==='first'?'first row only':'full proposal',
     projectedNorm:pr.frobeniusNorm,appliedNorm:p.norm,protection:pr.protection,minLead:pr.minLead}:null;
   return {summary,trace,text,tokens,controls,scan,proof:p,detectors:m.detectors,checks:arm==='full'?r.checks:null};
 }
 const arms={original:read('original','Original','v1','null'),first:read('first','First row only','v1','first'),
  thursday:read('thursday','By Thursday','v1','full'),opened:read('opened','I finally opened','v2','full')};
 need(equal(arms.opened.proof.nonzeroRows,[5499])&&equal(arms.opened.trace.expected,[358,5499,8930]));
 need(arms.opened.summary.shortBy===68&&arms.thursday.summary.patternSentences===47);
 const design={diagnosis:a.design.diagnosis,diagnoses:1,proposals:a.design.decision.options.map((option,i)=>({
   choice:i,...option,v1:a.projections[i].available?'offered':a.projections[i].reason,
   v2:b.projections[i].available?'offered':b.projections[i].reason})),
   selections:[a.pick.decision.choice,b.pick.decision.choice],designCalls:a.design.calls,selectionCalls:[a.pick.calls,b.pick.calls],
   explanation:'One diagnosis and one list of three Qwen proposals. Two selection contexts. V2 retained the already emitted ID. Agent wording is quoted, not a measurement.'};
 return {case:'post',schema:'hemlock.studio.post.v1',budget,request:audit.v1.request,model:audit.v1.model,scope,approved:false,
   sources:[audit.v1.source,audit.v2.source],rowProof:hashes['row-audit.json'],patternSource:hashes['patterns-v1/patterns.cjs'],
   design,arms};
}
function compare(left,right){
 const a=left.summary,b=right.summary;
 const d={exactRepeats:b.exactRepeats-a.exactRepeats,patternSentences:b.patternSentences-a.patternSentences,
    patternWords:b.patternWords-a.patternWords,englishWords:b.words-a.words};
 const i=startIndex(left.tokens,right.tokens);
 return {left:a,right:b,delta:d,firstDifferentIDIndex:i,firstIDs:i===null?null:[left.tokens[i]??null,right.tokens[i]??null],
  fewerExactButMorePatternedSentences:d.exactRepeats<0&&d.patternSentences>0,
  missedByOldChecks:[a,b].filter(x=>!x.oldAlerts.length&&x.patternSentences>0).map(x=>x.arm),budget,scope};
}
function answer(q,desktop=false){
 if(!only(q,['command','input'])||typeof q.command!=='string'||!Object.hasOwn(forms,q.command))return reject('INVALID_INPUT');
 const k=q.command,u=q.input;
 if(!only(u,Object.keys(forms[k]))||Object.entries(u).some(([name,x])=>name==='start'?!Number.isSafeInteger(x)||x<0:!ids.includes(x)))return reject('INVALID_INPUT');
 try{
  const d=verified(),r=d.arms[u.arm];
  let value;
  switch(k){
   case 'model.studio':value=desktop?d:{case:d.case,budget,request:d.request,arms:ids.map(a=>d.arms[a].summary),scope,approved:false,
     provenance:'One Qwen diagnosis, three authored options, two selection contexts. Original matches both null adapters.'};break;
   case 'model.studioDesign':value=d.design;break;
   case 'model.studioDraft':value={...r.summary,text:r.text};break;
   case 'model.studioEvidence':value={...r.summary,forecast:r.trace,proof:r.proof,source:d.sources[r.summary.version==='v1'?0:1],
      checks:r.checks,comparisons:r.controls.map(c=>[c.name,c.identical,c.firstDifference]),
      comparisonStatus:r.controls.length?'six unchanged':'not measured',detectors:r.detectors,scope};break;
   case 'model.studioTokens':{
    if(u.start>=r.tokens.length)return reject('OUT_OF_RANGE');
    const part=r.tokens.slice(u.start,u.start+96);
    value={arm:u.arm,start:u.start,ids:part,count:r.tokens.length,next:u.start+part.length<r.tokens.length?u.start+part.length:null};break;
   }
   case 'model.patterns':{
    const v=r.scan;
    value={arm:u.arm,cue:v.cue,source:v.source,units:v.units,englishWords:v.englishWords,completeSentences:v.completeSentences,
      exactRepeats:v.exactRepeats,span:v.span,fragment:v.fragment,
      caution:'Check intent and progression. A pattern alone is not a verdict.'};break;
   }
   case 'model.studioCompare':value=compare(d.arms[u.left],d.arms[u.right]);break;
  }
  const packet={ok:true,code:'OK',value};
  if(!desktop&&JSON.stringify(packet).length>2750)return reject('STUDIO_RESULT_SIZE');
  return structuredClone(packet);
 }catch{return reject('STUDIO_UNVERIFIED')}
}
module.exports=Object.freeze({answer,ids,forms});
