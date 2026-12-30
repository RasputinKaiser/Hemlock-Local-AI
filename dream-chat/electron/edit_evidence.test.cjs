'use strict'
const {test}=require('node:test')
const a=require('node:assert/strict')
const {createHash}=require('node:crypto')
const {readFileSync}=require('node:fs')
const {join}=require('node:path')
const vm=require('node:vm')
const evidence=require('./edit_evidence.cjs')
const {query}=require('./studio_query.cjs')
const {interact,permitted,invoke}=require('./lab_workspace.cjs')
const {wire,LIMIT}=require('./result_pages.cjs')
const {DeskPool}=require('./desk_pool.cjs')
const {report,pieces,changes,nameFor}=require('../src/station/editStudy.js')
const sha=s=>createHash('sha256').update(s).digest('hex')
const arms={...require('./model_pilot.json').arms,...require('./model_later.json').arms}
const names=Object.keys(arms)
const tools=(command,input)=>({command,input})
const pair=(left,right,view='overview')=>tools('model.editEffects',{left,right,view})
const page=(arm,id,offset=0)=>tools('model.editText',{arm,case:id,offset})
const host=()=>({data:{events:[]}})
const reader={id:'review',permissions:['readEditStudy']}
function bounded(q){
  const raw=query(JSON.stringify(q))
  a.equal(raw.ok,true,raw.code)
  const transport=wire(raw)
  a.ok(transport.length<=LIMIT)
  a.deepEqual(JSON.parse(transport),raw)
  return raw.value
}
test('all ordered pairs preserve direction, case identities, native first tokens and separate predictions',()=>{
  let pairs=0
  for(const left of names)for(const right of names){
    if(left===right)continue
    const view=evidence.desktop({left,right})
    const c=bounded(pair(left,right))
    a.deepEqual(c,view.overview)
    a.equal(c.from,left);a.equal(c.to,right)
    const cases=bounded(pair(left,right,'stories')).cases
    const prefix=bounded(pair(left,right,'prefixes'))
    const ids=bounded(pair(left,right,'identity'))
    a.deepEqual(cases,view.stories)
    a.deepEqual(prefix,view.prefixes)
    a.deepEqual(ids,view.identity)
    const A=arms[left],B=arms[right]
    for(const [key,v] of [['left',A],['right',B]]){
      a.equal(c[key].actualWins,v.nativeMetrics.fullWins)
      a.equal(c[key].projectedWins,v.projectedMetrics.fullWins)
      a.equal(c[key].stops,v.nativeMetrics.eosCount)
      a.equal(ids[key].modelSha256,v.childSha256)
      a.equal(ids[key].candidateSha256,v.candidateSha256)
      a.equal(ids[key].receiptSha256,v.receiptSha256)
      a.equal(c[key].structural,v.prose.filter(p=>p.structural).length)
    }
    const wanted=(f)=>A.nativeDetails.filter((x,i)=>f(x,B.nativeDetails[i])).map(x=>x.id)
    a.deepEqual(c.won,wanted((x,y)=>x.expected!==x.first&&y.expected===y.first))
    a.deepEqual(c.lost,wanted((x,y)=>x.expected===x.first&&y.expected!==y.first))
    a.deepEqual(c.changed,wanted((x,y)=>x.first!==y.first))
    a.equal(prefix.rows.length,16)
    for(const [id,expected,a1,b1,ap,bp] of prefix.rows){
      const find=r=>r.nativeDetails.find(x=>x.id===id)
      a.deepEqual([expected,a1,b1,ap,bp],[find(A).expected,find(A).first,find(B).first,find(A).projected,find(B).projected])
    }
    const text=report(view)
    a.match(text,/Recorded Maple development/)
    a.ok(text.includes(A.childSha256)&&text.includes(B.receiptSha256))
    a.ok(text.length<=12000&&!text.includes(A.prose[0].text))
    a.ok(nameFor(c).length<60)
    pairs++
  }
  a.equal(pairs,30)
})
test('all 24 drafts survive actual agent serialization and pagination without clipping',()=>{
  let count=0,long=0
  for(const arm of names)for(const story of arms[arm].prose){
    let offset=0,text=''
    do{
      const v=bounded(page(arm,story.id,offset))
      a.deepEqual([v.arm,v.case,v.prompt,v.offset,v.characters],[arm,story.id,story.prompt,text.length,story.text.length])
      a.equal(v.textSha256,sha(story.text))
      a.ok(v.text.length>0&&v.text.isWellFormed())
      text+=v.text
      offset=v.next
      if(offset!==null){a.equal(offset,text.length);long++}
    }while(offset!==null)
    a.equal(text,story.text)
    count++
  }
  a.equal(count,24);a.ok(long>0)
})
test('a token win can coexist with a short draft, a prompt echo and a missed refrain',()=>{
  const data=evidence.desktop({left:'base',right:'case-branch'})
  const {left,right}=data.overview
  a.deepEqual([left.pairWins,right.pairWins,left.actualWins,right.actualWins],[9,14,2,4])
  const row=data.stories.find(p=>p.id==='oar').right
  a.deepEqual([row.generated,row.words,row.stop,row.copies,row.placement,row.structural],[23,14,'eos',2,false,false])
  a.match(data.passages.find(p=>p.id==='oar').right,/twice consecutively without quotes/)
  a.equal(bounded(pair('base','reverse')).right.disagreement,1)
  a.equal(bounded(pair('base','qwen-half')).right.inRange,1)
  a.deepEqual(bounded(pair('base','qwen-half')).changed,[])
})
test('the review grant exposes only two reads, with no trial, file, user content or child escalation',()=>{
  const h=host()
  for(const q of [pair('target','sham'),page('base','bench')]){
    a.equal(interact(h,q,reader).ok,true)
    for(const permissions of [[],['readWeights'],['readEditStudy','delegate'],['oneFile'],['readFiles']]){
      a.equal(permitted(q.command,permissions,reader),false)
      a.equal(interact(h,q,{...reader,permissions}).ok,false)
    }
    a.equal(interact(h,q,{...reader,parent:'parent'}).ok,false)
  }
  for(const q of [tools('desktop.list',{}),tools('model.begin',{}),tools('training.status',{}),
    tools('files.read',{name:'proof.md'}),tools('files.write',{name:'draft.md',text:'new',base:0})]){
    a.equal(permitted(q.command,reader.permissions,reader),false)
    a.equal(interact(h,q,reader).ok,false)
    a.equal(query(JSON.stringify(q)).ok,false)
  }
  a.deepEqual(Object.keys(h),['data'])
  a.ok(h.data.events.every(e=>!('value' in e.result)))
})
test('reject forged selectors, arbitrary paths, malformed pages and argument extensions',()=>{
  for(const q of [page('no','bench'),page('base','../notes'),page('base','oar',true),
    page('target','tins',-1),page('target','tins',1.5),page('base','oar',arms.base.prose[2].text.length),
    pair('base','target','password'),pair('base','__proto__'),pair(['base'],'target'),
    {...pair('base','reverse'),file:'path'},tools('model.editText',{arm:'base',case:'oar',offset:0,trial:'id'})]){
    a.equal(query(JSON.stringify(q)).ok,false);a.equal(invoke(q).ok,false)
  }
  a.throws(()=>evidence.desktop({left:'base',right:'base'}))
  a.throws(()=>evidence.desktop({left:'base',right:'sham',file:'test'}))
  const args={source:'edit-study',left:'target',right:'base',case:'oar'}
  a.deepEqual(evidence.suggestion(args).permissions,reader.permissions)
  a.throws(()=>evidence.suggestion({...args,task:'change'}))
  a.throws(()=>evidence.suggestion({...args,case:'other'}))
})
test('an altered source or mismatched record cannot become a successful desktop or agent result',()=>{
  const filename=join(__dirname,'edit_evidence.cjs')
  const original=require('./frozen_assets.cjs')
  const source=readFileSync(filename,'utf8')
  for(const [key,corrupt] of [['no-pin',null],['wrong-order',x=>x.arms.base.nativeDetails.reverse()],
    ['different-input',x=>{x.arms.target.prose[0].prompt+=' ' }],['wrong-score',x=>x.arms.base.nativeMetrics.fullWins++]]){
    const raw=JSON.parse(readFileSync(original.local('model_pilot.json'),'utf8'))
    corrupt?.(raw)
    const bytes=Buffer.from(JSON.stringify(raw)+'\n')
    const fake={...original,pins:{...original.pins,'electron/model_pilot.json':corrupt?sha(bytes):'0'.repeat(64)}}
    const m={exports:{}}
    vm.runInNewContext(source,{module:m,require:id=>id==='./frozen_assets.cjs'?fake:id==='node:fs'?{
      readFileSync:file=>file.endsWith('model_pilot.json')?bytes:readFileSync(file)
    }:require(id)})
    a.equal(m.exports.answer(pair('base','target')).code,'EVIDENCE_UNAVAILABLE',key)
    a.throws(()=>m.exports.desktop({left:'base',right:'target'}),undefined,key)
  }
})
test('a scripted desk actor uses the recording-only route and cannot mix it with another task',async()=>{
  const sequence=[pair('base','target'),page('target','oar'),{final:'A recorded comparison.'}]
  const h=host(),prompts=[]
  const pool=new DeskPool({infer:async(a,m)=>{prompts.push(m);return {text:JSON.stringify(sequence.shift()),finish:'stop',outputTokens:18,promptTokens:76}},
    execute:async(q,t)=>interact(h,q,t)})
  const config={agent:'liquid3',task:'Inspect a recording',permissions:reader.permissions}
  a.throws(()=>pool.start({...config,permissions:['readEditStudy','readFiles']}))
  a.throws(()=>pool.start({...config,history:[{role:'user',content:'another request'}]}))
  const id=pool.start(config)
  await pool.wait()
  const t=pool.jobs.get(id)
  a.equal(t.phase,'complete')
  a.equal(t.effects.length,0)
  a.deepEqual(t.sources.map(x=>x.ok),[true,true])
  a.match(prompts[0][0].content,/model.editEffects/)
  a.doesNotMatch(prompts[0][0].content,/files\.read|model\.begin/)
  a.match(prompts.at(-1).at(-1).content,/She let go/)
})
test('first-change and sentence markers leave all Unicode text untouched',()=>{
  for(const [a1,b] of [['','tail'],['😀one','😁two'],['A','A!'],['She let go.','She let go…'],['tie','tie']]){
    const at=changes(a1,b)
    for(const s of [a1,b]){
      const bits=pieces(s,'She let go.',at)
      a.equal(bits.map(v=>v.value).join(''),s)
      a.ok(bits.every(x=>x.value.isWellFormed()))
      a.equal(bits.filter(x=>x.first).length,a1===b?0:1)
    }
  }
})

test('a recording-only task cannot take over the interactive desktop or widen its own scope',()=>{
  const h=host()
  const before=tools('model.studio',{})
  a.equal(interact(h,before).ok,true)
  a.equal(interact(h,pair('base','target'),reader).ok,true)
  a.equal(interact(h,before,reader).code,'PERMISSION_DENIED')
  a.equal(interact(h,before).ok,true)
  a.equal(interact(h,pair('base','target')).ok,true)
  const lookup=interact(h,tools('model.inspect',{trial:'bad'}))
  a.equal(lookup.ok,false)
  a.notEqual(lookup.code,'PERMISSION_DENIED')
})
