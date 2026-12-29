"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),{spawnSync}=require("node:child_process"),path=require("node:path");
const {protocol,collect,replay,engines}=require("./format.cjs");
const {digest}=require("./host/desktop_actions.cjs");
async function simulation(engine){
 const p=protocol(engine),records={};
 const who={agent:p.runtime.agent,pid:37};
 const mock={remaining:()=>120000,async ask(arm,messages,remainingMs,prepare=false){
   const result={...who,arm,loadMs:prepare?15:0,verifyMs:prepare?5:0};
   if(prepare)return result;
   assert.equal(remainingMs>0,true);
   return {...result,text:'{"final":"DONE"}',finish:"stop",elapsedMs:0,promptTokens:150,outputTokens:6};
 }};
 await collect(p,mock,(name,value)=>{records[name]=value;});
 return {p,prep:records["prepared.json"],rows:p.order.map((_,i)=>records["episode-"+i+".json"])};
}
test("Read-only controller requires the exact optional template, or reports its absence",()=>{
 const r=spawnSync(process.env.HEMLOCK_TEST_PYTHON || (process.platform==="win32"?"python":"python3"),["-I","-B","-S",path.join(__dirname,"typed_runtime.py"),"--offline"],
   {env:{...process.env,CUDA_VISIBLE_DEVICES:"-1"},encoding:"utf8",windowsHide:true});
 if(!require("node:fs").existsSync(path.resolve(__dirname,"../../../benchmarks/cedar-maple-win-final-dec17/final-only.jinja"))){
   assert.equal(r.status,2);assert.deepEqual(JSON.parse(r.stdout),{stage:"blocked",error:"Missing or redirected final-only.jinja"});
   return;
 }
 assert.equal(r.status,0,r.stdout+r.stderr);
 assert.deepEqual(JSON.parse(r.stdout).config,engines.map(k=>protocol(k).runtime));
});
test("All request variants use the same prompts, balanced order, stop rules and unchanged parent",async()=>{
 const pins=[];
 for(const engine of engines){
   const {p,prep,rows}=await simulation(engine);
   pins.push(digest(p));assert.equal(new Set(p.order.map(k=>k.id)).size,24);
   assert.equal(p.order.filter(k=>k.arm==="open"&&k.block===0).length,6);
   const observed=replay(p,prep,rows);
   for(const e of rows.filter(x=>x.trial.arm==="open")){
     const pair=rows.find(x=>x.trial.arm==="object"&&x.trial.key.id===e.trial.key.id);
     assert.deepEqual(pair.calls[0].messages,e.calls[0].messages);
   }
   for(const arm of ["open","object"]){
     assert.equal(observed[arm].episodes,0);assert.equal(observed[arm].falseDone,12);
   }
 }
 assert.equal(new Set(pins).size,4);
});
test("No silent request substitution or credit for changed runtime, state, transcript or missing rows",async()=>{
 const {p,prep,rows}=await simulation("liquid3");
 for(const patch of [
   r=>r[0].calls[0].r.arm="wrong",r=>r[0].calls[0].r.pid++,r=>r[0].calls[0].messages[1].content="Other",
   r=>r[2].calls[0].r.text="changed",r=>r[1].grade.state="wrong",r=>r.pop(),r=>r.reverse()
 ]){
   const changed=structuredClone(rows);patch(changed);assert.throws(()=>replay(p,prep,changed));
 }
});
