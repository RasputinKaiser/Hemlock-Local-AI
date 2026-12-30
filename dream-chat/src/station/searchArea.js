// Project the same flat rows used for display, ordering and jumps. Do not
// retain a workspace snapshot, private calls, drafts or earlier file versions.
export function searchArea(mode,s){
 if(mode==="workspace")return {
   files:s.documents.map(({name,versions})=>{
     const {text,at}=versions.at(-1);
     return {name,version:versions.length,text,at};
   }),
   notes:s.notes.map(({id,title,body,at})=>({id,title,body,at})),
 };
 if(mode==="threads")return {
   archive:s.archive.map(({id,agent,ended,phase,fixture,task,output})=>({id,agent,ended,phase,fixture,task,output})),
 };
 return {windows:s.windows,apps:s.apps,pair:s.pair};
}

// Rows for a given collection always have the same shape. IPC replaces
// object identities even when all the searchable fields are unchanged.
function sameRows(a,b){
 if(a.length!==b.length)return false;
 if(!a.length)return true;
 const fields=Object.keys(a[0]);
 return a.every((row,i)=>fields.every(k=>row[k]===b[i][k]));
}
export function sameArea(a,b){
 if(a.archive&&b.archive)return sameRows(a.archive,b.archive);
 if(a.files&&b.files)return sameRows(a.files,b.files)&&sameRows(a.notes,b.notes);
 return false;
}
