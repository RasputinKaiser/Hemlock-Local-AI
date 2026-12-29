"use strict";
// Synthetic fixtures. This dependency is excluded from the desktop.
const {createHash}=require("node:crypto");
const {example,denied}=require("./clinic_inbox.fixture.cjs");
const {contract}=require("./intake_review.cjs");
const hash=b=>createHash("sha256").update(b).digest("hex");
const wire=(p,raw=Buffer.from(JSON.stringify(p)))=>Buffer.from("HEMLOCK_INTAKE "+hash(raw)+" "+raw.toString("base64")+"\n");
function box(mode="diagnose",vote="LEAVE",edited=false){
 const report=edited?example():denied(),b=Buffer.from(JSON.stringify(report));
 const status=vote==="LEAVE"?"leave":vote==="INVALID"?"invalid":mode==="repair"?"reviewed":"referred";
 const editor=status==="reviewed";
 return {schema:"hemlock.operator.intake.v1",contract,sha:"7".repeat(64),holdouts:1,
   outcome:{schema:"hemlock.intake.v1",mode,vote,status,edited,promotion:false,prompt:report.request,
      before:report.before,request:"4".repeat(64),rationale:vote==="INVALID"?"REFER. Incomplete":vote+"! Synthetic only.",
      result:"intake-000000aabbcc",transaction:editor?"transaction-abcdef123456":null,reportSha:editor?hash(b):null},
   review:editor?b.toString("base64"):null};
}
module.exports={box,wire};
