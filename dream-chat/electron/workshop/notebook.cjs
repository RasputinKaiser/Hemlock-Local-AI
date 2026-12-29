'use strict';
// Local read-only model workshop. The host picks the visibility boundary before dispatch.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const PIN='f236212daec5f838dd7337a15b8c2407f9b2a9c6b8135b7fdc1a5bb9392725de';
const steps='input design probe approve trial1 trial0 trial2 pick null first full'.split(' ');
const phases=Object.freeze({plan:'approve',pilots:'trial2',selection:'pick',review:'full',followup:'full'});
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max&&!Object.is(n,-0);
function must(c){if(!c)throw new Error('INVALID_INPUT')}
function exact(v,names){
  must(v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype&&Reflect.ownKeys(v).length===names.length);
  for(const k of names){const d=Object.getOwnPropertyDescriptor(v,k);must(d&&d.enumerable&&Object.hasOwn(d,'value'))}
}
const wordseg=new Intl.Segmenter('en',{granularity:'word'});
const english=s=>[...wordseg.segment(s)].filter(i=>i.isWordLike).length;
function pinned(file,size,pin){
  const p=require('../frozen_assets.cjs').local('workshop/'+file),st=fs.lstatSync(p);
  if(!st.isFile()||st.nlink!==1||fs.realpathSync.native(p)!==p||st.size!==size)throw new Error('ARCHIVE_MISMATCH');
  const b=fs.readFileSync(p);
  if(crypto.createHash('sha256').update(b).digest('hex')!==pin)throw new Error('ARCHIVE_MISMATCH');
  return JSON.parse(b);
}
function archive(){
  const d=pinned('workshop.json',19434,PIN);
  for(const [id,v] of Object.entries(d.drafts)){
    const n=english(v.text);
    if(id==='original')v.words=n;
    if(v.words!==n)throw new Error('COUNT_MISMATCH');
  }
  return d;
}
const book=archive();
const anchors=Object.freeze(Object.fromEntries(Object.entries(phases).map(([k,v])=>[k,k==='followup'?'03bcc8f3e9c86ed9ff73a77aaf8ccb7af3963741f0156161177ff816a2dcc8ad':book.stageProofs[v].seal])));
const delta=(n,min,max)=>n<min?{status:'short',wordsNeeded:min-n}:n>max?{status:'over',wordsExcess:n-max}:{status:'in range'};
const target=n=>delta(n,book.budget.min,book.budget.max);
function summary(id){
  const d=book.drafts[id];
  const s={id,words:d.words,emittedIDs:d.ids,stop:d.stop,wordBudget:target(d.words),streamHash:d.streamHash};
  if(d.enabled)Object.assign(s,{newRows:d.enabled,carried:d.retained,layoutRows:d.listed,
    firstChangedIndex:d.change,firstEarlierChangeIndex:d.change!==null&&d.change<74?d.change:null,
    earlierPositionsCompared:74,spanHit:d.hit,emittedIDsAtRequestedSpan:d.reachedIDs,
    laterIncludingEOS:d.later,laterExcludingEOS:d.contentIDs,
    IDsStillNeeded:d.hit?Math.max(0,25-d.later):null,flagged:d.flags,
    localConditionsMet:d.hit&&d.later>=25&&d.stop==='eos'&&d.flags.length===0&&target(d.words).status==='in range',
    exactOfSix:d.comparisonsExact,adapterSha256:d.adapter,targetMs:d.wallMs});
  return s;
}
function locate(query,names,entry){
  const hits=[];
  for(const name of names){
    const s=entry[name];let p=0,occurrences=0,first=-1;
    while((p=s.indexOf(query,p))!==-1){
      if(first===-1)first=p;occurrences++;p+=query.length;
    }
    if(occurrences)hits.push({source:name,occurrences,start:first,end:first+query.length});
  }
  return {match:'literal case sensitive, nonoverlapping',offsets:'first match, UTF-16, [start,end)',hits};
}
function view(phase,writing){
  const d=book,q=d.decisions,order=q.order;
  const pilots=phase>=1,chosen=phase>=2,final=phase>=3;
  const tag=Object.keys(phases)[phase],through=anchors[tag],end=steps.indexOf(phases[tag]);
  const chain=steps.slice(0,end+1),names=['original','inactive','active'];
  if(pilots)names.push('trial0','trial1','trial2');
  if(final)names.push('null','first','full');
  const texts={request:d.writer,diagnosis:q.diagnosis,planReason:q.planning};
  for(const name of names)texts[name]=d.drafts[name].text;
  if(chosen)texts.pickReason=q.reason;
  const agenda={order,preferredInRationale:order[0],lastEnrolled:q.lastSelection,
    note:'The scalar approval choice stores the last addition. The order and rationale identify the first preference.'};
  if(chosen)Object.assign(agenda,{afterReading:q.pick,changed:q.pick!==order[0]});
  const outcome=choice=>summary('trial'+choice);
  const options=d.forecasts.map(c=>{
    const o={choice:c.choice,
      goal:{targetIndex:c.start,desiredSpanIDs:c.expectedIDs,requestedMinimumLead:c.requestedLead,
        maxCombinedNorm:c.maxNorm,wordBudget:d.budget,minimumPostSpanIDs:25,...(writing?{phrase:c.phrase}:{})},
      agentForecast:{words:c.statedRange,intersectsRequestedRange:c.statedRange?c.statedRange[1]>=d.budget.min&&c.statedRange[0]<=d.budget.max:null,
        ...(writing?{literal:c.forecast}:{})},
      candidate:{carried:d.carried,newNonzeroRows:c.nonzero,zeroRows:c.zeroRows,nonzeroTotal:c.totalRows,
        newNorm:c.newNorm,totalNorm:c.totalNorm,matrixSha256:c.matrixHash},
      projection:{
        target:{targetIndex:c.start,uneditedWinnerIDsOnProposedPath:c.oldWinners,projectedWinnerIDs:c.expectedIDs,
          projectedLeadBySpanOffset:c.predictedLead,
          firstStepEvidence:'Measured baseline gap, estimated edit effect. Later scores condition on the proposed prefix.'},
        earlier:{earlierPositionsExamined:c.protectedPositions,disputedBaselineCount:c.uncertainEarlier,
          maxProjectedAbsoluteLogitShift:c.maxPrefixLogitDrift,firstPredictedEarlierChangeIndex:null,changeCountStatus:'not reported'},
        calibration:{calibrationPositionCount:c.calibrationPositions,maxProjectedAbsoluteLogitShift:c.maxCalibrationLogitDrift,
          calibrationInputsPredictedToChange:null,changeCountStatus:'not reported. Positions are not inputs.'}}};
    if(pilots){
      o.observed=outcome(c.choice);
      o.forecastReview={wordsAgainstAgentRange:c.statedRange?delta(o.observed.words,...c.statedRange):null};
    }
    return o;
  });

  const handlers={
    'book.brief'(a){
      exact(a,[]);
      const ret={scope:'One reused letter. No held generalization, no deployment or approval.',model:d.model,
        words:d.budget,minSubsequentIDs:25,criteria:d.criteria,
        contexts:{original:'unchanged Maple',active:'working baseline carries FP32 row 5499',
          inactive:'set aside after one comparison changed. Included in the same Qwen context.'},
        ...(final?{sourceCheck:{draftWithQuotedPhrase:'inactive',matchesActive:false,kind:'literal check only'}}:{}),
        baseline:summary('active'),agenda,options:options.map(o=>({choice:o.choice,
          newRows:o.candidate.newNonzeroRows.map(r=>r.id),targetIndex:o.goal.targetIndex,targetTokens:o.goal.desiredSpanIDs.length,forecastWords:o.agentForecast.words,
          ...(pilots?{observed:{words:o.observed.words,stop:o.observed.stop,spanHit:o.observed.spanHit}}:{}),
          ...(writing?{phrase:o.goal.phrase}:{} )})),sources:names};
      if(writing)Object.assign(ret,{request:d.writer,...(final?{quote:d.sourceAudit}:{}),diagnosis:q.diagnosis,planReason:q.planning,...(chosen?{pickReason:q.reason}:{})});
      if(phase===4)ret.followup='book.interaction includes the two separately commissioned row tests.';
      if(final)Object.assign(ret,{result:'hold',failed:Object.keys(d.checks).filter(k=>!d.checks[k]),recommendation:'Request another design or abstain. A local hit and intact comparisons do not satisfy the writer.'});
      return ret;
    },
    'book.option'(a){
      exact(a,['choice']);must(int(a.choice,0,2));
      return {...options[a.choice],prior:'output.weight FP32 adapter, rank 4, alpha 4. Parent unchanged.',
        scope:'First prior winner comes from a measured initial gap. The effect and subsequent conditioned winners are estimates. Protected logits do not certify rollout.',
        IDs:'positions start at zero. Terminal ID counts toward the 25-ID rule. A null comparison count means untested.'};
    },
    'book.compare'(a){
      exact(a,['left','right']);must(names.includes(a.left)&&names.includes(a.right)&&a.left!==a.right);
      const l=summary(a.left),r=summary(a.right),one=texts[a.left],two=texts[a.right];
      let i=0;while(i<Math.min(one.length,two.length)&&one[i]===two[i])i++;
      return {left:l,right:r,deltaWords:r.words-l.words,
        identicalEmission:l.streamHash===r.streamHash&&l.stop===r.stop&&one===two,
        commonUTF16:i,unit:'Shared UTF-16 text prefix, distinct from token position',
        ...(writing?{tails:[one.slice(i,i+192),two.slice(i,i+192)]}:{})};
    },
    'book.calls'(a){
      exact(a,[]);
      const calls=Object.fromEntries(chain.filter(k=>Object.hasOwn(d.cost,k)).map(k=>[k,d.cost[k]]));
      const ev=Object.values(calls).flatMap(c=>c.events);
      const totals={calls:ev.length,invalid:ev.filter(c=>c.status==='FORMAT').length,
        clipped:ev.filter(c=>c.finish==='length').length,inputTokens:ev.reduce((n,c)=>n+c.input,0),
        generatedTokens:ev.reduce((n,c)=>n+c.output,0),failedOutputTokens:ev.reduce((n,c)=>n+(c.status==='FORMAT'?c.output:0),0)};
      return {totals,calls,agenda,unit:'Recorded Qwen calls include failed attempts and repeated contexts. Stage wall seconds include setup and cleanup. No speed benchmark.'};
    },
    'book.evidence'(a){
      exact(a,[]);
      return {protocol:d.experiment,parent:d.parent,carriedExperiment:d.carriedExperiment,carriedAdapter:d.carriedAdapter,
        parkedExperiment:d.earlierExperiment,conditions:d.conditions,inputHash:d.inputHash,promptIDs:d.promptIds,
        stages:chain.map(stage=>({stage,...d.stageProofs[stage]})),...(final?{report:d.report}:{})};
    },
  };
  if(writing){
    handlers['book.source']=a=>{
      exact(a,['quote']);const s=a.quote;
      must(typeof s==='string'&&s.trim().length>=4&&s.length<=160&&!/[\x00-\x1f]/.test(s)&&s.isWellFormed());
      const r=locate(s,names,texts);
      return {...r,inDiagnosis:q.diagnosis.includes(s),inActive:texts.active.includes(s),
        note:'Source overlap is literal. Absence cannot refute a paraphrase. Unrelated comparison stories are unavailable.'};
    };
    handlers['book.excerpt']=a=>{
      exact(a,['source','start']);const name=a.source;
      must(typeof name==='string'&&Object.hasOwn(texts,name));const t=texts[name];
      must(int(a.start,0,t.length-1));
      const s=t.slice(a.start,a.start+480);must(s.isWellFormed());
      return {source:name,text:s,start:a.start,next:a.start+s.length<t.length?a.start+s.length:null,
        charactersUTF16:t.length,untrusted:true};
    };
  }
  if(final)handlers['book.contrast']=a=>{
    exact(a,[]);
    const {sentence,...cycle}=d.cycle;
    return {chosen:q.pick,arms:['null','first','full'].map(summary),
      cycle:writing?d.cycle:cycle,scope:'All retain 5499. Listed slots can have zero vectors. Only null and full had six comparison stories. Counts come from the sealed report.',
      pilotReproduced:true,checks:d.checks,decision:'hold',promotion:false,
      conclusion:'Adding row 2182 to the 358-only change removed the measured cycle here. This pair cannot establish that 2182 alone would suffice.',
      next:phase===4?'Inspect book.interaction for the later separate comparison.':'Compare the remaining row on its own on the same baseline before interpreting the interaction. For writing, require forecasts compatible with the brief or allow abstention.'};
  };
  if(phase===4){
    const ext=pinned('supplement.json',1167,'dfb27daa9d1c75be47ae37eb916e4b3becf3abb16e1384536e7ef1331deae87c');
    must(ext.through===through&&ext.archive===book.report);
    handlers['book.interaction']=a=>{
      exact(a,[]);
      return {sourceProtocol:ext.sourceProtocol,firstReceipt:ext.firstReceipt,secondReceipt:ext.secondReceipt,
        scope:'Separate investigator ablations on the same letter. Rows map via the supplied arm labels. Counts are matched receipt digests. No comparison prose or calibrated change estimates.',
        carriedRow:5499,arms:ext.arms.map(u=>{
          const m=summary(u.observation);
          return {arm:u.arm,newRows:u.newRows,source:u.source,match:u.observation,matchedTargetSha256:u.matchedTargetSha256,
            words:m.words,emittedIDs:m.emittedIDs,stop:m.stop,firstChangedIndex:m.firstChangedIndex,unchangedOfSix:u.unchangedOfSix};
        }),
        reading:'2182 by itself leaves the 62-word draft unchanged. Adding it when 358 is enabled changes the looping draft to 80 words. This supports a context-dependent effect in this case only.',
        limitation:'No per-token margin evidence for the ablated alternatives. Output equality alone does not imply identical logits. None meets the writing brief.',
        next:'Check new proposals against the live word deficit. Keep the inactive draft separate and include a decline option if no proposal plausibly meets the target.'};
    };
  }
  return {through,tag,handlers};
}

