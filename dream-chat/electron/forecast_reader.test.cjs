'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {bindSession}=require('./forecast_reader.cjs');
const spec={share:'conditional-forecast',originalSha256:'053d13658af448bed2842226a96f1c1db5ddbd035fd3986313cef5d81dbf2954',rowSha256:'85f2cc412a5535c32b9b83ef2fba880653e83b96ba09ea9c15f2445b7db2e263',token:4710,index:298};
const root={id:'editor',permissions:['readWeights','delegate']};
const t={id:'review',parent:root.id,root:root.id,permissions:['readWeights']};
const q={command:'model.crossings',input:{}};
test('one specific forecast, numeric early and calibration signals only',()=>{
 const s=bindSession(spec,root);
 const a=s.query(q,t);assert.ok(a.ok);assert.equal(a.value.earlier.first.index,3);
 assert.deepEqual(Object.keys(s.commands),['model.crossings']);
 assert.deepEqual(Object.keys(a.value).sort(),['authority','calibration','chosenTokenId','definition','earlier','intendedIndex','scope','uncertainty']);
 const v=a.value.calibration;
 assert.deepEqual([v.positions,v.uncertain,v.matchedFlips,v.affectedPrompts],[819,32,21,3]);
 assert.deepEqual(v.firstCrossings.map(c=>c.index),[21,18,17]);
 assert.ok(v.firstCrossings.every(c=>Object.keys(c).sort().join()==='fromMargin,index,toMargin'));
 assert.deepEqual([a.value.earlier.positions,a.value.earlier.uncertain,a.value.earlier.matchedFlips],[298,11,22]);
 assert.doesNotMatch(JSON.stringify(a),/("sha"|"path"|"tokens"|"original"|"observed"|"decision"|"report"|"request"|"text"|"prompt"|[0-9a-f]{64})/);
 assert.match(a.value.uncertainty,/disagreement/);
 v.firstCrossings.pop();assert.equal(s.query(q,root).value.calibration.firstCrossings.length,3);
});
test('no guesses, no branch overrides, no wrong identity or extra permissions',()=>{
 for(const changes of [{share:'metrics'},{originalSha256:'a'.repeat(64)},{rowSha256:'a'.repeat(64)},{token:1},{index:297},{file:'other'}])
   assert.throws(()=>bindSession({...spec,...changes},root),/NO_MATCHING_FORECAST/);
 for(const x of [null,{},t,{...root,permissions:[]},{...root,permissions:['readWeights','editor']}])assert.throws(()=>bindSession(spec,x),/PERMISSION_DENIED/);
 const s=bindSession(spec,root);
 for(const cmd of ['model.decide','model.propose','model.margins','model.case','run','__proto__'])assert.equal(s.query({...q,command:cmd},t).code,'OUT_OF_SCOPE');
 for(const input of [null,{position:1},{path:'x'},[],{get x(){throw Error('invoked getter')}}])assert.equal(s.query({...q,input},root).code,'INVALID_INPUT');
 for(const task of [undefined,{...t,parent:'other'},{...t,permissions:['readWeights','delegate']},{...t,id:root.id}]){
  assert.equal(s.query(q,task).code,'PERMISSION_DENIED');
 }
 assert.equal(bindSession(spec,{...root,permissions:['readWeights']}).query(q,t).code,'PERMISSION_DENIED');
 s.close();assert.equal(s.query(q,t).code,'SESSION_CLOSED');
});
