'use strict';
// Profile just the host's draft path. JSON length and structuredClone are
// transport proxies. They do not measure Chromium IPC or visible key latency.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
process.env.CUDA_VISIBLE_DEVICES='-1';
const {Station}=require('../electron/station_host.cjs');
const {documentRequest}=require('../electron/workspace_actions.cjs');
const {performance}=require('node:perf_hooks');
const count=30;
const p=(values,f)=>[...values].sort((a,b)=>a-b)[Math.ceil(values.length*f)-1];
const add=values=>values.reduce((a,b)=>a+b,0);

async function measure(files){
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'Hemlock-typing-'));
  const writes=[],turns=[];
  let ticket;
  const receive=packet=>{
    if(!ticket)return;
    const copy=structuredClone(packet);
    const ms=performance.now()-ticket.start;
    ticket.done({copy,ms});ticket=null;
  };
  const setup={profile,notify:receive,notifyDraft:receive,
    training:async()=>({runs:[]}),provider:async()=>assert.fail('Unexpected model call')};
  const host=new Station(setup);
  const write=fs.writeFileSync,sync=fs.fsyncSync;
  let flushes=0;
  try{
    const paragraph='The ferry crossed the river. '.repeat(390);
    for(let i=0;i<files;i++){
      const r=documentRequest(host,'files.write',{name:'text-'+i+'.txt',text:paragraph+i,base:0},'You');
      assert.equal(r.ok,true);
    }
    host.save();
    const baseSize=fs.statSync(host.file).size;
    fs.writeFileSync=function(file,data,...rest){
      if(ticket)writes.push(Buffer.byteLength(data));
      return write.call(fs,file,data,...rest);
    };
    fs.fsyncSync=function(fd){
      if(ticket)flushes++;
      return sync.call(fs,fd);
    };
    for(let i=0;i<count+2;i++){
      const value={name:'my-text.txt',text:'A lamp on the quay. '.repeat(70)+'a'.repeat(i+1),base:0,dirty:true};
      let timer;
      const before=performance.now();
      const answer=new Promise((done,reject)=>{
        timer=setTimeout(()=>reject(Error('No host update')),3000);
        ticket={done,start:before};
      });
      await host.command('draft',{id:'artifact',value});
      const {copy,ms}=await answer;
      clearTimeout(timer);
      assert.deepEqual(copy.drafts[0].value,value);
      assert.equal(copy.kind,'drafts');
      if(i>=2)turns.push({bytes:Buffer.byteLength(JSON.stringify(copy)),ms});
      else{writes.length=0;flushes=0}
    }
    assert.equal(writes.length,count);assert.equal(flushes,count);
    assert.equal(fs.statSync(host.file).size,baseSize);
    const loaded=new Station(setup);
    assert.deepEqual(loaded.drafts,host.drafts);
    assert.equal(loaded.documents.length,files);
    await host.shutdown();
    const closed=new Station(setup);
    assert.deepEqual(closed.drafts,host.drafts);
    const elapsed=turns.map(t=>t.ms);
    return {files,baseSize,updates:count,writes:writes.length,flushes,
      bytesWritten:add(writes),messageJsonBytes:add(turns.map(t=>t.bytes)),
      medianMs:p(elapsed,.5),p95Ms:p(elapsed,.95),recovered:true};
  }finally{
    ticket=null;
    fs.writeFileSync=write;fs.fsyncSync=sync;
    clearTimeout(host.flush);host.enabled=false;
    assert.equal(path.dirname(profile),os.tmpdir());
    assert.match(path.basename(profile),/^Hemlock-typing-[a-zA-Z0-9]{6}$/);
    fs.rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:120});
  }
}
(async()=>{
  const results=[];
  for(const files of [0,64])results.push(await measure(files));
  // Only the number of saved files differs. Compare volume, never wall time.
  assert.equal(results[0].bytesWritten,results[1].bytesWritten);
  assert.equal(results[0].messageJsonBytes,results[1].messageJsonBytes);
  console.log(JSON.stringify({profile:'disposable',inference:false,node:process.version,
    elapsed:'host timer, durable flush and structured clone',results},null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
