import {ReplyReader} from "./Reader.jsx";
import React,{useState,useRef,useEffect,useLayoutEffect} from "react";
import {ReadEvidence,CycleNotice,onlyEmptySearches} from "./ReadEvidence.jsx";
import {Evidence,Cost,History} from "./TaskEvidence.jsx";
import {taskOutcome} from "./taskOutcome.js";
import {FailureNote} from "./FailureNote.jsx";
import {ChatWindow} from "./ChatWindow.jsx";
import {ModelIcon,models,clock,duration} from "./Kit.jsx";
import {Icon} from "../components/Icons.jsx";
import {AgentGroups} from "./QuestionSet.jsx";
import {hasQwen,WorkMode,LookupComposer,sources} from "./QwenLookup.jsx";
import {Availability} from "./Availability.jsx";
import {DraftGuard} from "./DraftGuard.jsx";
import {TaskAccess} from "./TaskAccess.jsx";
import {invalidAccess,toggleAccess} from "./taskAccess.js";
import {countDrafts,useAgentDrafts} from "./useAgentDrafts.js";
import {ChangeView} from "./Revision.jsx";
import {replacement} from "./fileText.js";
import {validKeeper,literalCounts} from "./changeImpact.js";
export const live=t=>!["failed","cancelled","complete"].includes(t.phase);
const reviewSets={readExperimentBrief:"Limited summary",readMendedTrials:"Mended · revised pilots",readMendedEarlier:"Mended · earlier pilots",readLetterTrials:"Letter · three pilots"};
const writerGrants={readWritingMilestones:"Requirement check",readWritingIncident:"Private assessment",keepMended0:"Mended · Now",keepMended1:"Mended · But",keepMended2:"Mended · Then"};
const reviewGrants={...reviewSets,...writerGrants,readLetterPlan:"Plan only",readLetterPilots:"Three pilots",readLetterPick:"Qwen’s selection",readLetterReplay:"Verified replay",readLetterRows:"Investigator rows",readCellarDraft:"Cellar draft"};
export const scopes={readEditForecast:"Check built-in edit forecasts",readEditStudy:"Compare recorded Maple edits",prepareExperiment:"Propose one experiment",apps:"Arrange windows",plugins:"Use local plugins",delegate:"Ask two subagents",readNotes:"Read notes",writeNotes:"Append notes & pin",readFiles:"Read all saved files",readHistory:"Read earlier file versions",writeFiles:"Save file versions",readThreads:"Read archived requests and replies",readWeights:"Inspect Model Lab",editWeights:"Write trial weights",selectWeights:"Request branch changes",readVectors:"Inspect vector practice",proposeVectors:"Propose practice vectors"};
function ModelChoice({s,agent,setAgent,disabled=false}){
 return <div className="model-picks">{s.catalog.map(m=><button key={m.id} disabled={disabled||!m.staged} aria-pressed={m.id===agent} title={m.flavor} onClick={()=>setAgent(m.id)}>
   <ModelIcon id={m.id}/>{m.name}{!m.staged&&" · Missing"}</button>)}</div>;
}
// Keep all proposal text literal, including normally invisible directional controls.
const visible=value=>String(value).replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
function CopyRule({file,source,setFile,disabled}){
 const {keep,...bare}=file;
 const change=(data)=>setFile({...bare,keep:{...keep,...data}});
 const ready=keep&&validKeeper(keep.phrase,keep.count);
 const id=React.useId();
 return <fieldset className="copy-rule" disabled={disabled}>
   <legend>Optional check</legend>
   <label><input type="checkbox" checked={!!keep} onChange={e=>e.target.checked?
     change({phrase:"",count:1}):setFile(bare)}/>Require a phrase count after editing</label>
   {keep&&<>
     <div className="copy-fields">
       <label>Exact phrase<input type="text" value={keep.phrase} maxLength={320} aria-describedby={id}
         spellCheck="false" autoComplete="off" onChange={e=>change({phrase:e.target.value})}/></label>
       <label>Copies after edit<input type="number" value={keep.count??""} min={0} max={320} step={1} aria-describedby={id}
         onChange={e=>change({count:e.target.value===""?null:e.target.valueAsNumber})}/></label>
     </div>
     <output>{ready?"Saved v"+file.version+" has "+literalCounts(source,source,keep.phrase).before+
       " · Required after edit "+keep.count:"Enter one line and a whole number from 0 to 320."}</output>
     <small id={id}>Counts match case and spaces, without overlaps. The agent sees this rule. A replacement that misses the count cannot be approved. A no-change reply leaves the file alone.</small>
   </>}
 </fieldset>;
}
function ChangeDetail({command,input,s}){
 const labels={"story.keep":"Keep one story · new text file","model.branch":"Activate trial branch","model.rollback":"Undo trial branch","notebook.add":"Add a note","files.write":"Save a file version","files.replace":"Replace one passage","memory.pin":"Pin a note",
   "review.submit":"Queue a note for review","desktop.pair":"Open two apps together","desktop.open":"Open an app","desktop.tile":"Tile an app","desktop.minimize":"Minimize an app","physics.run":"Run a simulation"};
 let fields=[];
 if(command==="notebook.add")fields=[["Title",input?.title],["Body",input?.body]];
 else if(command==="files.replace")fields=[["Document",input?.name],["Version","Based on v"+input?.base],["Find once",input?.find],["Replace with",input?.replace===""?"[remove passage]":input?.replace]];
 else if(["files.write","story.keep"].includes(command))fields=[["Document",input?.name],["Version",input?.base===0?"New file":"Based on v"+input?.base],["Contents",input?.text]];
 else if(command==="desktop.pair"){
   fields=[["First app",s.apps[input.first]+" · "+s.windows[input.first].state],
     ["Second app",s.apps[input.second]+" · "+s.windows[input.second].state],
     ["Layout","Side by side when space permits. F8 switches apps. Shift + F8 undoes the pair."]];
 }
 else if(command.startsWith("desktop.")){
   fields=[["App",s.apps[input?.app]],["Current state",s.windows[input?.app]?.state]];
   if(input?.side)fields.push(["Side",input.side]);
 }else if(command==="physics.run")fields=[["Experiment",input?.experiment],["Settings",JSON.stringify(input?.input)]];
 else if(command.startsWith("model."))fields=[["Scratch trial",input?.trial],["Branch",input?.id||"Previous"]];
 else fields=[["Note",input?.id]];
 return <section className="change-detail">
    <div className="change-name"><b>{labels[command]}</b><span>{command}</span></div>
    {fields.map(([name,value])=><div className="proposed-value" key={name}>
     <small>{name}</small><pre dir="ltr">{value===undefined?"[missing]":visible(value)}</pre>
    </div>)}
    <details><summary>Exact arguments</summary><pre dir="ltr">{visible(JSON.stringify(input,null,2))}</pre></details>
 </section>;
}
function Proposal({t,s,req}){
 const {ticket,action}=t.review;
 const [repeat,confirmRepeat]=useState(false);
 const {command,input}=action;
 const [busy,set]=useState(false);
 const members=[t,...t.children.map(id=>s.agentPool.find(c=>c.id===id)).filter(Boolean)];
 const reads=members.flatMap(job=>(job.sources||[]).map(r=>({...r,job})));
 const isFile=command==="files.replace"||command==="files.write";
 const prev=isFile&&s.documents.find(d=>d.name.toLowerCase()===String(input?.name).toLowerCase());
 const saved=prev?.versions?.at(-1)?.text;
 const proposed=command==="files.replace"?replacement(saved,input?.find,input?.replace).text:input?.text;
 const staleSource=reads.some(r=>r.file&&s.documents.find(d=>d.name===r.file)?.versions.length!==r.revision);
 const stale=staleSource||isFile&&(input?.base!==(prev?.versions.length||0)||typeof proposed!=="string");
 const comparison=prev&&!stale,matched=reads.filter(r=>r.ok&&r.file===prev?.name&&r.revision===prev?.versions.length);
 const keep=t.review.keep;
 const counts=keep&&comparison?literalCounts(saved,proposed,keep.phrase):null;
 const invalid=stale||!!keep&&counts?.after!==keep.count;
 const note=["review.submit","memory.pin"].includes(command)&&s.notes.find(n=>n.id===input?.id);
 const accept=async allow=>{
   if(busy||t.paused)return;
   if(allow&&(invalid||t.repeat&&!repeat))return;
   set(true);await req("decide",{ticket,allow,...(allow&&t.repeat?{repeat:true}:{})});set(false);
 };
 return <section className="proposal" aria-label={"Review "+command}>
   <div className="section-line"><strong><ModelIcon id={t.agent}/>{models[t.agent]} {comparison?"proposes "+prev.name+" · v"+(prev.versions.length+1):"asks to make a change"}</strong><small>{t.id.slice(0,7)}{t.parent?" · Child":""}</small></div>
   {comparison?<p className="review-scope">{command==="files.replace"?"Replace one exact passage":"Save a new version"} · {matched.length?matched.length+" tool "+(matched.length===1?"result":"results")+" for saved v"+prev.versions.length:"No matching file read recorded"}</p>:<p>{visible(t.task)}</p>}
   {t.repeat&&<div className="repeat-warning" role="alert">
     <strong>This task already saved this exact note {t.repeat.copies===1?"once":t.repeat.copies+" times"}.</strong>
     <label><input type="checkbox" checked={repeat} disabled={busy||t.paused} onChange={e=>confirmRepeat(e.target.checked)}/>
       Save another copy in addition to note #{t.repeat.last}</label>
   </div>}
   {counts&&<div className="copy-result"><strong>{counts.after===keep.count?"Phrase count verified":"Phrase count differs"}</strong>
    <span dir="ltr">{visible(keep.phrase)}</span>
    <small>Before {counts.before} · After {counts.after} · Required {keep.count}</small></div>}
   {comparison&&<ChangeView review verified={counts?{...counts,phrase:keep.phrase}:null} before={saved} after={proposed} left={"Saved v"+prev.versions.length} right={"Proposed v"+(prev.versions.length+1)}/>}
   <div className={"review-columns"+(comparison?" has-comparison":"")}><section>
   {comparison?<details><summary>Task and replacement details</summary><p>{visible(t.task)}</p><ChangeDetail {...{s,command,input}}/></details>:<ChangeDetail {...{s,command,input}}/>}
   {stale&&<p role="alert" className="file-invalid">A source changed or this edit no longer matches. Decline and start again from the latest version.</p>}
   {prev&&<details><summary>Read saved v{prev.versions.length}</summary><pre>{visible(saved)}</pre></details>}
   {note&&<div><b>{visible(note.title)}</b><pre>{visible(note.body)}</pre></div>}
   </section><section>
   {command==="story.keep"?<p>Only this supplied story will be copied to Files. No model edits or exports. A matching filename blocks the save.</p>:!reads.some(r=>r.ok)&&<p className="caution">No successful read or calculation was recorded for this task. Check these values carefully.</p>}
   {!!reads.length&&<details open={!comparison} className="proposal-evidence"><summary>Observed tool results · {reads.length}</summary>
    {reads.map((r,i)=><div key={i}>
      <small>{models[r.job.agent]} · {r.action.command} · {r.ok?"returned":r.code}</small>
      <code>{visible(JSON.stringify(r.action.input))}</code>
      {r.ok&&<pre>{visible(r.preview)}</pre>}
      {r.ok&&r.action.command.startsWith("calculator.")&&<small className="source-caution">Check both inputs. The calculator verifies arithmetic only.</small>}
    </div>)}
   </details>}
   </section></div>
   <div className="section-line"><small>{t.paused?"Resume this task to decide.":"Declining ends this task."}</small>
    <div className="actions">{t.paused&&<button onClick={()=>req("control",{id:t.inheritedPause?t.parent:t.id,action:"resume"})}>Resume{t.inheritedPause?" parent":""}</button>}<button disabled={busy||t.paused} onClick={()=>accept(false)}>Decline</button>
     <button disabled={busy||t.paused||invalid||!!t.repeat&&!repeat} className="primary approve-change" onClick={()=>accept(true)}>{t.repeat?"Save another copy":"Approve once"}</button></div>
   </div>
 </section>;
}
function ReviewInbox({s,req,jump,consumed}){
 const items=s.agentPool.filter(t=>live(t)&&t.review);
 const ref=useRef(null),first=items[0]?.review.ticket;
 const [empty,message]=useState(false);
 const [requested,request]=useState(false);
 useLayoutEffect(()=>{
   if(!jump?.review)return;
   message(!first);consumed(jump);request(true);
 },[jump]);
 useLayoutEffect(()=>{
   if(!requested||!ref.current)return;
   request(false);
   if(s.focus==="crew"){
     ref.current.focus({preventScroll:true});
     ref.current.scrollIntoView({block:"start"});
   }
 },[requested,s.focus]);
 useEffect(()=>{if(first)message(false)},[first]);
 return !items.length?empty?<p role="status" className="sheet" tabIndex={-1} ref={ref}>There are no changes waiting for your review.</p>:null:<section ref={ref} tabIndex={-1} aria-label="Review changes" className="review-inbox" aria-keyshortcuts="Control+Shift+R"><div className="section-line">
   <h2>Review changes</h2><span className="phase" role="status">{items.length} waiting</span></div>
   {items.map(t=><Proposal key={t.review.ticket} {...{t,s,req}}/>)}</section>;
}
function Effects({items,open}){
 if(!items?.length)return null;
 return <section className="effects"><strong>Host-confirmed actions</strong>
   {items.map((e,i)=><div key={i} className="effect-item">
     <small>{e.command} · {e.target}</small>
     {e.file&&<div className="actions flex">
       <span>{e.readback==="complete"?"Full saved text returned to this task":e.readback==="partial"?"A portion was read back":"No readback of this version"}</span>
       <button className="as-link" onClick={()=>open("artifact",{name:e.file})}>Open latest in Files</button>
     </div>}
   </div>)}</section>;
}
function Branch({t,jobs,req,open,child=false}){
 const active=live(t),result=taskOutcome(t);
 const guided=!!result.lookup?.guide;
 const reply=t.output&&<>{!active&&<ReplyReader task={t} who={models[t.agent]} kind={child?"Subagent":"Agent"}/>}
   <pre className="answer" dir="auto">{t.output}</pre></>;
 const info=[...t.log].reverse().find(l=>l.detail)?.detail;
 const identity=(child?"subagent ":t.mode==="chat"?"chat ":"task ")+models[t.agent]+" "+t.id.slice(0,7);
 return <article tabIndex={-1} data-job={t.id} aria-label={identity} className={"branch"+(child?" child":"")}>
  <div className="row"><ModelIcon id={t.agent}/><div><strong>{child?"Subagent · ":""}{models[t.agent]}</strong> <span className={"phase "+t.phase}>{t.phase==="complete"&&t.mode!=="chat"?"reported":t.phase==="review"?"needs approval":t.phase}</span>
    <small>{t.reading?"Review "+t.reading.index+" of "+t.reading.total+" · ":""}{clock(t.created)} · {t.id.slice(0,7)} · {t.turns.length} {t.turns.length===1?"call":"calls"}</small></div>
    {active&&<div className="actions"><button aria-label={(t.inheritedPause?"Parent paused · ":t.paused?"Resume ":"Pause ")+identity} disabled={t.inheritedPause} onClick={()=>req("control",{id:t.id,action:t.paused?"resume":"pause"})}>{t.inheritedPause?"Parent paused":t.paused?"Resume":"Pause"}</button>
     <button aria-label={(t.children.length?"Cancel branch for ":"Cancel ")+identity} onClick={()=>req("control",{id:t.id,action:"cancel"})}>Cancel{t.children.length?" branch":""}</button></div>}
  </div>
  <p className="goal">{result.lookup?.set&&<strong>Question {result.lookup.set.index} · </strong>}{t.task}</p>
  {t.cooperation&&t.permissions.includes("delegate")&&<small>{t.cooperation.sameModel?"Same model":"Mixed models allowed"} · {t.cooperation.readOnly?"Read-only children":"Inherited grants"} · {t.cooperation.shareRequest?"Original request shared":"Assignment only"}</small>}
  {t.studyProfile&&(active||!result.lookup?.guide)&&<small>{t.lookupProof?.guide==="qwen-focused-v1"?"Focused lookup · 4 calls · 128 tokens per call":t.lookupProof?.guide==="qwen-lookup-v1"?
    "Qwen lookup · "+(t.lookupProof.notes?"Notes":"History")+" · 128 tokens per call":
    "JSON study settings · 128 tokens per call · includes children"}</small>}
  {t.sessions?.some(s=>s.status==="unconfirmed")&&<p className="caution">Unconfirmed model session. Review any saved changes.</p>}
  {t.draftReview&&<small>{t.draftReview.decision?"Decision recorded · turn "+t.draftReview.decision.submittedAtTurn:"No decision recorded"} · Read-only draft review</small>}
  {guided&&reply&&<div className="lookup-reply">
   <strong>{t.phase==="complete"?"Qwen’s reply":"Incomplete reply"}{result.lookup.delivered||onlyEmptySearches(result.lookup)?"":" · No source text included"}</strong>
   {reply}
  </div>}
  {active&&<CycleNotice r={result} t={t}/>}
  {!active&&<ReadEvidence r={result} {...{t,req,open}}/>}
  {!active&&<Evidence r={result}/>}
  {!guided&&reply}
  <Effects items={t.effects} open={open}/>
  {active?<small>{info}</small>:<FailureNote r={result} t={t}/>}
  {t.children.map(id=>jobs.find(x=>x.id===id)).filter(Boolean).map(c=><Branch key={c.id} t={c} jobs={jobs} req={req} open={open} child/>)}
  {result.reading&&<button className="as-link" onClick={()=>open("threads",{reviews:result.reading.id})}>Compare this review set</button>}
  {!active&&<Cost r={result}/>}
  <details><summary>{child?"Subagent log":"Task log"} · {t.budget.tokens} generated tokens across tree</summary>
   {t.sessions?.map(s=><small key={s.id}>Session {s.id.slice(0,8)} · {s.status==="released"?"health checked at release":s.status==="pending"?"release pending":"unconfirmed release"}</small>)}
   {t.log.map((e,i)=><small key={i}>{clock(e.at)} · {e.detail}</small>)}
   {t.turns.map((turn,i)=><div key={i}>
     <small>Turn {i+1} · {turn.finish} · {duration(turn.queueMs)} queued · {duration(turn.loadMs)} load · {duration(turn.verifyMs)} checks · {duration(turn.elapsedMs)} model</small>
     <pre>{turn.text||"[empty content]"}</pre>
   </div>)}
  </details>
 </article>;
}
export function Agents({s,req,open,jump,consumed,agentDrafts:store}){
 const {agent,choose,task,setTask,custom,restored,counts,lookup,setLookup,form,setForm,sending,waiting}=
   useAgentDrafts(store,s.suggestion);
 const [permissions,setPermissions]=useState(()=>custom?[]:["apps","plugins","delegate"]);
 const [fileFocus,selectFile]=useState(null);
 const taskBox=useRef(null);
 const forecastReview=permissions.includes("readEditForecast");
 const editReview=forecastReview||permissions.includes("readEditStudy");
 const limited=permissions.includes("oneFile")?fileFocus:null;
 const selected=limited&&s.documents.find(d=>d.name===limited.name);
 const outOfDate=limited&&selected?.versions.length!==limited.version;
 const incomplete=limited?.keep&&!validKeeper(limited.keep.phrase,limited.keep.count);
 const [studyProfile,setStudyProfile]=useState(false);
 const [review,setReview]=useState("");
 const book=permissions.find(p=>Object.hasOwn(reviewGrants,p));
 const checklist=book==="readWritingMilestones";
 const incident=book==="readWritingIncident"||checklist;
 const writer=book&&Object.hasOwn(writerGrants,book);
 const draftSet=writer||book&&Object.hasOwn(reviewSets,book);
 const shareable=permissions.includes("readWeights")&&!permissions.includes("editWeights")&&s.modelLab?.trial;
 useEffect(()=>{setReview("");},[shareable]);
 const reviewTrial=shareable&&review===shareable?review:undefined;
 const [exercise,setExercise]=useState("");
 const shareExercise=permissions.includes("readVectors")&&!permissions.includes("proposeVectors")&&s.vectorLab?.episode;
 useEffect(()=>{setExercise("");},[shareExercise]);
 const reviewExercise=shareExercise&&exercise===shareExercise?exercise:undefined;
 const [childMode,setChildMode]=useState({sameModel:false,shareRequest:false,readOnly:false,quoted:false});
 const [watch,setWatch]=useState(false);
 const canWatch=permissions.includes("readNotes")||permissions.includes("readThreads");
 useEffect(()=>{if(!canWatch)setWatch(false)},[canWatch]);
 const children=permissions.includes("delegate");
 useEffect(()=>{
   if(!children)setChildMode(c=>c.shareRequest?{...c,shareRequest:false}:c);
 },[children]);
 const pane=useRef(null);
 const lookupBox=useRef(null);
 const [collapsed,collapse]=useState(false);
 function selectLookup(key){
   setLookup(key);collapse(false);
 }
 const available=hasQwen(s)||!!counts.readNotes||!!counts.readThreads,source=available&&lookup;
 const done=id=>{
   collapse(true);
   focusTask({id});
 };
 const focusEditor=()=>requestAnimationFrame(()=>{
   const field=lookupBox.current||taskBox.current;
   field?.focus({preventScroll:true});field?.scrollIntoView({block:"center"});
 });
 useLayoutEffect(()=>{
   if(!jump?.lookup&&!jump?.compose&&!jump?.unsent)return;
   consumed(jump);
   if(waiting||sending)return;
   if(jump.unsent){
     const recent=store.snapshot().find(countDrafts);
     selectLookup(available&&recent?.questions?recent.key:"");
   }else if(jump.lookup){
     if(!available||!Object.hasOwn(sources,jump.lookup))return;
     selectLookup(jump.lookup);
   }else collapse(false);
   focusEditor();
 },[available,jump,consumed,waiting,sending,store]);
 const [target,focusTask]=useState(null);
 useLayoutEffect(()=>{
   if(jump?.job){focusTask(jump.job);consumed(jump)}
 },[jump,consumed]);
 useLayoutEffect(()=>{
   if(!target||s.focus!=="crew"||!pane.current)return;
   const job=Array.from(pane.current.querySelectorAll("[data-job]")).find(el=>el.dataset.job===(target.id||target));
   if(target.id&&!job)return;
   const node=job||lookupBox.current||taskBox.current;
   node?.focus({preventScroll:true});
   node?.scrollIntoView({block:"start"});
   focusTask(null);
 },[s.focus,target,s.agentPool]);
 const running=s.agentPool.filter(t=>!t.parent&&live(t));
 const ordinary=!limited&&!editReview&&!book;
 const blocked=!!outOfDate||!!incomplete||(ordinary&&!!invalidAccess(permissions))||!task.trim()||sending||waiting||running.length>=3||s.mode==="panel"||
   !s.catalog.some(m=>m.id===agent&&m.staged);
 async function start(e){
   e.preventDefault();
   if(blocked)return;
   const id=await store.review(custom,()=>req("start",{
     mode:"agent",agent,task,permissions,studyProfile,...(canWatch&&watch?{pauseReads:true}:{}),
     reviewTrial,reviewExercise,...(limited?{fileFocus:limited}:{}),cooperation:children?childMode:undefined
   }));
   if(!id){focusEditor();return}
   setWatch(false);
   if(limited||editReview){selectFile(null);setPermissions([])}
   setStudyProfile(false);setReview("");setExercise("");setChildMode(c=>({...c,shareRequest:false}));
 }
 function replaceTask(value,access,file=null){
   if(sending||waiting)return;
   setTask(value);selectFile(file);setPermissions(access);
   setStudyProfile(false);setReview("");setExercise("");setWatch(false);
   setChildMode({sameModel:false,readOnly:true,shareRequest:false,quoted:false});
   focusEditor();
 }
 useEffect(()=>{
   if(s.focus!=="crew"||!available||waiting||sending)return;
   function taskKeys(e){
     if(e.defaultPrevented||e.isComposing||e.keyCode===229||pane.current?.closest("[inert]")||
       !e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!/^[1-3]$/.test(e.key))return;
     e.preventDefault();
     if(!e.repeat){
       selectLookup(["","readNotes","readThreads"][Number(e.key)-1]);
       focusEditor();
     }
   }
   window.addEventListener("keydown",taskKeys);
   return ()=>window.removeEventListener("keydown",taskKeys);
 },[s.focus,available,waiting,sending]);
 return <div className="page" ref={pane}>
   <div className="page-head"><div><div className="eyebrow">Local agents · {running.length} / 3 active</div><h1>{source?"Ask Qwen":"Delegate work"}</h1></div>
     <button onClick={()=>open("plugins")}>Plugins <Icon name="apps" size={14}/></button></div>
   <ReviewInbox {...{s,req,jump,consumed}}/>
   {available&&<WorkMode source={source} select={selectLookup} busy={waiting||sending} counts={counts}/>}
   {source&&s.suggestion&&<button className="as-link" onClick={()=>selectLookup("")} disabled={waiting}>View suggested task</button>}
   {source?collapsed?<button className="as-link next-question" onClick={()=>{
     collapse(false);requestAnimationFrame(()=>lookupBox.current?.focus());
   }}>Ask another question <Icon name="plus" size={15}/></button>:<><Availability s={s} req={req}/>
    <LookupComposer source={source} input={lookupBox} busy={waiting||sending}
      full={running.length>=3} sent={done} {...{s,req,open,form,setForm,store}}/>
   </>:<>
   {s.suggestion&&<div className="sheet">
     <strong>Suggested by {s.suggestion.source}</strong><p>{s.suggestion.task}</p>
     {s.suggestion.fileFocus&&<p className="quiet">This suggestion shares only {s.suggestion.fileFocus.name} after your confirmation. You can change the task first.</p>}<div className="actions flex">
     <DraftGuard className="primary" entry={custom} identity={JSON.stringify(s.suggestion)} disabled={sending}
       ask="Replace your draft and access choices with this suggestion?" confirm="Replace draft"
       onAccept={()=>{
         replaceTask(s.suggestion.task,s.suggestion.permissions,s.suggestion.fileFocus);
         req("dismiss-suggestion");
       }}>{task?"Replace draft":"Use this task"}</DraftGuard>
     <button onClick={()=>req("dismiss-suggestion")}>Dismiss</button></div></div>}
   <ModelChoice {...{s,agent,setAgent:choose}} disabled={sending}/>
   <Availability s={s} req={req}/>
   <form onSubmit={start} className="composer">
    {restored&&<p className="draft-hint" role="status">Only your task and model were restored. Choose access below. To share a specific file or study, select it again in its app.</p>}
    <textarea ref={taskBox} readOnly={!!writer||sending} dir="auto" aria-keyshortcuts="Control+Enter Control+L"
      onKeyDown={e=>{if(e.ctrlKey&&!e.altKey&&!e.shiftKey&&!e.metaKey&&e.key==="Enter"&&!e.nativeEvent.isComposing){
        e.preventDefault();const form=e.currentTarget.form;
        const submit=form.querySelector(".start-agent");
        if(submit&&!submit.disabled)form.requestSubmit(submit);
      }}} maxLength={1200} rows={3} aria-label="Task for agent" placeholder="Give a goal, or ask the parent to delegate two independent questions…" value={task} onChange={e=>setTask(e.target.value)}/>
    <div className="actions flex draft-actions">
      <DraftGuard entry={custom} disabled={sending}
        ask="Replace your draft with a calculator task and allow note proposals?" confirm="Use plugin task"
        onAccept={()=>replaceTask("Use calculator.subtract with 37 and 16. File the result as digits in a note titled Free space. Confirm the saved value.",
          ["apps","plugins","writeNotes"])}>Try a plugin task</DraftGuard>
      <DraftGuard entry={custom} disabled={sending}
        ask="Replace your draft with a task for two read-only subagents?" confirm="Use example"
        onAccept={()=>replaceTask("Delegate to two children. Ask liquid3 to use calculator.subtract on 37 and 16. Ask maple to read library record T8 and extract its approved code. Report the two results and any failure.",
          ["plugins","delegate"])}>Try two subagents</DraftGuard>
      {custom&&<DraftGuard entry={custom} disabled={sending}
        ask="Clear this task and its access choices?" confirm="Clear task"
        onAccept={()=>replaceTask("",[])}>Clear draft</DraftGuard>}
    </div>
    {forecastReview&&<div className="response-option file-access forecast-access">
       <strong>Built-in forecasts only</strong>
       <p>Check strengths on the Maple trace and a fictional example. No pasted data, files, weight changes or delegation.</p>
       <button type="button" className="as-link" onClick={()=>setPermissions([])}>Remove forecast access</button>
    </div>}
    {editReview&&!forecastReview&&<div className="response-option file-access">
       <strong>Recorded Maple edits only</strong>
       <p>Compare six recorded runs and their drafts. No access to workspace files, trials, model changes or delegation.</p>
       <button type="button" className="as-link" onClick={()=>setPermissions([])}>Remove recording access</button>
    </div>}
    {limited&&<div className="response-option file-access">
       <strong>One file · {limited.name} · v{limited.version}</strong>
       <p>{limited.kind==="compare"?"Read this file and its saved versions.":limited.kind==="edit"?"Read this version and propose one replacement. You will see the change before saving.":"Read this version and check repetition."} No other files, apps or delegation.</p>
       {limited.kind==="edit"&&!outOfDate&&<CopyRule file={limited} setFile={selectFile} source={selected.versions.at(-1).text} disabled={sending}/>}
       {outOfDate&&<p role="alert" className="file-invalid">The saved version changed. Select the file again.</p>}
       <div className="actions flex"><button type="button" className="as-link" onClick={()=>open("artifact",{name:limited.name})}>Open file</button>
       <button type="button" className="as-link" onClick={()=>{selectFile(null);setPermissions([])}}>Remove access</button></div>
    </div>}
    {book&&<div className="response-option lw-agent"><b>{book==="readExperimentBrief"?"Experiments":incident?"Check a draft":writer?"Story desk":draftSet?"Draft review":"Workshop review"} · {reviewGrants[book]}</b>
     {book==="readExperimentBrief"?<small>One limited result, shown before approval. This agent sees no draft, filenames or quotes. One recommendation in Experiments only. No edits, training or delegation.</small>:checklist?<small>One selected draft, request, requirements and local measurements. Review one reply in Model Lab → Check a draft. No edits, other files, delegation or automatic follow-up.</small>:incident?<small>One request and draft. No access to other files, editing or delegation. Return to Model Lab → Check a draft to read the assessment.</small>:writer?<small>One fixed draft. This agent can request a copy in Files or skip it. Review the exact contents before approval. No other files, delegation or edits.</small>:draftSet?<small>One reviewer gets three drafts and their measurements. It may choose, abstain or fail. One format correction is allowed. No access to outcomes, other apps or editing. Return to Model Lab → Draft review to compare decisions.</small>:<small>This task can read only the selected archive stage. Subagents inherit the same boundary. No edits, trials or access to other apps.</small>}
     <button className="as-link" type="button" onClick={()=>setPermissions([])}>Remove {book==="readExperimentBrief"?"summary":incident?"private":writer?"story":draftSet?"draft":"workshop"} access</button></div>}
    {ordinary?<TaskAccess {...{s,req,open,permissions,setPermissions,scopes}} busy={sending} readOnly={childMode.readOnly}/>:
     book&&!draftSet&&<div className="permissions"><label>
       <input type="checkbox" data-scope="delegate" checked={children} onChange={()=>setPermissions(xs=>toggleAccess(xs,"delegate"))}/>
       {scopes.delegate}
     </label></div>}
    {permissions.includes("prepareExperiment")&&<div className="response-option">
      <strong>One proposal for Experiments</strong><small>The parent can propose a plan for a saved version or a selected note. Only you can accept it and start a separate private review.</small>
      {(!permissions.includes("readFiles")&&!permissions.includes("readNotes"))&&<small role="alert">Choose a source permission before starting.</small>}
    </div>}
    {permissions.includes("readVectors")&&<div className="response-option">
      {permissions.includes("proposeVectors")?<small>One synthetic exercise and four proposals shared by this tree. The parent submits once. This permission cannot change a model.</small>:
       shareExercise?<label><input type="checkbox" className="share-read-exercise" checked={!!reviewExercise}
        onChange={e=>setExercise(e.target.checked?shareExercise:"")}/>Share latest exercise {shareExercise.slice(0,8)} read-only</label>:
        <button type="button" className="as-link" onClick={()=>open("weights")}>Open vector practice in Model Lab</button>}
    </div>}
    {permissions.includes("readWeights")&&!permissions.includes("editWeights")&&<div className="response-option">
      {shareable?<label><input type="checkbox" className="share-read-trial" checked={!!reviewTrial}
        onChange={e=>setReview(e.target.checked?shareable:"")}/>Share latest trial {shareable.slice(0,8)} read-only</label>:
       <button type="button" className="as-link" onClick={()=>open("weights")}>Open Model Lab</button>}
      <small>{reviewTrial?"This task and permitted children can inspect edits, sample writing and token evidence.":"General model information and archived writing are available. Your trial stays private."}</small>
    </div>}
    {canWatch&&<div className="response-option">
      <label><input type="checkbox" name="pauseReads" checked={watch} onChange={e=>setWatch(e.target.checked)}/>Pause on repeated reads</label>
      <small>Pause once if a note, thread or window lookup repeats three times with the same results. This also catches a pair of alternating reads.{children?" Each subagent with note or thread access gets its own pause.":""} You can resume or cancel.</small>
    </div>}
    {!draftSet&&<div className="response-option">
      <label><input type="checkbox" checked={studyProfile} onChange={e=>setStudyProfile(e.target.checked)}/>Try JSON study settings for this task</label>
      {studyProfile&&<small>Applies to this parent and its children for one task. Calls request JSON and allow 128 generated tokens. Maple uses the final-only template with reasoning off. Changing settings or models can require a fresh check and reload. Replies still need review.</small>}
    </div>}
    {children&&<details className="child-controls"><summary>Subagent settings · {childMode.sameModel?"same model":"mixed models"} · {childMode.readOnly?"read only":"inherited access"}</summary>
      <div className="permissions">{Object.entries({sameModel:"Use only the parent’s model",readOnly:"Read-only subtasks",quoted:"Ask for quoted final values",shareRequest:"Share my original request"}).map(([key,label])=>
        <label key={key}><input type="checkbox" checked={childMode[key]} onChange={e=>{const val=e.target.checked;setChildMode(c=>({...c,[key]:val}));}}/>{label}</label>)}</div>
      <small>{childMode.shareRequest?"The full task text will accompany each assignment for this request. This option resets after sending.":"Children receive the parent’s assignment. They don’t automatically inherit the original request."} Read-only children may look up information but cannot change apps. Mixed models share a single inference queue.</small>
    </details>}
    <div className="section-line"><small>One local model at a time · review access before starting</small>
      <button title="Review access · Ctrl + Enter from the task" className="primary start-agent" disabled={blocked}>{sending?"Waiting…":"Start task"} <Icon name="send" size={15}/></button></div>
   </form></>}
   <div className="section-line"><h2 className="section-label">Task trees</h2>{s.agentPool.some(t=>live(t)&&t.review)&&<button className="as-link" onClick={()=>open("crew",{review:true})}>Review changes · Ctrl + Shift + R</button>}<button className="as-link" onClick={()=>open("threads")}>View history</button></div>
   {s.agentPool.length>0&&<small>Reported is the agent’s own conclusion. Check the actions confirmed by the host.</small>}
   {!s.agentPool.length&&<p className="quiet">Start up to three tasks. Each parent can delegate once to two agents with the same or fewer permissions. Pausing holds the next action. An active model request may finish first.</p>}
   <AgentGroups jobs={s.agentPool} req={req} focus={focusTask}>{t=><Branch t={t} jobs={s.agentPool} req={req} open={open}/>}</AgentGroups>
 </div>;
}

export function Chat(props){
 return <ChatWindow {...props} ModelChoice={ModelChoice} live={live}/>;
}
export function Threads(props){
 return <History {...props} Effects={Effects}/>;
}
