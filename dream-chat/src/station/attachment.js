// Shared preview. The host builds this again from its own saved version.
// Limit the complete user message in UTF-8 bytes. The runtime checks usage
// independently. Never shorten a question or silently drop part of a draft.
export const budget=2800;
const encoder=new TextEncoder();
const valid=s=>typeof s==="string"&&s.isWellFormed()&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/u.test(s);
export function attachment(task,name,version,text){
 if(![name,text,task].every(valid)||!Number.isSafeInteger(version)||version<1)
   return {error:"Check for hidden controls or broken characters. You can use a file tool review instead."};
 if(!text.trim())return {error:"Save a file with text before attaching it."};
 const content=task+"\n\nAttached file · "+name+" · v"+version+"\n"+text;
 const bytes=encoder.encode(content).length;
 if(bytes>budget)return {bytes,error:"Shorten the question or use a file tool review. Nothing will be cut."};
 return {bytes,content};
}
