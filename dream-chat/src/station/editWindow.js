// Estimate a first change on an unchanged trajectory. Never extrapolate from
// a different history and never infer the quality of the resulting prose.
export const windowSchema="hemlock.edit-window.v1";
export const maxWindowBytes=262144;
const tolerance=0.0001;
const unit=v=>Number.isFinite(v)&&v>=0&&v<=1;
const scalar=v=>Number.isFinite(v)&&Math.abs(v)<=1e6;
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const only=(x,...keys)=>record(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const bound=v=>v===null?Infinity:v;
const requireValue=(test,code)=>{if(!test)throw Error(code)};
export const windowError=(code,location={})=>({schema:windowSchema,ok:false,code,...location,nativeRun:false,approved:false});

// At strength a, a rival's lead over the reference is a * gain - gap.
// The unlisted rivals' best-case gain and smallest possible gap give
// only a lower bound on the strength required to change the decision.
function rivals(row,at){
 requireValue(only(row,"at","known","rest"),"ROW");
 requireValue(row.at===at,"ORDER");
 requireValue(Array.isArray(row.known)&&row.known.length>0&&row.known.length<=32,"RIVAL");
 let possible=Infinity,certain=Infinity;
 function entry(pair,seen){
   requireValue(Array.isArray(pair)&&pair.length===2&&scalar(pair[0])&&pair[0]>=0&&scalar(pair[1]),"RIVAL");
   const [gap,gain]=pair;
   if(gap<=tolerance)possible=0;
   if(gain<=0)return;
   // Round outward. An equality or a numerical near tie stays unresolved.
   const lo=Math.max(0,Math.floor((gap-tolerance)/gain*1e6)/1e6);
   const hi=Math.ceil((gap+tolerance)/gain*1e6)/1e6;
   possible=Math.min(possible,lo);
   if(seen)certain=Math.min(certain,hi);
 }
 for(const pair of row.known)entry(pair,true);
 if(row.rest!==null)entry(row.rest,false);
 return [possible,certain];
}
function interval(v,i){
 requireValue(Array.isArray(v)&&v.length===3,"BOUNDS");
 requireValue(v[0]===i,"ORDER");
 const [,lo,hi]=v;
 requireValue((lo===null||unit(lo))&&(hi===null||unit(hi))&&bound(lo)<=bound(hi),"BOUNDS");
 return [bound(lo),bound(hi)];
}
const blank=()=>({possible:null,certain:null});
const val=x=>x?.strength??Infinity;
function earliest(segment,at,lo,hi){
 if(lo<=1&&lo<val(segment.possible))segment.possible={at,strength:lo};
 if(hi<=1&&hi<val(segment.certain))segment.certain={at,strength:hi};
}
function examine(c,amount,where,names){
 const compressed=only(c,"name","length","window","bounds");
 requireValue(compressed||only(c,"name","length","window","rows"),"CASE");
 const {name,length,window}=c;
 requireValue(typeof name==="string"&&name.trim()===name&&name.length>0&&name.length<=64&&
   name.isWellFormed()&&!/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name)&&!names.has(name),"NAME");
 names.add(name);
 const rows=compressed?c.bounds:c.rows;
 requireValue(Number.isSafeInteger(length)&&length>0&&length<=4096&&Array.isArray(rows)&&rows.length===length,"COVERAGE");
 requireValue(window===null||Array.isArray(window)&&window.length===2&&window.every(Number.isSafeInteger)&&
   window[0]>=0&&window[0]<window[1]&&window[1]<=length,"WINDOW");
 const start=window?.[0]??length,end=window?.[1]??length;
 const protect=blank(),target=window?blank():null;
 let firstPossible=null,firstCertain=null;
 for(let i=0;i<length;i++){
   where.at=i;
   const [lo,hi]=compressed?interval(rows[i],i):rivals(rows[i],i);
   if(i>=end)continue; // Validate the rest, but do not credit it.
   earliest(i<start?protect:target,i,lo,hi);
   if(amount>0&&amount>=lo)firstPossible??=i;
   if(amount>hi)firstCertain??=i;
 }
 delete where.at;
 const status=amount===0?"no-change":
    amount>val(protect.certain)?window?"early":"protected-change":
    target&&amount<val(target.possible)?"short":
    amount>=val(protect.possible)?"uncertain":
    !target?"preserved":amount>val(target.certain)?"projected":"uncertain";
 return {name,length,window,protect,target,status,firstPossible,firstCertain,
   inIsolation:target?usable(protect,target):null};
}
function combine(rows,part){
 const result=blank();
 for(const edge of ["possible","certain"]){
   let current=part==="protect"?Infinity:-1;
   rows.forEach((row,i)=>{
     const section=row[part];
     if(!section)return;
     const q=section[edge],amount=val(q);
     // Earliest danger anywhere, latest requirement across all targets.
     if(part==="protect"?amount<current:amount>current){
       current=amount;
       result[edge]=q?{case:i,...q}:{case:i,at:null,strength:null};
     }
   });
 }
 return result;
}
function usable(protect,target){
 const need=val(target.certain),limit=Math.min(1,val(protect.possible));
 const blocked=val(target.possible)>Math.min(1,val(protect.certain));
 const mid=(need+limit)/2;
 if(!blocked&&mid>need&&mid<limit)
   return {kind:"available",above:need,below:limit,midpoint:mid};
 return {kind:blocked?"blocked":"uncertain",above:null,below:null,midpoint:null};
}
export function checkWindow(plan){
 const where={};
 try{
   requireValue(only(plan,"schema","strength","cases")&&plan.schema===windowSchema,"INPUT");
   const {strength,cases}=plan;
   requireValue(unit(strength),"STRENGTH");
   requireValue(Array.isArray(cases)&&cases.length>=1&&cases.length<=12,"CASES");
   let steps=0;
   const rows=[],names=new Set();
   for(const c of cases){
     where.case=rows.length;
     const row=examine(c,strength,where,names);
     steps+=row.length;
     requireValue(steps<=4096,"COVERAGE");
     rows.push(row);
   }
   delete where.case;
   requireValue(rows.some(r=>r.target),"NO_TARGET");
   const protect=combine(rows,"protect"),target=combine(rows,"target");
   const status=["no-change","protected-change","early","short","uncertain"].find(code=>rows.some(r=>r.status===code))||"projected";
   return {schema:windowSchema,ok:true,nativeRun:false,approved:false,strength,tolerance,steps,
     status,range:usable(protect,target),protect,target,cases:rows};
 }catch(err){return windowError(err.message,where)}
}

