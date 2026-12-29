'use strict';
// The host binds only the public text this caller can already read. No job,
// paths, hidden documents or credentials are accepted in a model request.
const {inspect,compare}=require('./patterns.cjs'),{types}=require('node:util');
function plain(x,keys){
 if(!x||typeof x!=='object'||types.isProxy(x)||Array.isArray(x)||
    ![Object.prototype,null].includes(Object.getPrototypeOf(x)))return false;
 return Reflect.ownKeys(x).length===keys.length&&keys.every(k=>{
  const d=Object.getOwnPropertyDescriptor(x,k);
  return d?.enumerable&&Object.hasOwn(d,'value');
 });
}
const refuse=code=>({ok:false,code,value:null});
function createReader({before,after}){
 const pair=after==null?null:compare(before,after);
 const views={before:pair?pair.before:inspect(before),after:pair?.after,compare:pair};
 return function read(q){
  if(!plain(q,['command','input'])||q.command!=='model.patterns'||!plain(q.input,['view'])||
     !['before','after','compare'].includes(q.input.view))return refuse('INVALID_INPUT');
  const value=views[q.input.view];
  if(!value)return refuse('UNAVAILABLE');
  const frame={ok:true,code:'OK',value};
  if(Buffer.byteLength(JSON.stringify(frame))>10000)return refuse('PATTERN_RECEIPT_TOO_LARGE');
  return structuredClone(frame);
 };
}
module.exports=Object.freeze({createReader});
