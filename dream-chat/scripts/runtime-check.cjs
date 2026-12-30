'use strict';
// Compare version metadata before invoking a desktop runner. This reads no
// dependency code, starts no installer and cannot by itself attest binaries.
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const direct=['electron','vite','concurrently'];
const monitored=[...direct,'semver','shell-quote','source-map-js','undici'];
const remedy='Close this checkout of Hemlock, run npm ci in dream-chat, then try again.';

function inspect(deps,packages,installed,dist){
  const problems=[];
  for(const name of monitored){
    const lock=packages['node_modules/'+name],expected=lock?.version;
    const actual=installed(name);
    if(typeof expected!=='string'||!/^\d+\.\d+\.\d+$/.test(expected)||
       (direct.includes(name)&&deps[name]!==expected)||
       (actual!==expected&&!(actual===null&&lock.optional===true&&!direct.includes(name)))){
      problems.push({name,expected:expected??null,installed:actual});
    }
  }
  // On first use Electron downloads the archive on demand. Only a known
  // different version is stale here. The actual process is checked at launch.
  if(dist!==null&&dist!==deps.electron)
    problems.push({name:'Electron binary',expected:deps.electron,installed:dist});
  return {ok:!problems.length,problems,electron:deps.electron,dist};
}
function status(){
  const base=path.join(root,'node_modules');
  const deps=require('../package.json').dependencies;
  let packages={};
  try{packages=JSON.parse(fs.readFileSync(path.join(root,'package-lock.json'),'utf8')).packages||{}}
  catch{/* Absent or damaged lockfiles need repair before launch. */}
  function installed(name){
    try{return JSON.parse(fs.readFileSync(path.join(base,name,'package.json'),'utf8')).version||'invalid'}
    catch(e){return e.code==='ENOENT'?null:'unreadable'}
  }
  let version=null;
  try{version=fs.readFileSync(path.join(base,'electron','dist','version'),'utf8').trim().replace(/^v/,'')}
  catch(e){if(e.code!=='ENOENT')version='unreadable'}
  return inspect(deps,packages,installed,version);
}
function assertElectron(version){
  if(version!==require('../package.json').dependencies.electron)
    throw Error('This Electron version differs from the one selected for HemlockOS. '+remedy);
}
if(require.main===module){
  const result=status();
  if(!result.ok){
    console.error('Hemlock runtime mismatch: '+result.problems.map(p=>p.name).join(', ')+'. '+remedy);
    process.exitCode=1;
  }else console.log('Hemlock runtime packages match the lockfile. Electron '+result.electron+'.');
}
module.exports={inspect,status,assertElectron};
