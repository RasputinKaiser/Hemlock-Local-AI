'use strict'
// Read two shipped, pinned observations. No trial IDs, local model access or Python service.
const fs=require('node:fs')
const {createHash}=require('node:crypto')
const {exact}=require('./desktop_actions.cjs')
const {pins,local}=require('./frozen_assets.cjs')
const forms={
  'model.editEffects':{left:'base',right:'target',view:'overview'},
  'model.editText':{arm:'target',case:'oar',offset:0}
}
const names=['base','target','case-branch','qwen-half','reverse','sham']
const stories=['oar','bench','tins','chalk']
const label='Recorded Maple development runs. Same prompts. No new generation or writing-quality grade.'
const sha=b=>createHash('sha256').update(b).digest('hex')
const need=v=>{if(!v)throw Error('RECORD_MISMATCH')}
const bad=code=>({ok:false,code,value:null})
const ok=data=>({ok:true,code:'OK',value:data})
function read(name){
  const bytes=fs.readFileSync(local(name))
  need(sha(bytes)===pins['electron/'+name])
  return JSON.parse(bytes.toString('utf8'))
}
function load(){
  const a=read('model_pilot.json'),b=read('model_later.json')
  need(a.plan===b.plan&&a.vocab===b.vocab&&a.ledger===b.ledger)
  need(!Object.keys(a.arms).some(k=>Object.hasOwn(b.arms,k)))
  const arms={...a.arms,...b.arms},base=arms.base
  need(Object.keys(arms).length===names.length)
  for(const id of names){
    const r=arms[id]
    need(r.mode===id&&r.parentSha256===base.childSha256&&r.prose.length===4&&r.nativeDetails.length===16)
    for(const key of stories){
      const p=draft(r,key)
      need(p.prompt===draft(base,key).prompt&&p.prompt.includes('130 and 200 words')&&p.text.length&&['limit','eos'].includes(p.stop))
      need(p.words===p.text.split(/\W+/).filter(Boolean).length)
    }
    need(new Set(r.nativeDetails.map(x=>x.id)).size===16)
    r.nativeDetails.forEach((row,i)=>{
      const ref=base.nativeDetails[i]
      need(ref.id===row.id&&ref.expected===row.expected&&ref.goal===row.goal&&row.fullCorrect===(row.expected===row.first))
    })
    need(r.nativeDetails.filter(x=>x.fullCorrect).length===r.nativeMetrics.fullWins)
    need(r.nativeDetails.filter(x=>x.projected===x.expected).length===r.projectedMetrics.fullWins)
    need(r.nativeDetails.filter(x=>x.first===151645).length===r.nativeMetrics.eosCount)
    need(r.nativeDetails.filter(x=>x.correct).length===r.nativeMetrics.advanceWins+r.nativeMetrics.retainWins)
  }
  return arms
}
function draft(arm,id){
  return arm.prose.find(p=>p.id===id)
}
function counts(r){
  const d=r.nativeDetails
  return {
    pairWins:d.filter(x=>x.correct).length,
    projectedWins:d.filter(x=>x.projected===x.expected).length,
    actualWins:d.filter(x=>x.fullCorrect).length,
    stops:d.filter(x=>x.first===151645).length,
    disagreement:d.filter(x=>x.first!==x.projected).length,
    naturalEnds:r.prose.filter(p=>p.stop==='eos').length,
    inRange:r.prose.filter(p=>p.words>=130&&p.words<=200).length,
    structural:r.prose.filter(p=>p.structural).length
  }
}
function facts(p){
  const line={oar:'She let go.',bench:'The bench was empty.'}[p.id]??null
  const copies=line?p.text.split(line).length-1:null
  const text=p.text.trim()
  let placement=null
  if(p.id==='oar')placement=copies===2&&/She let go\.\s+She let go\./.test(text)
  if(p.id==='bench')placement=copies===2&&text.startsWith(line)&&text.endsWith(line)
  return {words:p.words,generated:p.generated,stop:p.stop,structural:p.structural,
    copies,placement,unwanted:p.unwanted}
}
function overview(a,b){
  const won=[],lost=[],changed=[]
  a.nativeDetails.forEach((x,i)=>{
    const y=b.nativeDetails[i]
    if(!x.fullCorrect&&y.fullCorrect)won.push(x.id)
    if(x.fullCorrect&&!y.fullCorrect)lost.push(x.id)
    if(x.first!==y.first)changed.push(x.id)
  })
  return {arms:names,cases:stories,prefixes:16,drafts:4,left:counts(a),right:counts(b),
    won,lost,changed,identicalText:stories.filter(k=>draft(a,k).text===draft(b,k).text),
    terms:'Pair wins restrict choice to two tokens. Projected wins use fixed inputs. Actual wins count the recorded first token. Stops are immediate. Natural ends, 130–200 words and the archived structural screen apply to whole drafts.'}
}
function identity(r){
  return {source:r.regime||'Original direct pilot',candidateSha256:r.candidateSha256,modelSha256:r.childSha256,
    receiptSha256:r.receiptSha256,rows:r.rows.map(row=>[row.tokenId,row.afterSha256])}
}
function effects(v,arms){
  const a=arms[v.left],b=arms[v.right]
  const result={scope:label,view:v.view,from:v.left,to:v.right}
  switch(v.view){
    case 'overview':return {...result,...overview(a,b)}
    case 'prefixes':
      return {...result,stopId:151645,columns:['case','expected','leftActual','rightActual','leftPreview','rightPreview','leftPairWin','rightPairWin'],
        rows:a.nativeDetails.map((x,i)=>{
          const y=b.nativeDetails[i]
          return [x.id,x.expected,x.first,y.first,x.projected,y.projected,x.correct,y.correct]
        })}
    case 'stories':
      return {...result,cases:stories.map(id=>{
        const x=draft(a,id),y=draft(b,id)
        return {id,left:facts(x),right:facts(y),same:x.text===y.text}
      }),terms:'Recorded word counts and structural checks. Copies are exact, case-sensitive substrings. Placement checks two consecutive copies on oar and two at the ends on bench. Other drafts have no specified refrain.'}
    case 'identity':
      return {...result,originalSha256:arms.base.childSha256,left:identity(a),right:identity(b),
        sources:['model_pilot.json','model_later.json'].map(file=>[file,pins['electron/'+file]])}
  }
}
function text(v,arms){
  const p=draft(arms[v.arm],v.case)
  const from=v.offset
  if(from>=p.text.length||/[\udc00-\udfff]/.test(p.text[from]))return bad('INVALID_OFFSET')
  let end=Math.min(p.text.length,from+960)
  if(/[\ud800-\udbff]/.test(p.text[end-1]))end--
  return ok({scope:label,arm:v.arm,case:v.case,prompt:p.prompt,...facts(p),offset:from,characters:p.text.length,
    text:p.text.slice(from,end),next:end===p.text.length?null:end,textSha256:sha(p.text)})
}
function answer(q){
  if(!exact(q,'command','input'))return bad('INVALID_INPUT')
  const v=q.input
  if(q.command==='model.editEffects'){
    if(!exact(v,'left','right','view')||!names.includes(v.left)||!names.includes(v.right)||
       !['overview','stories','prefixes','identity'].includes(v.view))return bad('INVALID_INPUT')
  }else if(q.command==='model.editText'){
    if(!exact(v,'arm','case','offset')||!names.includes(v.arm)||!stories.includes(v.case)||
       !Number.isSafeInteger(v.offset)||v.offset<0)return bad('INVALID_INPUT')
  }else return bad('INVALID_INPUT')
  try{
    const arms=load()
    return q.command==='model.editEffects'?ok(effects(v,arms)):text(v,arms)
  }catch{return bad('EVIDENCE_UNAVAILABLE')}
}
function desktop(v){
  if(!exact(v,'left','right')||!names.includes(v.left)||!names.includes(v.right)||v.left===v.right)throw Error('Choose two different recorded edits.')
  const arms=load()
  const view=key=>effects({...v,view:key},arms)
  const passages=stories.map(id=>{
    const a=draft(arms[v.left],id),b=draft(arms[v.right],id)
    return {id,prompt:a.prompt,left:a.text,right:b.text}
  })
  return {overview:view('overview'),stories:view('stories').cases,prefixes:view('prefixes'),
    identity:view('identity'),passages}
}
const selected=p=>Array.isArray(p)&&p.includes('readEditStudy')
function allowed(k,p,t){
  return selected(p)&&p.length===1&&typeof k==='string'&&Object.hasOwn(forms,k)&&!t?.parent
}
function suggestion(x){
  if(!exact(x,'source','left','right','case')||x.source!=='edit-study'||!names.includes(x.left)||
     !names.includes(x.right)||x.left===x.right||!stories.includes(x.case))throw Error('Choose two different recordings and a draft.')
  const pair=JSON.stringify({left:x.left,right:x.right,view:'overview'})
  return {source:'Maple edit comparison',permissions:['readEditStudy'],
    task:'Compare recorded Maple edits with model.editEffects '+pair+'. Check stories for '+x.case+
      ' and use model.editText for a concrete example. Separate restricted token scores, actual first tokens and finished writing. Identify a risk and recommend a retest. No changes.'}
}
module.exports={answer,forms,selected,allowed,suggestion,desktop}
