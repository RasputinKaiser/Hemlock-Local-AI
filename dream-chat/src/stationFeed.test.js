import test from "node:test";
import assert from "node:assert/strict";
import {stationFeed} from "./stationFeed.js";
const snapshot=version=>({version,windows:{},apps:{},documents:[{name:"one.md"}],drafts:[]});
const patch=(base,version)=>({kind:"drafts",base,version,drafts:[{id:"notebook",value:{title:"Draft "+version}}]});
function make(read){
 const seen=[],errors=[];
 return {seen,errors,hub:stationFeed(read,x=>seen.push(x),()=>errors.push("unavailable"))};
}
test("Draft delivery keeps immutable document references and refuses to import other properties",async()=>{
 const original=snapshot(2);
 const {seen,hub}=make(async()=>original);
 await hub.refresh();
 hub.accept({...patch(2,4),documents:[],grants:["anything"],windows:{}});
 assert.deepEqual(seen.map(s=>s.version),[2,4]);
 assert.equal(seen[1].documents,original.documents);
 assert.equal(seen[1].windows,original.windows);
 assert.equal(seen[1].grants,undefined);
 assert.deepEqual(original.drafts,[]);
 assert.deepEqual(seen[1].drafts,patch(2,4).drafts);
 hub.accept(patch(2,3));hub.accept(snapshot(1));hub.accept(patch(3,4));
 assert.equal(seen.length,2);
});
test("A missed full frame cannot silently drop a concurrent edit or reactivate an older window",async()=>{
 const newer={...snapshot(8),documents:[{name:"second.txt"}]};
 const {hub,seen,errors}=make(async()=>newer);
 hub.accept(snapshot(1));hub.accept(patch(7,9));
 assert.deepEqual(seen.map(s=>s.version),[1]);
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.deepEqual(seen.map(s=>s.version),[1,9]);
 assert.equal(seen.at(-1).documents,newer.documents);
 assert.equal(errors.length,0);
});
test("An older initial snapshot and two incoming bursts cause one follow-up read",async()=>{
 let resolves=[],calls=0;
 const {hub,seen,errors}=make(()=>new Promise(resolve=>{calls++;resolves.push(resolve)}));
 const done=hub.refresh();
 hub.accept(patch(5,6));hub.accept(patch(6,9));resolves.shift()(snapshot(1));
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(calls,2);
 resolves.shift()(snapshot(7));await done;
 assert.deepEqual(seen.at(-1).drafts,patch(6,9).drafts);assert.equal(errors.length,0);
});
test("A stale server cannot force polling, and unmounted windows ignore late replies",async()=>{
 let n=0;
 const {hub,errors,seen}=make(async()=>{n++;return snapshot(1)});
 hub.accept(patch(3,4));
 await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(n,1);assert.equal(errors.length,1);
 const pending=hub.refresh();hub.close();await pending;
 hub.accept(patch(4,5));assert.deepEqual(seen.map(s=>s.version),[1]);
});
