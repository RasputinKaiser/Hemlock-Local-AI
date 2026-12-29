'use strict';
// Private, stateless display for the audited original and its alternatives.
// Hash matching never authenticates an imported result. Nothing here runs a job.
const {readJSON}=require('./desktop_actions.cjs');
const {hex,shape,need,verify,enumOf}=require('./experiment_record.cjs');
const {createHash}=require('node:crypto');
const schema='hemlock.case.query.v1',response='hemlock.case.measurement.v1';
const statuses=['met','gap','absent','unknown','rejected'];
const sha=s=>createHash('sha256').update(s,'utf8').digest('hex');
const integer=(x,lo,hi)=>Number.isSafeInteger(x)&&x>=lo&&x<=hi;
const base='2fad7b4903781aca6b1171881f2d273989fe1735b6b3ea704bc486b472d98039';
function challenge(r,t){
  need(verify(r)&&r.origin.kind==='import'&&r.plan.method==='direct'&&r.plan.intention==='repeat'&&
       r.claims.length===2&&shape(t,'ticket','head','parent')&&t.parent===true&&hex(t.ticket)&&hex(t.head),'CASE_SCOPE');
  return {schema,ticket:t.ticket,head:t.head,review:r.sha256,draft:r.origin.draft,incident:r.incident,
          check:r.check,question:r.plan.forecast,source:r.reviewer.source,execution:'none'};
}
function arm(a){
  return shape(a,'words','stop','emitted','ids','flag','complete','checks')&&
     integer(a.words,0,12000)&&enumOf(a.stop,['eos','limit'])&&integer(a.emitted,1,448)&&
     (a.stop==='eos'||(a.emitted===448&&!a.complete))&&hex(a.ids)&&typeof a.flag==='boolean'&&
     typeof a.complete==='boolean'&&Array.isArray(a.checks)&&a.checks.length===2&&
     Array.from(a.checks).every(k=>enumOf(k,statuses));
}
function action(d,n,a){
  if(d===null)return a===null;
  if(!arm(a)||!shape(d,'receipt','bytes','scales','coefficients','packed','first','restored','edits')||
     !hex(d.receipt)||!integer(d.bytes,1,100000000)||!integer(d.scales,1,d.bytes)||d.bytes>2*d.scales||
     !integer(d.coefficients,1,100000000)||d.packed!==0||d.restored!==true)return false;
  if(!Array.isArray(d.edits)||!integer(d.edits.length,1,4))return false;
  // The pinned TQ2_0 projection has 4,096 blocks per expert and one half scale per block.
  if(d.coefficients!==1048576*d.edits.length||d.scales<d.edits.length||d.scales>4096*d.edits.length)return false;
  const coords=new Set();
  for(const e of d.edits){
    if(!shape(e,'layer','expert','factorPct')||!integer(e.layer,0,23)||!integer(e.expert,0,255)||
       ![-100,-50,0,50,75,125,150,200].includes(e.factorPct))return false;
    coords.add(e.layer*256+e.expert);
  }
  if(coords.size!==d.edits.length)return false;
  if(n.ids===a.ids)return d.first===null&&n.words===a.words&&n.stop===a.stop&&n.flag===a.flag&&
      n.complete===a.complete&&n.emitted===a.emitted&&n.checks.join()===a.checks.join();
  return integer(d.first,0,Math.min(n.emitted,a.emitted)-1);
}
function read(s,query){
  let v;
  try{
    need(typeof s==='string'&&s.length<=6144&&!/[.]|\d[eE]|-0\b/.test(s.replace(/"(?:[^"\\]|\\.)*"/g,'')),'CASE_PACKET');
    v=readJSON(s,6144);
  }catch{throw Error('CASE_PACKET')}
  need(shape(v,'schema','bound','base','release','decision','original','sample','intervention','candidate','installed')&&
       v.schema===response&&v.installed===false&&v.base===base&&
       v.bound===sha(JSON.stringify(query))&&hex(v.release)&&arm(v.original)&&arm(v.sample),'CASE_MISMATCH');
  need(enumOf(v.decision,['reject','abstain','no-authority','replay'])&&
       (v.intervention!==null)===(v.decision==='replay')&&action(v.intervention,v.original,v.candidate),'CASE_EVIDENCE');
  const seen=new Map();
  for(const a of [v.original,v.sample,v.candidate])if(a){
    const x=JSON.stringify([a.words,a.stop,a.emitted,a.flag,a.complete,a.checks]);
    need(!seen.has(a.ids)||seen.get(a.ids)===x,'CASE_EVIDENCE');
    seen.set(a.ids,x);
  }
  return {data:v,unverified:true};
}
module.exports={challenge,read};
