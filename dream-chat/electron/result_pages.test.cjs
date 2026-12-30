'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {canonical,newSession}=require('./desktop_actions.cjs');
const {interact}=require('./lab_workspace.cjs');
const {wire,LIMIT}=require('./result_pages.cjs');
const {ReviewPool}=require('./lab_review.cjs');
const files=Array.from({length:64},(_,i)=>({name:'doc'+i+'-'+'0'.repeat(42)+'.md',versions:[{text:'x'}]}));
const notes=Array.from({length:100},(_,i)=>({id:i+1,title:'memo '+i+'x'.repeat(70),body:'x'}));
const task=()=>({permissions:['readFiles','readNotes']});
function setup(){
 const w={data:newSession(),documents:structuredClone(files)};
 w.data.notes=structuredClone(notes);
 return w;
}
const call=(w,t,command,input={})=>interact(w,{command,input},t);
test('ordinary small read responses retain their exact JSON form',()=>{
 const w=setup(),t=task();w.documents.length=2;w.data.notes.length=1;
 for(const [k,v] of [['files.list',{}],['notebook.list',{}],['notebook.read',{id:1}]]){
   const r=call(w,t,k,v);assert.ok(r.ok);assert.equal(wire(r),canonical(call(w,null,k,v)));
 }
});
test('full legal lists round-trip every item within the original model budget',()=>{
 const w=setup(),t=task();
 for(const command of ['files.list','notebook.list']){
   const full=call(w,null,command);
   assert.throws(()=>JSON.parse(canonical(full).slice(0,2800)));
   const sizes=[],items=[];
   let offset=0;
   do{
    const text=wire(call(w,t,command,offset?{offset}:{}));
    const r=JSON.parse(text);assert.ok(r.ok&&text.length<=LIMIT);
    assert.equal(r.value.offset,offset);
    sizes.push(text.length);items.push(...r.value.items);
    offset=r.value.next;
    assert.ok(sizes.length<=8);
   }while(offset!=null);
   assert.deepEqual(items,full.value);
   assert.deepEqual(sizes,command==='files.list'?[2675,2596,708]:[2605,2625,2625,2236]);
 }
});
test('stale or cross-task pagination does not mix snapshots or elevate access',()=>{
 const w=setup(),t=task();
 const {next}=call(w,t,'files.list').value;
 assert.equal(call(w,task(),'files.list',{offset:next}).code,'LIST_CHANGED_RESTART_AT_ZERO');
 assert.equal(call(w,{permissions:[]},'files.list',{offset:next}).code,'PERMISSION_DENIED');
 assert.equal(call(w,t,'files.list',{offset:next,extra:true}).ok,false);
 w.documents[3].versions.push({text:'x'});
 assert.equal(call(w,t,'files.list',{offset:next}).code,'LIST_CHANGED_RESTART_AT_ZERO');
 assert.equal(w.data.events.at(-1).result.ok,false);
 assert.equal(call(w,t,'files.list',{offset:0}).value.items[3].version,2);
 for(const offset of [null,0.4,'12',-1,64,Number.MAX_SAFE_INTEGER])assert.equal(call(w,t,'files.list',{offset}).ok,false);
 assert.equal(call(w,t,'notebook.list',{offset:next}).ok,false);
 assert.equal(call(w,t,'notebook.add',{offset:0}).ok,false);
 assert.equal(w.data.notes.length,100);
});
test('notes with dense escaping and emoji can be reassembled exactly, other oversize feedback is explicitly partial',()=>{
 const w=setup(),t=task(),text='\\'.repeat(1049)+'🪶'+'"'.repeat(700);
 w.data.notes[0].body=text;
 const a=JSON.parse(wire(call(w,t,'notebook.read',{id:1}))).value;
 assert.equal(a.next,1049);
 assert.equal(call(w,t,'notebook.read',{id:1,offset:1050}).code,'INVALID_OFFSET');
 const b=JSON.parse(wire(call(w,t,'notebook.read',{id:1,offset:a.next}))).value;
 assert.equal(a.body+b.body,text);assert.equal(b.next,null);
 const other=wire({ok:true,value:{name:undefined,text:'\u0001"🚢'.repeat(5000)}});
 assert.ok(other.length<=LIMIT);
 const partial=JSON.parse(other);
 assert.equal(partial.truncated,true);assert.equal(partial.code,'RESULT_PREVIEW');
 assert.ok(partial.preview.isWellFormed());
});
test('the interactive task loop returns parseable pages and accepts the last note as a subsequent model choice',async()=>{
 const w=setup(),ids=[];let last=null;
 const pool=new ReviewPool({
   execute:(a,t)=>call(w,t,a.command,a.input),
   infer:async(_,messages)=>{
     const end=messages.at(-1);let reply;
     if(messages.length===2)reply={command:'notebook.list',input:{}};
     else{
       const payload=end.content.slice('Hemlock tool result\n'.length);
       assert.ok(payload.length<=LIMIT);
       const result=JSON.parse(payload).value;
       if(result.items){
         ids.push(...result.items.map(x=>x.id));
         reply=result.next?{command:'notebook.list',input:{offset:result.next}}:{command:'notebook.read',input:{id:ids.at(-1)}};
       }else{last=result;reply={final:'Found the last note.'}}
     }
     return {text:JSON.stringify(reply),finish:'stop',elapsedMs:1,promptTokens:10,outputTokens:11};
   }});
 const id=pool.start({agent:'liquid3',task:'Inspect the last note.',permissions:['readNotes']});
 await pool.wait();
 const j=pool.jobs.get(id);
 assert.equal(j.phase,'complete',j.error);
 assert.deepEqual(ids,notes.map(n=>n.id));assert.deepEqual(last,notes.at(-1));
});
