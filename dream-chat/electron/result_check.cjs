'use strict';
// Scripted responses in a disposable host. Navigation and disclosures use
// real keyboard events. No model, file approval or machine profile is needed.
const assert=require('node:assert/strict');
const {bind}=require('./file_tools.cjs');
const script=name=>[true,false].flatMap(misreported=>[
 {command:'files.read',input:{name}},
 {final:misreported?'EDIT — the horn belongs twice. Both remain.':'KEEP — both calls belong.'}
]);
async function exercise({open,insert,activate,key,js,tabTo,wait,elem,focus,ok,state,win,setting,delay,
                         name,original,steps,messages,poll}){
 await state.command('tool',{command:'files.write',input:{name,base:0,text:original}});
 const ids=[];
 for(const task of ['Inspect the repeated signal. Report EDIT or KEEP.','Check the sound cue. Begin with EDIT or KEEP.']){
   const row={agent:'qwen4',mode:'agent',task,permissions:['oneFile'],history:[],fileFocus:{kind:'edit',name,version:1}};
   const id=state.pool.start({...row,fileBinding:bind(state,row)});
   ids.push(id);
   await poll(()=>state.archive.some(t=>t.id===id),'archived '+id);
 }
 assert.equal(steps.length,0);assert.equal(messages.length,4);
 assert.ok([1,3].every(i=>messages[i].at(-1).content.includes('The horn sounded.')));
 assert.equal(state.documents[0].versions.length,1);
 const agent={agent:'liquid3',permissions:['readThreads']};
 const observed=ids.map(id=>state.action({command:'threads.result',input:{id}},agent).value);
 assert.deepEqual(observed.map(t=>t.flags),[['labelConflict'],[]]);
 assert.ok(observed.every(t=>t.fixture&&!t.timing&&t.file.source.inPrompt==='complete'));
 assert.doesNotMatch(JSON.stringify(observed),/ferry|horn|signal|sound cue/);
 ok('typed results agree with the saved versions');
 await open('Threads','threads');
 const list='document.querySelectorAll(".thread-row").length';
 await wait(list+'===2');
 await tabTo(elem('.history-search select[aria-label="Filter by outcome"]'),'outcomes');
 await key('Down');
 await wait(list+'===1&&'+elem('.thread-state')+'.innerText.includes("disagree")','conflict filter');
 await activate('.thread-row > summary');
 await wait(elem('.proof-alert')+'?.innerText.includes("saved no new version")','host warning');
 assert.match(await js(elem('.file-proof')+'.innerText'),/Source v1/);
 assert.equal(await js(elem('.file-proof td:nth-child(3)')+'.innerText'),'Full text');
 assert.match(await js(elem('.task-detail')+'.innerText'),/Scripted control/);
 assert.equal(await js('!!'+elem('.task-cost')),false);
 ok('filtered warning and follow-up evidence match the agent result');
 await activate('.task-detail details summary','Raw replies');
 await wait(elem('.task-detail details[open] pre')+'?.innerText.includes("files.read")','literal response');
 await setting('scale',200);win.setContentSize(400,600);await delay(200);
 await wait(elem('.task-detail details[open] pre')+'?.innerText.includes("files.read")');
 assert.ok(await js('[".task-history",".file-proof",".task-detail",".thread-row"].every(s=>{const x=document.querySelector(s);return x.scrollWidth<=x.clientWidth+1})'));
 ok('literal responses remain reachable at 200 percent');
 await tabTo(elem('.history-search input'),'find threads');
 await insert('a query with zero hits');
 await wait(list+'===0&&'+elem('.task-history')+'.innerText.includes("No matching results")','empty search');
 await activate('.history-search button','Reset');
 await wait(list+'===2&&'+elem('.history-search input')+'.value===""','restored list');
 assert.ok(await js(focus+'.matches(".history-search input")'));
 ok('reset restores the list and keyboard focus');
}
module.exports={script,exercise};
