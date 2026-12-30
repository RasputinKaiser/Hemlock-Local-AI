"use strict";
// Only the saved fields available in the corresponding app. Never index turns,
// rejected tool calls, pending jobs or drafts. Keep page bindings per task.
const {exact,digest,canonical}=require("./desktop_actions.cjs");
const {literalSearch}=require("../src/station/searchText.js");
const {LIMIT}=require("./result_pages.cjs");
const forms={
 "notebook.search":{query:"phrase"},
 "threads.search":{query:"phrase"},
 "threads.passage":{id:"thread ID",field:"output",offset:0}
};
const handles=k=>typeof k==="string"&&Object.hasOwn(forms,k);
const permission=k=>k==="notebook.search"?"readNotes":"readThreads";
const ok=value=>({ok:true,code:"OK",value}),fail=(code="INVALID_INPUT")=>({ok:false,code,value:null});
const ledgers=new WeakMap();
function checkPage(owner,key,hash,offset){
 const book=ledgers.get(owner)||new Map();
 if(offset&&book.get(key)!==hash)return false;
 if(!offset){book.set(key,hash);ledgers.set(owner,book)}
 return true;
}
const threadId=x=>typeof x==="string"&&x.length>0&&x.length<=128&&x.isWellFormed()&&!/[\x00-\x1f]/.test(x);
const clip=s=>s.replace(/[\ud800-\udbff]$/,"");
function passage(items,v){
 if(!exact(v,"id","field","offset")||!threadId(v.id)||!["task","output"].includes(v.field)||
    !Number.isSafeInteger(v.offset)||v.offset<0)return fail();
 const {id,field,offset}=v,rows=items.filter(t=>t.id===id);
 if(rows.length!==1)return fail("THREAD_UNAVAILABLE");
 const t=rows[0],s=t[field];
 if(!s)return fail("NO_VISIBLE_TEXT");
 if(offset>=s.length||/[\udc00-\udfff]/.test(s[offset]))return fail("INVALID_OFFSET");
 // Fit after JSON escaping, even for quote-heavy output. Never hand a model
 // result_pages' incomplete preview for an explicitly paged request.
 for(let n=1000;n>=60;n=Math.floor(n/2)){
   const text=clip(s.slice(offset,offset+n)),end=offset+text.length;
   const page=ok({id,field,phase:t.phase,fixture:t.fixture===true,offset,text,characters:s.length,next:end<s.length?end:null});
   if(canonical(page).length<=LIMIT)return page;
 }
 return fail("ITEM_TOO_LARGE");
}
function route(host,q,task){
 if(!exact(q,"command","input")||!handles(q.command))return fail();
 const k=q.command,v=q.input,notes=k==="notebook.search";
 const items=notes?host.data.notes:host.archive;
 const fields=notes?["body","title"]:["output","task"];
 if(!Array.isArray(items)||items.length>(notes?100:40)||items.some(t=>!t||
    (notes?(!Number.isSafeInteger(t.id)||t.id<=0):(!threadId(t.id)||!["complete","failed","cancelled"].includes(t.phase)))||
    fields.some(key=>!(key==="output"&&t[key]==null)&&(typeof t[key]!=="string"||t[key].length>8192||!t[key].isWellFormed())))||
    new Set(items.map(t=>t.id)).size!==items.length)return fail(notes?"NOTE_UNAVAILABLE":"THREAD_UNAVAILABLE");
 if(k==="threads.passage")return passage(items,v);
 if(!(exact(v,"query")||exact(v,"query","offset"))||typeof v.query!=="string"||v.query.length>140)return fail();
 const locate=literalSearch(v.query);
 if(!locate)return fail();
 const offset=Object.hasOwn(v,"offset")?v.offset:0;
 if(!Number.isSafeInteger(offset)||offset<0||offset&&offset>=items.length)return fail("INVALID_OFFSET");
 const hash=digest([v.query,items.map(t=>[t.id,...fields.map(f=>t[f]??null)])]);
 if(!checkPage(task||host,k,hash,offset))return fail("LIST_CHANGED_RESTART_AT_ZERO");
 const results=[];
 let i=offset;
 for(;i<items.length&&results.length<5;i++){
   const item=items[items.length-1-i],hit=locate(item,fields);
   if(hit)results.push({id:item.id,...hit,...(notes?{}:{phase:item.phase,fixture:item.fixture===true})});
 }
 return ok({results,next:i<items.length?i:null});
}
module.exports={forms,handles,permission,route};
