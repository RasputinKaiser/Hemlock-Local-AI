"use strict";
const {app}=require("electron");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),a=require("node:assert/strict");
const {spawn}=require("node:child_process"),hash=b=>require("node:crypto").createHash("sha256").update(b).digest("hex");
const {createStation,profileAt}=require("./station.cjs"),{installed}=require("./operator_gate.cjs");
const root=process.env.HEMLOCK_REPORT_PARENT,out=process.env.HEMLOCK_QA_DIR;
if(process.env.CUDA_VISIBLE_DEVICES!=="-1"||!app.commandLine.hasSwitch("disable-gpu")||
   !out||!path.isAbsolute(root)||!path.isAbsolute(out)||fs.realpathSync(path.dirname(path.dirname(out)))!==fs.realpathSync(root)||
   fs.readdirSync(out).length||path.basename(root)!=="hemlock-lab-qa-v3.7")throw Error("Software QA only.");
const fixture=path.join(root,"native_qa.py");
a.equal(hash(fs.readFileSync(fixture)),"fb0d2de006dfca0950762af1d4aadb72ccd965f34c829bc9256541e904e6a84a");
a.ok(installed());
const profile=fs.mkdtempSync(path.join(os.tmpdir(),"Hemlock-operator-"));profileAt(profile);
const report={ok:false,profile:"disposable",gpu:false,liveRun:false,modelCalls:0,simulated:true,steps:[],screens:{},errors:[]};
const pass=s=>report.steps.push(s),sleep=n=>new Promise(r=>setTimeout(r,n));
const user={schema:"hemlock.clinic.request.v1",prompt:"Write a short vignette about the first orchard harvest after a windstorm.",
 controls:["Describe a clockmaker adjusting the hour hand.","Explain how a lighthouse lens bends the light.","Tell a fable about a mouse finding a cold spoon."],
 holdouts:["A paper kite lands gently on a floating raft. Describe the scene."]};
