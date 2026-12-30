'use strict'
// Preview one literal replacement supplied on stdin. No path or workspace input.
const {readJSON,exact}=require('../electron/desktop_actions.cjs')
const {replacement}=require('../src/station/fileText.js')
const {validKeeper,repeatImpact,literalCounts}=require('../src/station/changeImpact.js')
const {createHash}=require('node:crypto')
const limit=96*1024
function summarize(text){
  return {units:text.length,sha256:createHash('sha256').update(text,'utf8').digest('hex')}
}
function inspect(raw){
  const v=readJSON(raw,limit)
  const guarded=exact(v,'text','find','replace','keep')
  if(!(exact(v,'text','find','replace')||guarded&&exact(v.keep,'phrase','count')&&validKeeper(v.keep.phrase,v.keep.count))||
     typeof v.text!=='string'||!v.text.isWellFormed()||v.text.length>12000)throw Error()
  const c=replacement(v.text,v.find,v.replace)
  if(c.code!=='OK')return {ok:false,code:c.code}
  const result=repeatImpact(v.text,c.text)
  const value={saved:false,start:c.start,before:summarize(v.text),after:summarize(c.text),
    lostGroups:result.lostGroups,changedGroups:result.changes.length,
    counts:result.changes.map(({before,after})=>[before,after])}
  if(guarded){
    const n=literalCounts(v.text,c.text,v.keep.phrase)
    value.requirement={...n,required:v.keep.count,met:n.after===v.keep.count}
    if(!value.requirement.met)return {ok:false,code:'COUNT_MISMATCH',value}
  }
  return {ok:true,code:'OK',value}
}
async function main(){
  if(process.argv.length!==2)throw Error()
  const chunks=[]
  let total=0
  for await(const chunk of process.stdin){
    total+=chunk.length
    if(total>limit)throw Error()
    chunks.push(chunk)
  }
  const input=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))
  const report=inspect(input)
  if(!report.ok)process.exitCode=report.code==='COUNT_MISMATCH'?3:2
  process.stdout.write(JSON.stringify(report)+'\n')
}
if(require.main===module)main().catch(()=>{
  process.exitCode=2
  process.stdout.write('{"ok":false,"code":"INVALID_INPUT"}\n')
})
