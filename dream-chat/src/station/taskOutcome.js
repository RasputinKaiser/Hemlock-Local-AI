// Shared renderer and host summary. Export typed observations only. Never
// propagate arbitrary strings, names, prompts, arguments or private text.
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
 if(p?.schema!==1||!["edit","review","compare"].includes(p.kind)||!Array.isArray(effects))return null;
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
export function taskOutcome(t){
 const terminal=ended.includes(t.phase),phase=terminal?t.phase:"pending";
 const file=fileFacts(t,t.effects);
 const session=!Array.isArray(t.sessions)||!t.sessions.length?"unrecorded":
   t.sessions.some(s=>!["released","pending"].includes(s?.status))?"unconfirmed":
   t.sessions.some(s=>s.status==="pending")?"pending":"released";
 const changes=Array.isArray(t.effects)?t.effects.length:null;
 const flags=[];
 if(file?.conflict)flags.push("labelConflict");
 if(t.fileProof&&!file)flags.push("inconsistent");
 if(file?.saved&&terminal&&file.saved.inPrompt!=="complete")flags.push("checkSaved");
 if(file?.kind==="edit"&&terminal&&file.source.inPrompt==="none")flags.push("noSourcePage");
 if(phase==="failed")flags.push("failed");
 if(phase==="cancelled"&&changes)flags.push("cancelledAfterChange");
 if(session==="unconfirmed")flags.push("unconfirmed");
 return {schema:1,phase,session,fixture:t.fixture===true,changes,file,flags,timing:t.fixture?null:timings(t.turns)};
}
