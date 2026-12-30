'use strict'
// Fictional one-file edits. None of these tests starts an inference process.
const {test}=require('node:test')
const a=require('node:assert/strict')
const {interact,permitted}=require('./lab_workspace.cjs')
const {newSession}=require('./desktop_actions.cjs')
const {LIMIT,wire}=require('./result_pages.cjs')
const {bind,attach,stamp}=require('./file_tools.cjs')
const {repeatImpact,literalCounts}=require('../src/station/changeImpact.js')

const name='proof.md',line='Lower the lantern.',find=line+' '+line
const text='A bell rings. '+find+' A rope slides into the dark.'
const change={name,base:1,find,replace:''}
const setup=(source=text)=>({data:newSession(),documents:[{name,versions:[{text:source,source:'You',at:0}]}]})
const cmd=(h,t,command,input)=>interact(h,{command,input},t)
const preview=(h,t,v=change)=>cmd(h,t,'files.preview',v)
function selected(h,kind='edit'){
  const t={id:'leaf',permissions:['oneFile'],mode:'agent'}
  attach(t,bind(h,{...t,fileFocus:{name,kind,version:1}}))
  return t
}
function read(h,t){a.equal(cmd(h,t,'files.read',{name,version:1}).ok,true)}

test('deleting both copies, keeping one and keeping both are distinct outcomes',()=>{
  const h=setup(),t=selected(h)
  a.equal(preview(h,t).code,'READ_MATCH_FIRST')
  read(h,t)
  const b=JSON.stringify(h.documents)
  const deletion=preview(h,t,{...change,watch:line})
  a.equal(deletion.ok,true)
  a.equal(deletion.value.saved,false)
  a.equal(deletion.value.version,1)
  a.deepEqual(deletion.value.watched,{before:2,after:0})
  a.equal(deletion.value.lostGroups,1)
  a.deepEqual(deletion.value.changes,[{sentence:line,before:2,after:0}])
  const single=preview(h,t,{...change,replace:line,watch:line})
  a.deepEqual(single.value.watched,{before:2,after:1})
  a.equal(single.value.lostGroups,0)
  a.equal(single.value.version,1)
  a.ok(wire(single).length<=LIMIT)
  const keep=preview(h,t,{...change,find:'bell',replace:'chime',watch:line})
  a.deepEqual(keep.value.watched,{before:2,after:2})
  a.deepEqual(keep.value.changes,[])
  a.equal(JSON.stringify(h.documents),b)
  a.equal(t.review,undefined)
  a.doesNotMatch(JSON.stringify(h.data.events),/lantern|chime/)
  a.ok(stamp(h,t,change))
  a.equal(cmd(h,t,'files.replace',{...change,replace:line}).ok,true)
  a.equal(h.documents[0].versions.at(-1).text,text.replace(find,line))
  a.equal(preview(h,t).code,'SOURCE_CHANGED')
})

test('same version, same principal, matching source and page coverage are mandatory',()=>{
  const h=setup(),t=selected(h),sibling=selected(h)
  read(h,t)
  a.equal(preview(h,sibling).code,'READ_MATCH_FIRST')
  a.equal(preview(h,selected(h,'review')).code,'PERMISSION_DENIED')
  a.equal(preview(h,t,{...change,name:'elsewhere.md'}).code,'PERMISSION_DENIED')
  a.equal(preview(h,t,{...change,base:0}).code,'VERSION_CONFLICT')
  a.equal(preview(h,t,{...change,find:line}).code,'AMBIGUOUS_MATCH')
  a.equal(preview(h,t,{...change,find:'imagined'}).code,'NO_MATCH')
  a.equal(preview(h,t,{...change,replace:find}).code,'NO_CHANGE')
  for(const watch of [null,42,'',' ','x'.repeat(321),'\udc00'])a.equal(preview(h,t,{...change,watch}).code,'INVALID_INPUT')
  a.equal(preview(h,t,{...change,commit:true}).ok,false)
  h.documents[0].versions[0].text+=' Extra.'
  a.equal(preview(h,t).code,'SOURCE_CHANGED')
  const far=setup('x'.repeat(2000)+'. '+text),reader=selected(far)
  read(far,reader)
  a.equal(preview(far,reader).code,'READ_MATCH_FIRST')
})

test('read-only general grant previews a hypothetical change without write permission',()=>{
  const h=setup(),reader={permissions:['readFiles']}
  read(h,reader)
  a.equal(preview(h,reader).ok,true)
  a.equal(permitted('files.preview',[],reader),false)
  a.equal(cmd(h,reader,'files.replace',change).code,'PERMISSION_DENIED')
  a.equal(h.documents[0].versions.length,1)
})

