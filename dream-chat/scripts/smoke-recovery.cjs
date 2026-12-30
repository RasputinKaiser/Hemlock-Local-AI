'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..');
if(!fs.existsSync(path.join(root,'dist-os/os.html')))throw Error('Build HemlockOS before testing recovery');
const env={...process.env,CUDA_VISIBLE_DEVICES:'-1'};
delete env.ELECTRON_RUN_AS_NODE;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'Hemlock-restore-'));
try{
  const checks=[];
  for(const phase of ['interrupt','recover']){
    const r=spawnSync(require('electron'),['--disable-gpu','--disable-background-networking',
      '--disable-domain-reliability',path.join(root,'electron/recovery_check.cjs'),phase,dir],
      {cwd:root,env,encoding:'utf8',timeout:65000,windowsHide:true,maxBuffer:400000});
    if(r.error)throw r.error;
    if(r.status!==0)throw Error(phase+': '+String(r.stderr||r.stdout).slice(-1000));
    const out=r.stdout.split(/\r?\n/).filter(x=>x.startsWith('{"ok":')).map(x=>JSON.parse(x));
    if(out.length!==1||!out[0].ok||out[0].phase!==phase||out[0].inference!==false||
       (phase==='recover'?(out[0].savedFiles!==1||!out[0].failedWrites||!out[0].exitFailures):out[0].savedFiles!==0))
      throw Error('Incomplete '+phase+' result');
    checks.push(...out);
  }
  console.log(JSON.stringify({ok:true,profile:'disposable',checks}));
}finally{
  fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:150});
}