const sent=[];
async function controlled(body){
   sent.push(body.length);
   if(sent.length===1){a.equal(body.length,0);return Buffer.alloc(0);}
   if(sent.length===6){
     a.equal(body.length,0);
     const b=fs.readFileSync(path.join(root,"copies","intake-678e0c29ecd2","native.frame"));
     a.equal(hash(b),"8e12c059bd86775fab333c8d00e4c7ccd88fd52fae88a401f7a4d6e0ff8e71e9");
     return b;
   }
   if(sent.length===5){
     a.equal(body.length,0);
     const {wire,box}=require("./intake_review.fixture.cjs");
     return wire(box("diagnose","REFER"));
   }
   if(sent.length===4){
     a.equal(body.length,0);
     const b=fs.readFileSync(path.join(root,"copies","intake-3c4dd104966d","native.frame"));
     a.equal(hash(b),"369116d520183bf35118667a4781d7ef8e1db3dba761a9d2eee6d0e9e6e86249");
     return b;
   }
   if(body.length)a.deepEqual(JSON.parse(body),user);
   else a.equal(sent.length,3);
   return new Promise((resolve,reject)=>{
      const task=spawn("C:\\Python314\\python.exe",["-I","-B","-S","-u",fixture,body.length?"standin":"archive"],{cwd:root,windowsHide:true,shell:false,
        stdio:["pipe","pipe","pipe"],env:{...process.env,CUDA_VISIBLE_DEVICES:"-1",PYTHONUNBUFFERED:"1",OMP_NUM_THREADS:"1"}});
      const chunks=[],err=[];task.stdout.on("data",b=>chunks.push(b));task.stderr.on("data",b=>err.push(b));
      task.on("error",reject);task.stdin.on("error",reject);task.stdin.end(body);
      task.once("close",code=>{if(code!==0){report.errors.push(Buffer.concat(err).toString().slice(-420));reject(Error("Native QA failed"));}
        else resolve(Buffer.concat(chunks));});
   });
}
app.whenReady().then(async()=>{
 const host=createStation({profile,show:false,qaOperator:controlled,confirm:async()=>{throw Error("No live permission.");},
   provider:async()=>{report.modelCalls++;throw Error("No model permitted.");},training:async()=>({runs:[],degraded:false})});
 const {state,win}=host,wc=win.webContents;
 const js=s=>wc.executeJavaScript(s),q=JSON.stringify;
 wc.on("console-message",(_e,c)=>{if(["error","warning"].includes(c.level))report.errors.push(c.message.slice(0,220));});
 async function until(s,limit=6000){
   const end=Date.now()+limit;while(Date.now()<end){if(await js(s))return;await sleep(75);}
   throw Error("Timeout "+s.slice(0,120));
 }
 async function click(sel){
   a.ok(await js("(()=>{const x=document.querySelector("+q(sel)+");if(!x||x.disabled)return false;x.click();return true;})()"),sel);await sleep(130);
 }
 async function shot(label){
   await sleep(170);wc.invalidate();await sleep(80);
   const png=(await wc.capturePage(undefined,{stayHidden:true,stayAwake:true})).toPNG();
   a.ok(png.length>7000);fs.writeFileSync(path.join(out,label+".png"),png,{flag:"wx"});
   a.ok(await js("(()=>{const el=document.querySelector('[data-window-id=weights] .page');return el.scrollWidth<=el.clientWidth+1&&!document.querySelector('.window-boundary-card,.toast')})()"),"Layout "+label);
 }

 try{
   await host.ready;win.setContentSize(1400,900);await sleep(700);
   a.ok((await js("window.hemlockOS.request('window',{app:'weights',action:'open'})")).ok);
   await until("!!document.querySelector('.open-experiment')");
   a.equal((await js("window.hemlockOS.request('clinic-operator',{run:true,path:'bad'})")).ok,false);
   for(const spec of [{mode:"repair"},{sha256:"1".repeat(64)},{approval:true},{request:user,mode:"diagnose"},{verify:true}]){
     a.equal((await js("window.hemlockOS.request('clinic-operator',"+q(spec)+")")).ok,false);
   }
   a.equal(sent.length,0);await shot("entry");await click(".open-experiment");await click('[aria-label="Maximize Model Lab"]');
   await until("!!document.querySelector('.br-form')");
   await click(".op-blank");a.deepEqual(sent,[0]);
   await js("(()=>{const fields=[...document.querySelectorAll('.br-form textarea')];["+[user.prompt,...user.controls,...user.holdouts].map(v=>q(v)).join(",")+"].forEach((value,i)=>{const x=fields[i];Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(x,value);x.dispatchEvent(new Event('input',{bubbles:true}));});})()");
   await sleep(150);await click(".br-prepare");await until("!!document.querySelector('.op-draft')");
   await shot("draft");a.equal(sent.length,1);
   pass("Invalid path refused. Empty intake returned without a trial. Checking a draft did not open an operator.");
   await click(".op-draft");await until("!!document.querySelector('.op-proof')",45000);
   a.equal(sent.length,2);a.ok(sent[1]>120);a.ok(await js("document.querySelector('.op-proof').textContent.includes('QA handoff')"));
   a.equal(await js("document.querySelector('.ti-brief span').textContent"),user.prompt);
   a.ok(await js("document.querySelector('.ti-summary').textContent.includes('Editor abstained')"));
   const stateDoc=JSON.stringify(state.snapshot());for(const t of [user.prompt,user.holdouts[0],"Simulated writing sample."])a.ok(!stateDoc.includes(t));
   pass("Real native draft validation, simulated approval controls and execution, response into the private inbox.");
   await shot("return");
   await click(".ri-next");await click(".op-inbox");
   await until("!!document.querySelector('.ti-blocks')",45000);
   a.deepEqual(sent,[0,sent[1],0]);
   const claims=await js("({blocks:[...document.querySelectorAll('.ti-blocks li')].map(x=>x.textContent),outcome:document.querySelector('.ti-summary').textContent,vote:document.querySelector('.ti-screen b').textContent,raw:document.querySelector('.ti-screen blockquote').textContent,links:document.querySelector('.ti-id').textContent,counts:document.querySelector('.ri-literal').textContent})");
   a.deepEqual(claims.blocks,["cal1 changed at token 196","Replay hit the token limit","Cycle remains"]);
   a.equal(claims.vote,"REFER");a.ok(claims.outcome.includes("Hold replay")&&claims.outcome.includes("First token change at 86")&&claims.outcome.includes("Not established"));
   const wire=fs.readFileSync(path.join(root,"copies","intake-60cbf563707b","native.frame"));
   a.equal(hash(wire),"b8063f8f5f7ac7f37c3c12e593db9faf0c97df6ef284d164ac33c889165a29ac");
   const actualPacket=JSON.parse(Buffer.from(wire.toString().trimEnd().split(" ")[2],"base64"));
   a.equal(claims.raw,actualPacket.outcome.rationale);
   a.ok(claims.links.includes(actualPacket.outcome.reportSha)&&claims.links.includes(actualPacket.sha));
   for(const value of ["Original 13","Replay 10","Original 1","Replay 11"])a.ok(claims.counts.includes(value));
   for(const privateText of [actualPacket.outcome.prompt,claims.raw,"intake-60cbf563707b"])
     a.ok(!JSON.stringify(state.snapshot()).includes(privateText));
   report.archive={line:actualPacket.outcome.result,reference:hash(wire),verified:true,first:86,cal1:196,held:claims.blocks};
   const labels=await js("[...document.querySelectorAll('.ti-measures span')].map(t=>t.textContent)");
   a.deepEqual(labels,["359 English words · 448 emitted IDs · token limit","367 English words · 448 emitted IDs · token limit"]);
   a.deepEqual(labels,await js("[...document.querySelectorAll('.ri-content .rc-sample header span')].map(t=>t.textContent)"));
   await shot("held");await click(".ri-jump");await shot("passages");
   win.setContentSize(445,799);await sleep(260);
   await js("document.querySelector('.ti-review').scrollIntoView({block:'start'})");
   await shot("narrow-review");
   win.setContentSize(1400,900);await sleep(290);
   pass("Verified archived CLI intake re-opened with no new job. The literal rationale, two recurring sentences and all three blockers matched.");
   await click(".ri-next");await click(".op-inbox");
   await until("!!document.querySelector('.ti-proposals')");
   const refused=await js("({status:document.querySelector('.ti-summary').textContent,proposal:document.querySelector('.ti-proposals').textContent,raw:document.querySelector('.ti-screen blockquote').textContent,proof:document.querySelector('.ti-id').textContent,edited:!!document.querySelector('.ri-content .rc-at'),texts:document.querySelectorAll('.ri-content .rc-text').length})");
   a.ok(refused.status.includes("Editor declined")&&refused.status.includes("No replay")&&refused.status.includes("Unmeasured"));
   for(const s of ["Token 303","1.259 / 0.600","269 English words"])a.ok(refused.proposal.includes(s));
   a.ok(await js("document.querySelector('.ti-brief span').textContent.includes('130 to 200 words')"));
   a.ok(await js("document.querySelector('.ti-measures').textContent.includes('398 English words · 448 emitted IDs')"));
   a.ok(refused.proof.includes("intake-3c4dd104966d"));a.equal(refused.edited,false);a.equal(refused.texts,1);
   a.ok(!JSON.stringify(state.snapshot()).includes(refused.raw));
   await shot("declined");pass("Actual editor rejection, 269 preceding words and a 1.259 norm, with no replay comparison.");
   await click(".ri-next");await click(".op-inbox");await until("!!document.querySelector('.ti-summary')");
   const readOnly=await js("({status:document.querySelector('.ti-summary').textContent,raw:document.querySelector('.ti-screen blockquote').textContent,pair:document.querySelectorAll('.ri-content .rc-text').length,editor:!!document.querySelector('.ri-content .rc-track,.ri-content .rc-calls,.ti-proposals,.ri-log')})");
   a.ok(readOnly.status.includes("Diagnose only")&&readOnly.status.includes("Referral only")&&readOnly.status.includes("No editor ran"));
   a.equal(readOnly.editor,false);a.equal(readOnly.pair,1);a.ok(readOnly.raw.includes("Synthetic"));
   await shot("diagnose-only");pass("Synthetic positive diagnosis stopped without an editor, hidden calls, an approval, or a second passage.");
   await click(".ri-next");await click(".op-inbox");await until("!!document.querySelector('.ti-summary')");
   const leave=await js("({status:document.querySelector('.ti-summary').textContent,raw:document.querySelector('.ti-screen blockquote').textContent,passage:document.querySelector('.ri-content .rc-text').textContent,ids:document.querySelector('.ti-id').textContent,pair:document.querySelectorAll('.ri-content .rc-text').length,editor:!!document.querySelector('.ri-content .rc-track,.ri-content .rc-calls,.ti-proposals,.ri-log')})");
   a.ok(leave.status.includes("Review & allow repair")&&leave.status.includes("Leave unchanged")&&leave.status.includes("No editor ran"));
   a.ok(leave.ids.includes("intake-678e0c29ecd2")&&!leave.ids.includes("transaction-")&&leave.raw.startsWith("LEAVE."));
   a.equal(leave.editor,false);a.equal(leave.pair,1);
   const prior=JSON.parse(Buffer.from(fs.readFileSync(path.join(root,"copies","intake-678e0c29ecd2","native.frame"),"ascii").trimEnd().split(" ")[2],"base64")).outcome;
   a.equal(leave.raw,prior.rationale);a.equal(leave.passage,prior.before.text);
   a.equal(await js("document.querySelector('.ti-brief span').textContent"),prior.prompt);
   a.equal(await js("document.querySelector('.ti-measures span').textContent"),"275 English words · 366 emitted IDs · EOS");
   a.equal(await js("document.querySelector('.ri-content .rc-sample header span').textContent"),"275 English words · 366 emitted IDs · EOS");
   for(const x of [prior.rationale,prior.request,prior.prompt,prior.before.text])a.ok(!JSON.stringify(state.snapshot()).includes(x));
   await shot("leave");pass("Genuine repair-scope LEAVE kept the exact rationale and original with an independent 275-word / 366-ID check. No editor or replay.");
   const genuine=fs.readFileSync(path.join(root,"copies","v2-source","review.json"));
   const actual="8e19dc7a45b2580cf296688e4ab00661bf8640c607a5e8d6f73f4cf43d0da435";
   a.equal(hash(genuine),actual);
   await click(".ri-next");
   await js("(()=>{const el=document.querySelector('.ri-panel input[type=file]');const t=new DataTransfer();t.items.add(new File([Uint8Array.from(atob("+q(genuine.toString("base64"))+"),c=>c.charCodeAt(0))],'review.json',{type:'application/json'}));el.files=t.files;el.dispatchEvent(new Event('change',{bubbles:true}));const h=document.querySelector('.ri-sha');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(h,"+q(actual)+");h.dispatchEvent(new Event('input',{bubbles:true}));})()");
   await sleep(140);await click(".ri-open");await until("!!document.querySelector('.ri-content .rc-at')");
   a.ok(await js("document.querySelector('.ri-content .rc-at').textContent.includes('index 190')"));
   a.equal(await js("!!document.querySelector('.op-proof')"),false);await shot("fresh-report");
   await click(".rc-request");win.setContentSize(435,760);await sleep(340);
   await js("document.querySelector('.op-draft').scrollIntoView({block:'center'})");await shot("narrow");
   a.equal(report.modelCalls,0);a.equal(report.errors.length,0);report.ok=true;
   pass("Genuine historical replay opened separately. No fake handoff status leaked to it. Narrow window fit.");
 }catch(e){report.errors.push((e.stack||String(e)).slice(0,450));try{await shot("failure");}catch{}}
 for(const name of fs.readdirSync(out))if(name.endsWith(".png"))report.screens[name]=hash(fs.readFileSync(path.join(out,name)));
 fs.writeFileSync(path.join(out,"operator.json"),JSON.stringify(report,null,2),{flag:"wx"});
 await state.shutdown();console.log(JSON.stringify({ok:report.ok,tests:report.steps.length,modelCalls:report.modelCalls,native:sent.length,errors:report.errors}));
 app.exit(report.ok?0:1);
}).catch(e=>{console.error(e);app.exit(2)});
