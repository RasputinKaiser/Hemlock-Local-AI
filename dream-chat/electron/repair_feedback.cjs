'use strict';
// Host-side, after the real tool replied. One private trial, plain JSON records only.
// No edits, dispatch, retries, scoring, prompt parser or vocabulary search.
const words=new Intl.Segmenter('en',{granularity:'word'});
const count=t=>{let n=0;for(const s of words.segment(t))if(s.isWordLike)n++;return n};
const integer=(x,n=447)=>Number.isInteger(x)&&x>=0&&x<=n;
const regular=t=>integer(t,151642);
const id=t=>integer(t,151935);
const finite=x=>Number.isFinite(x)&&x>=0;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const check=b=>{if(!b)throw Error('INVALID_FEEDBACK_EVIDENCE')};
const signed=['index','token','shift','protect'];
const same=(a,b)=>signed.every(k=>a?.[k]===b?.[k]&&a?.[k]!==undefined);
const allowed=['none','prefix','controls','both'];
function budgetOf(budget){
 if(budget==null)return null;
 check(exact(budget,['min','max'])&&integer(budget.min,1e6)&&integer(budget.max,1e6)&&budget.min<=budget.max);
 return {min:budget.min,max:budget.max};
}
const proposal=s=>s?.submitted?.command==='model.propose'&&record(s.submitted.input)?s.submitted.input:null;
const ok=s=>s?.reply?.ok===true&&s.reply.code==='OK'&&record(s.reply.value);
const issues=u=>{
 const list=[];
 if(!exact(u,[...signed,'prediction']))list.push('FIELDS: index, token, shift, protect, prediction only.');
 if(!integer(u.index))list.push('INDEX: generated position must be an integer from 0 through 447.');
 if(!regular(u.token))list.push((u.token===151645?'END: 151645 is a stop marker. ':id(u.token)?'SPECIAL: reserved ID. ':'TOKEN: invalid vocabulary ID. ')+
   'Only integer row IDs 0..151642 are editable. Ranked results can include read-only IDs.');
 if(!Number.isFinite(u.shift)||!u.shift||Math.abs(u.shift)>16)list.push('SHIFT: finite, nonzero, absolute value at most 16.');
 if(!allowed.includes(u.protect))list.push('PROTECT: none, prefix, controls or both.');
 if(typeof u.prediction!=='string'||!u.prediction.trim()||u.prediction.length>400)list.push('PREDICTION: nonempty text, at most 400 UTF-16 units.');
 return list;
};

function observe(data,i){
 const {steps,tokens,pieces}=data;
 let text=data.text,n=tokens?.length;
 if(tokens!=null)check(Array.isArray(tokens)&&integer(n,448)&&tokens.every(id));
 const seen=new Map();
 function put(j,t,p){
  check(integer(j)&&id(t)&&typeof p==='string'&&p.length<=1024);
  if(tokens)check(tokens[j]===t);
  if(seen.has(j))check(seen.get(j).t===t&&seen.get(j).p===p);
  seen.set(j,{t,p});
 }
 if(pieces!=null){
  check(Array.isArray(tokens)&&Array.isArray(pieces)&&pieces.length===n);
  pieces.forEach((p,j)=>put(j,tokens[j],p));
 }
 let ranked=null,lookups=0,capacity=null;
 for(const s of steps){
  if(!ok(s))continue;
  const {command:c,input:u}=s.submitted,v=s.reply.value;
  if(c==='model.case'){
   check((text==null||text===v.text)&&(n==null||n===v.generated)&&integer(v.generated,448));
   text=v.text;n=v.generated;
  }else if(c==='model.tokens'){
   check(Array.isArray(v.rows)&&v.rows.length<=u.count&&v.rows.length<=64);
   v.rows.forEach(([j,t,p],k)=>{check(j===u.start+k);put(j,t,p)});
  }else if(c==='model.measure'&&v.index===i&&u.index===i&&Array.isArray(v.ranked)){
   check(v.ranked.length<=64&&v.ranked.every(a=>Array.isArray(a)&&id(a[0])));
   ranked={editable:v.ranked.filter(a=>regular(a[0])).length,total:v.ranked.length};
   capacity=v.approxMaxAbsoluteShift;
  }else if(c==='model.words')lookups++;
 }
 check((text==null||typeof text==='string'&&text.length<=32000)&&
       (n==null||[...seen.keys()].every(j=>j<n)));
 const original={englishWords:text==null?null:count(text),emittedIds:n??null};
 const budget=budgetOf(data.wordBudget);
 let prefix=null;
 if(integer(i)&&i<n&&typeof text==='string'){
  let raw='';
  for(let j=0;j<i;j++){
   const r=seen.get(j);
   if(!r||!regular(r.t)||!r.p||r.p.includes('\uFFFD')){raw=null;break}
   raw+=r.p;
  }
  if(raw!==null&&text.startsWith(raw)&&!(/[\uD800-\uDBFF]$/.test(raw))){
   const englishWords=count(raw);
   let insideWord=false;
   for(const x of words.segment(text))if(x.isWordLike&&x.index<raw.length&&x.index+x.segment.length>raw.length){insideWord=true;break}
   prefix={emittedIds:i,englishWords,insideWord};
   if(budget)prefix.ifEndedHere={shortBy:Math.max(0,budget.min-englishWords),overBy:Math.max(0,englishWords-budget.max)};
  }
 }
 return {original,wordBudget:budget,prefix,ranked,lookups,capacity};
}

