// Same projection in Threads and threads.result. Keep source identifiers,
// queries, arguments, excerpts and local fingerprints out of this summary.
const lookups=["notebook.search","notebook.list","notebook.read","threads.list","threads.search","threads.passage","threads.read"];
const text=new Set(["notebook.read","threads.passage","threads.read"]);
const search=new Set(["notebook.search","threads.search"]);
const type=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
export const category=k=>k===null?"delegation":lookups.includes(k)?k:"other";
function pointer(r,input){
 const p=r.source;
 if(!p||p.id!==input?.id||p.offset!==(input.offset??0))return false;
 const note=r.name==="notebook.read";
 return (note?type(p.id,100)&&p.id>0&&p.field==="body":
     typeof p.id==="string"&&p.id.length>0&&p.id.length<=128&&p.id.isWellFormed()&&!/[\x00-\x1f]/.test(p.id)&&
     p.field===input.field&&["task","output"].includes(p.field))&&
   type(p.offset,8192)&&p.offset+r.units<=8192&&typeof p.stamp==="string"&&/^[\da-f]{64}$/.test(p.stamp);
}
// Corroborate the recorded shape against saved, stopped turns. This is a
// consistency check only, never a second command parser or a dispatch path.
function stopped(turn){
 if(turn?.finish!=="stop"||typeof turn.text!=="string"||turn.text.length>8192)return null;
 try{return JSON.parse(turn.text)}catch{return null}
}
export function lookupFacts(t){
 const p=t?.lookupProof;
 if(p?.schema!==1||typeof p.notes!=="boolean"||typeof p.threads!=="boolean"||!p.notes&&!p.threads||
    !Array.isArray(t.turns)||!Array.isArray(p.steps)||t.turns.length>8||p.steps.length>t.turns.length||
    t.turns.length>p.steps.length+1||t.turns.some(v=>!v||typeof v.text!=="string")||
    !(t.mode==="agent"||!t.mode&&t.parent))return null;
 if(t.phase==="complete"){
   const last=stopped(t.turns.at(-1));
   if(t.failure||p.steps.length+1!==t.turns.length||!last||Object.keys(last).length!==1||
      typeof last.final!=="string"||!last.final.trim()||last.final!==t.output)return null;
 }
 const reads=[];
 let bodies=0,delivered=0,other=0,delegations=0;
 for(const [i,r] of p.steps.entries()){
   const turn=stopped(t.turns[i]);
   if(!turn||!r||r.call!==i+1||typeof r.seen!=="boolean"||r.seen&&r.call>=t.turns.length)return null;
   const hasData=r.source!==undefined||r.units!==undefined||r.matches!==undefined;
   if(r.name==="delegation"){
     if(hasData||!Array.isArray(turn.delegate)||Object.keys(turn).length!==1||r.status!==undefined)return null;
     delegations++;continue;
   }
   if(typeof turn.command!=="string"||!Object.hasOwn(turn,"input")||Object.keys(turn).length!==2||
      r.name!==category(turn.command)||!["returned","failed","preview"].includes(r.status))return null;
   if(r.name==="other"){if(hasData)return null;other++;continue;}
   if(!(r.name.startsWith("threads.")?p.threads:p.notes))return null;
   const read={name:r.name,call:r.call,status:r.status,seen:r.seen};
   if(r.status==="returned"&&search.has(r.name)){
     if(!type(r.matches,5)||r.units!==undefined||r.source!==undefined)return null;
     read.matches=r.matches;
   }else if(r.status==="returned"&&text.has(r.name)){
     if(!type(r.units,8192)||!r.units||r.matches!==undefined)return null;
     read.units=r.units;
     if(r.name!=="threads.read"){
       if(!pointer(r,turn.input))return null;
       read.hasSource=true;
       read.field=r.source.field;
     }else if(r.source!==undefined)return null;
     bodies++;
     if(r.seen)delivered++;
   }else if(hasData)return null;
   reads.push(read);
 }
 return {notes:p.notes,threads:p.threads,other,delegations,bodies,delivered,reads};
}
