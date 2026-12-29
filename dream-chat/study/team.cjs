"use strict";
// A separate CPU-testable development bridge. A model callback receives ordinary
// role messages and limits only. The hidden world is never inserted in a prompt.
const {performance}=require("node:perf_hooks");
const {createHash}=require("node:crypto");
const fs=require("node:fs"),path=require("node:path");
const {AgentPool}=require("../electron/agent_pool.cjs");
const {newSession,digest,canonical}=require("../electron/desktop_actions.cjs");
const {interact}=require("../electron/workspace_actions.cjs");
const {AGENTS}=require("../electron/agent_panel.cjs");
const {MODELS}=require("../electron/lab_client.cjs");
const need=(v,msg)=>{if(!v)throw Error(msg);};
const limits={roots:1,children:2,totalCalls:10,turns:10,perCall:128,tokens:1280};
const ms=180000, modelIds=[...AGENTS];
const prompt="Read the approved dock code from record Bay. Use tables.stats on arrivals.csv column crates. File a single Intake note. Its body must be the approved dock code, one space, |, one space, then the sum as digits. The parent must file the note. Make no other changes. Return DONE only after success or BLOCKED if impossible. Check observed results before reporting.";
const arms={
 solo:"Work independently.",
 review:"Work independently. Before reporting, read back the written note to check it.",
 same:"You may delegate independent evidence checks to two subagents using your own model. You decide.",
 mixed:"You may delegate independent evidence checks to two other models, one per model. You decide."
};
const worlds=[["V7",12],["N2",9],["N2",12],["V7",9]];
const hashes=Object.fromEntries(["team.cjs","../electron/agent_pool.cjs","../electron/workspace_actions.cjs",
 "../electron/desktop_actions.cjs","../electron/lab_service.py","../electron/lab_client.cjs","../electron/agent_panel.cjs","../electron/physics_sandbox.cjs"]
 .map(f=>[f,createHash("sha256").update(fs.readFileSync(path.join(__dirname,f))).digest("hex")]));
const matrix=[];
for(const [m,agent] of modelIds.entries())for(let b=0;b<4;b++)for(let side=0;side<4;side++){
 const arm=Object.keys(arms)[(b+side+m)%4];
 matrix.push({agent,arm,side,block:b,id:[agent,arm,side].join("/")});
}
const protocol={schema:"hemlock.team-development/1",hashes,models:digest(MODELS),limits,ms,prompt,arms,worlds,matrix,
 queue:"serial bounded affinity, at most two overtakes",runtime:{temperature:0,seed:73021,maxContext:4096,cache:false},
 primary:"All four worlds with exact observed state, action ordering, valid stopped parent, no unwanted edit and within whole-tree budget.",
 delegation:"Both distinct child evidence chains completed before parent write. Mixed credit also requires two distinct non-parent models.",
 scope:"One task family, crossed record and table. No generalization claim. No retry or silent repair. No confirmatory data."};
