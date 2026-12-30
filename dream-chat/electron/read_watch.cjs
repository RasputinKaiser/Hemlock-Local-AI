"use strict";
// Hash only the exact wire content and sorted scalar inputs. Do not
// retain another copy of a user's results, even inside the archive.
const {digest}=require("./desktop_actions.cjs");
const {readKey,cycleLength}=require("../src/station/readCycles.js");
const tokens=new WeakMap();
function enabled(x){
 const value=x.pauseReads;
 if(value===undefined||value===false)return false;
 if(value!==true||x.mode!=="agent"||!Array.isArray(x.permissions)||!x.permissions.some(k=>["readNotes","readThreads"].includes(k)))
   throw Error("Choose a task with note or thread access before enabling a read pause.");
 return true;
}
function record(t,command,input,content,canContinue){
 const p=t.lookupProof;
 if(!p||p.cycle)return false;
 const history=tokens.get(t)||[],end=p.steps.length;
 const row=p.steps.at(-1),key=readKey(command,input);
 const safe=key&&row&&["failed","returned"].includes(row.status)&&row.call===end;
 if(history.length!==end-1)return false;
 history.push(safe?digest([key,content]):null);
 tokens.set(t,history);
 const width=cycleLength(history);
 if(!width||!p.steps.slice(end-3*width,end-1).every(s=>s.seen))return false;
 // Equal commands with alternating results can be legitimate polling.
 if(width===2&&readKey(command,input)===previous(t))return false;
 const paused=p.watch===true&&canContinue===true&&!t.paused;
 p.cycle={end,width,paused};tokens.delete(t);
 return paused;
}
function previous(t){
 try{const x=JSON.parse(t.turns.at(-2).text);return readKey(x.command,x.input)}catch{return null}
}
module.exports={enabled,record};
