// Compare literal request text only within one job. A second request can
// be useful even if its tool response happens to have stayed the same.
const commands=new Set(["notebook.search","notebook.read","notebook.list",
  "threads.search","threads.read","threads.list","threads.passage"]);
function request(t,i){
 const {steps,schema}=t.lookupProof;
 const r=steps[i],turn=t.turns[i];
 if(!r||!commands.has(r.name)||turn?.finish!=="stop"||typeof turn.text!=="string")return null;
 if(schema!==3)return r.status==="returned"?turn.text:null;
 if(r.hit===undefined)return turn.text;
 // A focused hit is relative to the preceding search. Opening "1" twice
 // can address two unrelated records, even on the same immutable snapshot.
 for(let j=i-1;j>=0;j--){
   const search=steps[j];
   if(search?.name==="notebook.search"||search?.name==="threads.search")
     return JSON.stringify([t.turns[j].text,search.sent,turn.text]);
 }
 return null;
}
// Indices into the input are zero-based. Public call numbers start at one.
export function previousCall(i,keyAt){
 const key=keyAt(i);
 if(key!==null)for(let j=i-1;j>=0;j--)if(key===keyAt(j))return j+1;
 return null;
}
export function previousRead(t,i){
 const {steps}=t.lookupProof;
 return previousCall(i,j=>steps[i].name===steps[j]?.name?request(t,j):null);
}
export function withReturns(t,view){
 if(!view)return null;
 const {steps,schema}=t.lookupProof;
 for(const s of view.reads){
   const i=s.call-1,call=previousRead(t,i),r=steps[i],record=r.returnCheck;
   if(record!==undefined&&(schema!==2||!call||record?.call!==call||typeof record.same!=="boolean"||
      typeof record.seal!=="string"||!/^[a-f0-9]{64}$/.test(record.seal)||Object.keys(record).length!==3))return null;
   if(!call)continue;
   const old=steps[call-1];
   const same=schema===3?old.sent===r.sent:record?.same;
   if(same&&(r.units!==old.units||r.matches!==old.matches||r.source?.stamp!==old.source?.stamp||
      r.excerpts!==old.excerpts||r.field!==old.field))return null;
   s.again={call,result:same===undefined?"unknown":same?"same":"changed"};
 }
 return view;
}
