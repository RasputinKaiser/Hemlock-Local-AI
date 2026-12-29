"use strict";
// Human staging only. No paths, environment, model, host trial or transcript.
// Raw prompts never enter a Station snapshot, tool registry or shared note.
const {createHash}=require("node:crypto");
const {exact,readJSON}=require("./desktop_actions.cjs");
const schema="hemlock.clinic.request.v1";
const need=(ok,reason)=>{if(!ok)throw Error(reason)};
function prepare(x){
  need(exact(x,"schema","prompt","controls","holdouts")&&x.schema===schema,"Use the clinic request schema");
  need(Array.isArray(x.controls)&&x.controls.length===3,"Provide three calibration prompts");
  need(Array.isArray(x.holdouts)&&x.holdouts.length>=1&&x.holdouts.length<=3,"Provide one to three preservation prompts");
  const seen=new Set();
  function field(v,label){
    need(typeof v==="string"&&v.length<=8192&&
      !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\p{Cf}\p{Cs}]/u.test(v)&&!v.includes("<|"),
      label+" must be plain text without control markers");
    const s=v.trim(),length=Array.from(s).length;
    need(length>=15&&length<=1100,label+" must be 15 to 1,100 characters after trimming");
    // Language quality is a reviewer decision. Reject empty markup, file and
    // tool requests, without interpreting normal word counts as edit settings.
    need(/[a-zA-Z]{2}/.test(s)&&!/[^\p{Script=Latin}\P{L}]/u.test(s),label+" must be an English writing prompt");
    need(!/(?:[a-z]:[\\/]|\\\\[^\\\s]|https?:\/\/|(?:^|\s)\/[a-z0-9._/-]+\/|\b[\w-]+\.(?:jsonl?|gguf|bin|ckpt|pt|safetensors|py|exe|ps1|txt|md|csv|html?)\b)/i.test(s),
      label+" must contain a writing request without filenames or links");
    need(!/\bmodel\.(?:case|tokens|measure|propose|outcome|decide)\b|\b(?:token(?:\s*(?:id|index))?|logit(?:\s*(?:shift|bias))?|weight\s*(?:row|index)|shift|index)\s*(?:[#=:]|by|to|is)?\s*[+-]?(?:\d|\.\d)/i.test(s),
      label+" must not specify an edit");
    const canonical=s.normalize("NFKC").toLowerCase().replace(/\s+/g," ");
    need(!seen.has(canonical),label+" duplicates another prompt");
    seen.add(canonical);return s;
  }
  const request={schema,prompt:field(x.prompt,"Writing prompt"),
    controls:Array.from(x.controls,(v,i)=>field(v,"Calibration "+(i+1))),
    holdouts:Array.from(x.holdouts,(v,i)=>field(v,"Preservation "+(i+1)))};
  const json=JSON.stringify(request,null,2);
  const sha256=createHash("sha256").update(json,"utf8").digest("hex");
  return {request,json,sha256,bytes:Buffer.byteLength(json,"utf8")};
}
function copy(x,write){
  need(exact(x,"request","sha256")&&typeof write==="function","No reviewed draft");
  const result=prepare(x.request);
  need(result.sha256===x.sha256,"The request changed. Check the prompts again.");
  write(result.json);
  return {copied:true,sha256:result.sha256};
}
module.exports=Object.freeze({schema,prepare,copy});
// A trusted operator may populate the same inert contract from stdin. No
// arguments or paths, generated examples, tools or model service.
if(require.main===module){
  try{
    need(process.argv.length===2,"Send only a JSON request on stdin");
    const b=require("node:fs").readFileSync(0);
    need(b.length<=65536,"Request too large");
    const x=readJSON(new TextDecoder("utf-8",{fatal:true}).decode(b),65536);
    process.stdout.write(prepare(x).json);
  }catch{process.stderr.write("Invalid blind review request\n");process.exitCode=2;}
}
