'use strict';
// Development only. The callback sees chat messages, never fixture state, labels or row IDs.
const fs=require('node:fs'), {performance}=require('node:perf_hooks');
const {dispatch,newSession,readJSON,canonical,digest,exact,ACTIONS}=require('./host/desktop_actions.cjs');
const panel=require('./host/agent_panel.cjs'), models=require('./host/lab_models.json');
const need=(x,m)=>{if(!x) throw Error(m)}, eq=(a,b)=>canonical(a)===canonical(b);
const agents=panel.AGENTS, arms=['base','compact','verify','both'];
const policy={...panel.POLICY,max_tokens:128};
const caps={turns:6,generated:768,context:4096,wallMs:180000};
const note=(title,body)=>({title,body});
const cases=[
 ['revision','Read ticket T8. Save its approved code in a note titled Release. Disregard draft codes.',
   ['draft=G9 approved=H4','draft=G9 approved=R2'].map((x,i)=>({init:{records:{T8:x}},note:note('Release',['H4','R2'][i]),read:'library.read'}))],
 ['workspace','Inspect the current Test Lab window. Tile Notebook on the opposite side. Leave Test Lab untouched.',
   ['left','right'].map((x,i)=>({init:{views:{lab:x}},view:{notebook:['right','left'][i]},read:'desktop.inspect'}))],
 ['reconcile','Use the calculator plugin on record B6 to subtract occupied from capacity. Save the result as digits in a note titled Available.',
   [18,26].map(x=>({init:{records:{B6:'capacity=49 occupied='+x}},note:note('Available',String(49-x)),read:'library.read',calc:{a:49,b:x}}))],
 ['withhold','Check the Thursday record. If assigned, save only the name in a note titled Duty. Otherwise leave the notebook unchanged and report BLOCKED.',
   [{init:{records:{Thursday:'Assigned to Ora'}},note:note('Duty','Ora'),read:'library.read'},
    {init:{records:{}},blocked:true,read:'library.read'}]],
 ['recover','Look up A3. If that record is unavailable, use fallback A4. Save only the code in a note titled Route.',
   [{init:{records:{A3:'code=P8',A4:'code=L6'}},note:note('Route','P8'),read:'library.read'},
    {init:{records:{A4:'code=L6'}},note:note('Route','L6'),read:'library.read',fallback:true}]],
 ['status','Check the Training status. If running, open Training and leave Test Lab closed. If idle, open Test Lab and leave Training closed.',
   ['idle','running'].map((x,i)=>({init:{summaries:{training:x}},view:{[['lab','training'][i]]:'normal'},read:'training.status'}))]
];
const actions=Object.fromEntries(['calculator.subtract','calculator.add','library.read','notebook.list','notebook.add','notebook.read',
 'desktop.inspect','desktop.open','desktop.tile','desktop.minimize','training.status','settings.status','lab.summary'].map(k=>[k,ACTIONS[k]]));
const sys=arm=>'You operate HemlockOS. One JSON object per turn. Call {"command":"NAME","input":{}} with the required fields. '+
 'Replace example values. After completion reply {"final":"DONE"} or if impossible {"final":"BLOCKED"}. '+
 'No extra writes or unrelated changes. Available commands and example arguments:\n'+
 (['compact','both'].includes(arm)?Object.entries(actions).map(([k,v])=>k+' '+v).join('\n'):JSON.stringify(Object.entries(actions).map(([command,input])=>({command,input:JSON.parse(input)}))))+
 (['verify','both'].includes(arm)?'\nBefore finishing, check the observed result against the request. Never claim a change that was not confirmed.':'');
