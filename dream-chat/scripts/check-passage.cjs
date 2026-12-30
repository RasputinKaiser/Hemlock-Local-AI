"use strict";
// Verifies a structured opinion when supplied. A disagreement returns the
// independent calculation and a nonzero exit status. No evaluation of code.
const {checkPassage,passageError,maxPassageBytes,readPassage}=require("../src/station/editWindow.js");
module.exports={checkPassage};
if(require.main===module)require("./json-query.cjs")(checkPassage,passageError,{
 maxBytes:maxPassageBytes,readPacket:readPassage,
 status:result=>result.comparison?.matches===false?3:0
});
