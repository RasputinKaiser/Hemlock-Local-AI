"use strict";
// The two callers are native picker callbacks. The renderer cannot supply an OS
// path, import via a model command or replace an existing external document.
const fs=require("node:fs"),path=require("node:path");
const {allowedName}=require("./workspace_actions.cjs");
const {exact}=require("./desktop_actions.cjs");
const need=(v,msg)=>{if(!v)throw Error(msg);};
const deny="Select a regular local file with a simple name.";
function validFile(file){
 need(path.isAbsolute(file)&&allowedName(path.basename(file))&&!/^(con|prn|aux|nul|com[0-9]|lpt[0-9])\./i.test(path.basename(file)),deny);
 if(process.platform==="win32")need(/^[a-z]:\\/i.test(file)&&!file.slice(2).includes(":"),deny);
 const dir=path.dirname(file);need(path.relative(dir,fs.realpathSync.native(dir))==="",deny);
}
function readText(file){
 validFile(file);
 const st=fs.lstatSync(file);
 need(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size>0&&st.size<=48003,deny);
 const fd=fs.openSync(file,"r");
 try{
   const actual=fs.fstatSync(fd);
   need(actual.isFile()&&actual.dev===st.dev&&actual.ino===st.ino&&actual.size===st.size&&actual.nlink===1,deny);
   const b=Buffer.alloc(actual.size+1),n=fs.readSync(fd,b,0,b.length,0);
   need(n===st.size&&fs.fstatSync(fd).mtimeMs===st.mtimeMs,deny);
   const text=new TextDecoder("utf-8",{fatal:true}).decode(b.subarray(0,n));
   need(text.trim()&&text.length<=12000&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text),"Use UTF-8 text up to 12,000 characters.");
   return {name:path.basename(file),base:0,text,dirty:true};
 }finally{fs.closeSync(fd);}
}
function writeText(file,text){
 validFile(file);
 need(file.toLowerCase().endsWith(".txt")&&typeof text==="string"&&text.trim()&&text.length<=12000,"Use a new .txt file.");
 const fd=fs.openSync(file,"wx",0o600);
 try{fs.writeFileSync(fd,text,"utf8");fs.fsyncSync(fd);}
 finally{fs.closeSync(fd);}
}
async function exchange({op,x,h,dialog,win}){
 need(h.enabled&&!h.provider&&!h.picker,"File picker unavailable");
 h.picker=true;
 try{
   if(op==="choose-file"){
     need(exact(x),"The host chooses the path");
     const answer=await dialog.showOpenDialog(win,{title:"Import as a Hemlock draft",properties:["openFile","dontAddToRecent"],
        filters:[{name:"Plain text",extensions:["txt","md","csv","json"]}]});
     if(answer.canceled)return null;
     need(answer.filePaths.length===1&&h.enabled,"Import cancelled");
     let draft;try{draft=readText(answer.filePaths[0]);}catch{throw Error("Choose a single UTF-8 text file with a simple name, up to 12,000 characters. Links are unavailable.");}
     h.record("You","file.import",draft.name);h.touch();
     return draft;
   }
   need(op==="save-copy"&&exact(x,"name","version"),"Unexpected export request");
   const doc=h.documents.find(d=>d.name===x.name),v=doc?.versions[x.version-1];
   need(v&&Number.isSafeInteger(x.version)&&x.version===doc.versions.length,"The version has changed. Review the latest copy.");
   const answer=await dialog.showSaveDialog(win,{title:"Export "+doc.name+" v"+x.version+" as plain text",
    defaultPath:doc.name.replace(/\.[^.]+$/,".txt"),filters:[{name:"Plain text",extensions:["txt"]}],properties:["dontAddToRecent"]});
   if(answer.canceled)return null;
   need(h.enabled&&doc.versions.at(-1)===v,"The version has changed. Export cancelled.");
   try{writeText(answer.filePath,v.text);}catch{throw Error("Choose a new local .txt name. Existing files are never overwritten.");}
   h.record("You","file.export",doc.name+" · v"+x.version);h.touch();return true;
 }finally{h.picker=false;}
}
module.exports={readText,writeText,exchange};