function projection(u,v,steps,notes){
 if(v.status==='singular'){notes.push('SINGULAR: no usable projection.');return null}
 if(!['projected','over budget or inconsistent'].includes(v.status))return null;
 check(finite(v.norm)&&finite(v.worstProjectionError)&&Number.isFinite(v.actualShift));
 const measured={status:v.status,norm:v.norm,normLimit:.6,protectedError:v.worstProjectionError,shiftError:Math.abs(u.shift-v.actualShift),
   remaining:integer(v.remaining,2)?v.remaining:null};
 if(v.norm>.6)notes.push('NORM: measured row norm exceeds 0.60.');
 if(v.worstProjectionError>=1e-4)notes.push('PROTECTION: measured drift must be below 0.0001.');
 if(measured.shiftError>=1e-4)notes.push('ACCURACY: measured shift error must be below 0.0001.');
 if(v.status!=='projected'){
  notes.push('NOT_PROJECTED: this accepted request produced no usable row.');
  return measured;
 }
 check(v.norm<=.60&&v.worstProjectionError<1e-4&&measured.shiftError<1e-4&&
       id(v.emitted)&&id(v.projectedAfter)&&id(v.projectedBefore));
 measured.changedWinner=v.projectedAfter!==v.projectedBefore;
 measured.matchesRecorded=v.emitted===v.projectedBefore;
 measured.repeatedWinner=steps.some(s=>ok(s)&&proposal(s)?.index===u.index&&s.reply.value.status==='projected'&&s.reply.value.projectedAfter===v.projectedAfter);
 if(!measured.matchesRecorded)notes.push('BASE_MISMATCH: the estimate differs from the original emitted ID.');
 if(!measured.changedWinner)notes.push('UNCHANGED: projected winner did not change here.');
 if(measured.repeatedWinner)notes.push('SAME_WINNER: another projection at this position gave the same winner. Later text is unknown.');
 measured.maxEarlierShift=finite(v.maxEarlierShift)?v.maxEarlierShift:null;
 measured.maxCalibrationShift=finite(v.maxCalibrationShift)?v.maxCalibrationShift:null;
 if(!['prefix','both'].includes(u.protect)&&u.index>0)notes.push('PREFIX: earlier positions are unprotected. The continuation may change sooner.');
 const a=v.predictedCalibration;
 measured.calibration=null;
 if(a!=null){
  check(a.conditional===true&&integer(a.positions,1344)&&integer(a.calibration,3)&&integer(a.affectedPrompts,a.calibration)&&
        integer(a.matchedFlips,a.positions)&&integer(a.uncertain,a.positions-a.matchedFlips));
  measured.calibration={conditional:true,matchedFlips:a.matchedFlips,uncertain:a.uncertain,affectedPrompts:a.affectedPrompts,positions:a.positions};
  if(a.matchedFlips)notes.push('CALIBRATION: projected winner changes on calibration positions.');
  if(a.uncertain)notes.push('UNCERTAIN: some calibration positions cannot be certified.');
 }
 if(!['controls','both'].includes(u.protect))notes.push('UNPROTECTED: calibration rows were outside the projection constraints.');
 notes.push('Projection is conditional. Control retention, text and ending remain untested.');
 return measured;
}

