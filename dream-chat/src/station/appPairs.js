export const appPairs=[
 ["artifact","crew","Review a file with an agent"],
 ["notebook","artifact","Turn notes into a draft"],
 ["weights","dream","Compare a model with its trials"]
];
export const pairLabel=(s,[a,b])=>s.apps[a]+" + "+s.apps[b];
export function pairStatus(s){
 if(!s.pair)return "";
 const layout={stack:"Stacked",split:"Side by side",free:"Custom layout"}[s.pair.mode];
 return layout+" · "+pairLabel(s,s.pair.apps)+" · F8 to switch, Shift + F8 to undo";
}
