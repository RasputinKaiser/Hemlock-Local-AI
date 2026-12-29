"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict");
const {digest,readJSON,dispatch,newSession,APPS,ACTIONS}=require("./desktop_actions.cjs");
const {CASES,play,score,grade,begin,advance,PANEL}=require("./agent_panel.cjs");
const make=(sent,text,finish="stop")=>({request:digest(sent),text,finish,elapsedMs:1,promptTokens:10,outputTokens:4});
function fixture(c){
 const first=make(begin(c),c.action?JSON.stringify(c.action):typeof c.expected==="string"?c.expected:JSON.stringify(c.expected));
 const obs=advance(c,first,newSession({records:c.records}));
 return {id:c.id,turns:obs?[first,make(obs,typeof c.expected==="string"?c.expected:JSON.stringify(c.expected))]:[first]};
}
test("scripted positive has eight cases, ten turns and two confirmed actions",async()=>{
 const all=CASES.map(fixture), script=all.flatMap(r=>r.turns);
 const rows=await play(async m=>{const r=script.shift();assert.equal(r.request,digest(m));return r;});
 const s=score(rows);assert.equal(s.passed,8);assert.equal(s.actions,2);assert.equal(s.calls,10);
 assert.equal(s.results.at(-1).events.at(-1).result.value.body,"21");
 assert.equal(PANEL,"3626aa644cc6e86d4e4f2bfb76c048437a0ad189a32c2281b85106e713789e5e");
});
test("no credit for a truncated correct answer, wrong action, duplicate key or guessed write",()=>{
 const c=CASES[0],r=fixture(c);
 r.turns[0].finish="length";assert.equal(grade(c,r).passed,false);
 r.turns[0].finish="stop";r.turns[0].text='{"section":"primary","section":"backup","threshold":27}';
 assert.equal(grade(c,r).passed,false);
 assert.throws(()=>readJSON('{"a":0,"\\u0061":1}'));
 const x=CASES.at(-1),w=fixture(x);w.turns[0].text=w.turns[1].text;w.turns.pop();assert.equal(grade(x,w).passed,false);
});

test("missing case, altered observation, wrong order and invalid usage fail the receipt",()=>{
 const all=CASES.map(fixture);
 assert.throws(()=>score(all.slice(1)));assert.throws(()=>score([...all].reverse()));
 all.at(-1).turns[1].request="changed";assert.throws(()=>score(all));
 assert.throws(()=>grade(CASES[0],{id:"correction",turns:[{...all[0].turns[0],outputTokens:999}]}));
});
test("disabled plugin, arbitrary app, file command and malformed input fail without changes",()=>{
 const s=newSession({disabled:["calculator"]});
 for(const [command,input] of [["calculator.add",{a:1,b:2}],["shell.exec",{}],["desktop.open",{app:"constructor"}],
   ["desktop.tile",{app:"lab",side:"down"}],["notebook.add",{title:"x",body:"b",path:"x"}],["physics.run",{experiment:"toString",input:{}}]]){
  assert.equal(dispatch(s,{command,input}).ok,false);
 }
 assert.deepEqual(s.notes,[]);assert.deepEqual(s.views,{});
});
test("app discovery and plugin execution use the shared host physics simulator",()=>{
 const s=newSession();
 const d=dispatch(s,{command:"desktop.list",input:{}}).value;
 assert.deepEqual(d.apps.map(a=>a.id),Object.keys(APPS));assert.deepEqual(d.actions,ACTIONS);
 const r=dispatch(s,{command:"physics.run",input:{experiment:"collision",input:{massA:1,massB:1,velocityA:6,velocityB:0}}});
 assert.equal(r.value.measured.velocityB,6);
 assert.equal(r.value.measured.momentumAfter,6);
});
