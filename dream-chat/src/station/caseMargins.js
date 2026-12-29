// Browser-only packet validation. Reads bytes the operator selected, never a path or a model.
export const maxPacket=524288;
const base='2fad7b4903781aca6b1171881f2d273989fe1735b6b3ea704bc486b472d98039';
const codec=new TextEncoder();
const pin=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const need=(ok,msg='The selected file is incomplete or has an unsupported format.')=>{if(!ok)throw Error(msg)};
const shape=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).join(',')===ks;
const id=n=>Number.isInteger(n)&&n>=0&&n<151936;
const utf8=b=>new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(b);
async function digest(b){
 const raw=await globalThis.crypto.subtle.digest('SHA-256',b);
 return Array.from(new Uint8Array(raw),n=>n.toString(16).padStart(2,'0')).join('');
}
export function parseStamp(line){
 const s=line.trim();
 if(pin(s.toLowerCase()))return {sha256:s.toLowerCase()};
 if(s.length>260)return null;
 try{
  const x=JSON.parse(s);
  return JSON.stringify(x)===s&&shape(x,'file,sha256,intake')&&typeof x.file==='string'&&/^margins-[a-f0-9]{14}\.json$/.test(x.file)&&pin(x.sha256)&&pin(x.intake)?x:null;
 }catch{return null}
}
function rankRow(row,winner){
 need(Array.isArray(row)&&row.length===25&&row[1]===winner,'The recorded winner does not match the visible draft.');
 need(Number.isInteger(row[0])&&row[0]>=0&&row[0]<=1024&&(winner===151645)===(row[0]===0),'Invalid token boundary.');
 const top=[];
 let mass=0;
 for(let i=1;i<25;i+=2){
   const token=row[i],v=row[i+1];
   need(id(token)&&Number.isFinite(v)&&v<=0&&(i===1||v<=row[i-1])&&!top.some(t=>t.id===token),'An invalid rank or probability was found.');
   top.push({id:token,value:v,rank:top.length+1});mass+=Math.exp(v);
 }
 need(top[0].value>top[1].value&&mass<=1.0001,'The probability table has no unique winner or is inconsistent.');
 return {top,lead:top[0].value-top[1].value};
}
async function checkArm(a,draft,source,kind){
 need(draft&&shape(a,'seal,record,source,sourceType,textHash,stop,rows')&&pin(a.seal)&&pin(a.source)&&pin(a.record));
 need(!source||a.source===source,'This recording uses a different native source.');
 need(a.sourceType==='recording'||kind==='original'&&a.sourceType==='archive'&&a.source==='f4d972f3c98e0d226f33a9e8641b3ece4c426803cfe1facfe815ad793785ebbb'
      &&a.seal==='a82ce6bf3194e639b39334a0856ee88d5a8f292c32bba57e4123a2f969498b29','Unrecognized native verification source.');
 const bytes=codec.encode(draft.text);
 need(a.textHash===await digest(bytes),'The recording and the visible writing differ.');
 need(Array.isArray(a.rows)&&a.rows.length===draft.tokens.length&&a.rows.length<=448&&a.rows.length>0&&a.stop===draft.stop&&
      (a.stop==='limit'&&a.rows.length===448&&!draft.tokens.includes(151645)||
        a.stop==='eos'&&draft.tokens.indexOf(151645)===a.rows.length-1),'Recording coverage or ending differs from the verified draft.');
 let cursor=0;
 const seen=new Set();
 const rows=a.rows.map((row,i)=>{
  const cell=rankRow(row,draft.tokens[i]);
  const key=JSON.stringify(row.slice(1));
  need(!seen.has(key),'A complete probability table repeats. Check the source again.');
  seen.add(key);
  const from=cursor;cursor+=row[0];
  return {...cell,from,to:cursor};
 });
 need(cursor===bytes.length,'Token boundaries do not cover the displayed text.');
 return {rows,bytes,sourceType:a.sourceType,seal:a.seal,record:a.record,stop:a.stop};
}
export function firstChanged(row){
 if(!row.edited)return null;
 const a=row.original.tokens,b=row.edited.tokens;
 for(let j=0;j<Math.max(a.length,b.length);j++)if(a[j]!==b[j])return j;
 return null;
}
export async function acceptPacket(entry,fileName,buffer,expected){
 need(entry?.operator===true&&entry.kind==='operator-intake'&&entry.accepted===true&&entry.provenance==='checked-local-chain','Use Verify a result in the operator first.');
 const {row:r,intake:i}=entry;
 const auth=parseStamp(expected);
 need(auth&&(!auth.file||auth.file===fileName&&auth.intake===i.sha),'Paste the independent export line or digest for this intake and file.');
 need(buffer instanceof ArrayBuffer&&buffer.byteLength>=128&&buffer.byteLength<=maxPacket);
 need(await digest(buffer)===auth.sha256,'Digest mismatch. Choose the export that belongs to this terminal line.');
 const text=utf8(buffer),v=JSON.parse(text);
 need(shape(v,'schema,intake,report,parent,candidate,first,target,original,replay')&&v.schema==='hemlock.desktop-margins.v1'
   &&JSON.stringify(v)===text,'Use the unchanged desktop export. A raw log or batch projection is insufficient.');
 need(v.parent===base&&v.intake===i.sha&&v.report===i.reportSha&&v.candidate===(r.candidate?.sha256??null),'Different case, parent or candidate.');
 need(v.first===firstChanged(r)&&v.target===(r.candidate?.index??null),'Observed or planned position differs.');
 const src=entry.data.sourcePins;
 const original=await checkArm(v.original,r.original,src.baseline,'original');
 const replay=v.replay===null?null:await checkArm(v.replay,r.edited,src.replay,'replay');
 if(replay){
  need(v.replay.source!==v.original.source&&v.replay.record!==v.original.record&&v.replay.seal!==v.original.seal,'A recording was reused across arms.');
  const count=v.first??Math.min(original.rows.length,replay.rows.length);
  for(let j=0;j<count;j++)need(original.rows[j].to===replay.rows[j].to,'Shared prefix boundaries disagree.');
  const end=count?original.rows[count-1].to:0;
  need(original.bytes.slice(0,end).every((v,k)=>v===replay.bytes[k]),'Shared prefix bytes disagree.');
 }
 return {sha:auth.sha256,first:v.first,target:v.target,original,replay};
}
export function snippet(side,j){
 const row=side?.rows[j];if(!row)return null;
 const b=side.bytes;
 let {from,to}=row;
 const partial=n=>n<b.length&&(b[n]&0xc0)===0x80;
 while(partial(from))from--;
 while(partial(to))to++;
 const head=Array.from(utf8(b.slice(0,from))),tail=Array.from(utf8(b.slice(to)));
 return {before:(head.length>65?'…':'')+head.slice(-65).join(''),after:tail.slice(0,76).join('')+(tail.length>76?'…':''),
    active:from===to?' EOS ':utf8(b.slice(from,to)),split:from!==row.from||to!==row.to};
}
// Excludes the proposed position and the first different winner. No imputation outside top K.
export function sharedCoverage(data,token){
 if(!data.replay||!id(token)||data.target===null)return null;
 const n=Math.min(data.first??Infinity,data.target,data.original.rows.length,data.replay.rows.length);
 let both=0,missingBoth=0;
 const ranks=[];
 for(let i=0;i<n;i++){
   const [a,b]=[data.original,data.replay].map(z=>z.rows[i].top.find(t=>t.id===token)?.rank??null);
   if(a&&b)both++;
   if(!a&&!b)missingBoth++;
   ranks.push({position:i,a,b});
 }
 return {n,both,missingBoth,ranks};
}
export function compareAt(data,j,candidate){
 const left=data.original.rows[j],right=data.replay?.rows[j];
 if(!left||!right)return {reason:'Only one recorded position is available.',delta:null};
 const same=data.first===null||j<=data.first;
 const first=j===data.first?right.top[0].id:candidate.token;
 const second=j===data.target&&j!==data.first&&first!==candidate.projectedBefore?candidate.projectedBefore:
    first===left.top[0].id?left.top[1].id:left.top[0].id;
 const gap=row=>{
   const a=row.top.find(t=>t.id===first),b=row.top.find(t=>t.id===second);
   return {rankA:a?.rank??null,rankB:b?.rank??null,gap:a&&b?a.value-b.value:null};
 };
 const original=gap(left),replay=gap(right);
 const reason=!same?'Earlier IDs differ. These continuations cannot measure a same-prefix shift.':
   original.gap===null||replay.gap===null?'A comparison token is outside the recorded top 12. The exact shift is unknown.':null;
 return {same,first,second,original,replay,reason,delta:reason?null:replay.gap-original.gap};
}
