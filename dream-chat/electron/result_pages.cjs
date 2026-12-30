'use strict';
// Interactive pool only. An array may exceed the per-turn transport limit
// even when every underlying file or note is within its own size limit.
const {canonical,exact,digest}=require('./desktop_actions.cjs');
const LIMIT=2800;
const lists=new Set(['files.list','notebook.list']);
const ledger=new WeakMap();
const ok=value=>({ok:true,code:'OK',value});
const bad=code=>({ok:false,code,value:null});
function baseRequest(q){
 const k=q?.command,v=q?.input;
 if(!exact(q,'command','input'))return q;
 if(lists.has(k)&&exact(v,'offset'))return {command:k,input:{}};
 if(k==='notebook.read'&&exact(v,'id','offset'))return {command:k,input:{id:v.id}};
 return q;
}
function page(q,r,task){
 if(!task||!r.ok)return r;
 const k=q.command,v=q.input;
 if(!lists.has(k)&&k!=='notebook.read')return r;
 const hasOffset=Object.hasOwn(v,'offset'),offset=hasOffset?v.offset:0;
 if(!Number.isSafeInteger(offset)||offset<0)return bad('INVALID_OFFSET');
 if(lists.has(k)){
   const values=r.value;
   if(offset&&offset>=values.length)return bad('INVALID_OFFSET');
   const seen=ledger.get(task)||new Map();
   const hash=digest(values);
   if(offset&&seen.get(k)!==hash)return bad('LIST_CHANGED_RESTART_AT_ZERO');
   if(!offset){seen.set(k,hash);ledger.set(task,seen)}
   if(!hasOffset&&canonical(r).length<=LIMIT)return r;
   const items=[];
   let size=0;
   for(let i=offset;i<values.length;i++){
     const width=canonical(values[i]).length+1;
     if(size+width>LIMIT-200)break;
     items.push(values[i]);size+=width;
   }
   if(!items.length&&values.length)return bad('ITEM_TOO_LARGE');
   const end=offset+items.length,next=end<values.length?end:null;
   return ok({total:values.length,items,offset,next});
 }
 const {id,title,body}=r.value;
 if(offset&&(offset>=body.length||/[\udc00-\udfff]/.test(body[offset])))return bad('INVALID_OFFSET');
 if(!hasOffset&&canonical(r).length<=LIMIT)return r;
 let text=body.slice(offset,offset+1050);
 while(canonical({title,text}).length>LIMIT-220&&text)text=text.slice(0,-80);
 text=text.replace(/[\ud800-\udbff]$/,'');
 if(!text)return bad('INVALID_OFFSET');
 const end=offset+text.length;
 return ok({id,title,body:text,offset,characters:body.length,next:end<body.length?end:null});
}
function wire(result){
 // Some old integrations leave optional fields undefined. Match JSON IPC
 // semantics rather than emitting a non-JSON token into a model message.
 const text=canonical(JSON.parse(JSON.stringify(result)));
 if(text.length<=LIMIT)return text;
 // Do not expose a truncated argument, dangling surrogate or false success.
 // A separate write receipt remains authoritative even if a result is large.
 return canonical({ok:result.ok===true,code:'RESULT_PREVIEW',truncated:true,units:text.length,
   value:null,preview:text.slice(0,1160).replace(/[\ud800-\udbff]$/,'')});
}
module.exports={baseRequest,page,wire,LIMIT};
