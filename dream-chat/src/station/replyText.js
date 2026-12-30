// Literal comparison only. Never interpret a marker as a trusted boundary.
// A copy is offered only when the entire trimmed payload on each side agrees.
import {copyName} from "./fileText.js";
const mark="</think>";
const clean=s=>typeof s==="string"&&s.length<=8192&&s.isWellFormed()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(s);
export function repeatedAnswer(t){
 const s=t?.output;
 if(!clean(s)||!s.includes(mark))return null;
 const [before,after,...rest]=s.split(mark);
 if(rest.length||!before.trim()||before.trim()!==after.trim()||
    /<\/?think\b|<\|(?:im_start|im_end)\|>/i.test(before))return null;
 return after.trim();
}
export function oneCopy(t){
 const turn=Array.isArray(t?.turns)&&t.turns.length===1&&t.turns[0];
 return t?.phase==="complete"&&["chat","direct"].includes(t.mode)&&!t.parent&&
   Array.isArray(t.children)&&!t.children.length&&Array.isArray(t.effects)&&!t.effects.length&&
   turn?.finish==="stop"&&turn.text===t.output&&!t.failure&&!t.error?repeatedAnswer(t):null;
}
export function replyDraft(archive,documents,ref){
 if(!Array.isArray(archive)||!Array.isArray(documents)||!ref||typeof ref.id!=="string"||!ref.id||typeof ref.single!=="boolean")return null;
 const rows=archive.filter(t=>t?.id===ref.id);
 if(rows.length!==1)return null;
 const t=rows[0],text=ref.single?oneCopy(t):t.output;
 if(!["complete","failed","cancelled"].includes(t.phase)||!clean(text)||!text.trim())return null;
 const stem=t.phase!=="complete"?"fragment":ref.single?"single-answer":"answer";
 const name=copyName(stem+".txt",documents);
 return name?{name,base:0,text,dirty:true}:null;
}
