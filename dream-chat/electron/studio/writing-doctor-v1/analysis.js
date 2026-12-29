"use strict";
const enumerateWords = s => s.normalize("NFKC").toLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
const norm = s=>enumerateWords(s).join(" ");
const amounts=new Set("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million first second third fourth fifth sixth seventh eighth ninth tenth".split(" "));
function sentences(text){
 const out=[];
 for(const {segment,index} of new Intl.Segmenter('en',{granularity:'sentence'}).segment(text)){
   let t=segment.trim(),start=index+segment.indexOf(t);
   if(!norm(t))continue;
   if(out.length && /\b(Mr|Mrs|Dr|Prof|Ms)\.$/.test(out.at(-1).text)){
     const old=out.pop();t=text.slice(old.start,start+t.length);start=old.start;
   }
   const words=enumerateWords(t);
   out.push({text:t,start,end:start+t.length,key:words.join(" "),shape:words.map(w=>amounts.has(w)||/^\d+$/.test(w)?"#":w.replace(/^(days|weeks|hours|seconds|minutes|years|months)$/,'$1').replace(/^(day|week|hour|second|minute|year|month)s$/,'$1')).join(" "),words:words.length});
 }
 return out;
}
function cycle(sentence){
 const words=[...sentence.text.matchAll(/[\p{L}\p{N}]+/gu)],w=words.map(t=>t[0].toLowerCase());
 let best=null;
 for(let n=1;n<=8;n++){
   let run=0;
   for(let j=n;j<w.length;j++){
     if(w[j]!==w[j-n]){run=0;continue}
     run++;
     const copies=1+Math.floor(run/n);
     if(copies<4||copies*n<10||best&&copies*n<=best.coverage)continue;
     const first=j-run+1-n,start=words[first+n].index,last=words[first+n*copies-1],end=last.index+last[0].length;
     best={hits:copies-1,coverage:copies*n,start:sentence.start+start,end:sentence.start+end,prior:sentence.text.slice(words[first].index,start).trim(),text:sentence.text.slice(start,end)};
   }
 }
 return best;
}
function inspect(record,allow='',low=0,high=0){
 const s=sentences(record.text),permit=norm(allow),wanted=[],literal=new Map(),shapes=new Map(),events=[];
 s.forEach((r,i)=>{
   if(permit&&r.key===permit)wanted.push(i);
   const first=literal.get(r.key),same=shapes.get(r.shape);
   if(first!==undefined){
     const deliberate=permit===r.key&&wanted.length===2&&first===i-1;
     if(!deliberate)events.push({kind:'exact',from:first,i,start:r.start,end:r.end,text:r.text});
   }else if(same!==undefined&&i-same<=2&&r.words>=7&&r.shape.includes('#')){
     events.push({kind:'count',from:same,i,start:r.start,end:r.end,text:r.text});
   }
   if(events.at(-1)?.i!==i){
     const c=cycle(r);
     if(c)events.push({...c,kind:'phrase',from:i,i});
   }
   if(first===undefined)literal.set(r.key,i);
   shapes.set(r.shape,i);
 });
 const words=enumerateWords(record.text).length;
 const reasons=[];
 if(!words)reasons.push('Empty text');
 if(record.stop==='limit'||record.stop==='length')reasons.push('Generation hit its limit');
 if(permit){
   if(wanted.length!==2||wanted[1]!==wanted[0]+1)reasons.push('Expected two adjacent copies');
   else if(!wanted[0]||wanted[1]===s.length-1)reasons.push('Refrain needs text on both sides');
 }
 if(low&&words<low)reasons.push('Short by '+(low-words)+' words');
 if(high&&words>high)reasons.push('Over by '+(words-high)+' words');
 if(events.length)reasons.push(events.length+' repeated passage'+(events.length===1?'':'s')+' to check');
 const clusters=new Map();
 for(const e of events){
   if(e.kind==='phrase'){clusters.set('phrase-'+e.i,e);continue}
   const key=e.kind==='count'?s[e.i].shape:s[e.i].key;
   if(!clusters.has(key))clusters.set(key,{...e,hits:0,prior:s[e.from].text});
   clusters.get(key).hits++;
 }
 const ranked=[...clusters.values()].sort((a,b)=>b.hits-a.hits||a.i-b.i);
 return {events,problems:ranked,reasons,words,stop:record.stop||'unknown',sentences:s.length,copies:wanted.length};
}
function firstDifference(before,after){
 if(!Array.isArray(before.tokens)||!Array.isArray(after.tokens)||!Array.isArray(before.inputIDs)||!Array.isArray(after.inputIDs))return null;
 if(JSON.stringify(before.inputIDs)!==JSON.stringify(after.inputIDs))return null;
 let n=0;while(n<Math.min(before.tokens.length,after.tokens.length)&&before.tokens[n]===after.tokens[n])n++;
 return n===before.tokens.length&&n===after.tokens.length?'Identical token streams':n+' tokens match · next '+(before.tokens[n]??'end')+' → '+(after.tokens[n]??'end');
}
if(typeof module!=='undefined')module.exports={inspect,sentences,firstDifference};

