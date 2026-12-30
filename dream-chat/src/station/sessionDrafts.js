// One editor store per desktop renderer. It never crosses IPC or writes to
// disk. Entries are their own revision handles, even with identical text.
export const chatKey=(agent,thread)=>JSON.stringify(["chat",agent,thread??null]);

export function sessionDrafts(){
 let rows=Object.freeze([]);
 const listeners=new Set();
 function change(old,next){
   const rest=rows.filter(r=>r!==old);
   rows=Object.freeze(next?[next,...rest]:rest);
   for(const listener of listeners)listener();
 }
 const current=row=>!!row&&!row.busy&&rows.includes(row);
 function put(key,fields,previous){
   if(previous?.busy||rows.find(row=>row.key===key)!==previous)return;
   const next=Object.freeze({...fields,key,busy:false});
   change(previous,next);
   return next;
 }
 function drop(row){
   if(!current(row))return false;
   change(row);return true;
 }
 function fresh(row){
   if(!current(row)||!row.thread||row.key!==chatKey(row.agent,row.thread))return;
   const key=chatKey(row.agent,null);
   if(rows.some(r=>r.key===key))return;
   const next=Object.freeze({agent:row.agent,thread:null,text:row.text,key,busy:false});
   change(row,next);
   return next;
 }
 async function review(row,request){
   if(!current(row))return;
   const ticket=Object.freeze({...row,busy:true});
   change(row,ticket);
   let accepted;
   try{
     accepted=await request();
     return accepted;
   }finally{
     if(rows.includes(ticket))change(ticket,accepted?null:row);
   }
 }
 return {
   subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)},
   snapshot:()=>rows,put,drop,fresh,review
 };
}
