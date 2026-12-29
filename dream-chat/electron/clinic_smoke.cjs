"use strict";
// Disposable, offscreen, unsigned model responses prohibited. No GPU or model.
const {app}=require("electron");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path"),a=require("node:assert/strict");
const {profileAt,createStation}=require("./station.cjs");
const {hash,canSave}=require("./writing_window.cjs");
const out=process.env.HEMLOCK_QA_DIR;
if(!out||!path.isAbsolute(out))throw Error("Set the disposable screens folder");
const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-QA-repair-"));profileAt(profile);
const delay=n=>new Promise(r=>setTimeout(r,n));
const report={ok:false,app:"repair-review",inference:false,profile:"disposable",screens:[],steps:[],errors:[]};
function save(){fs.writeFileSync(path.join(out,"repair.json"),JSON.stringify(report,null,2));}
const step=s=>{report.steps.push(s);save();};
app.whenReady().then(async()=>{
 let captured="",copies=0;
 const host=createStation({profile,show:false,qaClipboard:value=>{captured=value;copies++;},confirm:async()=>{throw Error("No confirmations expected");},
    provider:async()=>{throw Error("No inference permitted");},training:async()=>({runs:[],degraded:false})});
 const {state,win}=host,wc=win.webContents;
 const js=s=>wc.executeJavaScript(s);
 const act=(op,input={})=>js("window.hemlockOS.request("+JSON.stringify(op)+","+JSON.stringify(input)+")");
 const showError=(_e,x)=>{if(["warning","error"].includes(x.level))report.errors.push(x.message.slice(0,200));};
 wc.on("console-message",showError);
 async function until(pred){
    const end=Date.now()+6500;
    while(Date.now()<end){if(await pred())return;await delay(80);}
    throw Error("Did not reach expected state "+String(pred).slice(0,120));
 }
 const click=async sel=>{a.ok(await js("(()=>{const e=document.querySelector("+JSON.stringify(sel)+");if(!e||e.disabled)return false;e.click();return true;})()"),sel);await delay(120);};
 const pick=async(sel,x)=>{a.ok(await js("(()=>{const e=document.querySelector("+JSON.stringify(sel)+");if(!e)return false;e.value="+JSON.stringify(x)+";e.dispatchEvent(new Event('change',{bubbles:true}));return e.value;})()"));await delay(110);};
 async function shot(label,web=wc){
   await delay(210);web.invalidate();await delay(90);const image=await web.capturePage(undefined,{stayHidden:true,stayAwake:true});
   a.ok(!image.isEmpty());fs.writeFileSync(path.join(out,label+".png"),image.toPNG(),{flag:"wx"});report.screens.push(label);
 }
 const fit=()=>js("(()=>{const p=document.querySelector('[data-window-id=weights] .page');return !!p&&p.scrollWidth-p.clientWidth<=1&&!document.querySelector('.window-boundary-card,.toast')})()");
 try{
   await host.ready;win.setContentSize(1440,900);await delay(700);
   a.ok((await act("window",{app:"weights",action:"open"})).ok);await delay(150);
   a.equal((await act("writing-inspector",{path:"unexpected"})).ok,false);a.ok(!host.writing.current());
   a.equal((await act("clinic-review",{path:"not-permitted"})).ok,false);
   await shot("repair-index");await click(".open-clinic");
   await until(()=>js("!!document.querySelector('.rc-results,.rc-pending')"));
   const record=await act("clinic-review");a.equal(record.ok,true);
   report.evidence=record.value.status;a.ok(["verified","pending"].includes(report.evidence));
   await click('[aria-label="Maximize Model Lab"]');
   if(report.evidence==="verified"){
      report.reviewSha256=record.value.reviewSha256;
      const cases=record.value.cases;
      report.cases=cases.length;
      for(let i=0;i<cases.length;i++){
         if(i)await pick('[aria-label="Clinic case"]',String(i));
         const row=cases[i];
         a.equal(await js("document.querySelector('.rc-prompt').textContent"),row.request);
         a.equal(await js("document.querySelectorAll('.rc-calls details').length"),row.calls.length);
         a.equal(await js("document.querySelectorAll('.rc-text').length"),row.edited?2:1);
         if(row.original.text)a.equal(await js("document.querySelector('.rc-text').textContent"),row.original.text);
         if(row.edited?.text)a.equal(await js("document.querySelectorAll('.rc-text')[1].textContent"),row.edited.text);
         if(row.edited){
           const at=row.candidate.index;
           const matches=[row.original.tokens[at],row.edited.tokens[at]].map((id,i)=>String(id===undefined?null:id===(i?row.candidate.projectedAfter:row.candidate.projectedBefore)));
           a.deepEqual(await js("[...document.querySelectorAll('.rc-forecast span')].map(e=>e.dataset.pass)"),matches);
           await click(".rc-jumps button:last-child");a.ok(await js("[...document.querySelectorAll('.rc-text')].every(el=>el.scrollHeight-el.clientHeight-el.scrollTop<=1)"));}
         a.ok(await fit());await shot("repair-case-"+i);
         const denied=row.calls.filter(v=>!v.reply.ok);
         a.equal(await js("document.querySelectorAll('.rc-denied button').length"),denied.length);
         if(denied.length){
           await click(".rc-denied button");
           a.equal(await js("document.querySelector('.rc-failure pre').textContent"),typeof denied[0].input==="string"?denied[0].input:JSON.stringify(denied[0].input,null,2));
           await shot("repair-denial-"+i);await click(".rc-denied button");
         }
         if(i===0){
           if(row.original.tokens.length){await click(".rc-token>summary");a.ok(await js("!!document.querySelector('.rc-token [data-at=true]')"));}
           await click(".rc-calls>summary");
           if(row.calls.length){await click(".rc-calls details>summary");a.ok(await js("!!document.querySelector('.rc-calls details[open] pre')"));}
           await js("document.querySelector('.rc-calls').scrollIntoView({block:'center'})");await shot("repair-call");
           await js("document.querySelector('.rc-page').scrollIntoView({block:'start'})");
         }
      }
      step("Every pinned case, command record and literal passage is visible. Replays and missing replays stay distinct.");
   }else{a.ok(await js("!!document.querySelector('.rc-pending')"));step("No unsigned result is displayed.");}
   await click(".rc-plan");await until(()=>js("!!document.querySelector('.rc-save')"));
   a.equal(await js("document.querySelectorAll('.rc-chips code').length"),4);
   await pick('[aria-label="Clinic access"]',"proposal");await pick('[aria-label="Clinic children"]',"read");
   a.equal(await js("document.querySelectorAll('.rc-chips code[data-write=true]').length"),2);
   await shot("repair-plan");await click(".rc-save");a.equal(state.data.notes.length,1);
   const plan=JSON.parse(state.data.notes[0].body.split("\n\n").at(-1));
   a.deepEqual(plan.permissions,["readClinic","proposeClinic","delegate"]);
   a.deepEqual(plan.childPermissions,["readClinic"]);a.equal(plan.startsModel,false);
   a.equal(await js("document.querySelector('.rc-save').disabled"),true);
   step("Human plan saved only to disposable Notebook. Restricted grants round-trip with no model launch.");
   await click(".rc-request");
   const fill=async(label,value)=>{
       await js("(()=>{const el=document.querySelector("+JSON.stringify('textarea[aria-label="'+label+'"]')+");Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,"+JSON.stringify(value)+");el.dispatchEvent(new Event('input',{bubbles:true}));})()");
       await delay(50);
   };
   const draft={schema:"hemlock.clinic.request.v1",prompt:"Write about a courier who spots a red kite during a storm.",
     controls:["Tell how rain changes a canal at dusk.","Describe a crowded bookshop after lunch.","Explain why wet leaves shine."],
     holdouts:["A clockmaker repairs a bronze bell before dark.","Describe folding a paper crane.","Explain the colors of a late sunset."]};
   await fill("Writing prompt","  "+draft.prompt+"  ");
   for(let i=0;i<draft.controls.length;i++)await fill("Calibration prompt "+(i+1),draft.controls[i]);
   await fill("Preservation prompt 1",draft.controls[0]);
   a.ok(await js("document.querySelector('.br-prepare').disabled"));
   for(let i=0;i<3;i++){if(i)await click(".br-add");await fill("Preservation prompt "+(i+1),draft.holdouts[i]);}
   a.ok(await js("!document.querySelector('.br-add')"));await shot("repair-request");
   await click(".br-prepare");await until(()=>js("!!document.querySelector('.br-copy')"));a.equal(copies,0);
   await click(".br-copy");a.equal(copies,1);a.deepEqual(JSON.parse(captured),draft);
   await click(".br-receipt");a.equal(state.data.notes.length,2);
   a.ok(state.data.notes.at(-1).body.includes(require("node:crypto").createHash("sha256").update(captured).digest("hex")));
   for(const s of [draft.prompt,...draft.controls,...draft.holdouts])a.ok(!JSON.stringify(state.snapshot()).includes(s));
   await js("document.querySelector('.br-checked').scrollIntoView({block:'center'})");await shot("repair-receipt");
   await click(".br-remove");a.ok(await js("!document.querySelector('.br-copy')"));
   a.equal(copies,1);report.clipboard="in-memory stub";step("Three staged private checks round-trip to a memory sink, without prompt disclosure in state or notes. Edits revoke the checked JSON.");
   await click('[aria-label="Restore Model Lab"]');win.setContentSize(430,760);await delay(340);
   await js("document.querySelector('.rc-page').scrollIntoView({block:'start'})");await delay(100);
   a.ok(await fit());await shot("narrow-repair-request");await click(".rc-plan");
   a.ok(await fit());await shot("narrow-repair-plan");
   await click(".rc-evidence");a.ok(await fit());await shot("narrow-repair");
   await click(".leave-clinic");
   a.ok(await fit());await click(".open-inspector");await until(()=>host.writing.current()&&!host.writing.current().webContents.isLoading());
   const child=host.writing.current(),inspector=child.webContents,check=s=>inspector.executeJavaScript(s);
   inspector.on("console-message",showError);child.setContentSize(1180,790);await delay(330);
   a.notEqual(wc.session,inspector.session);a.equal(await check("location.protocol"),"data:");
   a.ok(await check("typeof window.hemlockOS==='undefined'&&typeof window.require==='undefined'&&typeof process==='undefined'"));
   a.ok(await check("document.getElementById('examples').options.length>1&&document.getElementById('cols').children.length>0"));
   await shot("inspector",inspector);
   await click(".open-inspector");await delay(100);a.equal(host.writing.current(),child);
   await check("document.getElementById('paste').click()");
   const enter=(name,text)=>check("(()=>{const f=document.getElementById("+JSON.stringify(name)+");f.value="+JSON.stringify(text)+";f.dispatchEvent(new Event('input',{bubbles:true}));})()");
   await enter("before","The bell rang. The bell rang. The bell rang. The bell rang.");
   await enter("after","The bell rang. A flock of starlings lifted from the roof.");
   await check("document.getElementById('check').click()");
   a.ok(await check("document.getElementById('cols').innerText.includes('starlings')&&!document.getElementById('save').disabled"));
   await shot("inspector-paste",inspector);
   let exportable=null;
   inspector.session.prependOnceListener("will-download",(_e,item,from)=>{exportable=from===inspector&&canSave(item);});
   await check("document.getElementById('save').click()",true);await until(()=>exportable!==null);
   a.equal(exportable,true);report.exportIntercepted=true;
   await enter("after","Changed after checking.");a.equal(await check("document.getElementById('save').disabled"),true);
   a.ok(!JSON.stringify(state.snapshot()).includes("starlings"));
   child.destroy();a.equal(state.pool.jobs.size,0);a.equal(state.data.notes.length,2);a.ok(!state.labRevision);
   report.inspector=hash;step("Isolated inspector opens once, compares local pasted text, blocks stale export and exposes no preload or pasted text to the workspace.");
   a.equal(report.errors.length,0);report.ok=true;
 }catch(e){report.error=e.stack;try{await shot("repair-failure");}catch{}}
 save();await state.shutdown();console.log(JSON.stringify(report));app.exit(report.ok?0:1);
});
setTimeout(()=>{report.error="QA timeout";save();app.exit(1);},50000).unref();
