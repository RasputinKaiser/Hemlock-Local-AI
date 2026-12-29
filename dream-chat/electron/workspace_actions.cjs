"use strict";
// The development study uses desktop_actions directly. The interactive workspace
// extends that protocol without changing the recorded evaluator or its prompts.
const core=require("./desktop_actions.cjs");
const APPS={...core.APPS,chat:"Chat",sips:"Library",artifact:"Files",dream:"Experiments",
  grove:"Physics Grove",memory:"Memory",map:"App Map"};
const PLUGINS={...core.PLUGINS,tables:{name:"Tables",description:"Summarize one numeric column in a local CSV file.",commands:["tables.stats"]}};
const ACTIONS={...core.ACTIONS,
  "files.list":"{}","files.read":'{"name":"draft.md"}',"files.write":'{"name":"draft.md","base":0,"text":"New text"}',
  "tables.stats":'{"name":"data.csv","column":"count"}',
  "memory.list":"{}","memory.pin":'{"id":1}',"review.list":"{}","review.submit":'{"id":1}',
  "training.archive":"{}","library.list":"{}","lab.result":'{"agent":"qwen4","index":1}',"agent.list":"{}",
  "threads.list":"{}","threads.read":'{"id":"thread ID"}'
};
const PLUGIN_FOR={...core.PLUGIN_FOR,"tables.stats":"tables","library.list":"library"};
const scope={
 "files.list":["readFiles"],"files.read":["readFiles"],"files.write":["writeFiles"],
 "tables.stats":["plugins","readFiles"],"memory.list":["readNotes"],"memory.pin":["readNotes","writeNotes"],
 "review.list":["readNotes"],"review.submit":["readNotes","writeNotes"],"threads.list":["readThreads"],"threads.read":["readThreads"],
 "notebook.add":["writeNotes"],"notebook.list":["readNotes"],"notebook.read":["readNotes"],
 "desktop.tile":["apps"],"desktop.open":["apps"],"desktop.minimize":["apps"]
};
const grants=["apps","plugins","readNotes","writeNotes","delegate","readFiles","writeFiles","readThreads"];
const permitted=(id,permissions)=>Object.hasOwn(ACTIONS,id)&&
  (scope[id]??(Object.hasOwn(PLUGIN_FOR,id)?["plugins"]:[])).every(grant=>permissions.includes(grant));
