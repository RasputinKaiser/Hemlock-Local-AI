'use strict';
// Clipboard bytes are user input. Never dereference a ticket or grant authority.
// The draft/brief/requirements still pass through the ordinary incident checks.
const {readJSON}=require('../desktop_actions.cjs');
const {shape,clean}=require('./contract.cjs');
const schema='hemlock.writing.trial.embed.v1';
const roles=Object.freeze({parent:'Original',agent:'Proposal',comparison:'Comparison'});
const assert=(ok,code)=>{if(!ok)throw Error(code)};
const pin=s=>typeof s==='string'&&/^[0-9a-fA-F]{64}$/.test(s);
function parseTrial(packet){
  let t;
  assert(typeof packet==='string'&&packet.length<=131072,'TRIAL_JSON');
  try{t=readJSON(packet,131072)}catch{throw Error('TRIAL_JSON')}
  assert(shape(t,'schema','ticket','report','role','request','must','words','draft',
    'stop','prediction','warning','installed')&&t.schema===schema&&t.installed===false,'TRIAL_FIELDS');
  assert(pin(t.ticket)&&pin(t.report)&&typeof t.role==='string'&&Object.hasOwn(roles,t.role)&&
    ['eos','limit'].includes(t.stop),'TRIAL_FIELDS');
  assert([t.prediction,t.warning].every(s=>s===''||clean(s,4096)),'TRIAL_NOTES');
  // The only numbers allowed in this shape are the two unsigned integer bounds.
  // Reject e.g. 12.0000000000000001 instead of silently accepting rounded JSON.
  if(t.words!==null){
    assert(Array.isArray(t.words)&&t.words.length===2&&t.words.every(Number.isSafeInteger)&&
      !/[.\-]|\d[eE]/.test(packet.replace(/"(?:[^"\\]|\\.)*"/g,'')),'WORD_RANGE');
  }
  return {
    request:t.request,text:t.draft,
    options:{must:t.must,draftFinish:t.stop==='eos'?'stop':'length',...(t.words===null?{}:{words:t.words})},
    // UI-only metadata. Never append these fields to a review prompt or receipt.
    origin:{ticket:t.ticket,report:t.report,role:roles[t.role],prediction:t.prediction,
      warning:t.warning,stop:t.stop,words:t.words,verified:false}
  };
}
module.exports={parseTrial};
