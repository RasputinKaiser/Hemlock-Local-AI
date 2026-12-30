// Keep every offset in the original string. Terms are literal, even when
// they look like a regular expression. Only expand one active result at a time.
import {literalPattern} from "./searchText.js";

export const TERM_LIMIT=8;

// Word boundaries surround the complete literal. Treat marks, connector
// punctuation and joiners as part of words. An ASCII \b misses many names.
const wordChar=String.raw`[\p{L}\p{M}\p{N}\p{Pc}\u200C\u200D]`;
export function finder(query,mode="phrase",required=[],wholeWords=false){
 return compile(query,mode,required,wholeWords);
}

// One desktop search area only. Keep the last first-hit (or miss) per
// row, field and term slot. No history of queries or global text index.
// The one-shot CLI and verifier keep using finder() without this cache.
export function localFinder(){
 const rows=new WeakMap();
 function read(row,field,value,t){
   let fields=rows.get(row);
   if(!fields){fields=new Map();rows.set(row,fields)}
   let slots=fields.get(field);
   if(!slots){slots=[];fields.set(field,slots)}
   const old=slots[t.index];
   if(old&&old.value===value&&old.wholeWords===t.wholeWords){
     if(old.term===t.term)return old.match;
     // A longer literal must include its well-formed prefix. Only a miss
     // carries over. A longer hit may start later in the same field.
     // With word edges "boa" can miss where "boat" succeeds.
     if(!t.wholeWords&&!old.match&&t.term.startsWith(old.term))return null;
   }
   const match=t.first.exec(value);
   slots[t.index]={term:t.term,wholeWords:t.wholeWords,value,match};
   return match;
 }
 return (query,mode="phrase",required=[],wholeWords=false)=>compile(query,mode,required,wholeWords,read);
}

function compile(query,mode,required,wholeWords,read){
 if(typeof wholeWords!=="boolean")return null;
 if(typeof query!=="string"||!query.isWellFormed()||query.length>240||!query.trim()||
    !["phrase","terms"].includes(mode))return null;
 const terms=[];
 for(const piece of mode==="terms"?query.trim().split(/\s+/u):[query.trim()]){
   if(terms.some(({same})=>same.test(piece)))continue;
   if(terms.length===TERM_LIMIT)return null;
   const literal=literalPattern(piece);
   const source=wholeWords?"(?<!"+wordChar+")"+literal+"(?!"+wordChar+")":literal;
   terms.push({term:piece,index:terms.length,wholeWords,same:new RegExp("^(?:"+literal+")$","iu"),first:new RegExp(source,"iu"),
     all:new RegExp(source,"giu")});
 }
 if(!Array.isArray(required)||required.length>terms.length||mode!=="terms"&&required.length)return null;
 const need=new Set();
 for(const name of required){
   if(typeof name!=="string"||name.length>240)return null;
   const t=terms.find(t=>t.same.test(name));
   if(!t||need.has(t))return null;
   need.add(t);
 }
 // One fresh tally per traversal. Count each item at most once per term,
 // before the intersection, even when a word occurs in both saved fields.
 const summary=()=>terms.map(t=>({term:t.term,items:0,required:need.has(t)}));
 const visible=t=>!need.size||need.has(t);
 function find(row,fields,stats){
   const covered=new Set(),locations=[];
   for(const field of fields){
     const value=row[field];
     if(typeof value!=="string"||!value)continue;
     let width=0,first;
     for(const t of terms){
       const m=read?read(row,field,value,t):t.first.exec(value);
       if(!m)continue;
       covered.add(t);
       if(!visible(t))continue;
       width++;
       if(!first||m.index<first.start||m.index===first.start&&m[0].length>first.match.length)
         first={field,start:m.index,end:m.index+m[0].length,match:m[0]};
     }
     if(first)locations.push({width,first});
   }
   if(stats)for(const t of covered)stats[t.index].items++;
   if(!locations.length)return null;
   for(const t of need)if(!covered.has(t))return null;
   // Prefer the field that contains more distinct terms. Ties preserve
   // the app's usual order, for example the reply before the request.
   locations.sort((a,b)=>b.width-a.width);
   return {count:covered.size,total:terms.length,first:locations[0].first,fields:locations.map(x=>x.first.field)};
 }
 function occurrences(row,record){
   const found=[];
   for(const field of record.fields){
     const offsets=new Map();
     for(const t of terms){
       if(!visible(t))continue;
       for(const m of row[field].matchAll(t.all)){
         const old=offsets.get(m.index);
         if(!old||old.match.length<m[0].length)
           offsets.set(m.index,{field,start:m.index,end:m.index+m[0].length,match:m[0]});
       }
     }
     for(const hit of Array.from(offsets.values()).sort((a,b)=>a.start-b.start))found.push(hit);
   }
   return found;
 }
 return {find,occurrences,summary,total:terms.length};
}

export const orderResults=(a,b)=>(b.record?.count||0)-(a.record?.count||0)||(b.at||0)-(a.at||0);
export const partNames={text:"File",name:"File name",body:"Note",title:"Title",task:"Request",output:"Reply"};