// A passage check spans every supplied step of one draft. checkWindow stops at
// the end of a target when deciding if the edit reached it. Those are different
// questions, especially for a later, unrelated change.
export const passageSchema="hemlock.passage-check.v1";
export const passageError=(code,extra={})=>({schema:passageSchema,ok:false,code,...extra,nativeRun:false,approved:false});
export function throughAnswer({firstPossible,firstCertain},through){
 if(firstCertain!==null&&firstCertain<=through)return "yes";
 if(firstPossible===null||firstPossible>through)return "no";
 return "unknown";
}
export function checkPassage(q){
 const fields=["schema","plan","name","through"];
 const has=only(q,...fields,"report");
 if((!has&&!only(q,...fields))||q.schema!==passageSchema)return passageError("INPUT");
 const {plan,name,through}=q;
 const r=checkWindow(plan);
 if(!r.ok)return passageError("PLAN",{issue:r.code,...(r.case!=null?{case:r.case}:{}),...(r.at!=null?{at:r.at}:{})});
 const draft=plan.cases.find(c=>c.name===name);
 if(!draft)return passageError("DRAFT");
 const {length,window}=draft;
 if(!Number.isSafeInteger(through)||through<0||through>=length)return passageError("STEP",{last:length-1});
 const {strength}=r;
 const full=examine({...draft,window:null},strength,{},new Set());
 const {firstPossible,firstCertain}=full;
 const answer=throughAnswer(full,through);
 const part={...draft,length:through+1,window:null};
 const type=Object.hasOwn(draft,"bounds")?"bounds":"rows";
 part[type]=draft[type].slice(0,through+1);
 const limit=examine(part,strength,{},new Set()).protect;
 let comparison=null;
 if(has){
   const v=q.report,step=t=>t===null||(Number.isSafeInteger(t)&&t>=0&&t<length);
   if(!only(v,"answer","firstPossible","firstCertain")||!["yes","no","unknown"].includes(v.answer)||
       !step(v.firstPossible)||!step(v.firstCertain))return passageError("REPORT");
   const boundsMatch=v.firstPossible===firstPossible&&v.firstCertain===firstCertain;
   const answerMatches=v.answer===answer;
   comparison={matches:boundsMatch&&answerMatches,boundsMatch,answerMatches};
 }
 return {schema:passageSchema,ok:true,nativeRun:false,approved:false,name,length,window,through,strength,
    answer,firstPossible,firstCertain,unchangedSteps:firstPossible??length,limit,comparison};
}

// The desktop and CLI consume the same bounded UTF-8 JSON object.
// Reject duplicate keys, including two different spellings of the same key.
export const readWindow=raw=>decode(raw,maxWindowBytes,windowError,checkWindow);
// Check the original spelling on input. JSON.parse alone rounds e.g.
// 2.0000000000000001 or 1e-500 to a valid, but different, step.
function stepSource(key,value,context){
 if((key==="through"||key==="firstPossible"||key==="firstCertain")&&
    Number.isInteger(value)&&String(value)!==context?.source)throw Error("STEP");
 return value;
}
export const maxPassageBytes=maxWindowBytes+2048;
export const readPassage=raw=>decode(raw,maxPassageBytes,passageError,checkPassage,stepSource);
export const comparePassage=(q,raw)=>decode(raw,1024,passageError,report=>checkPassage({...q,report}),stepSource);
function decode(raw,maxBytes,invalid,check,reviver){
 if(typeof raw!=="string")return invalid("BAD_JSON");
 if(raw.length>maxBytes||new TextEncoder().encode(raw).length>maxBytes)return invalid("TOO_LARGE");
 try{
   if(raw.startsWith("\ufeff"))raw=raw.slice(1);
   const x=JSON.parse(raw,reviver);
   const levels=[];
   for(const match of raw.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]]/g)){
     const t=match[0];
     if(t==="{"||t==="["){
       if(levels.length===24)return invalid("BAD_JSON");
       levels.push(new Set());
     }else if(t==="}"||t==="]")levels.pop();
     else if(/^\s*:/.test(raw.slice(match.index+t.length))){
       const key=JSON.parse(t),seen=levels.at(-1);
       if(seen.has(key))return invalid("BAD_JSON");
       seen.add(key);
     }
   }
   return check(x);
 }catch{return invalid("BAD_JSON")}
}

export function exampleWindow(){
 return {schema:windowSchema,strength:0.5,cases:[
   {name:"Draft",window:[2,4],length:4,rows:[
      {at:0,known:[[0.8,1]],rest:[3,1]},
      {at:1,known:[[2,1]],rest:null},
      {at:2,known:[[0.3,1]],rest:[1,1]},
      {at:3,known:[[1.2,0.4]],rest:null}]},
   {name:"Keep the chorus",window:null,length:2,bounds:[[0,0.7,0.9],[1,null,null]]}
 ]};
}
