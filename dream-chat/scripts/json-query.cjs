"use strict";
// Small metadata tools share a single bounded JSON message on stdin.
// Never treat an argument as a filename, a URL or a command.
const {readJSON}=require("../electron/desktop_actions.cjs");
const MAX=262144;
module.exports=function query(action,invalid){
 async function read(){
   if(process.argv.length!==2)return invalid("STDIN_ONLY");
   let n=0;
   const bytes=[];
   for await(const part of process.stdin){
     n+=part.length;if(n>MAX)return invalid("TOO_LARGE");
     bytes.push(part);
   }
   let input;
   try{input=readJSON(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(bytes)),MAX)}
   catch{return invalid("BAD_JSON")}
   return action(input);
 }
 read().catch(()=>invalid("UNAVAILABLE")).then(res=>{
   process.exitCode=res.ok?0:2;process.stdout.write(JSON.stringify(res)+"\n");
 });
};
