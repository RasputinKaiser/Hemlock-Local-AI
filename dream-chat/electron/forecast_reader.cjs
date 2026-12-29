'use strict';
// Trusted host only. The worker receives a scoped query callback, never the filesystem or the identity.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{types}=require('node:util');
const digest='fba7b68ab2311fd37ad12479330669c2c434e22552b770196fc91380c84c786c';
const plain=x=>!!x&&typeof x==='object'&&!types.isProxy(x)&&Object.getPrototypeOf(x)===Object.prototype&&
  Reflect.ownKeys(x).every(k=>typeof k==='string'&&Object.getOwnPropertyDescriptor(x,k).enumerable&&
    Object.hasOwn(Object.getOwnPropertyDescriptor(x,k),'value'));
const only=(x,keys)=>plain(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const allowed=t=>plain(t)&&typeof t.id==='string'&&t.id.length>0&&Array.isArray(t.permissions)&&
  !types.isProxy(t.permissions)&&t.permissions.includes('readWeights')&&t.permissions.every(k=>k==='readWeights'||k==='delegate');
const denied=code=>({ok:false,code,value:null});
function bindSession(identity,owner){
 if(!allowed(owner)||owner.parent||owner.root&&owner.root!==owner.id)throw Error('PERMISSION_DENIED');
 const delegated=owner.permissions.includes('delegate'),root=owner.id;
 const f=require('./frozen_assets.cjs').local('forecast.json');
 const st=fs.lstatSync(f);
 if(!st.isFile()||st.nlink!==1||st.size>4096||fs.realpathSync.native(f)!==f)throw Error('UNSUPPORTED_SOURCE');
 const b=fs.readFileSync(f);
 if(crypto.createHash('sha256').update(b).digest('hex')!==digest)throw Error('FORECAST_CHANGED');
 const {identity:prior,value}=JSON.parse(b);
 if(!only(identity,Object.keys(prior))||!Object.keys(prior).every(k=>identity[k]===prior[k]))throw Error('NO_MATCHING_FORECAST');
 let closed=false;
 return Object.freeze({commands:{'model.crossings':{}},close(){closed=true},query(q,t){
  if(closed)return denied('SESSION_CLOSED');
  if(!allowed(t)||!(t.parent?delegated&&t.id!==root&&t.parent===root&&t.root===root&&t.permissions.length===1:
     t.id===root&&(!t.root||t.root===root)&&(!t.permissions.includes('delegate')||delegated)))return denied('PERMISSION_DENIED');
  if(!only(q,['command','input'])||q.command!=='model.crossings')return denied('OUT_OF_SCOPE');
  if(!only(q.input,[]))return denied('INVALID_INPUT');
  return {ok:true,code:'OK',value:structuredClone(value)};
 }});
}
module.exports=Object.freeze({bindSession});
