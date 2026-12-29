'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const {prepare}=require('./incident/contract.cjs');
const {desktop}=require('./incident/access.cjs');
const {inspectRuns,report}=require('./incident/phrase_review.cjs');
const line='The old boat was still here.';
const body='The keeper counted. 🪶 Then '+Array(6).fill('the small envelope').join(', ')+', a clock and a key.';
const cli=(input,...args)=>spawnSync(process.execPath,[path.resolve(__dirname,'../scripts/inspect-repeats.cjs'),...args],{input,encoding:'utf8',timeout:5000,windowsHide:true});
test('the reader gets the exact run and original UTF-16 offsets, even without a sentence pair',()=>{
  const r=report({text:body});
  assert.equal(r.sentences.length,0);
  assert.equal(r.runs.length,1);
  const [z]=r.runs;
  assert.deepEqual([z.sentence,z.copies,z.width],[2,6,3]);
  assert.equal(body.slice(z.start,z.end),Array(6).fill('the small envelope').join(', '));
  assert.equal(body.slice(z.start,z.repeatStart),'the small envelope, ');
  assert.equal(z.repeatStart,body.indexOf('the small envelope',z.start+1));
  assert.equal(r.inference,false);
});
test('independent sentences, interrupted prose and shorter rhythms are not continuous runs',()=>{
  assert.deepEqual(report({text:'One drum, two drums. The door. The door. Tap tap tap!'}).runs,[]);
  assert.equal(report({text:'An echo, an echo, an ECHO! ... one. An echo, an echo.'}).runs.length,0);
  const x='Once more, once more; once more — once more, ONCE more';
  assert.equal(inspectRuns(x)[0].copies,5);
  assert.equal(inspectRuns(x)[0].end,x.length);
});
test('exact literal count is separate from normalized sentence evidence and authorial purpose',()=>{
  const text=line+' '+line.toUpperCase()+' '+line;
  const r=report({text,expected:{line,copies:2}});
  assert.deepEqual(r.sentences,[[1,2,3]]);
  assert.equal(r.expected.observed,2);
  assert.equal(r.expected.matches,true);
  assert.equal(report({text,expected:{line,copies:1}}).expected.matches,false);
  assert.equal(Object.hasOwn(r,'decision'),false);
});
test('a lowercase continuation can merge sentences without changing the literal count',()=>{
  const text=line+' '+line.toLowerCase()+' '+line;
  const r=report({text,expected:{line,copies:2}});
  assert.equal(r.expected.observed,2);
  assert.equal(r.expected.matches,true);
  assert.deepEqual(r.sentences,prepare('Count.',text).evidence.groups.map(g=>g.ids));
  assert.deepEqual(r.sentences,[]);
});
test('desktop displays observations without changing the incident or reviewer input',async()=>{
  const request='Write a scene.',original=prepare(request,body);
  const h={documents:[],touch(){}};
  const draft=await desktop(h,{op:'prepare',text:body,request});
  assert.equal(draft.ok,true);
  assert.deepEqual(draft.value.phraseRuns,report({text:body}).runs);
  assert.equal(draft.value.incidentSha256,original.incidentSha256);
  assert.deepEqual(draft.value.evidence,original.evidence);
  assert.equal(JSON.stringify(original.messages).includes('phraseRuns'),false);
  assert.equal((await desktop(h,{op:'status',id:draft.value.id})).value.phraseRuns,undefined);
  await desktop(h,{op:'clear',id:draft.value.id});
  assert.equal((await desktop(h,{op:'current'})).value,null);
});
test('CLI reads only standard input and returns no passage excerpts',()=>{
  const out=cli(JSON.stringify({text:body}));
  assert.equal(out.status,0,out.stderr);
  assert.deepEqual(JSON.parse(out.stdout),report({text:body}));
  assert.doesNotMatch(out.stdout+out.stderr,/keeper|envelope|clock/);
});
test('malformed input and extra authority fail without echo',()=>{
  for(const [item,...args] of [
    ['{"text":"private","text":"two"}'],['{"text":"private","path":"work"}'],['{"text":"private"}','--write'],
    ['{"text":"private","expected":{"line":"private","copies":0}}'],
    ['{"text":"private","expected":{"line":"private","copies":true}}'],
    [Buffer.from([0xc0,0x80])],[JSON.stringify({text:'private'.repeat(2200)})],['private'.repeat(18000)],
    ['{"text":"<|private|>"}'],['{"text":"\\uD800"}']
  ]){
    const p=cli(item,...args);
    assert.equal(p.status,2);
    assert.equal(p.stderr,'');
    assert.deepEqual(JSON.parse(p.stdout),{ok:false,code:'INVALID_INPUT'});
  }
});


test('phrase runs inside a second repeated sentence remain visible and bounded',()=>{
  const repeated=Array(4).fill('a wooden wheel').join(', ');
  const text='I count '+repeated+'. I count '+repeated+'.';
  const a=report({text});
  assert.deepEqual(a.sentences,[[1,2]]);
  assert.deepEqual(a.runs.map(r=>r.copies),[4,4]);
  assert.deepEqual(a.runs.map(r=>text.slice(r.start,r.end)),[repeated,repeated]);
});
test('word count boundaries, Unicode prefix and punctuation still select the native span',()=>{
  for(let width=1;width<=8;width++){
    const words=Array.from({length:width},(_,i)=>'unit'+i).join(' ');
    const copies=Math.max(4,Math.ceil(10/width));
    const span=Array(copies).fill(words).join(', ');
    const prefix='She carried 🌿 🪶 ';
    const r=inspectRuns(prefix+span+' — home.');
    assert.equal(r.length,1);
    assert.deepEqual(r[0],{sentence:1,start:prefix.length,repeatStart:prefix.length+words.length+2,
      end:prefix.length+span.length,width,copies});
    assert.equal(inspectRuns(prefix+Array(copies-1).fill(words).join(', ')+' — home.').length,0);
  }
  assert.equal(inspectRuns(Array(4000).fill('go').join(' '))[0].copies,4000);
});
test('line counts match non-overlapping case-sensitive literal substrings',()=>{
  const r=report({text:'aaaaa AAA aa',expected:{line:'aa',copies:3}});
  assert.equal(r.expected.observed,3);
  assert.equal(r.expected.matches,true);
  assert.equal(typeof r.expected.lineSha256,'string');
  assert.equal(r.expected.lineSha256.length,64);
});
