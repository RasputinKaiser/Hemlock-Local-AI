'use strict';
// Exercise the packaged renderer and IPC in a separate temporary profile.
// Never allow the interactive desktop or local models in this mode.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
if(!fs.existsSync(path.join(root,'dist-os/os.html')))throw Error('Build HemlockOS first with npm run build:os');
const env={...process.env,CUDA_VISIBLE_DEVICES:'-1'};
delete env.ELECTRON_RUN_AS_NODE;
const flags=process.argv.slice(2);
if(flags.length&&(flags.length!==1||flags[0]!=='--forward-only'))throw Error('Use only --forward-only or no arguments');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'Hemlock-access-'));
try{
 const r=spawnSync(require('electron'),['--disable-gpu','--disable-background-networking','--disable-domain-reliability',
   path.join(root,'electron/access_check.cjs'),...flags,temp],{cwd:root,env,timeout:90000,encoding:'utf8',windowsHide:true,maxBuffer:400000});
 if(r.error)throw r.error;
 if(r.status!==0)throw Error('Accessibility workflow failed. '+String(r.stderr||r.stdout).slice(-1000));
 const lines=r.stdout.split(/\r?\n/).filter(x=>x.startsWith('{"ok":')).map(s=>JSON.parse(s));
 if(lines.length!==1||!lines[0].ok||lines[0].inference!==false||lines[0].agent!=='scripted'||
    lines[0].forwardOnly!==!!flags.length||lines[0].profile!=='disposable'||lines[0].versions!==3||lines[0].approvals!==1||
    !lines[0].checks?.includes('versioned replacement and recovery'))throw Error('Missing verification report');
 console.log(JSON.stringify(lines[0]));
}finally{
 fs.rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:150});
}