function feedback(data){
 const {steps,words:hasWords=false,prior=[]}=data;
 check(Array.isArray(steps)&&steps.length<=32&&Array.isArray(prior)&&prior.length<=32&&typeof hasWords==='boolean');
 const last=steps.at(-1),u=proposal(last);
 if(!u||!(ok(last)||last.reply?.ok===false&&['INVALID_INPUT','CLINIC_RANGE','CLINIC_PROPOSAL_LIMIT'].includes(last.reply.code)))return null;
 const {original,wordBudget,prefix,ranked,lookups,capacity}=observe(data,u.index);
 const earlier=steps.slice(0,-1),notes=issues(u);
 if(integer(u.index)&&original.emittedIds!==null&&u.index>=original.emittedIds)notes.push('RANGE: position is outside this recorded draft.');
 const code=last.reply.code;
 let invalidStreak=code==='INVALID_INPUT'?1:0;
 if(invalidStreak)for(let j=earlier.length-1;j>=0;j--){
  const s=earlier[j];
  if(s?.reply?.ok!==false||s.reply.code!==code||!same(u,proposal(s)))break;
  invalidStreak++;
 }
 if(invalidStreak>1)notes.push('REPEATED: same rejected action. Rephrasing the prediction cannot fix it.');
 if(code==='CLINIC_PROPOSAL_LIMIT')notes.push('LIMIT: no proposals remain.');
 const repeatedProposal=earlier.some(s=>ok(s)&&same(u,proposal(s)))||prior.some(x=>same(u,x));
 if(repeatedProposal)notes.push('DUPLICATE: same edit parameters as an earlier proposal on this original. This does not establish equal generated text.');
 if(code==='INVALID_INPUT'&&!notes.length)notes.push('INVALID: request did not pass the clinic validator.');
 if(allowed.includes(u.protect)&&finite(capacity?.[u.protect])&&Number.isFinite(u.shift)&&Math.abs(u.shift)>capacity[u.protect])
   notes.push('CAPACITY: requested magnitude exceeds the measured estimate for this protection. Only a solver receipt establishes actual norm.');
 const measured=ok(last)?projection(u,last.reply.value,earlier,notes):null;
 if(ok(last)&&!measured)notes.push('UNVERIFIED: measured projection unavailable.');
 if(!prefix)notes.push('PREFIX_UNKNOWN: contiguous visible pieces could not be verified.');
 else if(prefix.insideWord)notes.push('PARTIAL_WORD: the cursor divides a word in this draft.');
 if(prefix?.ifEndedHere?.shortBy)notes.push('SHORT: ending at the current prefix would miss the supplied minimum.');
 if(prefix?.ifEndedHere?.overBy)notes.push('OVER: the current prefix alone exceeds the supplied maximum.');
 const inspect=['model.measure: ranked competitors at a position. Filter to editable IDs.','model.tokens: emitted positions, IDs and pieces.'];
 if(hasWords&&lookups<4)inspect.push('model.words: check your own literal choices for single-token IDs.');
 return {schema:'hemlock.repair.feedback.v1',code,invalidStreak,repeatedProposal,original,wordBudget,prefix,
   basis:'English word segments before the proposed index, if that prefix is preserved. IDs are not words.',
   ranked,measured,notes,inspect};
}
module.exports=Object.freeze({feedback});
if(require.main===module){
 let n=0;const chunks=[];
 process.stdin.on('data',b=>{n+=b.length;if(n<=524288)chunks.push(b)});
 process.stdin.on('end',()=>{
  try{check(n<=524288);process.stdout.write(JSON.stringify(feedback(JSON.parse(Buffer.concat(chunks).toString('utf8'))))+'\n')}
  catch{process.stderr.write('INVALID_FEEDBACK_EVIDENCE\n');process.exitCode=2}
 });
}