test('watch counts exact non-overlapping literal copies, separate from English sentence boundaries',()=>{
  a.deepEqual(literalCounts("aaAaa. aaa","aaaa","aa"),{before:3,after:2})
  a.deepEqual(literalCounts('🛶🛶','🚲','🛶'),{before:2,after:0})
  a.deepEqual(literalCounts('café','cafe\u0301','é'),{before:1,after:0})
  a.deepEqual(literalCounts('A. A.','A. A!','A.'),{before:2,after:1})
  const r=repeatImpact("What? What? Sound.","What? Sound. Sound.")
  a.equal(r.lostGroups,0)
  a.deepEqual(r.changes,[{sentence:'What?',before:2,after:1},{sentence:'Sound.',before:1,after:2}])
  a.deepEqual(repeatImpact(text,text).changes,[])
  a.equal(repeatImpact("We stay.\r\nWe stay.\nRain.","Rain.").lostGroups,1)
})

test('the model view stays bounded, counts every affected group and never exposes the rest of the file',()=>{
  const find=Array.from({length:18},(_,i)=>('Test '+i+'. ').repeat(2)).join('')
  const h=setup('Do not echo me. '+find+'End.'),t=selected(h)
  read(h,t)
  const result=preview(h,t,{...change,find})
  a.equal(result.value.lostGroups,18)
  a.equal(result.value.truncated,true)
  a.equal(result.value.changes.length,3)
  a.ok(wire(result).length<=LIMIT)
  a.doesNotMatch(JSON.stringify(result.value),/Do not echo me|End\./)
  const z='🪶'.repeat(190)+'.'
  const v=setup(z+' '+z+' Last.'),u=selected(v)
  read(v,u)
  const long=preview(v,u,{...change,find:z+' '+z})
  a.equal(long.value.truncated,true)
  a.ok(long.value.changes[0].sentence.isWellFormed())
  a.ok(wire(long).length<=LIMIT)
})

test('standalone UTF-8 preview checks the proposed bytes without returning the draft',()=>{
  const {spawnSync}=require('node:child_process')
  const {join}=require('node:path')
  const {createHash}=require('node:crypto')
  const path=join(__dirname,'../scripts/preview-change.cjs')
  const value={text:'⛵ '+text,find,replace:line,keep:{phrase:line,count:1}}
  const call=(input,args=[])=>{
    const p=spawnSync(process.execPath,[path,...args],{input,encoding:'utf8',windowsHide:true,timeout:8000})
    a.equal(p.stderr,'')
    a.doesNotMatch(p.stdout,/lantern|rope|bells|⛵/)
    return [p.status,JSON.parse(p.stdout)]
  }
  const [ok,r]=call(JSON.stringify(value))
  a.equal(ok,0);a.equal(r.ok,true)
  a.equal(r.value.saved,false)
  a.equal(r.value.after.sha256,createHash('sha256').update(value.text.replace(find,line)).digest('hex'))
  a.deepEqual(r.value.requirement,{before:2,after:1,required:1,met:true})
  const [status,mismatch]=call(JSON.stringify({...value,replace:''}))
  a.equal(status,3)
  a.equal(mismatch.code,'COUNT_MISMATCH')
  a.equal(mismatch.value.lostGroups,1)
  a.deepEqual(mismatch.value.counts,[[2,0]])
  for(const s of [Buffer.from([0xff,0xbe]),JSON.stringify({...value,find:line}),JSON.stringify({...value,filename:'sample.md'}),
                  JSON.stringify(value).replace('"count":1','"count":2,"count":1'),JSON.stringify({...value,text:'a'.repeat(12001)}),
                  JSON.stringify({...value,text:'\ud800'+text}),JSON.stringify({...value,text:'a'.repeat(100000)})])a.equal(call(s)[0],2)
  a.equal(call(JSON.stringify(value),['unwanted'])[0],2)
})
test('preview returns the same counts and no unseen sentence text for a partial replacement',()=>{
  const h=setup('Another day. The cedar stands. The cedar stands. End.'),t=selected(h)
  read(h,t)
  const request={name,base:1,find:'day. The',replace:'day. This'}
  const p=preview(h,t,request)
  a.equal(p.ok,true)
  a.equal(p.value.changedGroups,1)
  a.equal(p.value.truncated,true)
  a.deepEqual(p.value.changes,[])
  a.doesNotMatch(JSON.stringify(p),/cedar|stands|Another/)
  const b=JSON.parse(wire(p))
  a.deepEqual(b.value,p.value)
})
