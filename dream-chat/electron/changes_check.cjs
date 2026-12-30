'use strict'
// Simulated tool choices. The renderer, read permissions, proposal checks,
// keyboard decisions, persisted versions and readback are the desktop's.
const assert=require('node:assert/strict')
const phrase='The horn sounded.',find=phrase+' '+phrase
const script=name=>{
  const read={command:'files.read',input:{name,version:1}}
  const remove={command:'files.replace',input:{name,base:1,find,replace:''}}
  return [
    read,remove,
    read,{command:'files.preview',input:{...remove.input,watch:phrase}},remove,
    {command:'files.replace',input:{...remove.input,replace:phrase}},
    {command:'files.read',input:{name,version:2}},{final:'Read one remaining copy.'}
  ]
}
async function exercise({open,press,insert,activate,key,js,tabTo,wait,elem,focus,ok,state,win,setting,delay,
                         name,original,steps,messages,poll}){
  await state.command('tool',{command:'files.write',input:{name,base:0,text:original}})
  const saved=()=>state.documents[0].versions.map(x=>x.text)
  const task=async()=>{
    await state.command('suggest',{source:'files',name,kind:'edit',version:1})
    await press('Use this task')
    await wait(focus+'.getAttribute("aria-label")==="Task for agent"','composer focus')
  }
  await task()
  await key('Enter','control')
  await wait(elem('.rev-risk')+'?.innerText.includes("The horn sounded.")','repeated line lost')
  await key('R','control','shift')
  await wait(focus+'.matches(".review-inbox")','proposal focus')
  await activate('.review-inbox .rev-watch summary')
  await tabTo(elem('.review-inbox .rev-watch input'),'count an exact phrase')
  await insert(phrase)
  await wait(elem('.review-inbox .rev-watch output')+'.textContent==="Before 2 · After 0"','deletion count')
  await press('Decline')
  await poll(()=>!state.pool.busy(),'declined task finished')
  assert.deepEqual(saved(),[original])
  ok('two to zero count, warning and keyboard rejection')

  await task()
  await tabTo(elem('.copy-rule input[type=checkbox]'),'optional count')
  await key('Space')
  await wait(elem('.copy-fields input'),'protected phrase')
  assert.equal(await js(elem('.start-agent')+'.disabled'),true)
  await tabTo(elem('.copy-fields input'),'phrase input')
  await insert(phrase)
  await wait(elem('.copy-rule output')+'.textContent.includes("has 2")','current v1 count')
  await press('Start task')
  await wait(elem('.review-inbox .copy-result'),'approval of corrected text')
  const answer=i=>JSON.parse(messages[i].at(-1).content.split('Hemlock tool result\n')[1])
  assert.equal(answer(4).value.saved,false)
  assert.deepEqual(answer(4).value.watched,{before:2,after:0})
  assert.equal(answer(5).code,'COUNT_MISMATCH')
  assert.equal(answer(5).value.required,1)
  assert.equal(state.pool.pending.size,1)
  assert.deepEqual(saved(),[original])
  assert.match(await js(elem('.copy-result')+'.innerText'),/Before 2 · After 1 · Required 1/)
  assert.equal(await js('!!document.querySelector(".rev-risk")'),false)
  await setting('contrast',true);await setting('scale',200)
  win.setContentSize(400,620);await delay(230)
  assert.ok(await js('(()=>{const e=document.querySelector(".is-active .window-body");return e.clientWidth>0&&e.clientWidth+1>=e.scrollWidth})()'))
  ok('count mismatch requires a new proposal before review')
  await key('R','control','shift')
  await press('Approve once')
  await poll(()=>state.pool.snapshot().some(t=>t.phase==='complete'),'readback after correction')
  assert.equal(steps.length,0)
  assert.deepEqual(saved(),[original,original.replace(find,phrase)])
  const job=state.pool.snapshot().find(t=>t.phase==='complete')
  assert.equal(job.effects.length,1)
  assert.equal(job.effects[0].readback,'complete')
  ok('one approved change and complete readback')
}
module.exports={exercise,script}
