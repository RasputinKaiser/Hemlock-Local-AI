'use strict';
// Optional local agent entry. The original session remains the only authority.
// Each task gets its own transcript of data it has already seen. No renderer IPC.
const {types}=require('node:util');
const {createClinicSession}=require('./clinic.cjs');
const {feedback}=require('./repair_feedback.cjs');
function safeAction(q){
 // Invalid requests may include accessors. Do not read their values or toJSON.
 const obj=q?.input;
 if(!obj||typeof obj!=='object'||types.isProxy(obj)||Array.isArray(obj)||
    ![Object.prototype,null].includes(Object.getPrototypeOf(obj)))return null;
 const input=Object.create(null);
 for(const key of Reflect.ownKeys(obj)){
  const d=Object.getOwnPropertyDescriptor(obj,key);
  if(!d.enumerable||!Object.hasOwn(d,'value')||typeof key!=='string'||key.length>100||
     ['__proto__','constructor','prototype'].includes(key)||d.value!==null&&
     !['string','boolean','number'].includes(typeof d.value))return null;
  input[key]=d.value;
 }
 return {command:q.command,input};
}
function createRepairSession(options,{wordBudget=null}={}){
 if(wordBudget!==null&&(!Number.isInteger(wordBudget?.min)||!Number.isInteger(wordBudget?.max)||
    wordBudget.min<0||wordBudget.max>1e6||wordBudget.min>wordBudget.max||
    Object.keys(wordBudget).sort().join(',')!=='max,min'))throw Error('INVALID_WORD_BUDGET');
 const limit=wordBudget&&{min:wordBudget.min,max:wordBudget.max};
 const session=createClinicSession(options),book=new Map();
 function report(q,reply,id){
  const out={reply,feedback:null};
  if(!reply.ok&&!['INVALID_INPUT','CLINIC_RANGE','CLINIC_PROPOSAL_LIMIT'].includes(reply.code))return out;
  try{
   const submitted=safeAction(q);
   if(!submitted)return out;
   const steps=book.get(id)||[];
   if(!book.has(id)&&book.size>=32||steps.length>=32)return out;
   steps.push({submitted,reply:structuredClone(reply)});
   book.set(id,steps);
   out.feedback=feedback({steps,wordBudget:limit});
  }catch{ /* Evidence unavailable. Never redispatch. */ }
  return out;
 }
 return Object.freeze({
  dispatch:q=>report(q,session.dispatch(q),session.rootId),
  dispatchFor:(q,t)=>report(q,session.dispatchFor(q,t),t?.id),
  close(){book.clear();session.close()},
  rootId:session.rootId,permissions:session.permissions
 });
}
module.exports=Object.freeze({createRepairSession});
