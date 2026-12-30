"use strict";
// Run only on explicit inspection. Analyze the visible reply, never prompts,
// raw commands, tool results, rejected private grants or another thread.
const {report}=require("./incident/phrase_review.cjs");
const {inspect}=require("./review_quotes.cjs");
const {taskOutcome}=require("../src/station/taskOutcome.js");
const {oneCopy,repeatedAnswer}=require("../src/station/replyText.js");
const {findSpans}=require("../src/station/fileText.js");

function repeats(text){
 try{
   const data=report({text}),strongest=data.runs.reduce((a,b)=>
     !a||b.width*b.copies>a.width*a.copies?b:a,null);
   return {sentenceGroups:data.sentences.length,
     firstGroup:data.sentences[0]?.slice(0,8)??[],firstSize:data.sentences[0]?.length??0,
     runs:data.runs.length,strongest};
 }catch{return null;}
}
function counts(h,t){
 try{
   const result=taskOutcome(t);
   if(!result.reading||!result.quotes)return null;
   const {body,hits,incomplete}=inspect(h,{id:t.id});
   const copies=hits.map(p=>findSpans(body,t.output.slice(p.start,p.end)).length);
   if(copies.length!==result.quotes.checked||copies.filter(Boolean).length!==result.quotes.matched||
      incomplete!==result.quotes.incomplete)return null;
   return {version:result.reading.version,copies,incomplete};
 }catch{return null;}
}
function checkReply(h,t){
 if(!t||!["complete","failed","cancelled"].includes(t.phase)||!Array.isArray(t.turns)||
    t.output!=null&&typeof t.output!=="string")return null;
 const turn=t.turns.at(-1);
 const finish=["stop","length","other"].includes(turn?.finish)?turn.finish:null;
 const text=typeof t.output==="string"?t.output:"";
 if(text.length>8192||!text.isWellFormed()||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))return null;
 const visible=!!text.trim();
 const blank=typeof turn?.text==="string"&&!turn.text.trim();
 if(!visible&&t.phase==="complete")return null;
 return {schema:1,phase:t.phase,fixture:t.fixture===true,finish,
   visible:!visible?blank?"empty":"unavailable":t.phase==="complete"?"answer":"fragment",
   characters:text.length,generated:Number.isSafeInteger(turn?.outputTokens)&&turn.outputTokens>=0?turn.outputTokens:null,
   marker:text.includes("</think>"),identical:!!repeatedAnswer(t),singleCopy:!!oneCopy(t),
   repeats:visible?repeats(text):null,quotes:visible?counts(h,t):null};
}
module.exports={checkReply};
