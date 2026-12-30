"use strict";
// One JSON object on stdin. Never load a model, invoke a worker or run input.
const {checkWindow,windowError}=require("../src/station/editWindow.js");
module.exports={checkWindow};
if(require.main===module)require("./json-query.cjs")(checkWindow,windowError);
