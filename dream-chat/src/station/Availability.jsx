import React,{useState,useEffect} from "react";
export function Availability({s,req}){
 const {capacity:c}=s,[checking,set]=useState(false),[stale,expire]=useState(false);
 useEffect(()=>{
   if(!c)return;
   const delay=c.checked+15000-Date.now();
   expire(delay<=0);
   if(delay>0){const id=setTimeout(()=>expire(true),delay);return()=>clearTimeout(id);}
 },[c?.checked]);
 async function inspect(){
   set(true);try{await req("capacity");}finally{set(false);}
 }
 return <section className="check-local" aria-label="Local compute availability">
   <div className="section-line"><strong>{!c?"Local compute":c.fixture?"Fixture · unavailable":stale?"Previous slot check":c.state==="clear"?"Clear at check":c.state==="defer"?"Wait for a clear slot":"Check unavailable"}</strong>
     <button type="button" className="as-link check-slot" onClick={inspect} disabled={checking}>{checking?"Checking…":c?"Check again":"Check availability"}</button></div>
   <div role="status">
    {c&&<>
      {c.disk!==undefined&&<small>{c.disk.toFixed(2)} GiB free · {c.freeVRAM} MiB VRAM free · {c.utilization}% GPU · {Math.max(0,Math.floor(c.runway/60))} min to scheduled job</small>}
      {c.reasons.map(message=><p key={message}>{message}</p>)}
    </>}
    <small>{c?"Point-in-time only. Launch checks again and requires exclusive access.":"Check the local schedule and device without reserving a slot."}</small>
   </div>
 </section>;
}
