'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const denied=code=>({ok:false,code,value:null});
const ok=value=>({ok:true,code:'OK',value});
const exact=(x,...fields)=>!!x&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype&&Reflect.ownKeys(x).length===fields.length&&
 fields.every(k=>{const d=Object.getOwnPropertyDescriptor(x,k);return d?.enumerable&&Object.hasOwn(d,'value')});
const integer=(n,a,b)=>Number.isSafeInteger(n)&&!Object.is(n,-0)&&n>=a&&n<=b;
const literal=t=>typeof t==='string'&&t.length>0&&t.length<=128&&t.isWellFormed()&&t.trim()!==''&&!t.includes('<|')&&!/[\x00-\x08\x0b-\x1f]/.test(t);
function pinned(file,digest){
 const p=file==='notebook.cjs'?path.resolve(__dirname,file):require('../frozen_assets.cjs').local('workshop/'+file);
 const st=fs.lstatSync(p);
 if(st.size>65536||st.nlink!==1||!st.isFile()||p!==fs.realpathSync.native(p))throw Error('WORKSHOP_INTEGRITY');
 const b=fs.readFileSync(p);if(hash(b)!==digest)throw Error('WORKSHOP_INTEGRITY');return b;
}
const fileHash='a1dec9628d0b4303f077ff8ff2aac794ecc747aef711bdf51710e6597b42807a';
const raw=JSON.parse(pinned('drafts.json',fileHash));
const schema=x=>{if(!x)throw Error('DRAFT_BINDING')};
const id=n=>integer(n,0,151642);
const shown=t=>t.replaceAll(' ','␠').replaceAll('\n','↵').replaceAll('\t','⇥');
function base(draft){
 const {tape,finish}=draft;
 schema(Array.isArray(tape)&&tape.length>0&&tape.length<=448&&['limit','eos'].includes(finish));
 schema(tape.every((r,j)=>Array.isArray(r)&&r.length===2&&(
    finish==='eos'&&j===tape.length-1?r[0]===151645&&r[1]==='':
    id(r[0])&&typeof r[1]==='string'&&r[1].length>0&&r[1].isWellFormed())));
 schema(hash(JSON.stringify(tape.map(r=>r[0])))===draft.stream);
}
function compare(draft,index,text,encoded,source){
 // Compare the entire authorized sequence including an EOS if present.
 // A clipped draft has no sentinel. Lack of a suffix never certifies a change.
 if(!Array.isArray(encoded)||!encoded.length||encoded.length>12||!encoded.every(id))return denied('TOKENIZATION_UNAVAILABLE');
 const ids=[...encoded],window=draft.tape.slice(index,index+ids.length),actual=window.map(x=>x[0]);
 const actualText=window.map(r=>r[1]).join('');
 let same=0;while(same<actual.length&&ids[same]===actual[same])same++;
 const clipped=actual.length<ids.length&&draft.finish==='limit',unchanged=same===ids.length;
 const changed=same<actual.length?index+same:null;
 const state=clipped?'INCOMPLETE_SUFFIX':unchanged?'NO_NEW_CONTENT':'DIFFERENT_IDS';
 const admissible=!clipped&&!unchanged&&changed!==null;
 const value={draft:draft.key,draftSha256:draft.stream,targetIndex:index,proposalText:text,
    whitespaceVisible:shown(text),proposedIDs:ids,actualText,actualWhitespaceVisible:shown(actualText),actualIDs:actual,
    availableIDs:actual.length,actualEndsAtEOS:actual.at(-1)===151645,
    commonIDs:same,firstDifferentIndex:changed,checkedBy:source,status:state,
    differentSequence:admissible,measurementAuthorized:false,replayLaunchedByPreflight:false,
    next:unchanged?'All proposed IDs are already present. Stop or submit a different verified span.':
      clipped?'The original stopped at the token limit. A complete comparison needs a longer bound record.':
      'This check covers token IDs only. Use separate evidence for shifts, rollout and quality.'};
 return {ok:admissible,code:state,value};
}
const keys=Object.freeze(['letter','cellar']);
function bindArchive(key){
 schema(keys.includes(key));const d=raw[key];base(d);
 schema(d.offers.every(x=>integer(x.index,0,d.tape.length-1)&&literal(x.text)&&x.ids.length>0&&x.ids.every(id)));
 function inspect(v){
   if(!exact(v,'start','count')||!integer(v.start,0,d.tape.length-1)||!integer(v.count,1,12))return denied('INVALID_INPUT');
   const window=d.tape.slice(v.start,v.start+v.count);
   return ok({draft:key,title:d.title,draftSha256:d.stream,frameSha256:d.frame,sourceSha256:d.evidence,
      emittedIDs:d.tape.length,stop:d.finish,center:d.center,scope:'Recorded full spans only. Enter text literally. Spaces are significant.',
      choices:d.offers.map(x=>({targetIndex:x.index,text:x.text,visible:shown(x.text)})),
      cells:window.map(([id,piece],i)=>({index:i+v.start,id,piece,visible:id===151645?'EOS':shown(piece)})),
      ...(key==='cellar'?{history:'The initial response declined in prose. The later measured proposal was rejected as identical. No replay. First response reported by the operator.'}:{})});
 }
 function test(x){
   if(!exact(x,'targetIndex','text')||!integer(x.targetIndex,0,d.tape.length-1)||!literal(x.text))return denied('INVALID_INPUT');
   const q=d.offers.find(o=>o.index===x.targetIndex&&o.text===x.text);
   if(!q)return {ok:false,code:'UNBOUND_TEXT',value:{draft:key,targetIndex:x.targetIndex,proposedIDs:null,
     next:'No verified tokenization for this exact text and position. Inspect model.boundDraft. No whitespace normalization or guesses.'}};
   return compare(d,q.index,q.text,q.ids,'pinned measurement');
 }
 return Object.freeze({inspect,test});
}
// For future local hosts with verified tokenizer output. This function has no
// renderer or agent route. The expected digest is an independent host input,
// never a claim in the JSON command, and the host owns tokenizer provenance.
function bindRecorded(bytes,expected){
 schema(Buffer.isBuffer(bytes)&&bytes.length<=262144&&hash(bytes)===expected);
 const f=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 schema(exact(f,'schema','modelSha256','tokenizerSha256','key','stream','finish','tape','spans')&&
   f.schema==='hemlock.measured.spans.v1'&&/^[a-zA-Z0-9_-]{1,40}$/.test(f.key)&&
   [f.modelSha256,f.tokenizerSha256].every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)));
 base(f);
 schema(Array.isArray(f.spans)&&f.spans.length>=1&&f.spans.length<=24);
 const seen=new Set();
 for(const s of f.spans){
   schema(exact(s,'targetIndex','text','draftSha256','ids','roundTripText')&&integer(s.targetIndex,0,f.tape.length-1)&&
     s.draftSha256===f.stream&&literal(s.text)&&s.text===s.roundTripText&&Array.isArray(s.ids)&&
     s.ids.length>0&&s.ids.length<=12&&s.ids.every(id));
   const key=JSON.stringify([s.targetIndex,s.text]);schema(!seen.has(key));seen.add(key);
 }
 return Object.freeze({test(x){
   if(!exact(x,'targetIndex','text')||!integer(x.targetIndex,0,f.tape.length-1)||!literal(x.text))return denied('INVALID_INPUT');
   const s=f.spans.find(o=>o.targetIndex===x.targetIndex&&o.text===x.text);
   if(!s)return denied('UNBOUND_TEXT');
   return compare(f,s.targetIndex,s.text,s.ids,'host-pinned tokenizer receipt');
 }});
}
module.exports={bindArchive,bindRecorded,pinned,exact,denied,ok};
