// Shared renderer and host summary. Export typed observations only. Never
// propagate arbitrary strings, names, prompts, arguments or private text.
import {replyFailure} from "./replyFailures.js";
import {lookupFacts} from "./lookupFacts.js";
import {budget} from "./attachment.js";
const stages=["none","partial","complete"];
const version=n=>Number.isSafeInteger(n)&&n>=1;
const ended=["complete","cancelled","failed"];
function page(v){
 if(!v||!version(v.version)||!Number.isSafeInteger(v.reads)||v.reads<0||
    !stages.includes(v.returned)||!stages.includes(v.inPrompt)||
    stages.indexOf(v.inPrompt)>stages.indexOf(v.returned)||
    (v.returned==="none")!==(v.reads===0))return null;
 return {version:v.version,reads:v.reads,returned:v.returned,inPrompt:v.inPrompt};
}
function fileFacts(t,effects){
 const p=t.fileProof;
 if(p?.schema!==1||!Array.isArray(effects))return null;
 if(p.kind==="direct"){
   const v=p.source,turn=t.turns?.[0];
   if(t.mode!=="direct"||t.reading?.delivery!=="direct"||t.parent||t.thread||t.studyProfile||
      !version(v?.version)||v.version!==t.reading.version||!version(v.bytes)||v.bytes>budget||
      !["complete","none"].includes(v.inPrompt)||p.saved!==null||effects.length||
      !Array.isArray(t.turns)||t.turns.length>1||!Array.isArray(t.children)||t.children.length)return null;
   if(v.inPrompt==="complete"&&(!version(turn?.promptTokens)||!Number.isSafeInteger(turn.outputTokens)||
      turn.outputTokens<0||turn.outputTokens>192||turn.outputTokens+turn.promptTokens>4096))return null;
   if(t.phase==="complete"&&(v.inPrompt!=="complete"||turn.finish!=="stop"||typeof t.output!=="string"||
      !t.output.trim()||turn.text!==t.output))return null;
   return {kind:"direct",source:{version:v.version,bytes:v.bytes,inPrompt:v.inPrompt},saved:null,label:null,conflict:false};
 }
 if(t.mode==="direct"||t.reading?.delivery!==undefined||!["edit","review","compare"].includes(p.kind))return null;
 const source=page(p.source),saved=page(p.saved);
 if(!source||p.saved!==null&&!saved)return null;
 if(saved&&(p.kind!=="edit"||saved.version!==source.version+1||effects.length!==1||
    effects[0]?.command!=="files.replace"||effects[0].version!==saved.version||effects[0].readback!==saved.returned))return null;
 if(!saved&&effects.length)return null;
 // Report only an explicit first-word label requested as a choice. A
 // sentence about an edit, an inferred sentiment or a missing answer is not a vote.
 const requested=typeof t.task==="string"&&/\bEDIT\b/.test(t.task)&&/\bKEEP\b/.test(t.task);
 const label=p.kind==="edit"&&requested&&t.phase==="complete"&&typeof t.output==="string"
   ?t.output.trimStart().match(/^(EDIT|KEEP)(?:\s|$|[.,:!—-])/u)?.[1]||null:null;
 return {kind:p.kind,source,saved,label,conflict:!!label&&!!saved!==(label==="EDIT")};
}
export function timings(turns){
 if(!Array.isArray(turns)||!turns.length)return null;
 const result={calls:turns.length};
 for(const key of ["promptTokens","outputTokens","queueMs","wallMs","verifyMs","loadMs","elapsedMs"]){
   const valid=turns.every(r=>Number.isSafeInteger(r?.[key])&&r[key]>=0);
   const sum=valid?turns.reduce((n,r)=>n+r[key],0):null;
   result[key]=Number.isSafeInteger(sum)?sum:null;
 }
 return result;
}
function group(r,file){
 const direct=file?.kind==="direct";
 if(!r||!direct&&file?.kind!=="review"||r.version!==file.source.version||
    typeof r.id!=="string"||!/^[a-f0-9]{32}$/.test(r.id)||!["models","files"].includes(r.mode)||
    !(direct&&r.mode==="models"?[1,2,3]:[2,3]).includes(r.total)||!Number.isInteger(r.index)||r.index<1||r.index>r.total)return null;
 return {id:r.id,index:r.index,total:r.total,mode:r.mode,version:r.version,...(direct?{delivery:"direct"}:{})};
}
function checkedQuotes(t,file){
 const p=t.reading?.quotes;
 if(t.phase!=="complete"||file?.source.inPrompt!=="complete"||!Number.isInteger(p?.checked)||p.checked<0||p.checked>8||
    !Number.isInteger(p.matched)||p.matched<0||p.matched>p.checked||typeof p.incomplete!=="boolean")return null;
 return {checked:p.checked,matched:p.matched,incomplete:p.incomplete};
}
export function taskOutcome(t){
 const terminal=ended.includes(t.phase),phase=terminal?t.phase:"pending";
 const file=fileFacts(t,t.effects);
 const session=!Array.isArray(t.sessions)||!t.sessions.length?"unrecorded":
   t.sessions.some(s=>!["released","pending"].includes(s?.status))?"unconfirmed":
   t.sessions.some(s=>s.status==="pending")?"pending":"released";
 const changes=Array.isArray(t.effects)?t.effects.length:null;
 const flags=[];
 if(file?.conflict)flags.push("labelConflict");
 if((t.fileProof||t.mode==="direct")&&!file)flags.push("inconsistent");
 if(file?.kind==="direct"&&terminal&&file.source.inPrompt==="none")flags.push("noAttachment");
 if(file?.saved&&terminal&&file.saved.inPrompt!=="complete")flags.push("checkSaved");
 if((file?.kind==="edit"||file?.kind==="review")&&terminal&&file.source.inPrompt==="none")flags.push("noSourcePage");
 if(phase==="failed")flags.push("failed");
 if(phase==="cancelled"&&changes)flags.push("cancelledAfterChange");
 if(session==="unconfirmed")flags.push("unconfirmed");
 const lookup=lookupFacts(t);
 if(t.lookupProof&&!lookup&&terminal)flags.push("lookupUnknown");
 if(lookup?.cycle&&terminal)flags.push("readCycle");
 if(lookup&&terminal&&lookup.bodies>lookup.delivered)flags.push("undelivered");
 if(lookup&&phase==="complete"&&!lookup.other&&!lookup.delegations&&!lookup.reads.length)flags.push("noLookup");
 const reading=group(t.reading,file),quotes=reading?checkedQuotes(t,file):null;
 if(quotes&&quotes.matched<quotes.checked)flags.push("quoteMismatch");
 const failure=replyFailure(t);
 const chatContext=t.mode==="chat"&&["fresh","previous","partial"].includes(t.chatContext)?t.chatContext:null;
 return {schema:1,phase,session,...(lookup?{lookup}:{}),...(chatContext?{chatContext}:{}),...(failure?{failure}:{}),...(reading?{reading,quotes}:{}),fixture:t.fixture===true,changes,file,flags,timing:t.fixture?null:timings(t.turns)};
}

