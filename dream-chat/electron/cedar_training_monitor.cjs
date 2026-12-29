"use strict";
const { promises: fs } = require("node:fs");
const path = require("node:path");
const CAP = 256 * 1024;
const STALE_MS = 95_000;
const SPECS = [
  {id:"scratch-250m", title:"Cedar 250M", subtitle:"Scratch pretraining", dir:["cedar-250m-dec17","run"], failure:["cedar-250m-dec17","train.failed"]},
  {id:"sustained-7m", title:"Cedar 7.2M", subtitle:"Native continuation", dir:["native-width-dec17","long-run"], failure:["native-width-dec17","cuda-long.failed"]},
];
const DOMAINS = [
  ["wiki","Wikipedia"],["python","Python"],["stories","Stories"],["cpython","CPython"],
];
function inside(root, p) {
  const rel=path.relative(root,p);
  return rel!=="" && !rel.startsWith(".."+path.sep) && rel!==".." && !path.isAbsolute(rel);
}
const number=(x,max=1e12)=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=max?x:null;
const integer=(x,max)=>{const v=number(x,max);return Number.isSafeInteger(v)?v:null;};
function small(raw) { try { const d=JSON.parse(raw);return d&&typeof d==="object"&&!Array.isArray(d)?d:null; } catch { return null; } }
async function checkedTail(base, parts, cap, {tail=false}={}) {
  if (!base) return null;
  const root=await fs.realpath(base);
  const physical=path.resolve(root,...parts);
  if (!inside(root,physical)) return null;
  let resolved;
  try { resolved=await fs.realpath(physical); }
  catch(e) { if(e.code==="ENOENT"||e.code==="ENOTDIR") return null; throw e; }
  // The run roots and file names are chosen by the host, not the renderer.
  // Reject unexpected junctions or symlinks rather than following them.
  if(path.relative(physical,resolved)!==""||!inside(root,resolved))return null;
  const first=await fs.lstat(resolved);
  if(!first.isFile()||first.isSymbolicLink())return null;
  const handle=await fs.open(resolved,"r");
  try {
    const st=await handle.stat();
    if(!st.isFile()||st.dev!==first.dev||st.ino!==first.ino)return null;
    if(st.size>cap&&!tail)return null;
    const start=tail?Math.max(0,st.size-cap):0;
    const b=Buffer.alloc(st.size-start);
    const {bytesRead}=await handle.read(b,0,b.length,start);
    let raw=b.subarray(0,bytesRead).toString("utf8");
    if(start){const next=raw.indexOf("\n");raw=next<0?"":raw.slice(next+1);}
    return {raw,updatedAt:st.mtimeMs,trimmed:start>0};
  } finally { await handle.close(); }
}
function parseRows(log) {
  const complete=log.raw.endsWith("\n");
  const lines=log.raw.split("\n");
  // Defer a possible partial append until the next poll.
  if(!complete)lines.pop();
  const rows=[];let skipped=0;
  for(const line of lines){
    if(!line.trim())continue;
    const parsed=line.length<=32768?small(line):null;
    if(parsed)rows.push(parsed);else skipped++;
  }
  return {rows,partial:!complete||skipped>0};
}
function thin(xs,n) {
  if(xs.length<=n)return xs;
  return Array.from({length:n},(_,i)=>xs[Math.round(i*(xs.length-1)/(n-1))]);
}
function validation(r) {
 const data=r?.results||r?.data;
 if(!data||typeof data!=="object")return [];
 return DOMAINS.map(([id,label])=>{
   const x=data[id];if(!x||typeof x!=="object")return null;
   const bits=number(x.bpt,100), hit=number(x.top1,1);
   return bits===null?null:{id,label,bits,hit,samples:integer(x.n,10000000)};
 }).filter(Boolean);
}
function summarize(spec, log, manifest, done, failed, now) {
  const {rows,partial}=parseRows(log);
  const header=rows.find(r=>r.event==="start")||manifest||{};
  const max=integer(header.budget_steps??header.steps,1000000);
  const batch=integer(header.batch,4096);
  const ctx=integer(header.context,1000000);
  const total=integer(header.budget_positions,1e12)??(max&&batch&&ctx?max*batch*ctx:null);
  let current=null, saved=null, halted=null, base=null, latest=null;const loss=[];
  for(const r of rows) {
    const step=integer(r.step,1000000);
    if(step===null||(max!==null&&step>max))continue;
    if(r.event==="train"){
      const pos=integer(r.positions??r.token_positions,1e12), sec=number(r.train_seconds??r.training_seconds,1e8);
      const v=number(r.loss,100);
      if(pos===null||sec===null||(total!==null&&pos>total))continue;
      if(!current||step>=current.step){
        current={step,positions:pos,seconds:sec,loss:v,allocatedGiB:number(r.peak_allocated_gib,1024)};
        if(v!==null)loss.push({step,value:v});
      }
    }
    if(r.event==="saved"||r.event==="checkpoint"){
      const positions=integer(r.positions??r.token_positions,1e12);
      if(!saved||step>=saved.step)saved={step,positions};
    }
    if(r.event==="stopped")halted=step;
    if(r.event==="validation"){
      const metrics=validation(r);
      if(metrics.length) {
        if(step===0)base={step,metrics};
        if(!latest||step>=latest.step)latest={step,metrics};
      }
    }
  }
  const doneValid=done?.status==="completed"&&current&&saved&&max!==null&&(done.steps??done.step)===max&&current.step===max&&saved.step===max;
  const fresh=now-log.updatedAt<STALE_MS;
  const observed = doneValid?"complete":failed?"failed":halted!==null&&(!current||halted>=current.step)?"stopped":!current?"starting":fresh?"recent":"stale";
  return {id:spec.id,title:spec.title,subtitle:spec.subtitle,observed,
    parameters:integer(header.parameters??header.params,1e12),context:ctx,targetSteps:max,targetPositions:total,
    current,saved,base,latest,loss:thin(loss,32),updatedAt:log.updatedAt,
    partial:partial||!!log.trimmed,checkedAt:now};
}
async function trainingSnapshot(base, now=Date.now()) {
  const settled=await Promise.allSettled(SPECS.map(async spec=>{
    const log=await checkedTail(base,[...spec.dir,"events.jsonl"],CAP,{tail:true});
    if(!log)return null;
    const [manifest,done,failed]=await Promise.all([
      checkedTail(base,[...spec.dir,"manifest.json"],16384),
      checkedTail(base,[...spec.dir,"done.json"],4096),
      checkedTail(base,spec.failure,4096),
    ]);
    // Ignore a failure note from an older run.
    const liveFail=!!failed&&failed.updatedAt>=log.updatedAt;
    return summarize(spec,log,small(manifest?.raw),small(done?.raw),liveFail,now);
  }));
  return {checkedAt:now,runs:settled.flatMap(x=>x.status==="fulfilled"&&x.value?[x.value]:[]),
    degraded:settled.some(x=>x.status==="rejected")};
}
module.exports={trainingSnapshot,summarize,parseRows,checkedTail};