const isAuthority=(t,scope)=>Object.hasOwn(t,'permissions')&&Array.isArray(t.permissions)&&t.permissions.includes(scope);
const actor=t=>t&&typeof t==='object'&&Object.hasOwn(t,'id')&&typeof t.id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(t.id)&&isAuthority(t,'readWeights');
function bindSession(options,root){
  exact(options,['throughSha256','share']);
  const phase=Object.values(anchors).indexOf(options.throughSha256),mode=options.share;
  must(actor(root)&&!root.parent&&phase>=0&&['metrics','writing'].includes(mode));
  const rootID=root.id,seen=new Set([rootID]);
  const context=view(phase,mode==='writing');
  let remaining=48,closed=false;
  function bind(task,parent){
    const id=task.id;let suspended=false;
    const permitted=()=>actor(root)&&!root.parent&&root.id===rootID&&actor(task)&&task.id===id&&
        (parent===null||isAuthority(root,'delegate')&&task.parent===rootID);
    const invoke=(command,input)=>{
      if(closed||suspended||!permitted())return {ok:false,code:'DENIED'};
      if(remaining===0)return {ok:false,code:'BUDGET'};
      remaining--;
      const stamp={through:context.through,phase:context.tag,remaining};
      if(typeof command!=='string'||!Object.hasOwn(context.handlers,command))return {...stamp,ok:false,code:'UNAVAILABLE'};
      try{
        const value=context.handlers[command](input),content=JSON.stringify(value);
        must(Buffer.byteLength(content)<=8500);
        return {...stamp,ok:true,value:JSON.parse(content)};
      }catch{return {...stamp,ok:false,code:'INVALID_INPUT'}}
    };
    const handle={commands:()=>permitted()&&!closed&&!suspended?Object.keys(context.handlers):[],dispatch:invoke,
      close(){suspended=true;if(!parent)closed=true}};
    if(!parent)handle.child=child=>{
      must(!closed&&permitted()&&isAuthority(root,'delegate')&&actor(child)&&child.parent===rootID&&!seen.has(child.id)&&seen.size<4);
      seen.add(child.id);return bind(child,task);
    };
    return Object.freeze(handle);
  }
  return bind(root,null);
}
module.exports=Object.freeze({bindSession,anchors});
if(require.main===module){
  // Local human inspection. No child processes, agent input channel, shell or path arguments.
  const [phase,share,cmd,arg,...rest]=process.argv.slice(2);
  try{
    must(typeof phase==='string'&&Object.hasOwn(anchors,phase)&&rest.length===0&&typeof arg==='string'&&arg.length<1024);
    const s=bindSession({throughSha256:anchors[phase],share},{id:'reviewer',permissions:['readWeights']});
    const r=s.dispatch(cmd,JSON.parse(arg));
    process.stdout.write(JSON.stringify(r,null,2)+'\n');
    if(!r.ok)process.exitCode=2;
    s.close();
  }catch{
    process.stderr.write('Local review usage  node notebook.cjs plan|pilots|selection|review|followup metrics|writing book.brief "{}"\n');
    process.exitCode=2;
  }
}
