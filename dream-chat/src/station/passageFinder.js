// Keep every offset in the original string. Terms are literal, even when
// they look like a regular expression. Only expand one active result at a time.
import {literalPattern} from "./searchText.js";

export const TERM_LIMIT=8;

export function finder(query,mode="phrase"){
 if(typeof query!=="string"||!query.isWellFormed()||query.length>240||!query.trim()||
    !["phrase","terms"].includes(mode))return null;
 const terms=[];
 for(const piece of mode==="terms"?query.trim().split(/\s+/u):[query.trim()]){
   if(terms.some(({same})=>same.test(piece)))continue;
   if(terms.length===TERM_LIMIT)return null;
   const source=literalPattern(piece);
   terms.push({same:new RegExp("^(?:"+source+")$","iu"),first:new RegExp(source,"iu"),
     all:new RegExp(source,"giu")});
 }
 function find(row,fields){
   const covered=new Set(),locations=[];
   for(const field of fields){
     const value=row[field];
     if(typeof value!=="string"||!value)continue;
     let width=0,first;
     for(const t of terms){
       const m=t.first.exec(value);
       if(!m)continue;
       covered.add(t);
       width++;
       if(!first||m.index<first.start||m.index===first.start&&m[0].length>first.match.length)
         first={field,start:m.index,end:m.index+m[0].length,match:m[0]};
     }
     if(first)locations.push({width,first});
   }
   if(!locations.length)return null;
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
 return {find,occurrences,total:terms.length};
}

export const orderResults=(a,b)=>(b.record?.count||0)-(a.record?.count||0)||(b.at||0)-(a.at||0);
export const partNames={text:"File",name:"File name",body:"Note",title:"Title",task:"Request",output:"Reply"};
