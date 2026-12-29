'use strict';
// Read-only observations of a supplied English passage. No model, prompt parsing,
// lexical category list, quality grade or proposed action.
const fs=require('node:fs'),crypto=require('node:crypto');
const doctor=require.resolve('../writing-doctor-v1/analysis.js');
const source='26bb3d7899dda18f50959340f7ce1491f473f653d5f1165aaef09c8cf5c571a8';
if(crypto.createHash('sha256').update(fs.readFileSync(doctor)).digest('hex')!==source)throw Error('Sentence source changed');
const {sentences}=require(doctor);
const segmenter=new Intl.Segmenter('en',{granularity:'word'});
const englishWords=text=>{let n=0;for(const r of segmenter.segment(text))if(r.isWordLike)n++;return n};
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
const check=b=>{if(!b)throw Error('INVALID_PASSAGE')};
const complete=/[.!?][*”‘’'"\])]*\s*$/u;

// Maintain the word columns common to every sentence of this phase from each
// edge. A single split allows a short filler to expand between stable anchors.
function start(){return {lo:Infinity,hi:0,head:null,tail:null}}
function add(f,w){
 const n=w.length;f.lo=Math.min(f.lo,n);f.hi=Math.max(f.hi,n);
 if(f.hi-f.lo>3)return false;
 if(!f.head){f.head=w.slice();f.tail=w.slice().reverse();return true}
 let fixed=0;
 for(let j=0;j<f.lo;j++){
  if(f.head[j]!==w[j])f.head[j]=null;else fixed++;
  if(f.tail[j]!==w[n-1-j])f.tail[j]=null;
 }
 if(fixed===f.hi)return true; // verbatim phase can flank a changing phase
 const score=list=>{
  const cnt=[0],adj=[false];
  for(let j=0;j<f.lo;j++){
   cnt.push(cnt[j]+Number(list[j]!==null));
   adj.push(adj[j]||!!(j&&list[j]&&list[j-1]));
  }
  return {cnt,adj};
 };
 const left=score(f.head),right=score(f.tail);
 let best=0;
 for(let k=0;k<=f.lo;k++){
  const h=f.lo-k,a=left.cnt[k]+right.cnt[h];
  if(a>=best&&(left.adj[k]||right.adj[h])){best=a;f.split=k}
 }
 f.changed=true;
 return best>=3&&best*2>=f.hi;
}
function slot(values){
 let period=null,run=1,longest=1;
 for(let i=1;i<values.length;i++){
  run=values[i]===values[i-1]?run+1:1;
  longest=Math.max(longest,run);
 }
 for(let p=2;p<=16&&p*3<=values.length;p++){
  if(values.every((s,i)=>i<p||s===values[i-p])){period=p;break}
 }
 return {distinct:new Set(values).size,period,longestSame:longest,finalSame:run,finalValue:values.at(-1)};
}
function describe(rows){
 const f=start();for(const r of rows)check(add(f,r));
 if(!f.changed)return {frame:rows[0].join(' '),slots:[]};
 const marks=[];
 for(let j=0;j<f.split;j++)if(f.head[j])marks.push(j);
 for(let j=f.lo-f.split-1;j>=0;j--)if(f.tail[j])marks.push(-j-1);
 const parts=[],slots=[],prev=rows.map(()=>0);
 for(const a of [...marks,null]){
  const ends=rows.map(r=>a===null?r.length:a>=0?a:r.length+a);
  const values=rows.map((r,j)=>r.slice(prev[j],ends[j]).join(' '));
  if(values.some(v=>v.length)){
   slots.push(slot(values));parts.push('{'+slots.length+'}');
  }
  if(a!==null)parts.push(rows[0][ends[0]]);
  ends.forEach((i,j)=>{prev[j]=i+1});
 }
 return {frame:parts.join(' '),slots};
}

// Search only exact contiguous repeats of the same sentence order. An incomplete
// final fragment can neither complete a cycle nor join two separated regions.
function longest(rows){
 let best=null;
 for(let p=1;p<=4;p++){
  for(let i=0;i+4*p<=rows.length;i++){
   if(best&&rows.length-i<=best.length)break;
   const phases=Array.from({length:p},start);
   for(let j=i;j<rows.length;j++){
    const row=rows[j],length=j-i+1;
    if(!row.matchable||!add(phases[(j-i)%p],row.words))break;
    if(length<4*p||length%p||!phases.some(x=>x.changed))continue;
    if(!best||length>best.length)best={i,p,length};
   }
  }
 }
 return best;
}
function inspect(record){
 check(exact(record,['text','stop','expectedLines']));
 const {text,stop='unknown',expectedLines=[]}=record;
 check(typeof text==='string'&&text.length<=32000&&text.trim().length>0&&
  ['eos','limit','length','stop','unknown'].includes(stop)&&Array.isArray(expectedLines)&&expectedLines.length<=16&&
  expectedLines.every(s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=800));
 const raw=sentences(text);check(raw.length>0&&raw.length<=320);
 const seen=new Set(),expected=new Set(expectedLines);
 let count=0,exactRepeats=0,excluded=0;
 const rows=raw.map(r=>{
  const words=r.key.split(' '),full=complete.test(r.text);
  if(full){count++;if(seen.has(r.key))exactRepeats++;seen.add(r.key);if(words.length>64)excluded++}
  return {...r,words,full,matchable:full&&words.length<=64};
 });
 const out={schema:'hemlock.patterns.v1',source:'normalized English sentences + aligned word columns',
  units:'UTF-16 offsets [start,end), one-based sentence numbers',stop,englishWords:englishWords(text),
  completeSentences:count,exactRepeats,tooWide:excluded,fragment:!rows.at(-1).full,
  cue:'none',span:null,interpretation:'Structure only. Deliberate patterns, lists and meaningful changes need context.'};
 const b=longest(rows);if(!b)return out;
 const {i,p,length}=b,run=rows.slice(i,i+length),first=run[0],last=run.at(-1);
 const after=rows.slice(i+length).filter(s=>s.full).length;
 const repeats=length/p,marked=run.filter(s=>expected.has(s.text)).length;
 const frames=Array.from({length:p},(_,j)=>describe(run.filter((_,k)=>k%p===j).map(r=>r.words)));
 const passage=text.slice(first.start,last.end);
 out.cue=marked?'declared_line_in_span':!after&&repeats>=6&&length*2>=count?'sustained_to_last_complete':'observed';
 out.span={start:first.start,end:last.end,text:passage,firstSentence:i+1,lastSentence:i+length,
  sentences:length,englishWords:englishWords(passage),sentencesAfter:after,declaredLineOccurrences:marked,
  sentencesPerCycle:p,cycles:repeats,frames};
 return out;
}
function compare(before,after){
 const a=inspect(before),b=inspect(after);
 const delta={exactRepeats:b.exactRepeats-a.exactRepeats,
  coveredSentences:(b.span?.sentences||0)-(a.span?.sentences||0),
  coveredWords:(b.span?.englishWords||0)-(a.span?.englishWords||0)};
 const contrast=delta.exactRepeats<0&&delta.coveredSentences>0;
 return {schema:'hemlock.patterns.compare.v1',before:a,after:b,delta,fewerExactButMorePatternedSentences:contrast,
  scope:'Longest contiguous varying frame per passage. Fewer exact repeats alone cannot establish progress.'};
}
function read(x){
 if(exact(x,['before','after']))return compare(x.before,x.after);
 return inspect(x);
}
module.exports=Object.freeze({inspect,compare,read});
if(require.main===module){
 const data=[];let n=0;
 process.stdin.on('data',b=>{n+=b.length;if(n<=512*1024)data.push(b)});
 process.stdin.on('end',()=>{
  try{check(process.argv.length===2&&n<=512*1024);const x=JSON.parse(new TextDecoder('utf8',{fatal:true}).decode(Buffer.concat(data)));
      process.stdout.write(JSON.stringify(read(x))+'\n')}
  catch{process.stderr.write('INVALID_PASSAGE\n');process.exitCode=2}
 });
}
