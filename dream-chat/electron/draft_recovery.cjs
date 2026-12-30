'use strict';
// An atomic checkpoint for the text a user is still typing. It cannot carry
// grants, model context, agent jobs, selections, document versions or settings.
const fs=require('node:fs');
const path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {writeFileAtomic}=require('./durable_io.cjs');
const MAX_WORKSPACE=20*1024*1024,MAX_DRAFT_BYTES=128*1024;
const format='hemlock.drafts.v1';
const hash=value=>createHash('sha256').update(value).digest('hex');
const exact=(o,...keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const text=(x,max)=>typeof x==='string'&&x.length<=max;
const invalid='Cannot verify draft recovery. Both files are preserved. Check workspace.json and drafts.pending.json in this profile.';
const ensure=(ok,message=invalid)=>{if(!ok)throw Error(message)};
const revision=x=>Number.isSafeInteger(x)&&x>0;
function validAnchor(a){
  return exact(a,'profile','revision')&&typeof a.profile==='string'&&
    /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(a.profile)&&revision(a.revision);
}
function validDraft(d){
  if(!exact(d,'id','value'))return false;
  const {id,value:v}=d;
  return id==='artifact'
    ?exact(v,'name','base','text','dirty')&&text(v.name,60)&&text(v.text,12000)&&
      Number.isSafeInteger(v.base)&&v.base>=0&&typeof v.dirty==='boolean'
    :['notebook','memory','dream'].includes(id)&&exact(v,'title','body','draft')&&
      text(v.title,90)&&text(v.body,1800)&&typeof v.draft==='boolean';
}
function validDrafts(items){
  return Array.isArray(items)&&items.length<=4&&items.every(validDraft)&&new Set(items.map(d=>d.id)).size===items.length;
}
function regular(file,limit){
  const st=fs.lstatSync(file,{throwIfNoEntry:false,bigint:true});
  if(!st)return null;
  ensure(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1n&&st.size<=limit);
  return [st.dev,st.ino,st.size,st.mtimeNs].join('.');
}
function existing(file){
  if(!regular(file,MAX_DRAFT_BYTES))return null;
  return fs.readFileSync(file);
}
class DraftRecovery{
  constructor(file,restored){
    this.file=file;
    this.pending=path.join(path.dirname(file),'drafts.pending.json');
    this.anchor=restored.draftAnchor;
    if(Object.hasOwn(restored,'draftAnchor'))ensure(validAnchor(this.anchor));
    this.stamp=regular(file,MAX_WORKSPACE);
    this.fingerprint=null;
    this.last=null;
    const bytes=existing(this.pending);
    if(!bytes)return;
    let data;
    try{data=JSON.parse(bytes.toString('utf8'))}catch{throw Error(invalid)}
    ensure(exact(data,'format','anchor','workspace','drafts','checksum')&&data.format===format&&
      validAnchor(data.anchor)&&validDrafts(data.drafts)&&typeof data.workspace==='string'&&/^[a-f0-9]{64}$/.test(data.workspace));
    const {checksum,...payload}=data;
    ensure(hash(JSON.stringify(payload))===checksum&&this.anchor&&this.stamp&&
      data.anchor.profile===this.anchor.profile&&data.anchor.revision<=this.anchor.revision);
    this.last=hash(bytes);
    // A crash after replacing workspace.json but before retiring the older
    // side file must never bring cleared drafts or an older file base back.
    if(data.anchor.revision<this.anchor.revision)return;
    this.fingerprint=hash(fs.readFileSync(file));
    ensure(data.workspace===this.fingerprint);
    this.recovered=data.drafts;
  }
  checkPending(){
    const bytes=existing(this.pending);
    ensure((bytes?hash(bytes):null)===this.last,'The pending draft file changed outside Hemlock. Both copies were preserved.');
  }
  check(){
    this.checkPending();
    if(this.stamp===undefined){
      ensure(regular(this.file,MAX_WORKSPACE)&&hash(fs.readFileSync(this.file))===this.fingerprint);
      this.stamp=regular(this.file,MAX_WORKSPACE);
    }
    ensure(this.stamp===regular(this.file,MAX_WORKSPACE),'The workspace changed outside Hemlock. The original is preserved.');
  }
  writeDrafts(drafts){
    ensure(validDrafts(drafts),'Invalid draft set');
    if(!this.anchor)return false;
    this.check();
    if(!this.fingerprint)this.fingerprint=hash(fs.readFileSync(this.file));
    const payload={format,anchor:this.anchor,workspace:this.fingerprint,drafts};
    const raw=JSON.stringify({...payload,checksum:hash(JSON.stringify(payload))})+'\n';
    ensure(Buffer.byteLength(raw)<=MAX_DRAFT_BYTES);
    writeFileAtomic(this.pending,raw);
    this.last=hash(raw);
    return true;
  }
  commit(payload){
    this.check();
    const draftAnchor={profile:this.anchor?.profile||randomUUID(),revision:(this.anchor?.revision||0)+1};
    ensure(validAnchor(draftAnchor)&&validDrafts(payload.drafts));
    const raw=JSON.stringify({...payload,draftAnchor},null,2)+'\n';
    ensure(Buffer.byteLength(raw)<=MAX_WORKSPACE,'Workspace limit reached. Keep this window open and export your changes.');
    const fingerprint=hash(raw);
    writeFileAtomic(this.file,raw);
    // From here on the full save is authoritative. A cleanup failure must
    // never tell a caller to roll back a file version already on disk.
    this.anchor=draftAnchor;this.fingerprint=fingerprint;
    try{this.stamp=regular(this.file,MAX_WORKSPACE)??undefined}catch{this.stamp=undefined}
    if(this.last){
      try{
        this.checkPending();
        fs.unlinkSync(this.pending);
        this.last=null;
      }catch{/* A validated older revision is ignored at the next open. */}
    }
  }
}
module.exports={validDraft,validDrafts,DraftRecovery};
