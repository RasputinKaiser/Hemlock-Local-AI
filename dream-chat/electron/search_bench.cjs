'use strict'
const assert=require('node:assert/strict')
// Benchmark only. The keyboard and assistive navigation tests live in
// passage_finder_check.cjs. Do not treat layout as a displayed frame.
exports.measure=async({state,js,key,pause,win,wait})=>{
 win.setContentSize(1440,928)
 for(const [app,w] of Object.entries(state.windows)){
   if(w.state!=="closed")await state.command("window",{app,action:"close"})
 }
 await wait("!document.querySelector('.os-window')","closed test desktop")
 await pause(200)
 // Fictional, within desktop bounds, no preexisting profile.
 const stamp=1735804800000
 const chars=i=>("North pier "+i+" | ferry tide table · Στεριά İ K 紅 🦀 ").repeat(410)
 const pad=(i,n,s)=>chars(i).slice(0,n-s.length).replace(/[\ud800-\udbff]$/,' ')+s
 const note=(i,extra)=>({id:i+1,title:"Quay "+i,body:pad(i,1800,extra),at:stamp+i})
 const documents=Array.from({length:62},(_,i)=>({name:"day"+i+".txt",versions:[{text:pad(i,12000,i?"":"Newmarket"),at:stamp-i-1,source:"user"}]}))
 const notes=Array.from({length:100},(_,i)=>note(i,i===99?"Newmarket":""))
 const run=fn=>js('('+fn.toString()+')()')
 assert.equal(await run(()=>document.querySelector('.status').textContent),'Local')
 let count=0
 // The host sends a cloned full snapshot with changing status. The wall time
 // includes IPC through layout and reply. The subscriber interval starts in
 // the renderer after delivery. Neither includes saving or model work.
 const feed=async(fields={})=>{
   const label="Case "+(++count)
   const snap={...state.snapshot(),documents,notes,...fields,version:++state.version,mode:label}
   const start=performance.now()
   state.notify(snap)
   let row=await js("window.waitShot("+JSON.stringify(label)+")")
   return {...row,ms:performance.now()-start}
 }
 await run(()=>{
   const pending=new Map(),times=new Map()
   hemlockOS.subscribe(({mode})=>{if(mode.startsWith("Case "))times.set(mode,performance.now())})
   const observe=()=>{
     const label=document.querySelector(".status").textContent
     if(pending.has(label)&&times.has(label)){
       const resolve=pending.get(label)
       const el=document.querySelector(".launch-list")
       const height=el?.scrollHeight||0
       const render=performance.now()-times.get(label)
       resolve({render,height,items:el?.childElementCount,selected:document.querySelector("#app-result")?.textContent})
       times.delete(label);pending.delete(label)
     }
   }
   new MutationObserver(observe).observe(document.querySelector('.status'),{childList:true,subtree:true,characterData:true})
   window.waitShot=label=>new Promise((resolve,reject)=>{
     pending.set(label,resolve);observe()
     setTimeout(()=>{if(pending.delete(label))reject(Error('No visible update'))},3000)
   })
 })
 await feed()
 await key("F","control","shift")
 await wait("document.activeElement.matches('.search-box input')","workspace search")
 await key("W","alt")
 await wait("document.querySelector('.find-options select')?.value==='terms'","all terms")
 // Dispatch synchronous synthetic input through the real React handler.
 // Measure dispatch through a layout read. This excludes IPC and presentation.
 const place=q=>js("("+function(q){
   const el=document.querySelector('.search-box input')
   const start=performance.now()
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,q)
   el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:"insertText",data:q.at(-1)}))
   const list=document.querySelector('.launch-list'),height=list?.scrollHeight
   return {ms:performance.now()-start,items:list?.childElementCount,height,status:document.querySelector('#app-result').textContent}
 }+")("+JSON.stringify(q)+")")
 const base="Newmarket Narrows Sandbar Concourse Westwind MarketPlace Beacon "
 const check=async (group,q,expected)=>{
   const a=await place(q)
   assert.equal(a.items,expected)
   await pause(140)
   const rows=[]
   for(let i=0;i<21;i++){
     const row=await feed()
     assert.equal(row.items,expected);assert.equal(row.selected,a.status)
     if(i>=3)rows.push(row)
     await pause(33)
   }
   report(group,rows)
 }
 const samples={}
 const report=(kind,rows)=>{
   const times=key=>{const xs=rows.map(r=>r[key]).filter(Number.isFinite).sort((a,b)=>a-b)
     return xs.length?[.5,.95].map(p=>Math.round(xs[Math.ceil(p*xs.length)-1]*100)/100):null}
   samples[kind]={count:rows.length,ms:times('ms'),subscriberMs:times('render')}
 }
 await check('rare',base+'Float',2)
 await check('many',base+'tide',162)
 const input=[]
 for(let i=0;i<5;i++){
   for(const tail of ["N","Ni","Nig","Nigh","Night","Nightl","Nightli","Nightlig","Nightligh","Nightlight"]){
     const a=await place(base+tail)
     assert.equal(a.items,tail.length>=2?2:162)
     if(i>0)input.push(a)
     await pause(32)
   }
 }
 report('typing',input)
 // Replace text under identical document name/version and timestamp.
 await place(base+"Nightlight")
 const changed=structuredClone(documents)
 changed[0].versions[0].text=pad(0,12000,"Nothing")
 assert.equal((await feed({documents:changed})).items,1)
 assert.equal((await feed({notes:notes.slice(0,-1)})).items,1)
 assert.equal((await feed()).items,2)
 return {schema:"hemlock.search-bench.v1",electron:process.versions.electron,files:documents.length,notes:notes.length,
   latestLength:924000,quantiles:["median","p95"],unchangedAndChangedChecked:true,samples}
}
