import {focused,focusedFacts} from "./focusedFacts.js";
import {readCycle} from "./readCycles.js";
import {withReturns} from "./readReturns.js";

// Same projection in Threads and threads.result. Keep source identifiers,
// queries, arguments, excerpts and local fingerprints out of this summary.
const lookups=["notebook.search","notebook.list","notebook.read","threads.list","threads.search","threads.passage","threads.read"];
const text=new Set(["notebook.read","threads.passage","threads.read"]);
const search=new Set(["notebook.search","threads.search"]);
const type=(v,max)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
export const category=k=>k===null?"delegation":lookups.includes(k)?k:"other";
const recordId=id=>typeof id==="string"&&id.length>0&&id.length<=128&&id.isWellFormed()&&!/[\x00-\x1f]/.test(id);
const validStamp=s=>typeof s==="string"&&/^[\da-f]{64}$/.test(s);
// Coverage describes one call only. A final page can be empty even if
// the model saw a full page of matches immediately beforehand.
function coverage(r,input,group){
 const s=r.scan;
 if(!s||!validStamp(s.stamp)||!validStamp(s.seal)||Object.keys(s).length!==5||
    !type(s.items,r.name==="notebook.search"?100:40)||group&&group.items!==s.items||
    !type(s.from,s.items)||!type(s.until,s.items)||s.from>s.until||
    s.items&&s.from===s.until||s.until<s.items&&r.matches!==5||s.until-s.from<r.matches||
    typeof input?.query!=="string"||input.query.length>140||!input.query.isWellFormed()||!input.query.trim()||
    Object.keys(input).some(k=>k!=="query"&&k!=="offset")||s.from!==(Object.hasOwn(input,"offset")?input.offset:0))return null;
 return s.items===0?"empty":s.from===0&&s.until===s.items?"all":"partial";
}
function pointer(r,input){
 const p=r.source;
 if(!p||p.id!==input?.id||p.offset!==(input.offset??0))return false;
 const note=r.name==="notebook.read";
 return (note?type(p.id,100)&&p.id>0&&p.field==="body":
     recordId(p.id)&&
     p.field===input.field&&["task","output"].includes(p.field))&&
   type(p.offset,8192)&&p.offset+r.units<=8192&&validStamp(p.stamp);
}
// Corroborate the recorded shape against saved, stopped turns. This is a
// consistency check only, never a second command parser or a dispatch path.
function stopped(turn){
 if(turn?.finish!=="stop"||typeof turn.text!=="string"||turn.text.length>8192)return null;
 try{return JSON.parse(turn.text)}catch{return null}
}
export function lookupFacts(t){return withReturns(t,project(t))}
function project(t){
 const p=t?.lookupProof;
 if(p?.schema===3||p?.guide===focused)return focusedFacts(t);
 if(![1,2].includes(p?.schema)||typeof p.notes!=="boolean"||typeof p.threads!=="boolean"||!p.notes&&!p.threads||
    !Array.isArray(t.turns)||!Array.isArray(p.steps)||t.turns.length>8||p.steps.length>t.turns.length||
    t.turns.length>p.steps.length+1||t.turns.some(v=>!v||typeof v.text!=="string")||
    !(t.mode==="agent"||!t.mode&&t.parent))return null;
 if(t.phase==="complete"){
   const last=stopped(t.turns.at(-1));
   if(t.failure||p.steps.length+1!==t.turns.length||!last||Object.keys(last).length!==1||
      typeof last.final!=="string"||!last.final.trim()||last.final!==t.output)return null;
 }
 if(p.invalidScan!==undefined||p.watch!==undefined&&p.watch!==true)return null;
 if(p.guide!==undefined&&(p.guide!=="qwen-lookup-v1"||p.schema!==2||t.agent!=="qwen4"||
    t.mode!=="agent"||!!t.parent||t.studyProfile!==true||p.notes===p.threads||
    t.children?.length||t.effects?.length||p.steps.some(s=>s?.name==="delegation")))return null;
 const group=p.set;
 if(group!==undefined&&(!p.guide||typeof group?.id!=="string"||!/^[0-9a-f]{32}$/.test(group.id)||
    ![2,3].includes(group.total)||!type(group.index,group.total)||group.index<1||
    !type(group.items,p.notes?100:40)||group.items<1))return null;
 const turns=[],reads=[];
 let bodies=0,delivered=0,other=0,delegations=0;
 for(const [i,r] of p.steps.entries()){
   const turn=stopped(t.turns[i]);
   turns.push(turn);
   if(!turn||!r||r.call!==i+1||typeof r.seen!=="boolean"||r.seen&&r.call>=t.turns.length)return null;
   if(r.replyIsId!==undefined&&(r.replyIsId!==true||!search.has(r.name)||!r.seen||r.status!=="returned"||
     !r.matches||t.phase!=="complete"||p.schema!==2))return null;
   if(r.scan!==undefined&&(p.schema!==2||!search.has(r.name)||r.status!=="returned"))return null;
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
     if(r.scan!==undefined){
       const scope=coverage(r,turn.input,group);
       if(!scope)return null;
       read.coverage=scope;
     }
     if(r.replyIsId)read.replyIsId=true;
   }else if(r.status==="returned"&&text.has(r.name)){
     if(!type(r.units,8192)||!r.units||r.matches!==undefined)return null;
     read.units=r.units;
     if(r.name!=="threads.read"){
       if(!pointer(r,turn.input))return null;
       read.hasSource=true;
       read.field=r.source.field;
     }else if(p.schema===2){
       const q=r.source;
       if(!q||q.field!=="preview"||!recordId(q.id)||q.id!==turn.input?.id||Object.keys(turn.input).length!==1||
          !type(q.requestUnits,8192)||!q.requestUnits||!type(q.replyUnits,1000)||q.requestUnits+q.replyUnits!==r.units||
          !validStamp(q.stamp))return null;
       Object.assign(read,{hasSource:true,field:q.field,requestUnits:q.requestUnits,replyUnits:q.replyUnits});
     }else if(r.source!==undefined)return null;
     bodies++;
     if(r.seen)delivered++;
   }else if(hasData)return null;
   reads.push(read);
 }
 const cycle=readCycle(t,turns);
 if(p.cycle!==undefined&&!cycle)return null;
 return {notes:p.notes,threads:p.threads,other,delegations,bodies,delivered,reads,
    ...(group?{set:{index:group.index,total:group.total,items:group.items}}:{}),
    ...(p.guide?{guide:p.guide}:{}),...(cycle?{cycle}:{}),...(p.watch?{pauseEnabled:true}:{})};
}