// An agent can follow a completed task ID from threads.list. Return only
// bounded metadata. A missing archive member is never a unanimous opinion.
export function reviewFacts(archive,member){
 const first=taskOutcome(member).reading;
 if(!first||!Array.isArray(archive))return null;
 const rows=archive.filter(t=>t.reading?.id===first.id);
 if(!rows.length||rows.length>first.total)return null;
 const entries=[],names=new Set(),agents=new Set(),positions=new Set(),ids=new Set();
 for(const t of rows){
   const r=taskOutcome(t),g=r.reading;
   if(!g||g.mode!==first.mode||g.delivery!==first.delivery||g.total!==first.total||r.phase==="pending"||positions.has(g.index)||
      t.task!==member.task||t.studyProfile!==member.studyProfile||!["maple","liquid3","qwen4"].includes(t.agent)||
      typeof t.id!=="string"||!/^[0-9a-f-]{36}$/.test(t.id)||ids.has(t.id)||
      typeof t.reading.name!=="string"||!t.reading.name)return null;
   agents.add(t.agent);names.add(t.reading.name);positions.add(g.index);ids.add(t.id);
   if(g.mode==="models"&&(g.version!==first.version||t.reading.hash!==member.reading.hash))return null;
   entries.push({id:t.id,index:g.index,version:g.version,agent:t.agent,phase:r.phase,session:r.session,
     fixture:r.fixture,...(r.failure?{failure:r.failure}:{}),quotes:r.quotes,coverage:r.file.source.inPrompt,calls:r.timing?.calls??null});
 }
 if(first.mode==="models"?names.size!==1||agents.size!==rows.length:agents.size!==1||names.size!==rows.length)return null;
 return {schema:1,id:first.id,mode:first.mode,total:first.total,missing:first.total-entries.length,
   ...(first.delivery?{delivery:first.delivery}:{}),
   entries:entries.sort((a,b)=>a.index-b.index)};
}