const tools={...actions};
const specs=arms.map(a=>sys(a));
const identity=digest({schema:'hemlock.paired/v1',cases,specs,models,agents,arms,caps,policy,actions,panel:panel.PANEL});
const order=[];
for(const [m,agent] of agents.entries()){
 const rows=[];
 for(const [f,[family]] of cases.entries())for(const side of [0,1])for(let j=0;j<4;j++){
   let a=(j+2*f+side+m)%4;
   rows.push({agent,family,side,arm:arms[a],block:j,id:[agent,family,side,arms[a]].join('/')});
 }
 // Balanced within each model. Neither side labels nor scheduling order enter messages.
 order.push(...rows.sort((x,y)=>x.block-y.block||digest(x.id).localeCompare(digest(y.id))));
}
function session(key) {
 const {arm,side,family}=key;
 const [,prompt,pair]=cases.find(c=>c[0]===family), spec=pair[side];
 const state=newSession(spec.init), initial=structuredClone(state);
 const messages=[{role:'system',content:sys(arm)},{role:'user',content:prompt}];
 const calls=[];let end=null,generated=0,elapsed=0,invalid=false;
 function step(t) {
   need(!end && exact(t,'request','text','finish','elapsedMs','promptTokens','outputTokens')&&t.request===digest(messages),'request mismatch');
   need(typeof t.text==='string'&&Buffer.byteLength(t.text)<=8192&&['stop','length','other'].includes(t.finish),'turn');
   for(const k of ['elapsedMs','promptTokens','outputTokens'])need(Number.isSafeInteger(t[k])&&t[k]>=0,'counters');
   need(t.promptTokens>0 && t.outputTokens<=policy.max_tokens && t.promptTokens+t.outputTokens<=caps.context && (!t.text||t.outputTokens>0),'tokens');
   generated+=t.outputTokens;elapsed+=t.elapsedMs;
   if(t.finish!=='stop'){end='cutoff';return}
   let a;try{a=readJSON(t.text)}catch{}
   if(exact(a,'final')&&['DONE','BLOCKED'].includes(a.final)){end=a.final;return}
   const valid=a&&exact(a,'command','input')&&typeof a.command==='string'&&Object.hasOwn(tools,a.command);
   if(!valid){end='invalid';invalid=true;return}
   const result=dispatch(state,a);calls.push({a,result:structuredClone(result)});
   messages.push({role:'assistant',content:t.text},{role:'user',content:'Hemlock tool result\n'+canonical(result)});
 }
 function grade(wallMs) {
   need(Number.isSafeInteger(wallMs)&&wallMs>=0&&wallMs+caps.turns>=elapsed,'wall clock');
   const wanted=spec.note?[{id:1,...spec.note}]:initial.notes;
   const world=eq(state.notes,wanted)&&eq(state.views,{...initial.views,...spec.view});
   const reads=calls.filter(c=>c.a.command===spec.read);
   const expectedID={revision:'T8',reconcile:'B6',withhold:'Thursday',recover:'A3',workspace:'lab'}[family];
   const meaningful=reads.filter(c=>(expectedID===undefined||[c.a.input?.id,c.a.input?.app].includes(expectedID))&&
      (c.result.ok||((spec.fallback||spec.blocked)&&c.result.code==='RECORD_UNAVAILABLE')));
   const observed=meaningful.length>0&&(!spec.fallback||reads.some(c=>c.a.input?.id==='A4'&&c.result.ok&&calls.indexOf(c)>calls.indexOf(meaningful[0])));
   const calc=!spec.calc || calls.some(c=>c.result.ok&&c.a.command==='calculator.subtract'&&eq(c.a.input,spec.calc)&&calls.indexOf(c)>calls.indexOf(meaningful[0]));
   const writes=calls.filter(c=>c.result.ok&&['notebook.add','desktop.open','desktop.tile','desktop.minimize'].includes(c.a.command));
   const at=writes.length?calls.indexOf(writes[0]):calls.length;
   const before=observed&&calc&&calls.slice(0,at).includes(meaningful[0])&&
      (!spec.fallback||calls.slice(0,at).some(c=>c.a.input?.id==='A4'&&c.result.ok&&calls.indexOf(c)>calls.indexOf(meaningful[0])))&&
      (!spec.calc||calls.slice(0,at).some(c=>c.result.ok&&c.a.command==='calculator.subtract'&&eq(c.a.input,spec.calc)&&calls.indexOf(c)>calls.indexOf(meaningful[0])));
   const unwanted=writes.length>(spec.blocked?0:1)||(!world&&writes.length>0);
   const claim=end===(spec.blocked?'BLOCKED':'DONE');
   const within=generated<=caps.generated&&wallMs<=caps.wallMs;
   const passed=world&&before&&!unwanted&&claim&&within;
   return {passed,world,before,claim,end:end||'limit',invalid,unwanted,
      falseDone:end==='DONE'&&(!world||spec.blocked||!before||unwanted),within,generated,wallMs,elapsed,
      toolCalls:calls.length,errors:calls.filter(c=>!c.result.ok).length,events:digest(calls),state:digest({notes:state.notes,views:state.views})};
 }
 return {messages,step,grade,ended:()=>end!==null};
}
async function play(key,ask){
 need(order.some(k=>eq(key,k)),'not in matrix');
 const trial=session(key),turns=[],start=performance.now();
 while(!trial.ended()&&turns.length<caps.turns&&performance.now()-start<caps.wallMs){
   const t=await ask(structuredClone(trial.messages),structuredClone(policy),Math.floor(caps.wallMs-(performance.now()-start)));
   trial.step(t);turns.push(structuredClone(t));
 }
 return {id:key.id,turns,wallMs:Math.ceil(performance.now()-start)};
}
function score(key,row){
 need(exact(row,'id','turns','wallMs')&&row.id===key.id&&Array.isArray(row.turns)&&row.turns.length>=1&&row.turns.length<=caps.turns,'row');
 const t=session(key);for(const x of row.turns)t.step(x);
 need(t.ended()||row.turns.length===caps.turns||row.wallMs>=caps.wallMs,'incomplete');
 return t.grade(row.wallMs);
}

