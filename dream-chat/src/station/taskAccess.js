// A projection for the ordinary task editor. The host owns authorization.
// Dedicated file, recording, draft and workshop grants have their own views.
export const groups=[
 ["Workspace",["apps","plugins","delegate"]],
 ["Notes and history",["readNotes","writeNotes","readThreads"]],
 ["Files",["readFiles","readHistory","writeFiles"]],
 ["Model Lab",["readWeights","editWeights","selectWeights"]],
 ["Experiments",["prepareExperiment","readVectors","proposeVectors"]]
];
const dependencies={readHistory:["readFiles"],proposeVectors:["readVectors"],
 editWeights:["readWeights"],selectWeights:["readWeights","editWeights"]};
const standard=new Set(groups.flatMap(([,keys])=>keys));
export function toggleAccess(grants,key){
 if(!standard.has(key))return grants;
 if(!grants.includes(key))return [...new Set([...grants,...(dependencies[key]||[]),key])];
 return grants.filter(k=>k!==key&&!dependencies[k]?.includes(key));
}
export function needsSource(grants){
 return grants.includes("prepareExperiment")&&!grants.includes("readFiles")&&!grants.includes("readNotes");
}
export function invalidAccess(grants){
 if(!Array.isArray(grants)||new Set(grants).size!==grants.length||grants.some(k=>!standard.has(k)))return "INVALID_GRANTS";
 if(grants.some(k=>dependencies[k]?.some(p=>!grants.includes(p))))return "MISSING_PREREQUISITE";
 if(needsSource(grants))return "CHOOSE_SOURCE";
 return null;
}
export function describeAccess(guide,grants,readOnly,disabled){
 if(!Array.isArray(guide)||!guide.length||invalidAccess(grants))return null;
 const selected=new Set(grants);
 const parent=guide.filter(item=>item.routes.some(route=>route.every(key=>selected.has(key))));
 const restricted=item=>item.review||item.trial;
 const child=selected.has("delegate")?parent.filter(item=>!item.parentOnly&&!(readOnly&&restricted(item))):null;
 const off=parent.filter(item=>item.plugin&&disabled.includes(item.plugin));
 return {parent,child,off,approval:parent.filter(item=>item.review),trial:parent.filter(item=>item.trial)};
}
