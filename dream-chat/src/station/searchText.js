// Search the original string. Lowercasing a complete document changes the
// offsets after characters such as İ. The literal pattern also handles symbols.
export const literalPattern=s=>s.replace(/[.*+?^$()|[\]{}\\]/g,"\\$&");
export function literalSearch(query) {
 if(typeof query!=="string"||!query.trim()||!query.isWellFormed()||query.length>240)return null;
 const re=new RegExp(literalPattern(query),"iu");
 return (record,fields)=>{
   for(const field of fields){
     const s=record?.[field];
     if(typeof s!=="string")continue;
     const found=re.exec(s);
     if(found)return {field,start:found.index,end:found.index+found[0].length};
   }
   return null;
 };
}

export function excerpt(text,span,radius=32) {
 const {start,end}=span;
 let left=Math.max(0,start-radius),right=Math.min(text.length,end+radius);
 if(/[\udc00-\udfff]/.test(text[left]))left--;
 if(/[\ud800-\udbff]/.test(text[right-1]))right++;
 return {before:(left?"…":"")+text.slice(left,start),match:text.slice(start,end),
   after:text.slice(end,right)+(right<text.length?"…":"")};
}

export function checkedHit(row,hit) {
 const text=row?.[hit?.field];
 return typeof text==="string"&&Number.isSafeInteger(hit.start)&&Number.isSafeInteger(hit.end)&&
   hit.start>=0&&hit.end>hit.start&&hit.end<=text.length&&text.slice(hit.start,hit.end)===hit.match;
}
