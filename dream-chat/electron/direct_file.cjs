"use strict";
// A short, unprivileged review has one opportunity to return plain text.
// Only a reviewed reservation can install a saved body. No file tool grant.
const {digest,canonical}=require("./desktop_actions.cjs");
const {attachment}=require("../src/station/attachment.js");
const active=new WeakMap();
const header="You are a private local assistant in HemlockOS. Answer the user directly. No tools or external access.";
function prepare(h,b,task,agent){
 const doc=h.documents.find(d=>d.name===b.name);
 const text=doc?.versions[b.version-1]?.text;
 const packet=attachment(task,b.name,b.version,text);
 if(packet.error)throw Error(b.name+" · "+packet.error);
 if(doc.versions.length!==b.version||digest([b.name,b.version,text])!==b.hash)throw Error("Select the saved version again.");
 const {bytes,content}=packet;
 return {agent,task,name:b.name,version:b.version,hash:b.hash,bytes,content};
}
function install(t,p){
 if(t.mode!=="chat"||t.parent||t.permissions.length||t.agent!==p.agent||t.task!==p.task||
   t.messages.length!==1||t.studyProfile||t.thread||active.has(t))throw Error("Direct review needs an isolated conversation.");
 t.mode="direct";
 t.messages=[{role:"user",content:p.content}];
 t.reading.delivery="direct";
 t.reading.request=digest([p.agent,p.content]);
 t.fileProof={schema:1,kind:"direct",source:{version:p.version,bytes:p.bytes,inPrompt:"none"},saved:null};
 active.set(t,Object.freeze({...p}));
}
function current(h,t){
 const prior=active.get(t);
 if(!prior)return false;
 try{return canonical(prepare(h,prior,t.task,t.agent))===canonical(prior);}
 catch{return false;}
}
function check(h,t,agent,messages,cap){
 const p=active.get(t);
 if(!p&&t?.mode!=="direct")return;
 const expected=[{role:"system",content:header},{role:"user",content:p?.content}];
 if(!p||!h.enabled||!current(h,t)||t.mode!=="direct"||t.root!==t.id||t.parent||t.thread||
    t.reading?.delivery!=="direct"||!["name","version","hash"].every(k=>t.reading[k]===p[k])||
    t.reading.request!==digest([agent,p.content])||agent!==p.agent||t.permissions.length||t.children.length||t.effects.length||t.turns.length||
    t.studyProfile||canonical(messages)!==canonical(expected)||cap!==192)
   throw Error("The direct review changed. Check the file and start again.");
}
function observed(t){
 if(!active.has(t))return;
 const [turn]=t.turns;
 if(t.turns.length!==1||!Number.isSafeInteger(turn.promptTokens)||turn.promptTokens<1||
    turn.promptTokens+turn.outputTokens>4096)throw Error("Direct review has no valid input count.");
 t.fileProof.source.inPrompt="complete";
}
module.exports={header,prepare,install,current,check,observed,has:t=>active.has(t)};
