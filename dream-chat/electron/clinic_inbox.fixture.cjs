"use strict";
// Protocol controls only. These deliberately tiny token tapes are not model outputs.
// Used by Node and offscreen QA. Never imported by the desktop.
const command=(command,input,value)=>({submitted:{command,input},reply:{ok:true,code:"OK",value}});
const denied=()=>({
 status:"No authorized edit",decision:"no-valid-decision",diagnosis:"Simulated unparseable calls.",agentDecision:null,
 requests:12,replies:Array.from({length:12},()=>({submitted:null,reply:{ok:false,code:"ONE_JSON_COMMAND_REQUIRED",value:null}})),
 request:"Simulated example only. End with a blue leaf.",before:{text:"🌿 red. 🌿 red. 🌿 red.",stop:"eos",tokens:[10,12,13,10,12,13,10,12,13]},
 edited:null,promotion:false,source:"a".repeat(64),originalPin:"b".repeat(64)
});
function example(){
 const d=denied(),proposal={index:1,token:11,shift:1,protect:"both",prediction:"Simulated. Replace the first color."};
 const projection={status:"projected",projectedBefore:12,projectedAfter:11,norm:0.3,emitted:12,attempt:1,remaining:1,
   chosenTokenId:11,originalId:12,originalLiteral:" red",chosenLiteral:" blue",newPiece:" blue",wouldChangeTop:true};
 const decision={decision:"replay",reason:"Test the simulated input."};
 const score={sentenceCycles:0,numericVariations:0,phraseCycles:0,theyAtStart:0,complete:true,desiredCopies:null,longestRun:0,words:1,mechanicalFlags:[],similarSequences:[]};
 return {...d,status:"Needs independent prose review",requests:2,diagnosis:"Synthetic comparison. The source repeats three times.",
   replies:[command("model.propose",structuredClone(proposal),structuredClone(projection)),command("model.decide",structuredClone(decision),{recorded:"replay"})],
   agentDecision:decision,decision:"replay",blocks:[],actualFirstChange:1,predictionMatched:true,proposal,projection,
   edited:{text:"🌿 blue.",stop:"eos",tokens:[10,11,13]},
   controls:["cal1","cal2","cal3","hold1"].map(name=>({name,identical:true,firstDifference:null})),
   originalScore:{...score,sentenceCycles:1,longestRun:3,words:3},editedScore:structuredClone(score),
   candidate:"c".repeat(64),replay:"d".repeat(64)};
}
module.exports={command,denied,example};
