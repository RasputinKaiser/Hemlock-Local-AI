"use strict";
// Human-only, read-only validation of desk.py's one-case report. A digest
// supplied out of band identifies bytes. It cannot attest who produced them.
const {createHash}=require("node:crypto");
const {types}=require("node:util");
const {exact,canonical,readJSON}=require("./desktop_actions.cjs");
const {valid}=require("./clinic.cjs");
const {checkedRow}=require("./clinic_review.cjs");
const MAX=512*1024,upper=448;
const pin=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const integer=(v,n)=>Number.isSafeInteger(v)&&v>=0&&v<=n;
const eq=(a,b)=>canonical(a)===canonical(b);
const fail=(code,reason)=>({accepted:false,code,reason});
const need=v=>{if(!v)throw Error("Invalid receipt");};
const plain=(s,m)=>typeof s==="string"&&s.length<=m;
const base=["status","decision","diagnosis","agentDecision","requests","replies","request","before","edited","promotion","source","originalPin"];
const replay=["blocks","actualFirstChange","predictionMatched","proposal","projection","controls","originalScore","editedScore","candidate","replay"];
function safe(root){
 let n=0;
 function scan(v){
   need(++n<36000);
   if(typeof v==="string")need(v.isWellFormed()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/.test(v));
   else if(typeof v==="number")need(Number.isFinite(v)&&Math.abs(v)<=Number.MAX_SAFE_INTEGER);
   else if(Array.isArray(v))v.forEach(scan);
   else if(v&&typeof v==="object")for(const k of Object.keys(v)){
     need(!["__proto__","prototype","constructor"].includes(k)&&k.length<=128);scan(k);scan(v[k]);
   }
 }
 scan(root);
}
function passage(v){
 need(exact(v,"text","tokens","stop")&&plain(v.text,50000)&&["eos","limit"].includes(v.stop)&&
   Array.isArray(v.tokens)&&v.tokens.length<=upper&&v.tokens.every(x=>integer(x,151935)));
}
// A direct count from the selected raw text. Keep literal case, punctuation
// and internal spacing. Deliberate refrains count too. Never infer intent.
function literalCounts(before,after){
 const segmenter=new Intl.Segmenter("en",{granularity:"sentence"});
 function tally(s){
   const counts=new Map();
   for(const row of segmenter.segment(s)){
      const x=row.segment.trim();
      if(/[\p{L}\p{N}]/u.test(x)&&/[.!?]["'*\u2019\u201d)\]]*$/.test(x))
         counts.set(x,(counts.get(x)||0)+1);
   }
   return counts;
 }
 function peak(counts){
   let best=null,n=1;
   for(const [s,k] of counts)if(k>n){best=s;n=k;}
   return best;
 }
 const a=tally(before),b=tally(after??"");
 return [...new Set([peak(a),peak(b)])].filter(Boolean).map(text=>({
   text,before:a.get(text)||0,after:after===null?null:b.get(text)||0
 }));
}
function scores(s,p){
 const counters=["sentenceCycles","numericVariations","phraseCycles","theyAtStart","longestRun","words"];
 need(exact(s,...counters,"complete","desiredCopies","mechanicalFlags","similarSequences")&&counters.every(k=>integer(s[k],50000))&&
   s.desiredCopies===null&&s.complete===/[.!?][*”‘’'"\])]*\s*$/.test(p.text)&&
   Array.isArray(s.mechanicalFlags)&&s.mechanicalFlags.every(x=>plain(x,300))&&Array.isArray(s.similarSequences));
 // Metadata is checked against the included strings, not used as executable scoring code.
 for(const g of s.similarSequences){
   need(exact(g,"first","original","indices","returns","hits")&&integer(g.first,50000)&&g.first>0&&
     plain(g.original,50000)&&p.text.includes(g.original)&&Array.isArray(g.hits)&&g.hits.length>=2&&
     g.hits.filter(i=>i.distinct===true).length>=2&&Array.isArray(g.indices)&&Array.isArray(g.returns));
   let last=g.first;const returns=[];
   for(const h of g.hits){
     need(exact(h,"prior","match","distinct","shared","start","end","text")&&h.prior===g.first&&
       integer(h.match,50000)&&h.match>last&&typeof h.distinct==="boolean"&&plain(h.shared,50000)&&
       integer(h.start,p.text.length)&&integer(h.end,p.text.length)&&h.start<h.end&&
       p.text.slice(h.start,h.end).trim()===h.text.trim());
     if(h.match>last+1)returns.push(h.match);
     last=h.match;
   }
   need(eq(g.indices,[g.first,...g.hits.map(h=>h.match)])&&eq(g.returns,returns));
 }
 return {words:s.words,complete:s.complete,longestRun:s.longestRun,similar:s.similarSequences.length,
   exact:s.sentenceCycles,numeric:s.numericVariations,flags:s.mechanicalFlags};
}
function controls(rows){
 const ids=["cal1","cal2","cal3","hold1","hold2","hold3"];
 need(Array.isArray(rows)&&rows.length>=4&&rows.length<=6);
 for(const [i,c] of rows.entries()){
    need(exact(c,"name","identical","firstDifference")&&c.name===ids[i]&&typeof c.identical==="boolean");
    // A text or stop-only change can have no token fork. An identical record cannot have one.
    need(c.firstDifference===null||!c.identical&&integer(c.firstDifference,upper-1));
 }
 return rows;
}
function history(p){
 need(Array.isArray(p.replies)&&integer(p.requests,12)&&p.requests===p.replies.length);
 const calls=[],proposals=[];
 let decision=null;
 for(const e of p.replies){
   need(decision===null&&exact(e,"submitted","reply"));
   const {submitted:q,reply:r}=e;
   need(exact(r,"ok","code","value")&&typeof r.ok==="boolean"&&plain(r.code,100)&&/^[A-Z][A-Z_0-9]*$/.test(r.code));
   if(q===null){
      need(!r.ok&&r.code==="ONE_JSON_COMMAND_REQUIRED"&&r.value===null);
      calls.push({command:"No parsed command",input:null,reply:r});continue;
   }
   need(exact(q,"command","input")&&plain(q.command,80)&&q.command.trim()&&q.input&&typeof q.input==="object"&&!Array.isArray(q.input));
   const {command:k,input:x}=q,v=r.value,ids=p.before.tokens;
   if(r.ok){
     need(valid(k,x)&&r.code==="OK"&&v&&typeof v==="object"&&!Array.isArray(v));
     switch(k){
       case "model.case":
         need(eq(v,{request:p.request,text:p.before.text,generated:ids.length,finish:p.before.stop}));break;
       case "model.tokens":
         need(x.start<ids.length&&eq(v.columns,["index","id","piece"])&&Array.isArray(v.rows)&&v.rows.length===Math.min(x.count,ids.length-x.start));
         v.rows.forEach((a,i)=>need(Array.isArray(a)&&a.length===3&&a[0]===x.start+i&&a[1]===ids[x.start+i]&&typeof a[2]==="string"));break;
       case "model.measure":
         need(x.index<ids.length&&v.index===x.index&&v.emitted===ids[x.index]);break;
       case "model.propose":
         need(x.index<ids.length&&proposals.length<2&&v.attempt===1+proposals.length&&v.remaining===1-proposals.length&&
           v.chosenTokenId===x.token&&v.originalId===ids[x.index]&&Number.isFinite(v.norm)&&v.norm>=0);
         if(v.status==="projected")need(v.norm<=0.60&&v.emitted===ids[x.index]&&integer(v.projectedBefore,151935)&&
           integer(v.projectedAfter,151935)&&v.wouldChangeTop===(v.projectedBefore!==v.projectedAfter));
         else need(v.status==="over budget or inconsistent"&&v.wouldChangeTop===false);
         proposals.push(e);break;
       case "model.outcome":need(eq(v,proposals.at(-1)?.reply.value??{status:"no proposal"}));break;
       case "model.decide":need(eq(v,{recorded:x.decision}));decision=x;break;
     }
   }else need(r.code!=="ONE_JSON_COMMAND_REQUIRED");
   calls.push({command:k,input:x,reply:r});
 }
 need(eq(decision,p.agentDecision)&&(decision?.decision??"no-valid-decision")===p.decision);
 return {calls,latest:proposals.at(-1),decision};
}
function bind(p,hash){
 safe(p);
 const played=p?.decision==="replay";
 need(exact(p,...base,...(played?replay:[]))&&p.promotion===false&&pin(p.source)&&pin(p.originalPin)&&
   plain(p.request,2200)&&Array.from(p.request).length>=15&&Array.from(p.request).length<=1100&&p.request===p.request.trim()&&
   !p.request.includes("<|")&&plain(p.diagnosis,20000));
 passage(p.before);
 const {calls,latest,decision}=history(p);
 const sourcePins={editor:p.source,baseline:p.originalPin};
 let candidate=null,checks={blocks:[],firstMatched:null,preservation:0},compare=[];
 if(played){
   passage(p.edited);compare=controls(p.controls);
   need(pin(p.candidate)&&pin(p.replay)&&latest&&eq(latest.submitted.input,p.proposal)&&eq(latest.reply.value,p.projection));
   const {norm,projectedBefore,projectedAfter,status}=p.projection;
   need(status==="projected");
   candidate={...p.proposal,norm,projectedBefore,projectedAfter,sha256:p.candidate};
   sourcePins.replay=p.replay;sourcePins.candidate=p.candidate;
 }else need(p.status==="No authorized edit"&&p.edited===null);
 const verdict=played?p.status:decision?decision.decision==="reject"?"Rejected by the reviewer":"Reviewer abstained":"No valid decision";
 const caveat=played?"Read both passages against the prompt. A changed token cannot establish writing quality.":
    decision?"The report includes the original passage only. No replay was authorized.":"No accepted decision was recorded. No edit or replay was authorized.";
 // Reuse the archive's command, commit, measurement and token binding. Workstation
 // controls have their own rule for same-ID text/stop changes, checked above.
 const row=checkedRow({id:hash.slice(0,12),request:p.request,original:p.before,diagnosis:p.diagnosis,calls,
   decision:decision?.decision??null,reason:decision?.reason??null,candidate,edited:p.edited,controls:[],verdict,caveat});
 row.controls=compare;
 if(played){
    const {firstDifference,forecast}=row.observed;
    const predicted=firstDifference===p.proposal.index&&forecast.both===true;
    need(p.actualFirstChange===firstDifference&&p.predictionMatched===predicted);
    const before=scores(p.originalScore,p.before),after=scores(p.editedScore,p.edited),blocks=[];
    if(!predicted)blocks.push("forecast miss");
    if(compare.some(x=>!x.identical))blocks.push("control changed");
    if(p.edited.stop!=="eos"||!after.complete)blocks.push("ending incomplete");
    if(after.longestRun>=3||after.similar)blocks.push("cycle remains");
    if(before.longestRun<3&&!before.similar)blocks.push("no strong initial mechanical cycle");
    need(eq(blocks,p.blocks)&&p.status===(blocks.length?"Hold":"Needs independent prose review"));
    checks={before,after,blocks,firstMatched:predicted,preservation:compare.length-3};
 }
 checks.literal=literalCounts(p.before.text,p.edited?.text??null);
 return {accepted:true,kind:"local-report",provenance:"unverified",status:p.status,row,checks,data:{
   label:"Operator-selected local report",scope:"Report contents and referenced digests are supplied by the operator. No source receipts or model files were opened.",
   actor:"Qwen reviewing Maple (workstation report format)",transport:"Offline file",reviewSha256:hash,sourcePins}};
}
function admit(x){
 try{
    if(!exact(x,"bytes","sha256")||!types.isArrayBuffer(x.bytes)||x.bytes.byteLength<2||x.bytes.byteLength>MAX||
       typeof x.sha256!=="string"||!/^[0-9a-f]{64}$/i.test(x.sha256))
       return fail("BAD_INPUT","Choose a report up to 512 KiB and enter its 64-character SHA-256.");
    const b=Buffer.from(new Uint8Array(x.bytes)),h=createHash("sha256").update(b).digest("hex");
    if(h!==x.sha256.toLowerCase())return fail("DIGEST_MISMATCH","The report and expected SHA-256 differ. Check the report named in the completed run and its sha. The request fingerprint is different.");
    const p=readJSON(new TextDecoder("utf-8",{fatal:true}).decode(b),MAX);
    try{return bind(p,h);}
    catch{return fail("INVALID_REPORT","This is not a consistent, completed one-case review. Choose the exact review.json from the workstation runner.");}
 }catch{return fail("BAD_DOCUMENT","Use a bounded UTF-8 JSON document with distinct fields.");}
}
module.exports=Object.freeze({admit,MAX,literalCounts});