function review(record,allow='',low=0,high=0){
 const v=inspect(record,allow,low,high),s=sentences(record.text);
 const issue=v.problems[0],note=[];
 if(issue?.kind==='phrase'){
    note.push('Sentence '+(issue.i+1)+' cycles through “'+issue.prior+'” '+(issue.hits+1)+' times. Check the sentence before and after the phrase. Replace the loop with the next concrete event and restore the ending.');
 }else if(issue){
   note.push("Check sentence "+(issue.i+1)+" against sentence "+(issue.from+1)+". "+(issue.kind==='count'?'The numbers change while the sentence frame repeats. Keep the trial that changes the outcome.':'The wording recurs. Keep deliberate echoes and replace accidental repetition with the next consequence.'));
   note.push("First occurrence — "+issue.prior+"\nReview here — "+issue.text);
 }
 if(allow)note.push('Keep exactly two adjacent copies of “'+allow+'” inside the story, with prose on both sides.');
 if(low||high)note.push('Aim for '+(low&&high?low+'–'+high:low?'at least '+low:'at most '+high)+' words.');
 if(['limit','length'].includes(v.stop))note.push('Check for a cut-off ending. Finish the scene without restarting it.');
 note.push("Check names, pronouns, chronology and the ending by reading the revision against the original.");
 // Only propose a contiguous run. Never delete a requested refrain.
 let cut=null,best=0;
 for(let i=0;i<s.length;){
   let j=i+1;
   while(j<s.length&&s[j].shape===s[i].shape)j++;
   if(j-i>=3&&j-i>best&&s[i].words>=3&&!s.slice(i,j).some(r=>r.key===norm(allow))&&
       (s[i].words>=7||s.slice(i,j).every(r=>r.key===s[i].key))){
     best=j-i;
     const clipped=['limit','length'].includes(record.stop)&&j===s.length-1&&s[j].words>=2&&s[i].key.startsWith(s[j].key+' ')&&!/[.!?]$/.test(s[j].text);
     const start=s[i].end,end=clipped?record.text.length:s[j-1].end;
     cut={start,end,clipped,removed:j-i-1,firstSentence:i+1,removedText:record.text.slice(start,end),draft:record.text.slice(0,start)+record.text.slice(end)};
   }
   i=j;
 }
 return {...v,brief:note.join('\n\n'),cut};
}
function recordFrom(x,label){
 if(typeof x==='string')return {text:x,label};
 if(!x||typeof x!=='object')throw Error('Expected a passage or a generation record');
 const v=x.actual||x;
 const text=v.content??v.text;
 if(typeof text!=='string')throw Error('Missing text');
 return {text,label,tokens:v.tokens,inputIDs:x.inputIDs,stop:v.stop_type||v.stop};
}
if(typeof module!=='undefined')Object.assign(module.exports,{review,recordFrom});

