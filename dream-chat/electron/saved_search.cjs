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
// Only this exact successful return value, for its actual caller, can
// supply the inspected range. No new fields cross the model boundary.
const ranges=new WeakMap();
function takeRange(task,command,input,reply){
 const entry=ranges.get(reply);
 if(!entry)return;
 ranges.delete(reply);
 if(task===entry.task&&command===entry.command&&digest([input,reply])===entry.pair)return entry.scan;
}
function fingerprint(query,items,fields){
 return digest([query,items.map(t=>[t.id,...fields.map(f=>t[f]??null)])]);
}
function fieldsFor(notes){return notes?["body","title"]:["output","task"]}
function hits(items,fields,locate,offset,notes){
 const results=[];
 let i=offset;
 for(;i<items.length&&results.length<5;i++){
   const item=items[items.length-1-i],hit=locate(item,fields);
   if(hit)results.push({id:item.id,...hit,...(notes?{}:{phase:item.phase,fixture:item.fixture===true})});
 }
 return {results,next:i<items.length?i:null};
}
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
 const fields=fieldsFor(notes);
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
 const hash=fingerprint(v.query,items,fields);
 if(!checkPage(task||host,k,hash,offset))return fail("LIST_CHANGED_RESTART_AT_ZERO");
 const reply=ok(hits(items,fields,locate,offset,notes));
 if(task?.lookupProof){
   const count=items.length;
   ranges.set(reply,{task,command:k,pair:digest([v,reply]),scan:{
     from:offset,until:reply.value.next??count,items:count,stamp:hash
   }});
 }
 return reply;
}
// Compare only the original ordered collection. A later task may already
// contain the query itself. Never let that turn a past miss into a hit.
function recheck(host,step,term,match){
 const notes=step.name==="notebook.search",rows=notes?host.data.notes:host.archive;
 const {from,until,items,stamp}=step.scan,fields=fieldsFor(notes);
 if(!Array.isArray(rows)||rows.length<items||rows.length>(notes?100:40)||
     new Set(rows.map(r=>r?.id)).size!==rows.length)return null;
 const then=rows.slice(0,items),locate=literalSearch(term);
 if(!locate||then.some(t=>!t)||fingerprint(term,then,fields)!==stamp)return null;
 const result=hits(then,fields,locate,from,notes);
 if((result.next??items)!==until||result.results.length!==step.matches)return null;
 if(match!==undefined){
   const hit=result.results[match-1];
   if(!hit)return null;
   const {id,field,start,end}=hit;
   const original=then.find(r=>r.id===id);
   return {id,hit:{field,start,end,match:original[field].slice(start,end)}};
 }
 return {field:"search",term,from,until,items,appended:rows.length-items};
}
module.exports={forms,handles,permission,route,takeRange,recheck};
