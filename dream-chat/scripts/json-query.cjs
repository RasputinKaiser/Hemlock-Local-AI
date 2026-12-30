"use strict";
// Small metadata tools share a single bounded JSON message on stdin.
// Never treat an argument as a filename, a URL or a command.
const {readJSON}=require("../electron/desktop_actions.cjs");
module.exports=function query(action,invalid,{maxBytes:MAX=262144,status=()=>0,readPacket}={}){
 async function read(){
   if(process.argv.length!==2)return invalid("STDIN_ONLY");
   let n=0;
   const bytes=[];
   for await(const part of process.stdin){
     n+=part.length;if(n>MAX)return invalid("TOO_LARGE");
     bytes.push(part);
   }
   let input;
   try{
     const raw=new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(bytes));
     if(readPacket)return readPacket(raw);
     input=readJSON(raw,MAX);
   }
   catch{return invalid("BAD_JSON")}
   return action(input);
 }
 read().catch(()=>invalid("UNAVAILABLE")).then(res=>{
   process.exitCode=res.ok?status(res):2;process.stdout.write(JSON.stringify(res)+"\n");
 });
};
