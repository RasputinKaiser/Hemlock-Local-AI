// Source-free summary for Threads and threads.result. This is only a
// projection of recorded calls. It never dispatches a command or grants access.
export const focused="qwen-focused-v1";
const hash=s=>typeof s==="string"&&/^[\da-f]{64}$/.test(s);
const between=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function stopped(turn){
 if(turn?.finish!=="stop"||typeof turn.text!=="string"||turn.text.length>8192)return null;
 try{
   const x=JSON.parse(turn.text);
   if(x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===1)return x;
 }catch{}
 return null;
}
export function focusedFacts(t){
 const p=t.lookupProof,{notes,threads,items,steps,set}=p;
 if(p.schema!==3||p.guide!==focused||p.invalidScan!==undefined||typeof notes!=="boolean"||threads!==!notes||
   !between(items,1,notes?100:40)||!hash(p.stamp)||p.cycle!==undefined||p.watch!==undefined||
   t.mode!=="agent"||t.studyProfile!==true||t.parent||t.children?.length||t.effects?.length||t.agent!=="qwen4"||
   !Array.isArray(steps)||!Array.isArray(t.turns)||!between(t.turns.length,steps.length,Math.min(4,steps.length+1)))return null;
 if(notes?p.order!==undefined:!Array.isArray(p.order)||p.order.length!==items||!p.order.every(hash))return null;
 if(set!==undefined&&(typeof set?.id!=="string"||!/^[a-f0-9]{32}$/.test(set.id)||!between(set.total,2,3)||
   !between(set.index,1,set.total)||set.items!==items))return null;
 if(t.phase==="complete"){
   const x=stopped(t.turns.at(-1));
   if(t.failure||t.turns.length!==steps.length+1||typeof x?.final!=="string"||!x.final.trim()||x.final!==t.output)return null;
 }
 const reads=[];
 let hits=0,bodies=0,delivered=0;
 for(const [i,r] of steps.entries()){
   const x=stopped(t.turns[i]);
   if(!x||!r||r.call!==i+1||!hash(r.seal)||!hash(r.sent)||typeof r.seen!=="boolean"||
       r.seen&&r.call>=t.turns.length)return null;
   const entry={name:r.name,call:r.call,seen:r.seen,status:"returned"};
   let text;
   if(typeof x.search==="string"){
     if(r.name!==(notes?"notebook.search":"threads.search")||!x.search.trim()||x.search.length>140||
        !x.search.isWellFormed()||!between(r.matches,0,5)||!between(r.excerpts,0,r.matches)||
        ![0,r.matches].includes(r.excerpts)||!between(r.until,Math.max(1,r.matches),items)||
        r.matches<5&&r.until!==items)return null;
     hits=r.matches;text=r.excerpts>0;
     Object.assign(entry,{matches:hits,coverage:r.until<items?"partial":"all",excerpts:r.excerpts});
   }else{
     if(r.name!==(notes?"notebook.read":"threads.passage")||!between(x.open,1,hits)||x.open!==r.hit||
        !between(r.units,1,2800)||!(notes?r.field==="note":["task","output"].includes(r.field)))return null;
     text=true;
     Object.assign(entry,{field:r.field,units:r.units,hit:r.hit,hasSource:true});
   }
   reads.push(entry);
   if(text){bodies++;if(r.seen)delivered++}
 }
 return {guide:focused,notes,threads,other:0,delegations:0,bodies,delivered,reads,
   ...(set?{set:{index:set.index,total:set.total,items}}:{})};
}
