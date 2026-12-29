"use strict";
const fs=require("node:fs"),path=require("node:path"),{createHash}=require("node:crypto");
const {play,plan,score,audit}=require("./study.cjs");
const {digest}=require("./host/desktop_actions.cjs");
const {runPanel,append,MODELS}=require("../electron/lab_client.cjs");
const fixed="68a263e95aa497fa36e70673bbee3864f9b6d947f772d123798e6a931984299f";
const sha=file=>createHash("sha256").update(fs.readFileSync(path.join(__dirname,file))).digest("hex");
const pins=Object.fromEntries(["study.cjs","host/desktop_actions.cjs","host/agent_panel.cjs","host/lab_models.json",
  "host/physics_sandbox.cjs","../electron/lab_service.py","../electron/lab_client.cjs","measure.cjs","PROTOCOL.md"].map(f=>[f,sha(f)]));
const freeze={identity:plan.identity,order:["qwen4","liquid3","maple"],seed:73021,pins,policy:plan.policy,caps:plan.caps,
   tasks:plan.order.map(t=>t.id),entry:"8 open tasks per model then development crossover while runway permits",
   capSeconds:600,stopBeforeNextMs:35000,score:"All 48 per model required. Joint success in both worlds by family."};
async function measure({run,service,emit,deadline}){
  append(run.dir,"study-plan.json",freeze);
  for(const agent of freeze.order){
    if(deadline*1000-Date.now()<60000)break;
    const prep=await service.ask(agent,[],128,90000,true);
    const rows=[],keys=plan.order.filter(x=>x.agent===agent);
    const deployed=JSON.parse(fs.readFileSync(path.join(run.dir,agent+".json"),"utf8"));
    const loadMs=prep.loadMs||deployed.calls[0].loadMs;
    for(const key of keys){
      if(deadline*1000-Date.now()<freeze.stopBeforeNextMs)break;
      const calls=[];
      const row=await play(key,async(messages,policy,remainingMs)=>{
        if(remainingMs<=0)throw Error("Episode budget exhausted");
        const start=Date.now(),r=await service.ask(agent,messages,policy.max_tokens,remainingMs);
        const {agent:actual,pid,loadMs,verifyMs,...turn}=r;
        if(actual!==agent||pid!==prep.pid||loadMs||verifyMs)throw Error("Unexpected runtime change");
        calls.push({messages,pid,queued:start,returned:Date.now(),...turn});
        return {request:digest(messages),...turn};
      });
      const grade=score(key,row);
      append(run.dir,"study-"+agent+"-"+rows.length+".json",{key,row,calls,grade});
      rows.push(row);
      if(rows.length%6===0)emit({stage:"study",agent,done:rows.length,remaining:deadline-Math.ceil(Date.now()/1000)});
    }
    if(rows.length!==keys.length)break;
    const batch={agent,identity:plan.identity,modelPin:digest(MODELS[agent]),kind:"reported-local",
      run:{runtime:MODELS[agent].backend,loadMs,seed:freeze.seed,cold:false,sourceSha256:pins["../electron/lab_service.py"]},rows};
    append(run.dir,"batch-"+agent+".json",batch);
    append(run.dir,"audit-"+agent+".json",audit(batch));
  }
}
const pin=digest(freeze);
if(require.main===module){
  if(process.argv[2]==="plan")console.log(JSON.stringify({pin,freeze},null,2));
  else if(process.argv[2]==="--confirm-local-gpu"&&process.argv[3]===pin&&plan.identity===fixed){
    const controller=new AbortController();
    process.on("SIGINT",()=>controller.abort());
    runPanel(x=>{if(x.stage!=="generating")console.log(JSON.stringify(x));},controller.signal,measure)
      .then(r=>console.log(JSON.stringify({id:r.id,summary:r.results.map(x=>[x.agent,x.passed])})))
      .catch(e=>{console.error(e.message);process.exitCode=2;});
  }else{console.error("Use plan or --confirm-local-gpu PLAN_HASH");process.exitCode=2;}
}
module.exports={pin,freeze};