const allowedName=s=>typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9 _.-]{0,55}\.(md|txt|csv|json)$/i.test(s)&&!s.includes("..");
const result=(code,value=null)=>({ok:code==="OK",code,value});
const ok=value=>result("OK",value);
const fail=()=>result("INVALID_INPUT");
const tag=d=>({name:d.name,version:d.versions.length,characters:d.versions.at(-1).text.length});
function stats(raw,column){
 // Reject ambiguities instead of dropping cells, locale-normalizing numbers,
 // evaluating expressions, or letting blanks masquerade as a measured zero.
 const lines=raw.replace(/^\uFEFF/,"").replace(/\r\n/g,"\n").replace(/\n$/,"").split("\n");
 if(lines.length<2||lines.length>301)return result("TABLE_ROWS");
 const rows=[];
 for(const line of lines){
   let cells=[],buf="",quoted=false,closed=false;
   for(let i=0;i<line.length;i++){
     const c=line[i];
     if(quoted){
       if(c!=='"')buf+=c;
       else if(line[i+1]==='"'){buf+='"';i++;}
       else{quoted=false;closed=true;}
     }else if(c===","){cells.push(buf.trim());buf="";closed=false;}
     else if(c==='"'&&!buf&&!closed)quoted=true;
     else if(c==='"'||closed)return result("INVALID_CSV");
     else buf+=c;
   }
   if(quoted)return result("INVALID_CSV");
   cells.push(buf.trim());rows.push(cells);
 }
 const header=rows.shift();
 if(header.length>32||header.some(x=>!x)||new Set(header).size!==header.length||
   rows.some(x=>x.length!==header.length))return result("AMBIGUOUS_TABLE");
 const at=header.indexOf(column);
 if(at<0)return result("COLUMN_UNAVAILABLE",{columns:header});
 const data=rows.map(r=>r[at]);
 if(data.some(x=>!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(x)||
   !Number.isFinite(Number(x))||Math.abs(Number(x))>1e12))return result("NON_NUMERIC_CELL");
 const values=data.map(Number),sum=values.reduce((a,b)=>a+b,0);
 return ok({column,count:values.length,min:Math.min(...values),max:Math.max(...values),sum,mean:sum/values.length});
}
function documentRequest(host,id,v,source){
 if(id==="files.list")return core.exact(v)?ok(host.documents.map(tag)):fail();
 if(!allowedName(v.name))return fail();
 const doc=host.documents.find(d=>d.name.toLowerCase()===v.name.toLowerCase());
 if(id==="files.write"){
   if(!core.exact(v,"name","base","text")||!Number.isSafeInteger(v.base)||v.base<0||
      typeof v.text!=="string"||!v.text.trim()||v.text.length>12000||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v.text))return fail();
   const number=doc?.versions.length||0;
   if(v.base!==number)return result("VERSION_CONFLICT",{current:number});
   const used=host.documents.reduce((n,d)=>n+d.versions.reduce((s,r)=>s+r.text.length,0),0);
   if((!doc&&host.documents.length>=64)||number>=100||used+v.text.length>750000)return result("FILE_LIMIT");
   const d=doc||{name:v.name,versions:[]};
   d.versions.push({text:v.text,source,at:Date.now()});if(!doc)host.documents.push(d);
   return ok(tag(d));
 }
 if(!doc)return result("FILE_UNAVAILABLE");
 if(id==="tables.stats"){
   if(!core.exact(v,"name","column")||typeof v.column!=="string"||!v.column||v.column.length>160||!/\.csv$/i.test(v.name))return fail();
   const summary=stats(doc.versions.at(-1).text,v.column);
   if(summary.ok)summary.value={...tag(doc),...summary.value};
   return summary;
 }
 if(!(core.exact(v,"name")||core.exact(v,"name","offset")))return fail();
 const off=v.offset??0,{text}=doc.versions.at(-1);
 if(!Number.isSafeInteger(off)||off<0||off>=text.length)return fail();
 return ok({...tag(doc),offset:off,text:text.slice(off,off+1100),next:off+1100<text.length?off+1100:null});
}
function extra(host,id,v,source){
 if(id.startsWith("files.")||id==="tables.stats")return documentRequest(host,id,v,source);
 if(id==="training.archive"){
   if(!core.exact(v))return fail();
   const archive=host.archiveRead();return archive.available?ok(require("./cedar_archive.cjs").summary(archive)):result("ARCHIVE_UNAVAILABLE");
 }
 if(id==="library.list")return core.exact(v)?ok(Object.keys(host.data.records)):fail();
 if(id==="agent.list")return core.exact(v)?ok(host.catalog.map(({name,id,staged})=>({name,id,staged}))):fail();
 if(id==="threads.list")return core.exact(v)?ok(host.archive.slice(-8).map(({agent,id,phase})=>({id,agent,phase}))):fail();
 if(id==="threads.read"){
   if(!core.exact(v,"id")||typeof v.id!=="string")return fail();
   const t=host.archive.find(x=>x.id===v.id);
   return t?ok({agent:t.agent,phase:t.phase,task:t.task,output:t.output?.slice(0,1000)||null}):result("THREAD_UNAVAILABLE");
 }
 if(id==="lab.result"){
   if(!core.exact(v,"agent","index")||!Number.isInteger(v.index)||v.index<1)return fail();
   const row=host.report?.results.find(x=>x.agent===v.agent)?.results[v.index-1];
   return row?ok({run:host.report.id,source:host.report.provenance.kind,task:row.id,passed:row.passed,reason:row.reason,stopped:row.stopped}):result("NO_SNAPSHOT");
 }
 const list=id.startsWith("memory.")?host.pinned:host.reviewed;
 if(id.endsWith(".list"))return core.exact(v)?ok([...list]):fail();
 if(!core.exact(v,"id")||!host.data.notes.some(n=>n.id===v.id))return result("NOTE_UNAVAILABLE");
 if(!list.includes(v.id))list.push(v.id);
 return ok({id:v.id});
}

function interact(host,request,task){
 const s=host.data,{command:id,input:v}=request;
 const granted=task?.permissions||grants;
 let r;
 if(!core.exact(request,"command","input")||typeof id!=="string"||!Object.hasOwn(ACTIONS,id)||!v||typeof v!=="object"||Array.isArray(v))r=result("NOT_ALLOWED");
 else if(!permitted(id,granted))r=result("PERMISSION_DENIED");
 else if(Object.hasOwn(PLUGIN_FOR,id)&&s.disabled.includes(PLUGIN_FOR[id]))r=result("PLUGIN_DISABLED");
 else if(Object.hasOwn(core.ACTIONS,id)){
   r=core.dispatch(s,request);
   s.events.pop(); // Save only bounded event metadata, never duplicate note bodies.
   if(r.ok&&id==="desktop.list"){
     const apps=r.value.apps.map(a=>({...a,name:APPS[a.id]}));
     r.value={apps,plugins:Object.keys(PLUGINS).filter(p=>!s.disabled.includes(p)),
       actions:Object.keys(ACTIONS).filter(k=>permitted(k,granted)&&!s.disabled.includes(PLUGIN_FOR[k]))};
   }
   if(r.ok&&id==="desktop.inspect")r.value.name=APPS[v.app];
   if(r.ok&&id==="plugins.list")r.value=Object.entries(PLUGINS).map(([pid,p])=>({id:pid,...p,available:!s.disabled.includes(pid)}));
   if(r.ok&&id==="receipts.list")r.value=host.reports.slice(0,8).map(({id,state})=>({id,state}));
 }else r=extra(host,id,v,task?.agent||"You");
 s.events.push({seq:(s.events.at(-1)?.seq||0)+1,command:Object.hasOwn(ACTIONS,id)?id:"denied",result:{ok:r.ok,code:r.code}});
 return r;
}
module.exports={APPS,ACTIONS,PLUGINS,PLUGIN_FOR,grants,permitted,interact,stats,allowedName,documentRequest};
