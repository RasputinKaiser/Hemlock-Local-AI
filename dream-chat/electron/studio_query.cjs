'use strict';
// Non-interactive command-line reader. No fallback to another registry action.
const archive=require('./edit_evidence.cjs');
const forecast=require('./edit_forecast.cjs');
const forms={...require('./studio.cjs').forms,...require('./boundary.cjs').forms,...archive.forms,...forecast.forms};
const {readJSON}=require('./desktop_actions.cjs');
const {interact}=require('./lab_workspace.cjs');
function query(raw){
 try{
  const q=readJSON(raw,4096);if(q.command!=='model.spanCheck'&&Buffer.byteLength(raw)>1024)throw Error();
  if(!Object.hasOwn(forms,q.command))throw Error();
  const task={id:'local-study-reader',permissions:q.command===forecast.key?[...forecast.grant]:[Object.hasOwn(archive.forms,q.command)?'readEditStudy':'readWeights']};
  return interact({data:{events:[]}},q,task);
 }catch{return {ok:false,code:'INVALID_INPUT',value:null}}
}
if(require.main===module){
 const parts=[];let n=0;
 process.stdin.on('data',d=>{n+=d.length;if(n<=4096)parts.push(d)});
 process.stdin.on('end',()=>{
  const result=query(n<=4096&&process.argv.length===2?Buffer.concat(parts).toString('utf8'):'');
  process.stdout.write(JSON.stringify(result)+'\n');if(!result.ok)process.exitCode=2;
 });
}
module.exports={query};
