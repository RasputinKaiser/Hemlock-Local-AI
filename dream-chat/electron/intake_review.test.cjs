"use strict";
const test=require("node:test"),a=require("node:assert/strict"),{createHash}=require("node:crypto");
const {box,wire}=require("./intake_review.fixture.cjs");
const {decode,maxFrame}=require("./intake_review.cjs");
const {admit}=require("./clinic_inbox.cjs");
const parse=b=>decode(wire(b)).review;
const hash=b=>createHash("sha256").update(b).digest("hex");
const reject=(p,fields)=>fields.forEach(f=>a.throws(()=>parse({...p,outcome:{...p.outcome,...f}})));
test("Scope and vote jointly determine whether a separate editor could have run",()=>{
 for(const mode of ["diagnose","repair"])for(const vote of ["REFER","LEAVE","INVALID"]){
    const p=box(mode,vote),r=parse(p);
    a.equal(r.data.hasEditor,mode==="repair"&&vote==="REFER");
    a.equal(r.intake.rationale,p.outcome.rationale);
    a.equal(r.intake.vote,vote);a.equal(r.row.edited,null);a.deepEqual(r.row.original,p.outcome.before);
    if(!r.data.hasEditor){a.equal(r.row.calls.length,0);a.equal(r.intake.transaction,null);}
    else a.equal(r.row.verdict,"No valid decision");
 }
});
test("An incomplete raw REFER is never upgraded to permission",()=>{
 const p=box("repair","INVALID");a.match(parse(p).intake.rationale,/^REFER/);
 reject(p,[{edited:true},{vote:"REFER"},{transaction:"transaction-000000000000"},{status:"reviewed"}]);
});
test("Doctor cannot attach an editor or proposal in diagnosis mode",()=>{
 const d=box("diagnose","REFER"),t=box("repair","REFER",true);
 reject(t,[{mode:"diagnose"},{vote:"LEAVE"},{status:"referred"},{edited:false},{transaction:null}]);
 a.throws(()=>parse({...d,review:t.review}));a.throws(()=>parse({...d,holdouts:0}));
 reject(d,[{reportSha:t.outcome.reportSha},{edited:true},{transaction:t.outcome.transaction}]);
});
test("Screen and editor must refer to the same exact passage, token tape and stop",()=>{
 const p=box("repair","REFER",true),before=p.outcome.before;
 const result=parse(p);a.equal(result.row.observed.firstDifference,1);a.equal(result.checks.firstMatched,true);
 reject(p,[{before:{...before,text:before.text+" "}}, {before:{...before,tokens:before.tokens.slice(1)}},
   {before:{...before,stop:"limit"}},{prompt:p.outcome.prompt+"!"},{reportSha:"3".repeat(64)}]);
 a.throws(()=>parse({...p,holdouts:2}));
});
test("An invalid nested hold is rejected even with recomputed fresh data digests",()=>{
 const p=box("repair","REFER",true),r=JSON.parse(Buffer.from(p.review,"base64"));
 r.controls[3].identical=false;const b=Buffer.from(JSON.stringify(r));
 p.review=b.toString("base64");p.outcome.reportSha=hash(b);a.throws(()=>parse(p));
 r.status="Hold";r.blocks=["control changed"];
 const c=Buffer.from(JSON.stringify(r));p.review=c.toString("base64");p.outcome.reportSha=hash(c);
 a.deepEqual(parse(p).checks.blocks,["control changed"]);
});
test("Replay status can never install anything or certify writing quality",()=>{
 const p=box("repair","REFER",true);a.equal(parse(p).status,"Needs independent prose review");
 reject(p,[{promotion:true},{edited:1},{status:"Success"},{approval:"0".repeat(64)}]);
 a.throws(()=>parse({...p,approved:true}));
});
test("Unknown scope, vote or contradictory literal label fails closed",()=>{
 const p=box();
 reject(p,[{mode:"Diagnose"},{vote:"refer"},{rationale:"REFER"},{rationale:"LEAVESomething"},
   {vote:{value:"LEAVE"}},{request:"bad"},{prompt:"x"},{result:"../here"},{promotion:null},
   {rationale:" LEAVE. \u202e override"},{before:{...p.outcome.before,tokens:[-1]}},
   {before:{...p.outcome.before,tokens:[151936]}},{before:{...p.outcome.before,tokens:new Array(449).fill(5)}}]);
 const raw=" \nLEAVE: preserve the refrain.\n  ";p.outcome.rationale=raw;a.equal(parse(p).intake.rationale,raw);
});
test("Stale contract, wrong frame, duplicate and malformed keys cannot pass",()=>{
 const p=box(),q=wire(p);a.throws(()=>parse({...p,contract:"f".repeat(64)}));
 for(const b of [Buffer.from(q.toString().replace("INTAKE","REPORT")),Buffer.from(q.toString().trimEnd()),
      Buffer.from(q.toString().replace(p.outcome.vote+" ","bad ")+"extra"),Buffer.concat([q,q]),Buffer.from([200,15,12]),
      wire(null,Buffer.from(JSON.stringify(p).replace('"mode":','"mode":"repair","mode":'))),
      wire(null,Buffer.from([0xde,0xad,0xbe,0xef])),Buffer.alloc(maxFrame*2)])a.throws(()=>decode(b));
});
test("A cursor estimate requires an exact, fully covered and word-aligned prefix",()=>{
 const {command,example}=require("./clinic_inbox.fixture.cjs");
 const p=box("repair","REFER",true),r=example();
 function testTape(rows,before="🌿 red. 🌿 red. 🌿 red."){
   const a=structuredClone(r);
   a.request="Write 130 to 200 words about a blue leaf.";a.before.text=before;
   a.replies.unshift(command("model.tokens",{start:rows[0][0],count:rows.length},{columns:["index","id","piece"],rows}));
   a.requests++;p.outcome.prompt=a.request;p.outcome.before=a.before;
   const b=Buffer.from(JSON.stringify(a));p.outcome.reportSha=hash(b);p.review=b.toString("base64");
   return parse(p).intake.proposals[0];
 }
 const whole=testTape([[0,10,"green"],[1,12," red."]],"green red.");
 a.equal(whole.words,1);a.equal(Object.hasOwn(whole,"range"),false);a.equal(whole.over,false);
 a.equal(testTape([[1,12," red."]]).words,null);
 a.equal(testTape([[0,10,"wrong"],[1,12," red."]]).words,null);
 a.equal(testTape([[0,10,"gar"],[1,12,"den"]],"garden.").words,null);
});
test("English words and emitted ID counts stay independent of one another and the request",()=>{
 const {englishWords,lengthLabel}=require("../src/station/word_counts.js");
 a.equal(englishWords("   🌿…   !"),0);a.equal(englishWords("I didn't know. I didn't know."),6);
 a.equal(lengthLabel({text:"Well, well",stop:"limit",tokens:[4,5,6,7]}),"2 English words · 4 emitted IDs · token limit");
});
test("Standalone report import cannot impersonate a verified native return",()=>{
 const x=box(),b=Buffer.from(JSON.stringify(x));
 const r=admit({bytes:Uint8Array.from(b).buffer,sha256:hash(b)});a.equal(r.accepted,false);
 a.throws(()=>parse({...x,path:"unsafe.json"}));a.throws(()=>parse({...x,sha:"bad"}));
});
