import {taskOutcome} from "./taskOutcome.js";

// The group ID is local navigation only. Never infer a common load from
// adjacent timestamps or identical agent names.
export function groupId(t){
 return t?.lookupProof?.set&&taskOutcome(t).lookup?.set?t.lookupProof.set.id:null;
}
export function questionStats(tasks){
 const rows=tasks.map(t=>({t,r:taskOutcome(t)}));
 const first=rows[0],record=first?.r.lookup?.set;
 if(!record)return null;
 const positions=new Set(),jobs=new Set();
 for(const {t,r} of rows){
   const s=r.lookup?.set;
   if(!s||r.lookup.guide!==first.r.lookup.guide||t.lookupProof.set.id!==first.t.lookupProof.set.id||s.total!==record.total||
     s.items!==record.items||r.lookup.notes!==first.r.lookup.notes||jobs.has(t.id)||positions.has(s.index))return null;
   positions.add(s.index);jobs.add(t.id);
 }
 const finished=rows.filter(x=>x.r.phase!=="pending").length;
 const calls=rows.reduce((n,x)=>n+x.t.turns.length,0),total=record.total;
 const withText=rows.filter(x=>x.r.lookup.delivered>0).length;
 const proof=first.t.sessions?.[0];
 const shared=finished===total&&proof?.status==="released"&&/^[a-f0-9]{32}$/.test(proof.id)&&
   /^[a-f0-9]{64}$/.test(proof.hash)&&proof.calls===calls&&rows.every(({t,r})=>{
     const session=t.sessions?.[0];
     return t.fixture!==true&&t.sessions?.length===1&&r.session==="released"&&t.turns.length>0&&
        session.id===proof.id&&session.hash===proof.hash&&session.calls===calls;
   });
 const timings=shared&&rows.every(({r})=>r.timing?.loadMs!=null&&r.timing?.verifyMs!=null&&r.timing?.elapsedMs!=null);
 const sum=key=>timings?rows.reduce((n,x)=>n+x.r.timing[key],0):null;
 return {finished,total,withText,calls,shared:!!shared,items:record.items,notes:first.r.lookup.notes,
   complete:rows.length===total,verifyMs:sum("verifyMs"),loadMs:sum("loadMs"),elapsedMs:sum("elapsedMs")};
}
export function blocks(tasks){
 const answer=[],groups=new Map();
 for(const task of tasks){
   const id=groupId(task);
   if(!id){answer.push({task});continue}
   if(!groups.has(id)){
     const entry={id,members:[]};
     groups.set(id,entry);answer.push(entry);
   }
   groups.get(id).members.push(task);
 }
 for(const entry of groups.values())entry.members.sort((a,b)=>a.lookupProof.set.index-b.lookupProof.set.index);
 return answer;
}
