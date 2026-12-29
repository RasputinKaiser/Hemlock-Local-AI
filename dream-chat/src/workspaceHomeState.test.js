import test from "node:test";
import assert from "node:assert/strict";
import {modelCatalog,modelOpenFeedback,projectFolderFeedback} from "./workspaceHomeState.js";
test("catalog keeps genuine flags, multilingual labels, and no private response fields",()=>{
 const title="Überlange Modellbezeichnung ".repeat(10)+"漢字 / العربية";
 assert.deepEqual(modelCatalog([{id:"maple",title,ready:true,dream:true,path:"private"},{id:"maple",title:"duplicate"},{id:"bad-id",title:"bad"},{id:"liquid",title:"Liquid",ready:"true",dream:1}]),[
   {id:"maple",title,ready:true,dream:true},{id:"liquid",title:"Liquid",ready:false,dream:false}
 ]);
 assert.deepEqual(modelCatalog([]),[]);
 assert.throws(()=>modelCatalog(null),TypeError);
});
test("runtime errors are recoverable and omit raw paths or connection details",()=>{
 assert.match(modelOpenFeedback(Error("ECONNREFUSED C:/private/example")),/Try again/);
 assert.doesNotMatch(modelOpenFeedback(Error("ECONNREFUSED C:/private/example")),/private|ECONNREFUSED/);
 assert.match(modelOpenFeedback(Error("timed out")),/respond in time/);
 assert.match(modelOpenFeedback(Error("Another local model is opening")),/Wait/);
});
test("folder cancellation and failures keep the workspace open",()=>{
 assert.equal(projectFolderFeedback("opened").dismiss,true);
 assert.deepEqual(projectFolderFeedback("cancelled"),{dismiss:false,text:"No project folder changed."});
 assert.equal(projectFolderFeedback("failed").dismiss,false);
});
