'use strict';
// Recorded native rows and proposal shape feedback only. No session state or executors.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{types}=require('node:util');
const files=Object.freeze({'clipped.json':'0239f52c9840b0c2ab4a526583e8b083f3e4cb5385b2e3921ceb36db1777d9c5','rows.json':'e9b4882d5943438fc4b1fecb825fe628bbdbfaca5c5d417e9b03306cdce157c9',
 'span_feedback.cjs':'28669958c9c485ac91280d9b208766f2d557eaa62badef1aec12916fcd1750dc'});
const forms=Object.freeze({
 'model.marginWide':{position:48},'model.marginSummary':{},'model.margins':{arm:'opened',position:48},
 'model.marginPair':{arm:'original',position:48,first:5499,second:3381},
 'model.spanCheck':{earliest:0,latest:74,options:[{index:0,text:' your words',margin:0.5,prediction:'Describe the anticipated effect.'}]}
});
const only=(x,keys)=>x&&typeof x==='object'&&!types.isProxy(x)&&!Array.isArray(x)&&
 [Object.prototype,null].includes(Object.getPrototypeOf(x))&&Reflect.ownKeys(x).length===keys.length&&
 keys.every(k=>{const p=Object.getOwnPropertyDescriptor(x,k);return p?.enumerable&&Object.hasOwn(p,'value')});
