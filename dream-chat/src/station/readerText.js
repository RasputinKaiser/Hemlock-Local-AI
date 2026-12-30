import {findSpans} from "./fileText.js";

const characters=new Intl.Segmenter(undefined,{granularity:"grapheme"});
const words=new Intl.Segmenter(undefined,{granularity:"word"});
const breaks=/\r\n?|[\n\u2028\u2029]/gu;

export function readerIndex(text){
 const lines=[],next=new Map();
 let start=0,count=0;
 for(const m of text.matchAll(breaks)){
   lines.push({start,end:m.index});start=m.index+m[0].length;
 }
 lines.push({start,end:text.length});
 for(const {segment,index} of characters.segment(text))next.set(index,index+segment.length);
 for(const part of words.segment(text))if(part.isWordLike)count++;
 return {text,lines,next,count};
}

function lineAt(lines,offset){
 let lo=0,hi=lines.length;
 while(hi-lo>1){
   const mid=(lo+hi)>>1;
   if(offset<lines[mid].start)hi=mid;else lo=mid;
 }
 return lo+1;
}

// Lines use the convention printed in an editor. Offsets share the
// zero-based UTF-16 coordinates of saved searches and agent passages.
export function locate(index,kind,raw){
 if(typeof raw!=="string"||!/^(?:0|[1-9][0-9]{0,7})$/.test(raw))return null;
 const n=Number(raw),{lines,next}=index;
 if(kind==="line"&&n>=1&&n<=lines.length)return {...lines[n-1],line:n};
 if(kind==="offset"&&next.has(n))return {start:n,end:next.get(n),line:lineAt(lines,n)};
 return null;
}

export function readerHits(index,query,matchCase=false){
 if(typeof query!=="string"||!query||query.length>240||/[\r\n]/u.test(query))return [];
 const {text,lines,next}=index;
 return findSpans(text,query,matchCase)
   .filter(h=>next.has(h.start)&&(h.end===text.length||next.has(h.end)))
   .map(h=>({...h,line:lineAt(lines,h.start)}));
}

export function initialMatch(index,hit){
 if(!hit||!Number.isInteger(hit.start)||!Number.isInteger(hit.end)||hit.start<0||hit.start>=hit.end||hit.end>index.text.length)return null;
 const query=index.text.slice(hit.start,hit.end);
 if(hit.match!==undefined&&hit.match!==query)return null;
 const position=readerHits(index,query).findIndex(h=>h.start===hit.start&&h.end===hit.end);
 return position<0?null:{query,position};
}

// Reverse editorOffset only at the point of entry. The displayed copy
// and all navigation keep the original text and original line endings.
export function editorSpan(text,start,end){
 if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||start>=end||end>text.length)return null;
 let a=start,b=end;
 for(const m of text.matchAll(/\r\n/g)){
   if(m.index<a)a++;
   if(m.index<b)b++;
   else break;
 }
 return b>text.length?null:{start:a,end:b};
}
