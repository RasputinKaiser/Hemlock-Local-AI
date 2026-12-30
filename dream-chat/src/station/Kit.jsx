import React from "react";
import {Icon} from "../components/Icons.jsx";
export const META={
 center:["center","#ecac56","Command"],lab:["activity","#34876c","Test Lab"],crew:["map","#5377c4","Agents"],
 notebook:["receipt","#da9147","Notebook"],chat:["chat","#579678","Chat"],artifact:["artifact","#9a70a5","Files"],
 plugins:["apps","#b57951","Plugins"],threads:["windows","#668b9c","Threads"],grove:["grove","#508e6c","Grove"],
 memory:["memory","#70a441","Memory"],activity:["pulse","#b06d59","Activity"],receipts:["check","#34786f","Receipts"],
 settings:["settings","#667a8a","Settings"],training:["database","#8164ab","Training"],map:["map","#9b8b5d","Map"],
 weights:["database","#bd6843","Model Lab"],sips:["search","#4b8a97","Library"],dream:["moon","#3e627c","Experiments"]
};
export const Glyph=({id,size=23})=>{
 const [name,color]=META[id]||["apps","#31725a"];
 return <span className="os-glyph" aria-hidden="true" style={{"--color":color,"--size":size+"px"}}><Icon name={name} size={Math.round(size*.62)}/></span>;
};
export const models={maple:"Maple",liquid3:"Liquid 3",qwen4:"Qwen"};
export function ModelIcon({id}){
 return <span className={"agent-icon "+id} aria-hidden="true">
  {id==="maple"?<svg viewBox="0 0 28 28"><path d="M14 1 17 8 20 6 19 12 24 9 23 13 27 14 20 20 21 23 15 22 15 27 13 27 13 22 7 23 8 20 1 14 5 13 4 9 9 12 8 6 11 8Z" fill="currentColor"/></svg>:
   id==="liquid3"?<svg viewBox="0 0 28 28"><path d="M3 9Q8 3 14 8T25 7M3 15Q8 9 14 14T25 13M3 21Q8 15 14 20T25 19" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round"/></svg>:
   <svg viewBox="0 0 28 28"><g stroke="currentColor" fill="none" strokeWidth="2">{[0,120,240].map(a=><path key={a} transform={"rotate("+a+" 14 14)"} d="M14 3 24 8 24 19 19 22 18 12 8 7Z"/>)}</g></svg>}
 </span>;
}
export const shortDate=n=>new Date(n).toLocaleDateString(undefined,{month:"short",day:"numeric"});
export const clock=n=>new Date(n).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
export const duration=ms=>!Number.isFinite(ms)||ms<0?"Unavailable":ms>=1000?(ms/1000).toFixed(ms>=60000?0:1)+" s":Math.round(ms)+" ms";

function seedRandom(){
 let state=994;
 return ()=>{state=state*16807%2147483647;return state/2147483647;};
}
function forest(random,base,jitter,height,spacing,slope){
 // A whole layer is one path. Each tree is drawn only once when the wallpaper mounts.
 let d="M-40 960";
 for(let x=-40;x<1660;x+=spacing*(.6+random()*.7)){
   const offset=slope*Math.abs(x-760)/740;
   const y=base+Math.sin(x/112)*jitter+Math.cos(x/175)*jitter*.3-offset;
   const h=height*(.48+random()*.93),w=h*(.08+random()*.075);
   const pt=(a,b)=>"L"+Math.round(a)+" "+Math.round(b);
   d+=pt(x-w,y);
   for(let n=8;n>0;n--)d+=pt(x-w*n/8,y-h+n*h/8)+pt(x-w*n/13,y-h+n*h/8-h/22);
   d+=pt(x,y-h);
   for(let n=1;n<=8;n++)d+=pt(x+w*n/13,y-h+n*h/8-h/22)+pt(x+w*n/8,y-h+n*h/8);
 }
 return d+"L1660 960Z";
}
export const Wallpaper=React.memo(function Wallpaper(){
 const rnd=seedRandom();
 return <svg className="landscape" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stopColor="#152e38"/><stop offset=".42" stopColor="#59827c"/><stop offset=".64" stopColor="#e9c180"/><stop offset="1" stopColor="#254d49"/></linearGradient>
    <radialGradient id="glow"><stop stopColor="#ffd795" stopOpacity=".88"/><stop offset="1" stopColor="#ffd599" stopOpacity="0"/></radialGradient>
    <linearGradient id="mist" x2="0" y2="1"><stop stopColor="#8fa995"/><stop offset="1" stopColor="#254948"/></linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#sky)"/>
  {Array.from({length:179},(_,i)=><circle key={i} cx={rnd()*1600} cy={rnd()*360} r={.38+rnd()*.85} fill="#ffeed3" opacity={rnd()*.8}/>)}
  <ellipse cx="1250" cy="415" rx="610" ry="390" fill="url(#glow)"/>
  <circle cx="1250" cy="415" r="71" fill="#ffe4a7"/>
  <path d="M0 473L100 446 268 482 405 428 510 451 664 433 778 467 866 430 921 437 1031 397 1097 419 1150 403 1292 455 1484 353 1600 411V900H0Z" fill="#80988a"/>
  <path d="M0 508Q170 486 285 512T681 540L955 468 1043 457 1140 470 1220 458 1274 473 1393 423 1480 416 1600 395V900H0Z" fill="url(#mist)"/>
  {[["#5d8176",580,35,33,4,70],["#416e64",656,45,65,7,96],["#26574f",780,72,129,14,183],
    ["#15443e",892,62,198,24,232],["#0c332e",989,56,283,35,231],["#092821",1136,52,427,63,254]]
    .map(([color,...args])=><path key={color} d={forest(rnd,...args)} fill={color}/>)}
 </svg>;
});