const int=(x,u)=>Number.isSafeInteger(x)&&x>=0&&x<=u;
const fail=code=>({ok:false,code,value:null}),ok=value=>structuredClone({ok:true,code:'OK',value});
function bytes(name){
 const f=name==='span_feedback.cjs'?path.resolve(__dirname,'boundary',name):require('./frozen_assets.cjs').local('boundary/'+name),s=fs.lstatSync(f);
 if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||fs.realpathSync.native(f)!==f||s.size>360000)throw Error('BOUNDARY_PIN');
 const b=fs.readFileSync(f);
 if(crypto.createHash('sha256').update(b).digest('hex')!==files[name])throw Error('BOUNDARY_PIN');
 return b;
}
let cached;
function read(){
 const b=bytes('rows.json');
 if(!cached)cached=JSON.parse(b.toString('utf8'));
 return cached;
}
function position(d,k,i){
 const arm=d.arms[k],row=arm.rows[i];
 if(!row)return null;
 const L=row.live,B=row.batch,[w,r]=L;
 const rank=(a,id)=>{const j=a.findIndex(q=>q[0]===id);return j<0?null:j+1};
 function pair(table,x,y){
   const firstRank=rank(table,x),secondRank=rank(table,y);
   return {firstRank,secondRank,gap:firstRank&&secondRank?table[firstRank-1][1]-table[secondRank-1][1]:null};
 }
 const shared=i<=d.firstDifference;
 const at=i===d.firstDifference;
 const name=(id)=>id===151645?'[EOS]':L.find(x=>x[0]===id)?.[2]??null;
 const entry=(id)=>({id,piece:name(id)});
 const out={arm:k,position:i,phase:at?'first change':shared?'shared prefix':'free rollout',
    sharedPrefix:shared,emitted:entry(w[0]),runnerUp:entry(r[0]),batchWinner:entry(B[0][0]),
    liveGap:w[1]-r[1],batchGapOnLivePair:pair(B,w[0],r[0]).gap,agrees:w[0]===B[0][0],
    live:L,batch:B,units:'Live top 12 [ID, log probability, text]. Batch top 6 [ID, logit]. Compare gaps within each table. Null means omitted.',
    acrossArms:shared?'Matched history before this decision.':'Different histories. No fixed-prefix attribution here.'};
 return {out,contrast:(x,y)=>({first:x,second:y,live:pair(L,x,y),batch:pair(B,x,y)})};
}
function summary(d){
 const arms={};
 for(const [arm,v] of Object.entries(d.arms)){
   const ranges=[[0,47],[48,48],[49,v.rows.length-1]];
   arms[arm]={...v.summary,segments:ranges.map(([from,to])=>({from,to,disagreements:v.summary.different.filter(i=>i>=from&&i<=to)})),
     artifact:v.rollout,batchSource:v.batchSource};
 }
 const [first,second]=d.orderedPair;
 const m=Object.fromEntries(Object.keys(d.arms).map(k=>[k,position(d,k,d.firstDifference).contrast(first,second)]));
 return {case:'post',readout:d.readout,protocol:d.protocol,adapter:d.adapter,base:d.parent,arms,
   firstDifference:d.firstDifference,orderedPair:m,netLiveShift:null,
   scope:'One recorded case. Plain, logged and plain decoder outputs matched. The batch diagnostic is conditional on the generated prefix. Beyond index 48, histories differ. Missing ranks do not give a zero score. No promotion.'};
}
function shape(input){
 const {earliest,latest,options}=input;
 if(!int(earliest,447)||!int(latest,447)||latest<earliest||!Array.isArray(options)||types.isProxy(options)||
  Object.getPrototypeOf(options)!==Array.prototype||options.length>5||
  Reflect.ownKeys(options).length!==options.length+1)return fail('INVALID_INPUT');
 for(let i=0;i<options.length;i++){
   const o=Object.getOwnPropertyDescriptor(options,String(i));
   if(!o?.enumerable||!Object.hasOwn(o,'value'))return fail('INVALID_INPUT');
   const x=o.value;
   if(!only(x,['index','text','margin','prediction']))return fail('SPAN_FIELDS_INDEX_TEXT_MARGIN_PREDICTION');
   if(Object.values(x).some(v=>v!==null&&!['string','number','boolean'].includes(typeof v))||
      Object.values(x).some(v=>typeof v==='string'&&(v.length>600||!v.isWellFormed())))return fail('INVALID_INPUT');
 }
 bytes('span_feedback.cjs');
 const check=require('./boundary/span_feedback.cjs').inspectRejectedSpan;
 const r=check({command:'model.spans',input:{options}},earliest,latest);
 const issues=r?.violations||[];
 for(const issue of issues)if(issue.field==='prediction')issue.why='Use nonempty forecast text of 1–280 UTF-16 units.';
 // The current JS host caps UTF-16 length, even if code-point length is smaller.
 for(let j=0;j<options.length;j++)if(typeof options[j].prediction==='string'&&options[j].prediction.length>280&&
   !issues.some(v=>v.option===j&&v.field==='prediction'))issues.push({option:j,field:'prediction',why:'At most 280 UTF-16 units.'});
 return ok({schema:'hemlock.span.precheck.v1',rejected:issues.length>0,violations:issues,
   advice:r?.advice||'Check tokenization and prefix alignment separately. A valid shape cannot authorize measurement, replay or editing.',
   authority:'none',rangeSource:'caller-specified',measured:false});
}
function answer(q){
 if(!only(q,['command','input'])||typeof q.command!=='string'||!Object.hasOwn(forms,q.command)||
   !only(q.input,Object.keys(forms[q.command])))return fail('INVALID_INPUT');
 try{
  const u=q.input;
  if(q.command==='model.spanCheck')return shape(u);
  const d=read();
  if(q.command==='model.marginSummary')return ok(summary(d));
  if(q.command==='model.marginWide'){
    if(!int(u.position,48))return fail('OUT_OF_RANGE');
    const wide=JSON.parse(bytes('clipped.json')),a=wide.result;
    if(wide.anchor!==d.readout)return fail('BOUNDARY_UNVERIFIED');
    const v=a.rows[u.position];
    return ok({case:'post',position:u.position,diagnostic:true,cap:49,k:512,stop:'limit',naturalStop:false,
      token:5499,reference:v.previous,original:v.base,opened:v.edited,measuredShift:v.delta,
      projectedShift:u.position===48?wide.estimatedShift:null,source:wide.source,projectionSource:wide.probe,anchor:wide.anchor,
      pairedEarlier:a.commonEarlier,missingEarlier:a.missingEarlier,noneditedPairs:a.alignedControls,
      maxOtherDrift:a.maxOtherDrift,maxKnownEarlierShift:a.maxEarlier,narrowDrift:a.narrowVsWide,
      limits:'Separate clipped diagnostic. Differences are relative to the original winner on the same prefix. Null means absent. No evidence about stops. This does not fill in free-run ranks.'});
  }
  if(!['original','opened'].includes(u.arm)||!int(u.position,447))return fail('INVALID_INPUT');
  const row=position(d,u.arm,u.position);
  if(!row)return fail('OUT_OF_RANGE');
  if(q.command==='model.margins')return ok(row.out);
  if(!int(u.first,151935)||!int(u.second,151935)||u.first===u.second)return fail('INVALID_INPUT');
  const main=row.contrast(u.first,u.second);
  const other=row.out.sharedPrefix?(u.arm==='opened'?'original':'opened'):null;
  const same=other?position(d,other,u.position).contrast(u.first,u.second):null;
  return ok({arm:u.arm,position:u.position,sharedPrefix:row.out.sharedPrefix,...main,other,otherPair:same,
    requestedMinusOther:main.live.gap!==null&&same?.live.gap!=null?main.live.gap-same.live.gap:null,
    units:'First ID minus second. Live top 12 log probabilities, batch top 6 logits, ranks start at 1. Null means omitted or incomparable.'});
 }catch{return fail('BOUNDARY_UNVERIFIED')}
}
module.exports=Object.freeze({forms,answer,only});
