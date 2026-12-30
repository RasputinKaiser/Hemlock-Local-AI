'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {check} = require('../scripts/check-os.cjs');
const {replay} = require('../scripts/replay-desk.cjs');
const {file} = require('./frozen_assets.cjs');
const {Station} = require('./station_host.cjs');

test('Distribution identifies reviewed tools and rejects unknown or external asset names',()=>{
  const x = check();
  assert.deepEqual([x.apps,x.actions,x.assets,x.inference],[18,76,24,false]);
  assert.deepEqual(x.plugins,['calculator','physics','library','tables']);
  for (const name of ['__proto__','../README.md','electron/studio/../clinic_evidence.json','/etc/hosts',null])
    assert.throws(()=>file(name),/UNKNOWN_STATIC_ASSET/);
});
test('A first launch cannot grant shell access, substitute a receipt or endorse an absent operator',async t=>{
  const profile=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'Hemlock-empty-'));
  const h=new Station({profile,provider:()=>assert.fail('No model calls permitted')});
  t.after(async()=>{await h.shutdown();fs.rmSync(profile,{recursive:true,force:true,maxRetries:3});});
  assert.equal(h.snapshot().operatorReady,false);
  await assert.rejects(h.command('tool',{command:'shell.exec',input:{}}));
  await assert.rejects(h.command('report',{id:'../outside'}));
  if (!h.report) assert.equal(h.snapshot().latest,null);
  assert.equal(h.backend,null);
  assert.equal(h.pool.snapshot().length,0);
});
test('The scripted comparison attributes all three reads and records zero edits',async()=>{
  const report=await replay();
  assert.equal(report.inference,false);
  assert.equal(report.writes,0);
  const byActor=Object.fromEntries(report.results.map(x=>[x.actor,x.output]));
  assert.deepEqual(byActor,{maple:'47 sentences',liquid3:'Rows with changes: 5499',qwen4:'Opened fell short by 68 words.'});
  assert.deepEqual(report.calls.map(c=>c.command).sort(),['model.patterns','model.studioCompare','model.studioEvidence']);
});
