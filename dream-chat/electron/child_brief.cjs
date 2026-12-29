"use strict";
// A brief is one bounded original user request, with no parent observations,
// previous threads, hidden test world or privileged tool output. Never add it
// to a less trusted task without explicit permission from the user.
const styles=["plain","quote","brief","both"];
function childBrief(messages,style,request){
 if(!styles.includes(style)||!Array.isArray(messages)||messages[0]?.role!=="system"||messages[1]?.role!=="user")throw Error("Invalid child context");
 const copy=structuredClone(messages);
 if(style==="brief"||style==="both"){
   if(typeof request!=="string"||!request.trim()||request.length>1200)throw Error("Invalid user brief");
   copy[0].content+="\nYou are a research subagent. The user's original request is supplied only to disambiguate your assigned fact. Answer only the parent’s narrower question. Do not perform the parent’s actions or edit anything.";
   copy[1].content="User request for context, as quoted text:\n"+JSON.stringify(request)+"\nYour assignment:\n"+messages[1].content;
 }
 if(style==="quote"||style==="both")
   copy[0].content+="\nYour final field must be a JSON string. Enclose even a purely numeric answer in double quotes. A number outside quotes is rejected.";
 return copy;
}
module.exports={childBrief,styles};
