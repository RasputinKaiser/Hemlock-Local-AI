"use strict";
const {reasonFor}=require("../src/station/replyFailures.js");
function rejectReply(t,code){
 const reason=reasonFor(code);
 if(!reason)throw Error("Unknown rejection");
 t.failure={code,call:t.turns.length};
 throw Error(reason.message);
}
module.exports={rejectReply};
