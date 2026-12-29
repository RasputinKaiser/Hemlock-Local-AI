"use strict";
// A controlled call trace, never a live speed or quality estimate.
const {AgentPool}=require("../electron/agent_pool.cjs");
const {dispatch,newSession}=require("../electron/desktop_actions.cjs");
const assert=require("node:assert/strict");
const {digest}=require("../electron/desktop_actions.cjs");
const models=["qwen4","liquid3","maple"];
const tasks=["Inspect one","Inspect two","Inspect three"];
async function simulate(reuse,turns=3){
 const order=[],calls=[],state=newSession();
 const pool=new AgentPool({reuse,infer:async(agent,msgs)=>{
   order.push(agent);calls.push(digest({agent,msgs}));
   await new Promise(resolve=>setImmediate(resolve));
   const text=JSON.stringify(msgs.length===turns*2?{final:"complete"}:{command:"desktop.inspect",input:{app:"lab"}});
   return {text,elapsedMs:1,outputTokens:16,promptTokens:10,finish:"stop"};
 },execute:x=>dispatch(state,x)});
 models.forEach((agent,i)=>pool.start({agent,task:tasks[i],permissions:[]}));
 const jobs=await pool.wait();
 assert.ok(jobs.every(job=>job.phase==="complete"));
 const attempts=jobs.flatMap(j=>j.turns);
 return {order,total:order.length,starts:order.filter((m,i)=>m!==order[i-1]).length,attempts:digest(calls.sort()),
  maxOvertaken:Math.max(...attempts.map(t=>t.overtaken)),tokens:attempts.reduce((v,t)=>v+t.outputTokens,0)};
}
async function compare(){
 const fifo=await simulate(0),warm=await simulate(2),bound=await simulate(2,8);
 assert.equal(warm.attempts,fifo.attempts);assert.equal(warm.tokens,fifo.tokens);
 assert.ok(warm.starts<fifo.starts&&bound.maxOvertaken<=2);
 return {source:"scripted local reads",measured:"model run segments in a deterministic queue, no inference or timing",fifo,warm,bound};
}
module.exports={compare};
if(require.main===module)compare().then(report=>console.log(JSON.stringify(report,null,2)));
