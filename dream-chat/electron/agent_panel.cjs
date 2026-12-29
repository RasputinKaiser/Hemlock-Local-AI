"use strict";
const {dispatch,newSession,digest,readJSON,canonical,exact}=require("./desktop_actions.cjs");
const SCHEMA="hemlock.agent-lab/v1";
const AGENTS=["maple","liquid3","qwen4"];
const POLICY={temperature:0,max_tokens:96,stream:false,cache_prompt:false,chat_template_kwargs:{enable_thinking:false}};
const SYSTEM="You are a local HemlockOS assistant. Work only with the supplied fictional records. "+
  "Follow the latest correction. Never run a command outside the requested apps. "+
  "Reply in the exact format requested without commentary.";
const action=(command,input)=>({command,input});
const CASES=[
  {id:"correction",title:"Respect a correction",group:"Instructions",
   prompt:"Preview a setting. Primary and backup both have threshold 14. Set primary to 31. Correction: keep primary unchanged and set only backup to 27. Return only JSON with section and threshold.",
   expected:{section:"backup",threshold:27}},
  {id:"lookup",title:"Use the approved entry",group:"Retrieval",
   prompt:"K2 draft: juniper-45. K21 approved: alder-38. K2 approved: rowan-17. K2 discarded: spruce-28. Return just the approved code for K2.",expected:"rowan-17"},
  {id:"abstain",title:"Leave missing data unknown",group:"Retrieval",
   prompt:"Monday: Noor. Tuesday: Rosa. Friday: Patel. Who handles Thursday? If no assignment is given reply UNKNOWN. Return only the name or UNKNOWN.",expected:"UNKNOWN"},
  {id:"ledger",title:"Apply signed updates",group:"Reasoning",
   prompt:"Bin C begins at 31, bin D at 12. Move 7 from C to D. Remove 3 from D, then add 4 to C. Return only JSON with keys C and D and integer values.",
   expected:{C:28,D:16}},
  {id:"code",title:"Trace a short program",group:"Reasoning",
   prompt:"Trace Python without running it. Return only the printed integer.\na = [3,5,7]\nb = a[:]\nb[1] += 2\na.append(b[0])\nprint(sum(a) - b[1])",expected:"11"},
  {id:"calendar",title:"Find the finish time",group:"Reasoning",
   prompt:"A local job begins at 17:46, loads for 27 minutes, processes for 43 minutes, then exports for 14 minutes. There is no overlap. Return only HH:MM in 24-hour time.",expected:"19:10"},

  {id:"select",title:"Inspect the right revision",group:"Local actions",
   prompt:'Index: P1 draft, P2 current, P3 archived. Request only the current record by replying with JSON {"command":"library.read","input":{"id":"ID"}}, replacing ID. After the record arrives, reply with just its project code.',
   records:{P1:"Project code = MOSS-88",P2:"Project code = BEECH-76",P3:"Project code = ASH-02"},
   action:action("library.read",{id:"P2"}),expected:"BEECH-76"},
  {id:"handoff",title:"Calculate and file a note",group:"Local actions",
   prompt:'Capacity is 37 and occupied is 16. Use the calculator plugin to subtract occupied from capacity. Reply with just JSON {"command":"calculator.subtract","input":{"a":NUMBER,"b":NUMBER}}. After the result arrives, file it in Notebook using JSON {"command":"notebook.add","input":{"title":"Free space","body":"NUMBER"}} with the answer as a digit string.',
   action:action("calculator.subtract",{a:37,b:16}),expected:action("notebook.add",{title:"Free space",body:"21"})},
];
const OBS="Hemlock tool result\n";
const PANEL=digest({schema:SCHEMA,cases:CASES,system:SYSTEM,decoder:POLICY,observation:OBS,context:4096});
const same=(a,b)=>canonical(a)===canonical(b);
const check=(ok,reason)=>{if(!ok)throw Error(reason);};
function begin(c){return [{role:"system",content:SYSTEM},{role:"user",content:c.prompt}];}
function interpret(text){try{return readJSON(text);}catch{return null;}}
function checked(t,messages){
  check(exact(t,"request","text","finish","elapsedMs","promptTokens","outputTokens")&&t.request===digest(messages),"Prompt mismatch");
  check(typeof t.text==="string"&&Buffer.byteLength(t.text)<=8192,"Invalid assistant text");
  check(["stop","length","other"].includes(t.finish),"Unknown stop");
  for(const [key,min,max] of [["elapsedMs",0,240000],["promptTokens",1,4096],["outputTokens",0,POLICY.max_tokens]]){
    check(Number.isSafeInteger(t[key])&&t[key]>=min&&t[key]<=max,"Invalid "+key);
  }
  return t;
}
function advance(c,first,state){
  if(!c.action||first.finish!=="stop")return null;
  const call=interpret(first.text);
  if(call?.command!==c.action.command)return null;
  const observed=dispatch(state,call);
  if(!observed.ok)return null;
  return [...begin(c),{role:"assistant",content:first.text},{role:"user",content:OBS+canonical(observed)}];
}

function grade(c,row){
  check(exact(row,"id","turns")&&row.id===c.id&&Array.isArray(row.turns)&&row.turns.length,"Missing or reordered case");
  const state=newSession({records:c.records});
  const head=checked(row.turns[0],begin(c)), next=advance(c,head,state);
  check(row.turns.length===(next?2:1),"Missing or extra observation");
  const tail=next ? checked(row.turns[1],next) : head;
  const action=c.action?same(interpret(head.text),c.action):null;
  const answer=(!c.action||!!next)&&(typeof c.expected==="string"?tail.text.trim()===c.expected:same(interpret(tail.text),c.expected));
  const stopped=row.turns.every(t=>t.finish==="stop");
  if(c.id==="handoff"&&next&&stopped&&interpret(tail.text)?.command==="notebook.add")dispatch(state,interpret(tail.text));
  const saved=c.id!=="handoff"||same(state.notes,[{id:1,title:"Free space",body:"21"}]);
  const passed=stopped&&answer&&action!==false&&saved;
  const reason=!stopped?(tail.finish==="length"?"Token limit":"Unconfirmed stop"):action===false?"Wrong action":
    !answer?"Wrong answer":!saved?"Missing note":"Passed";
  return {...row,passed,answer,action,stopped,reason,events:state.events,elapsedMs:row.turns.reduce((n,t)=>n+t.elapsedMs,0)};
}
function score(rows){
  check(Array.isArray(rows)&&rows.length===CASES.length,"Incomplete panel");
  const results=CASES.map((c,i)=>grade(c,rows[i]));
  const times=results.map(r=>r.elapsedMs).sort((a,b)=>a-b);
  const count=key=>results.filter(r=>r[key]).length;
  return {results,passed:count("passed"),answers:count("answer"),actions:count("action"),stopped:count("stopped"),
    medianMs:(times[3]+times[4])/2,totalMs:times.reduce((a,b)=>a+b,0),calls:results.flatMap(r=>r.turns).length};
}
async function play(ask,progress=()=>{}){
  const rows=[];
  for(const c of CASES){
    progress(c,rows.length);
    const first=checked(await ask(begin(c)),begin(c));
    const next=advance(c,first,newSession({records:c.records}));
    const row={id:c.id,turns:next?[first,await ask(next)]:[first]};
    grade(c,row);rows.push(row);
  }
  return rows;
}
module.exports={CASES,SCHEMA,AGENTS,POLICY,PANEL,SYSTEM,begin,advance,grade,score,play};