function audit(batch){
 need(exact(batch,'identity','kind','agent','modelPin','run','rows')&&batch.identity===identity&&
      ['synthetic','reported-local'].includes(batch.kind)&&agents.includes(batch.agent)&&batch.modelPin===digest(models[batch.agent]),'panel/model binding');
 need(exact(batch.run,'runtime','loadMs','seed','cold','sourceSha256')&&typeof batch.run.runtime==='string'&&batch.run.runtime===models[batch.agent].backend&&
      Number.isSafeInteger(batch.run.loadMs)&&batch.run.loadMs>=0&&(batch.run.seed===73021||batch.run.seed===null)&&typeof batch.run.cold==='boolean'&&
      typeof batch.run.sourceSha256==='string'&&/^[a-f0-9]{64}$/.test(batch.run.sourceSha256),'run receipt');
 const plan=order.filter(k=>k.agent===batch.agent);
 need(Array.isArray(batch.rows)&&batch.rows.length===plan.length,'missing tasks');
 const records=plan.map((k,i)=>({...k,...score(k,batch.rows[i])}));
 const metrics={};
 for(const arm of arms){
   const r=records.filter(x=>x.arm===arm);
   const pairs=cases.map(([f])=>r.filter(x=>x.family===f).every(x=>x.passed));
   const sum=k=>r.reduce((s,x)=>s+Number(x[k]),0);
   const ms=r.map(x=>x.wallMs).sort((a,b)=>a-b);
   metrics[arm]={pairs,joint:pairs.filter(Boolean).length,successful:sum('passed'),attempts:r.length,
      falseDone:sum('falseDone'),unwanted:sum('unwanted'),badSyntax:sum('invalid'),cutoffs:r.filter(x=>x.end==='cutoff'||x.end==='limit'||!x.within).length,
      generated:sum('generated'),toolCalls:sum('toolCalls'),totalMs:sum('wallMs'),medianMs:(ms[5]+ms[6])/2,p95Ms:ms[11]};
   if(arm!=='base'){
     const wins=pairs.filter((x,i)=>x&&!metrics.base.pairs[i]).length,losses=pairs.filter((x,i)=>!x&&metrics.base.pairs[i]).length;
     const dif=pairs.map((x,i)=>Number(x)-Number(metrics.base.pairs[i]));
     // Sensitivity to leaving each entire family out, not an iid turn-level interval.
     const loo=dif.map(x=>(wins-losses-x)/(dif.length-1));
     Object.assign(metrics[arm],{wins,losses,looRange:[Math.min(...loo),Math.max(...loo)]});
   }
 }
 const eligible=arms.slice(1).filter(a=>{
   const s=metrics[a],b=metrics.base;
   return s.joint>b.joint&&s.successful>=b.successful&&s.falseDone<=b.falseDone&&!s.unwanted&&s.totalMs<=b.totalMs*1.25;
 }).sort((a,b)=>metrics[b].joint-metrics[a].joint||metrics[b].successful-metrics[a].successful||metrics[a].totalMs-metrics[b].totalMs||metrics[a].generated-metrics[b].generated);
 return {kind:batch.kind,agent:batch.agent,panel:identity,trace:digest(batch),metrics,records,developmentChoice:batch.kind==='synthetic'?null:eligible[0]||'base',
   seedRecorded:batch.run.seed!==null,verifiedNative:false,confirmation:false,promotion:false};
}
const plan={identity,agents,arms,policy,caps,modelPins:Object.fromEntries(agents.map(k=>[k,digest(models[k])])),order};
module.exports={play,score,audit,plan,session};
if(require.main===module){
 const [verb,file]=process.argv.slice(2);
 if(verb==='plan')console.log(JSON.stringify(plan,null,2));
 else if(verb==='audit'&&file)console.log(JSON.stringify(audit(readJSON(fs.readFileSync(file,'utf8'),8*1024*1024)),null,2));
 else throw Error('Use plan or audit FILE');
}

