"use strict";
// No Qwen, Maple, operator program or system clipboard. Real copied payloads
// enter browser File objects through the same selection event and preload.
const {app}=require("electron"),fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const a=require("node:assert/strict"),crypto=require("node:crypto");
const {profileAt,createStation}=require("./station.cjs");
const root=process.env.HEMLOCK_REPORT_PARENT,out=process.env.HEMLOCK_QA_DIR;
if(!root||!out||!path.isAbsolute(root)||!path.isAbsolute(out)||fs.realpathSync(path.dirname(path.dirname(out)))!==fs.realpathSync(root)||fs.readdirSync(out).length)throw Error("Need fresh disposable QA directory");
if(!app.commandLine.hasSwitch("disable-gpu")||process.env.CUDA_VISIBLE_DEVICES!=="-1")throw Error("Software rendering only");
const hash=b=>crypto.createHash("sha256").update(b).digest("hex");
const records={
 "v1-denied":"dae79920068b598a189495da510d251a82c0870ba7d402e39ccb91264ce2bda6",
 "v2-replay":"7b1d53d5be33b0eb02a8aa9bd46c358dbc4952d1a59d99e25cff40539ed169b5"
};
function payload(key){
 const b=fs.readFileSync(path.join(root,"copies",key,"review.json"));a.equal(hash(b),records[key]);return b;
}
const rejected=payload("v1-denied"),played=payload("v2-replay");
const p=JSON.parse(played),d=JSON.parse(rejected);
const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-inbox-"));profileAt(profile);
const report={ok:false,app:"inbox",records,modelCalls:0,gpu:false,profile:"disposable",picker:"browser File and input change event",steps:[],screens:{},errors:[]};
const delay=n=>new Promise(r=>setTimeout(r,n));
const save=()=>fs.writeFileSync(path.join(out,"inbox.json"),JSON.stringify(report,null,2));
const pass=s=>{report.steps.push(s);save();};
app.whenReady().then(async()=>{
 const host=createStation({profile,show:false,confirm:async()=>{throw Error("No consent expected");},
   provider:async()=>{report.modelCalls++;throw Error("No inference permitted");},training:async()=>({runs:[],degraded:false})});
 const {state,win}=host,wc=win.webContents;
 const js=expr=>wc.executeJavaScript(expr),q=JSON.stringify;
 wc.on("console-message",(_e,o)=>{if(["error","warning"].includes(o.level))report.errors.push(o.message.slice(0,160));});
 async function until(s){
   const end=Date.now()+5000;
   while(Date.now()<end){if(await js(s))return;await delay(70);}
   throw Error("Timed out "+s.slice(0,100));
 }
 async function dom(sel,code){
   const ok=await js("(()=>{const el=document.querySelector("+q(sel)+");if(!el)return false;"+code+";return true})()");
   a.ok(ok,sel);await delay(72);
 }
 const click=sel=>dom(sel,"if(el.disabled)return false;el.click()");
 const digest=s=>dom(".ri-sha","Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,"+q(s)+");el.dispatchEvent(new Event('input',{bubbles:true}))");
 const choose=b=>dom(".ri-panel input[type=file]","const t=new DataTransfer();t.items.add(new File([Uint8Array.from(atob("+q(b.toString("base64"))+"),x=>x.charCodeAt(0))],'review.json',{type:'application/json'}));el.files=t.files;el.dispatchEvent(new Event('change',{bubbles:true}))");
 const get=sel=>js("document.querySelector("+q(sel)+")?.textContent||''");
 const count=sel=>js("document.querySelectorAll("+q(sel)+").length");
 const screen=async key=>{
   await delay(170);wc.invalidate();await delay(85);
   const img=await wc.capturePage(undefined,{stayHidden:true,stayAwake:true});a.ok(!img.isEmpty());const png=img.toPNG();
   fs.writeFileSync(path.join(out,key+".png"),png,{flag:"wx"});report.screens[key]=hash(png);
   a.ok(await js("(()=>{const el=document.querySelector('[data-window-id=weights] .page');return el.scrollWidth<=el.clientWidth+1&&!document.querySelector('.window-boundary-card,.toast')})()"),"Overflow or warning at "+key);
 };
 const aReady="!!document.querySelector('.ri-bound')",aError="!!document.querySelector('.ri-error')";
 try{
   await host.ready;win.setContentSize(1400,900);await delay(620);
   a.ok((await js("window.hemlockOS.request('window',{app:'weights',action:'open'})")).ok);
   await until("!!document.querySelector('.open-inbox')");
   const forged=await js("window.hemlockOS.request('clinic-inbox',{path:'review.json',sha256:'x'})");
   a.equal(forged.value.accepted,false);
   await screen("entry");await click(".open-inbox");await click('[aria-label="Maximize Model Lab"]');await screen("inbox");
   a.equal(await js("document.querySelector('.ri-open').disabled"),true);
   await choose(rejected);await digest("0".repeat(64));await click(".ri-open");await until(aError);
   a.match(await get(".ri-error"),/differ/);a.equal(await count(".ri-content"),0);await screen("mismatch");
   const bogus=Buffer.from(JSON.stringify({...p,actualFirstChange:11}));
   await digest(hash(bogus));await choose(bogus);await click(".ri-open");await until(aError);
   a.match(await get(".ri-error"),/consistent/);a.equal(await count(".ri-content"),0);
   pass("Rejected a renderer path, wrong report digest and altered first change with a matching digest.");
   await choose(rejected);await digest(records["v1-denied"]);await click(".ri-open");await until(aReady);
   a.equal(await get(".ri-content .rc-text"),d.before.text);
   a.equal(await count(".ri-content .rc-text"),1);a.equal(await count(".ri-content .rc-denied button"),12);
   await click(".ri-content .rc-denied button");a.match(await get(".ri-content .rc-failure"),/absent/);
   a.match(await get(".ri-content .rc-result"),/No valid decision/);await screen("no-decision");
   pass("All 12 denied attempts retained with no generated pair or approved edit.");
   await click(".ri-next");await choose(played);
   const terminal=JSON.stringify({report:"runs/review-182dfd4849eb/review.json",result:"transaction-4e13cf0a1521",sha:records["v2-replay"],status:"Hold"});
   await digest(terminal.replace("Hold","Needs independent prose review"));await click(".ri-open");await until(aError);
   a.match(await get(".ri-error"),/status/);a.equal(await count(".ri-content"),0);
   await digest(terminal);await click(".ri-open");await until(aReady);
   a.equal(await get(".ri-content .rc-text"),p.before.text);
   a.equal(await get(".ri-content .rc-pair section:nth-child(2) .rc-text"),p.edited.text);
   a.equal(await count(".ri-content .rc-control"),6);a.equal(await count(".ri-content .rc-calls details"),10);
   a.match(await get(".ri-content .rc-at"),/index 101/);a.match(await get(".ri-bound"),/Source unverified/);
   a.match(await get(".ri-check"),/Private checks 3 \/ 3/);a.equal(await count(".ri-blocks li"),2);
   await click(".ri-score summary");await screen("replay");
   a.match(await get(".ri-literal"),/Original 88.*Replay 71/);
   await click(".ri-jump");a.ok(await js("document.activeElement.classList.contains('rc-text')"));await screen("passages");
   await click(".ri-log");a.ok(await js("document.querySelector('.ri-content .rc-calls').open"));
   pass("Terminal digest parsed. Inconsistent status refused. Both passages, forecast, six controls, warnings and action history displayed.");

   await click(".rc-evidence");a.equal(await count(".rc-results [aria-label='Clinic case'] option"),8);
   await click(".rc-request");a.equal(await count(".br-form textarea")>=5,true);
   await click(".rc-inbox");a.match(await get(".ri-content .rc-result"),/Hold/);
   const snapshot=JSON.stringify(state.snapshot());
   for(const secret of [p.before.text,p.edited.text,p.diagnosis,p.agentDecision.reason,records["v2-replay"]])a.ok(!snapshot.includes(JSON.stringify(secret).slice(1,-1)));
   const recent=".ri-session select";a.equal(await count(recent+" option"),3);
   await dom(recent,"el.value="+q(records["v1-denied"])+";el.dispatchEvent(new Event('change',{bubbles:true}))");
   a.equal(await get(".ri-content .rc-text"),d.before.text);a.equal(await count(".ri-content .rc-text"),1);
   await click(".ri-forget");a.equal(await count(recent+" option"),2);
   await choose(played);await digest(records["v2-replay"]);await click(".ri-open");await until(aReady);
   a.equal(await count(recent+" option"),2);
   pass("Pinned study and requests stayed separate. No imported marker in station snapshot. Session switch, forget, deduplication succeeded.");
   win.setContentSize(430,760);await delay(370);await screen("narrow-replay");
   await click(".ri-next");await screen("narrow-open");await click(".ri-clear");
   a.equal(await count(".ri-session"),0);
   const test=require("./clinic_inbox.fixture.cjs").example();
   test.diagnosis="<button data-imported>UNPUBLISHED_3512</button>";
   const fake=Buffer.from(JSON.stringify(test));
   await choose(fake);await digest(hash(fake));await click(".ri-open");await until(aReady);
   a.equal(await count("[data-imported]"),0);a.ok((await get(".ri-content .rc-track")).includes(test.diagnosis));
   a.ok(!JSON.stringify(state.snapshot()).includes("UNPUBLISHED_3512"));
   await click(".leave-clinic");await click(".open-inbox");a.equal(await count(".ri-session"),0);a.equal(await count(".ri-content"),0);
   a.ok(!JSON.stringify(state.snapshot()).includes("UNPUBLISHED_3512"));a.equal(report.modelCalls,0);await click(".ri-guide summary");a.match(await get(".ri-guide"),/receipt_check\.py/);
   pass("Narrow view fits. An explicitly synthetic markup string remained inert. Leaving the study discarded all reports.");
   a.equal(report.errors.length,0);report.ok=true;
 }catch(e){report.errors.push((e.stack||String(e)).slice(0,660));try{await screen("failure");}catch{}}
 save();await state.shutdown();
 console.log(JSON.stringify({ok:report.ok,steps:report.steps.length,images:Object.keys(report.screens).length,errors:report.errors,modelCalls:report.modelCalls}));
 app.exit(report.ok?0:1);
}).catch(e=>{report.errors.push(e.message.slice(0,200));save();console.error(e);app.exit(2);});
