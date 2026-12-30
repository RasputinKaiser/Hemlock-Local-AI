// Scoped to the interactive desktop. Never infer a loop from words in a
// report. Multi-step cycles need three copies of the entire sequence.
const allowed=new Set(["desktop.inspect","desktop.list","notebook.search","notebook.read","notebook.list",
 "threads.list","threads.read","threads.search","threads.passage"]);
export function readKey(command,input){
 if(!allowed.has(command)||!input||Array.isArray(input)||typeof input!=="object")return null;
 const keys=Object.keys(input).sort();
 if(keys.some(k=>!["string","number","boolean"].includes(typeof input[k])&&input[k]!==null||
   typeof input[k]==="number"&&!Number.isFinite(input[k])))return null;
 return JSON.stringify([command,keys.map(k=>[k,input[k]])]);
}
export function cycleLength(history){
 for(const width of [1,2]){
   const n=width*3,start=history.length-n;
   if(start>=0&&history.slice(start).every((k,i)=>k&&k===history[start+i%width]))return width;
 }
 return 0;
}
export function readCycle(t,turns){
 const p=t?.lookupProof,r=p?.cycle;
 if(!r||p.schema!==2||![1,2].includes(r.width)||!Number.isInteger(r.end)||r.end>8||
   r.end>p.steps.length||typeof r.paused!=="boolean"||r.paused&&(!p.watch||r.end>=8))return null;
 const start=r.end-3*r.width;
 if(start<0)return null;
 const window=turns.slice(start,r.end);
 if(window.length!==3*r.width)return null;
 const keys=window.map(v=>readKey(v?.command,v?.input));
 for(const [i,k] of keys.entries()){
   const row=p.steps[start+i],first=p.steps[start+i%r.width];
   if(!k||k!==keys[i%r.width]||!["failed","returned"].includes(row.status)||
     row.status!==first.status||row.matches!==first.matches||row.units!==first.units||
     row.source?.stamp!==first.source?.stamp||i+1<keys.length&&!row.seen)return null;
 }
 if(r.width===2&&keys[0]===keys[1])return null;
 return {first:start+1,last:r.end,tools:window.slice(0,r.width).map(x=>x.command),paused:r.paused};
}
