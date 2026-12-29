'use strict';
// No caller-supplied executable, model, CLI, environment override or fallback.
// Called solely from existing, approved entry points. No startup hardware probes.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const py='C:\\Python314\\python.exe';
const pins=Object.freeze({
  'python.exe':'467014615a5255aca450ae88100dd2caf887da87657f00e3c2171ec44a685aec',
  'python314.dll':'f1722bd369d79fecbc85f3ed2790c30c330b9413fd74332f95b086e60dfacc2a',
  'lab_service.py':'4d12facf8398f254e9acf42dfd94894229ea2f81459d3211049a5e59b890a66c',
  'lab_models.json':'64b72cec5ce30d44198e21da44f12864cfeb7a8c931435aa962d94dceec475b7'
});
function environment(env){
 if(env.CUDA_VISIBLE_DEVICES!==undefined&&env.CUDA_VISIBLE_DEVICES!=='0')throw Error('Local inference disabled by caller');
 if(env.CEDAR_GPU_DEADLINE)throw Error('Already inside a reserved compute window');
}
function check(name){
 const p=path.join(name.startsWith('python')?path.dirname(py):__dirname,name);
 const st=fs.lstatSync(p);
 if(st.isSymbolicLink()||!st.isFile()||st.nlink!==1||st.size>10000000||path.relative(p,fs.realpathSync.native(p))||
   crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')!==pins[name])throw Error('Pinned local runtime changed');
}
function python(scope){
 if(!['inspect','guarded'].includes(scope))throw Error('Unsupported local scope');
 if(scope==='guarded')environment(process.env);
 check('python.exe');check('python314.dll');
 if(scope==='guarded'){check('lab_service.py');check('lab_models.json');}
 return py;
}
module.exports=Object.freeze({python,environment});
