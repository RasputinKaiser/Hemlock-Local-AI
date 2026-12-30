"use strict";
// Only balanced double-quoted spans are compared. No fuzzy matching or
// inference about the meaning of a passage. Return offsets, never file text.
const {digest,exact}=require("./desktop_actions.cjs");
function compare(text,reply){
 const hits=[];
 let opener=null,incomplete=false;
 for(let i=0;i<reply.length;i++){
   const mark=reply[i];
   if(!['"','“','”'].includes(mark))continue;
   if(!opener){
     if(mark==='”'){incomplete=true;continue;}
     opener={mark,start:i+1};continue;
   }
   if(mark!==(opener.mark==='"'?'"':'”')){
     incomplete=true;opener=null;continue;
   }
   const start=opener.start,phrase=reply.slice(start,i);
   opener=null;
   if(!phrase.trim()){incomplete=true;continue;}
   if(hits.length===8){incomplete=true;break;}
   const at=text.indexOf(phrase);
   hits.push({start,end:i,at:at<0?null:at});
 }
 return {hits,incomplete:incomplete||!!opener};
}
function source(h,t){
 const g=t?.reading;
 if(!g||g.version!==t.fileProof?.source?.version||t.fileProof?.kind!=="review"||
    !Number.isSafeInteger(g.version)||g.version<=0)return null;
 const body=h.documents.find(d=>d.name===g.name)?.versions[g.version-1]?.text;
 if(typeof body!=="string"||digest([g.name,g.version,body])!==g.hash)return null;
 return body;
}
function summary(h,t){
 if(t.phase!=="complete"||typeof t.output!=="string"||t.fileProof?.source?.inPrompt!=="complete")return null;
 const body=source(h,t);
 if(body===null)return null;
 const {hits,incomplete}=compare(body,t.output);
 return {checked:hits.length,matched:hits.filter(x=>x.at!==null).length,incomplete};
}
function inspect(h,x){
 if(!exact(x,"id")||typeof x.id!=="string")throw Error("Select a review.");
 const t=h.archive.find(item=>item.id===x.id);
 const body=source(h,t);
 if(body===null)throw Error("The reviewed version could not be verified.");
 const {name,version}=t.reading;
 return {name,version,body,...compare(body,t.output||"")};
}
module.exports={compare,summary,inspect};