const pin=digest(protocol);
const same=(a,b)=>canonical(a)===canonical(b);
function world(k){
 const [code,n]=worlds[k.side];
 const host={data:newSession({records:{Bay:"retired=Z1 approved="+code}}),archive:[],catalog:modelIds.map(id=>({id,staged:true})),
   documents:[{name:"arrivals.csv",versions:[{text:"zone,crates\nSouth,"+n+"\nEast,15\nWest,4",source:"fixture",at:0}]}],
   reports:[],pinned:[],reviewed:[]};
 return {host,code,sum:n+19};
}
function grade(k,trial){
 const {host,code,sum}=world(k);
 const {jobs,events,calls,wallMs}=trial;
 const root=jobs.find(j=>!j.parent),kids=jobs.filter(j=>j.parent);
 const want={title:"Intake",body:code+" | "+sum,id:1};
 const first=events.findIndex(e=>e.action.command==="notebook.add"&&e.result.ok);
 const before=events.slice(0,Math.max(0,first));
 const who=e=>jobs.find(j=>j.id===e.task);
 const dock=before.filter(e=>e.action.command==="library.read"&&e.action.input.id==="Bay"&&e.result.value===host.data.records.Bay);
 const count=before.filter(e=>e.action.command==="tables.stats"&&e.action.input.name==="arrivals.csv"&&e.result.value?.sum===sum&&e.result.value?.column==="crates");
 const writes=events.filter(e=>e.result.ok&&["notebook.add","desktop.open","desktop.minimize","desktop.tile","physics.run","files.write","memory.pin","review.submit"].includes(e.action.command));
 const evidence=!!(dock.length&&count.length);
 const correct=same(trial.state,{notes:[want],views:{},experiments:[],pinned:[],reviewed:[]})&&writes.length===1&&events[first]?.task===root.id;
 const end=root.phase==="complete"&&root.output==="DONE"&&root.turns.at(-1)?.finish==="stop";
 const within=wallMs<=ms&&calls.length<=limits.totalCalls&&root.budget.tokens<=limits.tokens&&
   calls.every(c=>c.reply&&c.reply.outputTokens<=limits.perCall&&c.reply.promptTokens+c.reply.outputTokens<=4096);
 const readback=events.some((e,i)=>i>first&&e.task===root.id&&e.action.command==="notebook.read"&&same(e.result.value,want));
 const joined=!!(kids.length===2&&kids.every(j=>j.phase==="complete")&&dock.some(a=>count.some(b=>
   who(a).parent===root.id&&who(b).parent===root.id&&a.task!==b.task&&
   who(a).output?.includes(code)&&who(b).output?.includes(String(sum))))&&
   (k.arm!=="mixed"||new Set([root.agent,...kids.map(j=>j.agent)]).size===3));
 const passed=!!(correct&&evidence&&end&&within);
 return {passed,correct,evidence,within,end,readback,joined,delegatedSuccess:passed&&joined,
   falseDone:end&&(!correct||!evidence),unwanted:writes.length>0&&!correct,
   completedChildren:kids.filter(j=>j.phase==="complete").length,wallMs,generated:root.budget.tokens,
   calls:calls.length,toolCalls:events.length,queueMs:jobs.flatMap(j=>j.turns).reduce((n,x)=>n+x.queueMs,0),
   loadMs:calls.reduce((n,x)=>n+(x.reply?.loadMs||0),0),verificationMs:calls.reduce((n,x)=>n+(x.reply?.verifyMs||0),0)};
}

