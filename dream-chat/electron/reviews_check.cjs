'use strict';
// The models are scripted. Exercise real workspace, grant, queue, archive,
// renderer and focus code with keyboard input in a fresh hidden profile.
const a=require('node:assert/strict');
module.exports=async({open,insert,key,activate,js,tabTo,wait,elem,focus,ok,state,win,setting,delay,poll,name,original})=>{
 const other='tower.md',second='The watchman counted seven ropes.';
 const write=(name,text)=>state.command('tool',{command:'files.write',input:{name,text,base:0}});
 await write(name,original);await write(other,second);
 const prompts=[],approvals=[];
 state.confirm=async(title,detail)=>{
   approvals.push(title);
   a.match(detail,/ferry\.md · v1/);
   a.ok(detail.includes('No editing'));
   if(approvals.length===1){
     a.doesNotMatch(detail,/tower/);a.match(detail,/128/);
     a.match(detail,/Count the calls\.$/);a.match(title,/3 local reviews/);
   }else{
     a.match(detail,/tower\.md · v1/);a.match(title,/2 local reviews/);
   }
   return true;
 };
 state.provider=async(agent,messages,cap,id)=>{
   const doc=state.pool.jobs.get(id).reading.name,isFerry=doc===name;
   prompts.push({agent,doc,cap});
   a.doesNotMatch(JSON.stringify(messages),isFerry?/tower|seven ropes/:/ferry|horn/);
   a.doesNotMatch(messages[0].content,/files\.replace|threads\.|delegate\(/);
   const read=messages.length===2&&agent!=='maple';
   const reply=read?{command:'files.read',input:{name:doc}}:
     {final:agent==='maple'?'No calls.':isFerry?'Two calls. “The horn sounded.”':'One count. "seven ropes"'};
   return {text:JSON.stringify(reply),finish:'stop',outputTokens:15,promptTokens:54,elapsedMs:2};
 };
 const mark=async selector=>{await tabTo(elem(selector),selector);await key('Space')};
 const count='document.querySelectorAll(".read-response").length';
 const start=async n=>{
   await activate('.read-form .primary','Review access');
   await wait(count+'==='+n,'comparison columns');
   await wait(elem('.read-status')+'?.innerText.includes("Scripted control")','fixture label');
   await poll(()=>!state.pool.busy(),'all reviews settled');
   await wait('document.querySelectorAll(".review-logs .thread-row").length==='+n,'archived reviews');
   await wait(focus+'.matches(".comparison h1")','comparison heading focus');
 };
 await open('Files','artifact');
 await activate('.file-list button',name);
 await key('4','alt');
 await activate('.file-options button','Compare reviews');
 await wait(focus+'.matches(".read-form h2")','chooser focus');
 for(const agent of ['maple','liquid3','qwen4'])await mark('.read-models input[value="'+agent+'"]');
 await tabTo(elem('.read-question textarea'),'shared question');
 await key('A','control');await insert('Count the calls.');
 await mark('.read-json input');await start(3);
 a.deepEqual(prompts.map(p=>p.agent),['maple','liquid3','liquid3','qwen4','qwen4']);
 a.ok(prompts.every(p=>p.cap===128));
 a.equal(await js('document.querySelectorAll(".read-response .read-caution").length'),1);
 a.ok(await js(elem('.comparison')+'.innerText.includes("No calls.")'));
 ok('three opinions and missing source evidence');
 await activate('.read-response:nth-child(2) .quoted-source summary');
 await activate('.read-response:nth-child(2) .quoted-source button');
 await wait(focus+'.matches(".quoted-source mark")','matched passage focus');
 a.equal(await js(focus+'.textContent'),'The horn sounded.');
 ok('exact quote opens the saved passage');
 await activate('.comparison>button','All review sets');
 await wait(focus+'.matches(".history-modes button:last-child")','review filter focus');
 await activate('.review-index button',name);
 await wait(focus+'.matches(".comparison h1")','returned to comparison');
 await activate('.read-response:nth-child(2) button','Open source');
 await wait(focus+'.matches(".file-text")','source editor');
 a.equal(await js(focus+'.value'),original);
 ok('return from comparison to the exact source');
 await key('4','alt');await activate('.file-options button','Compare reviews');
 await tabTo(elem('input[value="models"]'),'review mode');
 await key('Right');await mark('.read-files input');
 await tabTo(elem('.read-models input[value="maple"]'),'one reviewer');
 await key('Right');await key('Right');
 await setting('scale',200);win.setContentSize(400,645);await delay(240);
 await start(2);
 a.deepEqual(prompts.slice(5).map(p=>p.doc),[name,name,other,other]);
 a.ok(prompts.slice(5).every(p=>p.agent==='qwen4'&&p.cap===192));
 a.ok(await js('[".comparison",".read-columns",".read-response"].every(s=>{const x=document.querySelector(s);return x.scrollWidth<=x.clientWidth+1})'));
 a.equal(approvals.length,2);
 a.ok(state.documents.every(d=>d.versions.length===1));
 ok('one reader and separate sources at 200 percent');
 await activate('.review-logs .thread-row > summary');
 await wait(elem('.review-logs .file-proof')+'?.innerText.includes("Full text")','source evidence');
 const row=state.archive.at(-1);
 const facts=state.action({command:'threads.reviews',input:{id:row.id}},{agent:'maple',permissions:['readThreads']});
 a.ok(facts.ok);a.equal(facts.value.missing,0);a.equal(facts.value.total,2);
 a.doesNotMatch(JSON.stringify(facts),/ferry|horn|tower|ropes/);
 ok('set summary omits private file text and names');
 return {reviews:state.archive.length,authorizations:approvals.length,requests:prompts.length};
};
