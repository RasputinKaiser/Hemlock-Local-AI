import React,{useEffect,useRef,useState} from "react";
import {scopes} from "./Agents.jsx";
import {Icon} from "../components/Icons.jsx";

function routesOf(item){
 return item.routes.map(route=>route.map(k=>scopes[k]||k).join(" + ")||"Available in a standard task").join(" or ");
}
export function CommandGuide({s,req,jump,consumed}){
 const [items,update]=useState(null),[query,search]=useState(""),[filter,show]=useState("all");
 const [pending,busy]=useState(false),field=useRef(null),[retry,again]=useState(0);
 useEffect(()=>{
   let active=true;
   req("command-guide").then(rows=>{if(active)update(rows||[])});
   return()=>{active=false};
 },[req,retry]);
 useEffect(()=>{
   if(!jump?.catalog)return;
   consumed(jump);field.current?.focus({preventScroll:true});field.current?.scrollIntoView({block:"center"});
 },[jump]);
 const term=query.trim().toLowerCase();
 const disabled=item=>s.disabled.includes(item.plugin);
 const matches=(items||[]).filter(item=>{
   if(filter==="task"&&!item.example||filter==="review"&&!item.review||filter==="off"&&!disabled(item)||
      filter==="standard"&&!item.routes.some(x=>!x.length))return false;
   return !term||[item.name,item.signature,routesOf(item),s.plugins[item.plugin]?.name,item.example].join(" ").toLowerCase().includes(term);
 });
 async function prepare(item){
   if(pending)return;
   busy(true);await req("suggest",{source:"commands",command:item.name});busy(false);
 }
 return <section className="command-guide">
  <h2>Agent commands</h2>
  <p>Search by tool or permission. Open a command for its inputs and access. A sample task opens in Agents for review.</p>
  <div className="command-search">
   <input ref={field} type="search" aria-label="Search agent commands" placeholder="Try files or read notes…" value={query} onChange={e=>search(e.target.value)}/>
   <select aria-label="Filter agent commands" value={filter} onChange={e=>show(e.target.value)}>
    <option value="all">All commands</option><option value="task">Sample tasks</option>
    <option value="standard">No extra grants</option><option value="review">Separate approval</option>
    <option value="off">Plugin off</option>
   </select>
  </div>
  <p role="status" className="quiet">{items?items.length?matches.length+" of "+items.length+" commands":"Command guide unavailable.":"Reading available commands…"}</p>
  {items&&!items.length&&<button onClick={()=>{update(null);again(retry+1)}}>Try again</button>}
  {!!items?.length&&!matches.length&&<button onClick={()=>{search("");show("all");field.current?.focus()}}>Clear search and filters</button>}
  {matches.map(item=><details key={item.name}>
   <summary><code>{item.name}</code>
    {(disabled(item)||item.review||item.example||item.parentOnly)&&
     <small>{disabled(item)?"Plugin off":item.review?"Approval":item.parentOnly?"Parent only":"Sample task"}</small>}</summary>
   <p><strong>Access</strong> · {routesOf(item)}</p>
   {item.parentOnly&&<p>Only the parent task can use this command.</p>}
   {item.plugin&&<p>{s.plugins[item.plugin]?.name} · {disabled(item)?"Off in Plugins":"Enabled"}</p>}
   {item.review&&<p>Each proposed change needs your approval.</p>}
   {item.trial&&<p>This command changes a Model Lab trial or practice state.</p>}
   <p className="quiet">{item.signature}</p>
   <strong>Example format</strong>
   <pre dir="ltr">{JSON.stringify({command:item.name,input:item.input},null,2)}</pre>
   {item.example&&<><p>{item.example}</p><button aria-label={"Prepare task with "+item.name} disabled={pending||disabled(item)} onClick={()=>prepare(item)}>
    Prepare task <Icon name="chevronRight" size={14}/></button></>}
  </details>)}
  <p className="quiet">Applies to standard interactive tasks. Access can include other tools under the same permission. A trial, file version or prior read may still be required. Private reviews and single-file tasks have separate limits.</p>
 </section>;
}
