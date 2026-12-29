"use strict";
// This records only the infrastructure failure. There is deliberately no
// conversion of a partial attempt to a finalized run, even if all calls exist.
const fs=require("node:fs"),path=require("node:path");
const {OUT}=require("../electron/lab_client.cjs");
const {read,eq,need,sha}=require("./v2_evidence.cjs");
const roster="63a3ce65cddebf3eb307aa79dedef5b7fe9a7b51d5dd346ce0fff3aea4899c42";
function rejected(root=OUT){
 const file=require('../electron/frozen_assets.cjs').file('study/excluded_v2.json');
 const raw=fs.readFileSync(file);
 need(sha(raw)===roster,"Unexpected exclusion list");
 const {id,files}=JSON.parse(raw),d=path.join(root,id),s=fs.lstatSync(d);
 need(s.isDirectory()&&!s.isSymbolicLink()&&!path.relative(d,fs.realpathSync.native(d)),"Invalid excluded folder");
 const keys=Object.keys(files);
 need(keys.length===25&&!keys.includes("team-final.json")&&eq(fs.readdirSync(d).sort(),keys.sort()),"Changed excluded roster");
 for(const k of keys){
   const file=path.join(d,k),stat=fs.lstatSync(file);
   need(stat.isFile()&&stat.nlink===1&&stat.size<1024*1024&&!stat.isSymbolicLink()&&!path.relative(file,fs.realpathSync.native(file))&&sha(fs.readFileSync(file))===files[k],"Changed excluded receipt");
 }
 const h=read(d,"gpu-health.json").value,i=read(d,"interrupted.json").value;
 need(h.exitCode===1&&h.diskFreeGiB<24&&h.events?.length===0&&i.reason==="Lease or release failure","Unexpected stop condition");
 return {id,roster,kind:"excluded",name:"Qwen · child brief follow-up",modelCalls:h.calls,attemptedFiles:keys.length,
    status:"Unscored",reason:"Disk space at release was "+h.diskFreeGiB+" GiB. The local minimum is 24 GiB.",
    health:files["gpu-health.json"],exit:h.exitCode};
}
module.exports={rejected};
if(require.main===module)console.log(JSON.stringify(rejected(),null,2));