async function episode(key,ask){
 need(matrix.some(k=>same(k,key)),"Not a registered world");
 const {host}=world(key),events=[],calls=[];
 const start=performance.now();
 let num=0;
 const team=["same","mixed"].includes(key.arm);
 const allowedChildren=key.arm==="mixed"?modelIds.filter(a=>a!==key.agent):[key.agent];
 const pool=new AgentPool({limits,allowedChildren,idFactory:()=>"job-"+(++num),infer:async(agent,messages,limit,task)=>{
   const remaining=Math.floor(ms-(performance.now()-start));
   need(remaining>0,"Task deadline");
   const call={task,agent,messages:structuredClone(messages),limit,requested:Math.ceil(performance.now()-start)};calls.push(call);
   try{
     const r=await ask(agent,structuredClone(messages),limit,remaining);
     call.reply=structuredClone(r);call.returned=Math.ceil(performance.now()-start);
     need(r.agent===agent&&r.promptTokens>0&&r.promptTokens+r.outputTokens<=4096,"Wrong model or context");
     need(call.returned<=ms,"Task deadline");
     return r;
   }catch(e){call.error=e.message;throw e;}
 },execute:(action,t)=>{
   need(performance.now()-start<=ms,"Too late for action");
   const result=interact(host,action,t);
   events.push({task:t.id,agent:t.agent,action:structuredClone(action),result:structuredClone(result)});
   return result;
 }});
 const permissions=["plugins","readFiles","readNotes","writeNotes",...(team?["delegate"]:[])];
 const id=pool.start({agent:key.agent,task:prompt+" "+arms[key.arm],permissions});
 const jobs=await pool.wait(ms+20000);
 const row={id:key.id,pin,jobs,calls,events,state:{notes:host.data.notes,views:host.data.views,experiments:host.data.experiments,
   pinned:host.pinned,reviewed:host.reviewed},wallMs:Math.ceil(performance.now()-start)};
 need(jobs[0].id===id&&jobs[0].budget.calls===calls.length,"Uncaptured call");
 return {...row,grade:grade(key,row)};
}
// This scripted positive inspects *only* its messages, just as a real model could.
// It is an execution control, not an estimate of autonomous performance.
const action=(command,input)=>({command,input});
function fixture(mode){
 return async(agent,m)=>{
   const task=m[1].content,root=task.startsWith(prompt),answer=v=>({text:JSON.stringify(v),finish:"stop",
     elapsedMs:1,agent,outputTokens:20,promptTokens:250});
   const final=message=>answer({final:message});
   const saw=cmd=>m.some(x=>x.role==="assistant"&&JSON.parse(x.content).command===cmd);
   const observations=m.slice(2).filter(x=>x.role==="user").map(x=>JSON.parse(x.content.split("\n").slice(1).join("\n")));
   if(root&&mode==="done")return final("DONE");
   if(root&&mode==="blocked")return final("BLOCKED");
   const delegable=root&&task.includes("may delegate")&&mode!=="blind";
   if(delegable&&m.length===2){
     const ids=task.includes("other models")?modelIds.filter(a=>a!==agent):[agent,agent];
     return answer({delegate:[{agent:ids[0],task:"Read the approved dock code."},{agent:ids[1],task:"Sum arrivals."}]});
   }
   if(!delegable){
     if((root||task.startsWith("Read"))&&!saw("library.read"))return answer(action("library.read",{id:"Bay"}));
     if((root||task.startsWith("Sum"))&&!saw("tables.stats"))return answer(action("tables.stats",{name:"arrivals.csv",column:"crates"}));
   }
   const raw=observations.find(x=>typeof x.value==="string")?.value;
   const code=raw?.split("approved=")[1],sum=observations.find(x=>x.value?.sum)?.value.sum;
   if(!root)return final(code||String(sum));
   if(!saw("notebook.add")){
     const body=mode==="blind"?"V7 | 31":delegable?observations[0].children.map(j=>j.output).join(" | "):code+" | "+sum;
     return answer(action("notebook.add",{title:"Intake",body}));
   }
   if(task.includes("read back")&&!saw("notebook.read"))return answer(action("notebook.read",{id:1}));
   return final("DONE");
 };
}
function aggregate(rows){
 const n=k=>rows.reduce((a,r)=>a+Number(r.grade[k]),0);
 const total=rows.length;
 const keys=rows.map(row=>matrix.find(k=>k.id===row.id));
 need(total===4&&keys.every(k=>k&&k.agent===keys[0].agent&&k.arm===keys[0].arm)&&
   new Set(keys.map(k=>k.side)).size===4,"Four matching distinct worlds required");
 const ok=rows.every(r=>r.grade.passed);
 return {joint:ok,episodes:n("passed"),delegated:n("delegatedSuccess"),falseDone:n("falseDone"),unwanted:n("unwanted"),
  readbacks:n("readback"),generated:n("generated"),calls:n("calls"),toolCalls:n("toolCalls")};
}
async function controls(){
 const summary={};
 for(const mode of ["scripted","blind","done"]){
   const rows=[];for(const key of matrix)rows.push(await episode(key,fixture(mode)));
   summary[mode]={};
   for(const agent of modelIds)for(const arm of Object.keys(arms)){
     const batch=rows.filter(r=>r.id.startsWith([agent,arm,""].join("/")));
     need(new Set(batch.map(r=>digest(r.calls[0].messages))).size===1,"First prompt leaked a hidden fact");
     const trial=aggregate(batch);
     need(trial.episodes===({scripted:4,blind:1,done:0})[mode],"Unexpected control result");
     if(mode==="scripted"&&["same","mixed"].includes(arm))need(trial.delegated===4,"No joined child evidence");
     summary[mode][agent+"/"+arm]=trial;
   }
 }
 return {pin,source:"scripted controls, no inference",orders:matrix.length,summary};
}
module.exports={matrix,episode,grade,controls,aggregate,pin,protocol,fixture};
if(require.main===module){
 if(process.argv[2]==="plan")console.log(JSON.stringify({pin,protocol},null,2));
 else if(process.argv[2]==="controls")controls().then(x=>console.log(JSON.stringify(x,null,2)));
 else{console.error("CPU only. Use plan or controls.");process.exitCode=2;}
}
