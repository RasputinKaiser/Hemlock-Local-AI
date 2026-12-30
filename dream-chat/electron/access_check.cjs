'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {app}=require('electron');
const {createStation,profileAt}=require('./station.cjs');
assert.equal(process.env.CUDA_VISIBLE_DEVICES,'-1');assert.ok(app.commandLine.hasSwitch('disable-gpu'));
const edits=process.argv.includes('--edits'),ledger=process.argv.includes('--ledger');
if(ledger){
 const folder=path.resolve(__dirname,'../..');
 assert.match(path.basename(folder),/^Hemlock-ledger-[a-zA-Z0-9]{6}$/);
 assert.equal(path.relative(os.tmpdir(),path.dirname(folder)),'');
 assert.equal(path.relative(folder,fs.realpathSync.native(folder)),'');
 assert.ok(!fs.existsSync(path.join(folder,'local-model-lab/trials')));
}
const root=process.argv.at(-1),forwardOnly=process.argv.includes('--forward-only');
assert.match(path.basename(root),/^Hemlock-access-[a-zA-Z0-9]{6}$/);
assert.equal(path.relative(os.tmpdir(),path.dirname(root)),'');
assert.ok(!fs.lstatSync(root).isSymbolicLink()&&!fs.readdirSync(root).length);
const profile=fs.mkdtempSync(path.join(root,'test-'));
profileAt(profile);
const checks=[],errors=[],messages=[];
const name='ferry.md',original='The boat waited. The horn sounded. The horn sounded.\nOne lantern faced east.';
const edited=original.replace('One lantern','A brass lantern');
const pairs=process.argv.includes('--pairs');
const changes=process.argv.includes('--changes');
const results=process.argv.includes('--results');
const forecast=process.argv.includes('--forecast');
const steps=forecast?require('./forecast_check.cjs').script():results?require('./result_check.cjs').script(name):changes?require('./changes_check.cjs').script(name):[
 {command:'files.locate',input:{name,version:1,query:'One lantern'}},
 {command:'files.read',input:{name,version:1}},
 {command:'files.replace',input:{name,base:1,find:'One lantern',replace:'A brass lantern'}},
 {command:'files.read',input:{name,version:2}},
 {final:'Read the revised lantern sentence in v2.'}
];
const delay=ms=>new Promise(r=>setTimeout(r,ms));
let stage='opening',approvals=0;
function ok(label){checks.push(label);stage=label}
async function main(){
 const h=createStation({show:false,profile,training:async()=>({runs:[]}),
   confirm:async(_,detail)=>{
     assert.equal(edits||ledger||pairs,false);
     if(forecast){
       assert.match(detail,/Built-in forecasts only/);assert.match(detail,/readEditForecast/);
       assert.doesNotMatch(detail,/readFiles|delegate|editWeights/);
       assert.equal(++approvals,1);return true;
     }
     assert.match(detail,/Selected file · ferry\.md · v1/);assert.match(detail,/oneFile/);
     assert.doesNotMatch(detail,/readFiles|writeFiles/);
     assert.ok(++approvals<=(changes?2:1));
     if(changes&&approvals===2)assert.match(detail,/The horn sounded\." must occur exactly 1/);
     return true;
   },
   provider:async(agent,m)=>{
     assert.equal(edits||ledger||pairs,false);
     assert.equal(agent,'qwen4');assert.ok(steps.length);
     messages.push(structuredClone(m));
     return {text:JSON.stringify(steps.shift()),finish:'stop',outputTokens:20,promptTokens:60,elapsedMs:1};
   }});
 const {win,state}=h,w=win.webContents,js=source=>w.executeJavaScript(source);
 // The scripted provider replaces all inference. A clean install has no model files.
 if(!edits&&!ledger&&!pairs)state.catalog=state.catalog.map(m=>({...m,staged:true}));
 w.on('console-message',e=>{if(e.level==='error')errors.push(e.message.slice(0,140))});
 await h.ready;w.setBackgroundThrottling(false);win.setContentSize(1280,840);
 const poll=async(condition,label)=>{
   stage=label;
   for(let i=0;i<140;i++){
     if(await condition())return;
     await delay(35);
   }
   const here=await js("document.activeElement.tagName+' '+document.activeElement.className+' '+(document.activeElement.getAttribute('aria-label')||document.activeElement.innerText?.slice(0,35))");
   const context=await js("({title:!!document.querySelector('[aria-label=\"Note title\"]'),current:document.querySelector('.is-active')?.dataset.windowId,notes:document.querySelectorAll('article[data-note]').length})");
   throw Error('Timed out waiting for '+label+' (focus on '+here+') '+JSON.stringify(context));
 };
 const wait=(condition,label)=>poll(()=>js('Boolean('+condition+')'),label||condition);
 const elem=selector=>'document.querySelector('+JSON.stringify(selector)+')';
 const view='.os-window.is-active ';
 const focus='document.activeElement';
 const assertApp=async id=>wait(focus+'.closest("[data-window-id]")?.dataset.windowId==="'+id+'"','focus in '+id);
 let keyChords=0,tabEvents=0;
 const key=async(keyCode,...modifiers)=>{
   keyChords++;if(keyCode==='Tab'&&!modifiers.includes('control'))tabEvents++;
   for(const type of ['keyDown','keyUp'])w.sendInputEvent({type,keyCode,modifiers});
   await delay(32);
 };
 const ctrl=k=>key(k,'control');
 const insert=async text=>{await w.insertText(text);await delay(36)};
 let tabCount=0;
 const travel=[];
 // Navigate with actual key events. Selectors only identify the destination
 // and the current focus. No DOM click(), focus() or value assignment here.
 const tabTo=async(expression,label)=>{
   await wait(expression,label);
   for(let keypress=0;keypress<160;keypress++){
     if(await js('document.activeElement===('+expression+')')){travel.push([label,keypress]);return}
     for(const type of ['keyDown','keyUp'])w.sendInputEvent({type,keyCode:'Tab'});
     tabCount++;keyChords++;tabEvents++;await delay(12);
   }
   throw Error('Keyboard did not reach '+label);
 };
 const activate=async(selector,label)=>{
   const expression='Array.from(document.querySelectorAll('+JSON.stringify(selector)+')).find(x=>!x.disabled&&x.checkVisibility()'+
      (label?'&&x.innerText.includes('+JSON.stringify(label)+')':'')+')';
   await tabTo(expression,label||selector);keyChords++;
   for(const type of ['keyDown','char','keyUp'])w.sendInputEvent({type,keyCode:'Enter'});
   await delay(48);
 };
 const press=label=>activate(view+'button',label);
 const open=async(query,id)=>{
   await ctrl('K');await wait(focus+'.matches(".search-box input")','launcher search');
   await insert(query);await key('Enter');await assertApp(id);
 };
 const setting=async(name,value)=>{await state.command('setting',{name,value});await delay(130)};
 await wait(elem('.os-window.is-active'),'initial app');
 if(process.argv.includes('--bench-search')){
   const result=await require("./search_bench.cjs").measure({state,js,key,pause:delay,win,wait});
   assert.equal(approvals,0);assert.equal(messages.length,0);assert.deepEqual(errors,[]);
   await state.shutdown();win.destroy();
   console.log(JSON.stringify({ok:true,profile:"disposable",agent:"none",inference:false,approvals,...result}));
   return;
 }
 if(pairs){
   await require('./pair_check.cjs').exercise({key,wait,poll,js,elem,focus,insert,tabTo,activate,ok,assertApp,state,win,setting});
   assert.deepEqual(errors,[]);assert.equal(approvals,0);
   assert.ok(!state.backend&&!state.pool.snapshot().length&&!messages.length);
   await state.shutdown();win.destroy();
   console.log(JSON.stringify({ok:true,checks,profile:'disposable',inference:false,agent:'none',approvals,keyChords,tabEvents}));
   return;
 }
 if(process.argv.includes('--edit-window')||process.argv.includes('--reader')||process.argv.includes('--passages')||process.argv.includes('--task-access')||process.argv.includes('--agent-drafts')||process.argv.includes('--unsent')||process.argv.includes('--focused')||process.argv.includes('--lookup')||process.argv.includes('--cycles')||process.argv.includes('--reads')||process.argv.includes('--search')||process.argv.includes('--answers')||process.argv.includes('--reviews')||process.argv.includes('--replies')||process.argv.includes('--direct')){
   const check=process.argv.includes('--edit-window')?require('./edit_window_check.cjs'):
     process.argv.includes('--reader')?require('./reader_check.cjs'):
     process.argv.includes('--passages')?require('./passage_finder_check.cjs'):
     process.argv.includes('--task-access')?require('./task_access_check.cjs'):
     process.argv.includes('--agent-drafts')?require('./agent_drafts_check.cjs'):
     process.argv.includes('--unsent')?require('./unsent_check.cjs'):
     process.argv.includes('--focused')?require('./focused_check.cjs'):
     process.argv.includes('--lookup')?require('./lookup_check.cjs'):
     process.argv.includes('--cycles')?require('./cycles_check.cjs'):
     process.argv.includes('--reads')?require('./reads_check.cjs'):
     process.argv.includes('--search')?require('./search_check.cjs'):
     process.argv.includes('--answers')?require('./answers_check.cjs'):
     process.argv.includes('--direct')?require('./direct_check.cjs'):
     process.argv.includes('--reviews')?require('./reviews_check.cjs'):require('./replies_check.cjs');
   const facts=await check({open,insert,key,activate,js,tabTo,wait,elem,focus,ok,state,win,setting,delay,poll,name,original});
   assert.deepEqual(errors,[]);assert.equal(approvals,0);assert.ok(!state.backend&&!messages.length);
   await state.shutdown();win.destroy();
   console.log(JSON.stringify({ok:true,checks,profile:'disposable',inference:false,agent:'scripted',...facts,keyChords,tabEvents}));
   return;
 }
 if(forecast){
   await require('./forecast_check.cjs').exercise({open,key,insert,activate,wait,js,elem,focus,poll,ok,state,messages,win,setting});
   assert.deepEqual(errors,[]);assert.equal(approvals,1);assert.equal(steps.length,0);assert.ok(!state.backend);
   await state.shutdown();win.destroy();
   console.log(JSON.stringify({ok:true,checks,profile:'disposable',inference:false,agent:'scripted',approvals,requests:messages.length,keyChords,tabEvents}));
   return;
 }
 if(results){
   await require('./result_check.cjs').exercise({open,insert,activate,key,js,tabTo,wait,elem,focus,ok,state,win,setting,delay,
     name,original,steps,messages,poll});
   assert.deepEqual(errors,[]);assert.equal(approvals,0);
   assert.ok(!state.backend);
   const versions=state.documents[0].versions.length;
   await state.shutdown();win.destroy();
   console.log(JSON.stringify({ok:true,checks,profile:'disposable',inference:false,agent:'scripted',versions,approvals,keyChords,tabEvents}));
   return;
 }
 if(changes){
   await require('./changes_check.cjs').exercise({open,press,insert,activate,key,js,tabTo,wait,elem,focus,ok,state,win,w,setting,delay,
     name,original,steps,messages,poll});
   assert.deepEqual(errors,[]);
   assert.equal(approvals,2);
   assert.equal(state.backend||null,null);
   const versions=state.documents[0].versions.length;
   await state.shutdown();win.destroy();
   console.log(JSON.stringify({ok:true,checks,profile:'disposable',inference:false,agent:'scripted',versions,approvals,keyChords,tabEvents}));
   return;
 }
 if(edits||ledger){
   const exercise=ledger?require('./ledger_check.cjs'):require('./edits_check.cjs');
   await exercise({open,press,insert,activate,key,js,tabTo,wait,elem,focus,ok,state,win,w,setting,delay,forwardOnly});
   assert.deepEqual(errors,[]);assert.equal(approvals,0);assert.equal(messages.length,0);
   await state.shutdown();win.destroy();
   console.log(JSON.stringify({ok:true,checks,profile:'disposable',inference:false,agent:'none',approvals,keyChords,tabEvents,forwardOnly,travel}));
   return;
 }
 await open('Files','artifact');await key('Tab');await assertApp('artifact');
 await key('F6');await wait(focus+'.closest(".dock")','Dock via F6');
 await ctrl('K');await wait(elem('.shade'),'modal');
 assert.ok(await js('[".canvas",".top",".dock-space"].every(s=>document.querySelector(s).inert)'));
 await key('Tab','shift');await wait(focus+'.closest(".launcher")','modal containment');
 await key('Escape');await wait(focus+'.closest(".dock")','return to Dock');
 await key('F6','shift');await assertApp('artifact');
 await open('Settings','settings');
 await ctrl('Tab');await wait(focus+'.closest(".is-active")&&!'+focus+'.closest(".window-settings")','forward cycle');
 await key('Tab','control','shift');await assertApp('settings');
 await key('F1');await wait(focus+'.innerText==="Keyboard shortcuts"','shortcut guide');
 ok('window focus, modal containment, F6, reverse cycling and help');

 await open('Files','artifact');
 if(forwardOnly)await press('New file');else await ctrl('N');await wait(focus+'.id==="file-name"','file name');
 await insert(name);await key('Tab');await wait(focus+'.matches(".file-text")','body after name');
 await insert(original);await ctrl('S');
 await wait(elem('.file-notice')+'?.textContent.includes("v1")','save version 1');
 assert.equal(state.documents[0].versions[0].text,original);
 if(forwardOnly){await press('File views');await press('Check repeats')}else await key('3','alt');await press('Select sentence 3');
 await wait(focus+'.matches(".file-text")','review jumps to editor');
 assert.equal(await js(focus+'.value.slice(document.activeElement.selectionStart,document.activeElement.selectionEnd)'),'The horn sounded.');
 await ctrl('F');await wait(focus+'.getAttribute("aria-label")==="Find in draft"','file search');
 assert.equal(await js(focus+'.value'),'The horn sounded.');
 await wait(elem('.find-row [role=status]')+'.innerText.includes("2 of 2")','selected duplicate remains targeted');
 await press('Remove this match');await wait(elem('.file-text')+'.value==='+JSON.stringify(original.slice(0,35)+original.slice(52)),'remove only second occurrence');
 assert.equal(state.documents[0].versions.length,1);
 await press('Undo replacement');await wait(elem('.file-text')+'.value==='+JSON.stringify(original),'undo draft change');
 await key('F3');await wait(focus+'.selectionStart===17','wrap to first match');
 await key('F3','shift');await wait(focus+'.selectionStart===35','previous duplicate');
 await key('Escape');await wait('!'+elem('.find-bar'),'exit search');
 ok('keyboard save and repetition selection');

 if(forwardOnly){await press('File views');await press('Agent review')}else await key('4','alt');await press('Suggest one change');await assertApp('crew');
 await press('Use this task');await wait(elem('.file-access'),'one-file scope');
 assert.equal(await js('document.querySelectorAll(".window-crew [data-scope]").length'),0);
 if(forwardOnly)await press('Start task');else{
   await wait(focus+'.getAttribute("aria-label")==="Task for agent"','task after accepting suggestion');
   await ctrl('Enter');
 }
 await wait(elem('.approve-change'),'scripted proposal');
 await wait(elem('.review-inbox .revision'),'proposal comparison');
 assert.equal(state.documents[0].versions.length,1);
 assert.match(await js(elem('.rev-after')+'.innerText'),/A brass lantern/);
 if(!forwardOnly){
   await key('R','control','shift');
   await wait(focus+'.matches(".review-inbox")','review shortcut leads to evidence, never to approval');
 }
 await press('Approve once');await poll(()=>state.pool.snapshot().some(t=>t.phase==='complete'),'agent readback');
 assert.equal(steps.length,0);assert.equal(approvals,1);
 await wait(elem(".window-crew .effect-item")+"?.innerText.includes(\"Full saved text\")","measured readback in task history");
 assert.match(messages.at(-1).at(-1).content,/A brass lantern/);
 assert.doesNotMatch(messages[0][0].content,/files\.write|files\.search|files\.list|desktop\.open/);
 assert.deepEqual(state.documents[0].versions.map(v=>v.text),[original,edited]);
 ok('single file, separate proposal and verified readback');

 await key('F','control','shift');
 await wait(focus+'.getAttribute("aria-label")==="Find a saved file or note"','workspace search');
 await insert('brass');await key('Enter');await assertApp('artifact');
 await wait(elem('.file-text')+'.value.includes("brass")','latest text');
 if(forwardOnly){await press('File views');await press('Compare')}else await key('2','alt');await wait(elem('.revision-desk'),'history');
 assert.ok(await js(elem('.revision-desk .rev-pair ins')+'?.textContent.includes("brass")'));
 await press('Use v1 as draft');
 await wait(elem('.file-text')+'.value==='+JSON.stringify(original),'recovered v1 draft');
 assert.equal(state.documents[0].versions.length,2);
 await ctrl('S');await wait(elem('.file-notice')+'.textContent.includes("v3")','save recovered text');
 const versions=state.documents[0].versions.map(v=>v.text);
 assert.deepEqual(versions,[original,edited,original]);
 ok('versioned replacement and recovery');

 await open('Notebook','notebook');
 for(const n of ['North','South']){
   if(forwardOnly)await press(n==='North'?'New note':'Write another');else await ctrl('N');await wait(focus+'.matches("[aria-label=\\"Note title\\"]")','new note field');
   await insert(n+' route');await key('Tab');await insert('Freight manifest '+n);await press('Save note');
   await wait(focus+'.matches("article[data-note]")','saved note focus');
 }
 assert.equal(state.data.notes.length,2);
 await key('F','control','shift');await wait(elem('.shade'),'start note search');
 await insert('manifest North');await key('Enter');await wait(focus+'.getAttribute("aria-label")==="North route"','result by note body');
 if(forwardOnly){
   await open('Plugins','plugins');await tabTo(elem('.command-guide input'),'agent command search');
 }else{
   await key('P','control','shift');await wait(focus+'.getAttribute("aria-label")==="Find a shortcut"','shortcut search');
   await insert('agent command');await key('Enter');
   await wait(focus+'.matches(".command-guide input")','jump to commands');
 }
 await insert('files.replace');
 await wait('document.querySelectorAll(".command-guide details").length===1','guide filters');
 await activate('.command-guide summary');await wait(elem('.command-guide details[open]'),'expanded permission detail');
 assert.match(await js(elem('.command-guide details')+'.innerText'),/Save file versions/);
 assert.equal(approvals,1);
 ok('successive notes, scoped search and permission discovery');

 await open('Settings','settings');await activate('[role=switch][aria-label="Higher contrast"]');
 await wait(elem('.station.high-contrast'),'higher contrast');
 await setting('scale',200);win.setContentSize(400,560);await delay(250);
 assert.equal(await js('getComputedStyle(document.querySelector(".is-active .window-body")).zoom'),'2');
 await assertApp('settings');
 assert.equal(await js('document.querySelector(".is-active .window-body").scrollWidth<=document.querySelector(".is-active .window-body").clientWidth+1'),true);
 w.debugger.attach('1.3');
 try{
   await w.debugger.sendCommand('Accessibility.enable');
   const {nodes}=await w.debugger.sendCommand('Accessibility.getFullAXTree');
   for(const label of ['Higher contrast','Reduce window motion'])
     assert.ok(nodes.some(n=>!n.ignored&&n.role.value==='switch'&&n.name.value===label),label);
 }finally{w.debugger.detach()}
 await ctrl('0');await poll(()=>state.settings.scale===100,'reset scale');
 ok('200% small-window reflow and accessible switch names');
 assert.equal(messages.length,5);assert.equal(state.backend||null,null);
 assert.deepEqual(errors,[]);
 await state.shutdown();win.destroy();
 console.log(JSON.stringify({ok:true,checks,profile:'disposable',inference:false,agent:'scripted',versions:versions.length,approvals,forwardOnly,keyChords,tabEvents,tabCount,travel}));
}
app.whenReady().then(main).then(()=>app.exit(0)).catch(e=>{
 console.error('Stage:',stage,'\n',String(e.stack).slice(0,590),'\n',errors.slice(0,2));app.exit(1);
});
setTimeout(()=>app.exit(2),80000).unref();
