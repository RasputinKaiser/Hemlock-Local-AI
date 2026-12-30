import React,{useState,useEffect,useRef,useLayoutEffect} from "react"
import {Icon} from "../components/Icons.jsx"
import {changes,ending,metrics,nameFor,pieces,refrain,report,runs,titles,wordRange} from "./editStudy.js"
import {copyName} from "./fileText.js"
import "./editComparison.css"

const name=k=>runs[k][0]
const items={overview:"Outcomes",writing:"Read drafts",prefixes:"First tokens",report:"Save report"}
const sides=["left","right"]
const token=id=>id===151645?"Stop":id
const measure=(x,n)=>x+" / "+n

function PickRun({label,value,pick}){
 return <label>{label}
   <select aria-label={label} value={value} onChange={e=>pick(e.target.value)}>
    {Object.entries(runs).map(([k,[title]])=><option key={k} value={k}>{title}</option>)}
   </select>
   <small>{runs[value][1]}</small>
 </label>
}

function SmallMeasures({result:c}){
 return <div className="ed-compact">
   <h2>16 fixed prefixes</h2>
   {metrics.slice(0,4).map(([k,title,detail,n])=><section key={k}>
     <h3>{title}</h3><small>{detail}</small>
     <dl>{sides.map(side=><div key={side}><dt>{name(side==="left"?c.from:c.to)}</dt><dd>{measure(c[side][k],n)}</dd></div>)}</dl>
   </section>)}
 </div>
}
function Outcomes({data,read}){
 const {overview:c,stories}=data
 return <>
  <div className="ed-outcomes">
   <table>
    <caption className="micro">16 fixed prefixes</caption>
    <thead><tr><th scope="col">Measure</th><th scope="col">{name(c.from)}</th><th scope="col">{name(c.to)}</th></tr></thead>
    <tbody>{metrics.slice(0,4).map(([k,title,detail,n])=><tr key={k}>
     <th scope="row">{title}<small>{detail}</small></th>
     {sides.map(side=><td key={side}><b>{measure(c[side][k],n)}</b>
       <span className="ed-meter" aria-hidden="true"><i style={{width:c[side][k]*100/n+"%"}}/></span></td>)}
    </tr>)}</tbody>
   </table>
   <SmallMeasures result={c}/>
   <section>
    <h2>Did the story improve?</h2>
    <p>The study’s structural check passed <b>{c.left.structural} of 4</b> drafts for {name(c.from)} and <b>{c.right.structural} of 4</b> for {name(c.to)}.</p>
    <p>{c.right.naturalEnds} of 4 stopped naturally in the second run. {c.right.inRange===0?"None met":c.right.inRange+" met"} the requested length. Read both drafts before judging quality.</p>
    <button className="primary" onClick={()=>read("oar")}>Read the crossing <Icon name="chevronRight" size={14}/></button>
   </section>
  </div>
  <h2 className="ed-sub">Four writing prompts</h2>
  <small>Recorded words and stop reasons. All four prompts asked for 130 to 200 words.</small>
  <div className="ed-entries">
   {stories.map(p=><button key={p.id} onClick={()=>read(p.id)}>
    <span><b>{titles[p.id]}</b><small>{p.same?"Identical text":"Text changed"}</small></span>
    {sides.map(k=><span key={k}><small>{name(k==="left"?c.from:c.to)}</small>{p[k].words} words · {ending(p[k])}</span>)}
    <Icon name="chevronRight" size={17}/>
   </button>)}
  </div>
 </>
}

function Reading({data,id,select}){
 const p=data.passages.find(x=>x.id===id),rows=data.stories.find(x=>x.id===id)
 const first=changes(p.left,p.right)
 const markers=useRef({})
 const jump=k=>{
   const mark=markers.current[k]
   mark?.focus({preventScroll:true})
   mark?.scrollIntoView({block:"center",inline:"nearest"})
 }
 return <section>
  <div className="ed-draftnav">
   <label>Writing prompt
    <select value={id} onChange={e=>select(e.target.value)}>{Object.entries(titles).map(([k,t])=><option key={k} value={k}>{t}</option>)}</select>
   </label>
   <p role="status">{rows.same?"The draft text matches exactly.":"The text differs."}{refrain[id]?" Underlines mark exact, case-sensitive copies.":""}</p>
  </div>
  <p className="ed-prompt">{p.prompt}</p>
  <div className="ed-pages" key={id}>
    {sides.map(k=>{
      const run=k==="left"?data.overview.from:data.overview.to,r=rows[k]
      return <article key={k} aria-label={name(run)+" · "+titles[id]}>
        <div className="section-line"><h2>{name(run)}</h2>{!rows.same&&
         <button className="as-link" aria-label={"Jump to first text difference in "+name(run)} onClick={()=>jump(k)}>First change</button>}</div>
        <p className="ed-readout">{r.words} words · {wordRange(r.words)} · {ending(r)}</p>
        {r.copies!==null&&<small>{r.copies} exact {r.copies===1?"copy":"copies"} · {r.placement?"Placement matches":"Placement missed"}</small>}
        <div className="ed-passage">{pieces(p[k],refrain[id],first).map(x=><React.Fragment key={x.start}>
          {x.first&&<span ref={el=>markers.current[k]=el} tabIndex={-1} className="ed-first" role="note" aria-label={"First text difference in "+name(run)}></span>}
          {x.repeated?<mark>{x.value}</mark>:x.value}
        </React.Fragment>)}</div>
      </article>
    })}
  </div>
  <small>Diamonds mark the first difference in the displayed text. A changed character does not identify the token or weight that caused it. Word counts use the original study’s punctuation rules.</small>
 </section>
}

function Prefixes({data}){
 const {overview:c}=data
 const [filter,set]=useState("all")
 const rows=data.prefixes.rows.filter(([,expected,a,b,x,y])=>filter==="all"||(
   filter==="change"?a!==b:filter==="miss"?b!==expected:filter==="stop"?b===151645:a!==x||b!==y))
 return <>
   <div className="ed-draftnav">
    <label>Tokens to show<select value={filter} onChange={e=>set(e.target.value)}>
      <option value="all">All 16 prefixes</option><option value="change">Different outputs</option>
      <option value="miss">Second run missed</option><option value="stop">Second run stopped</option>
      <option value="disagree">Preview differed</option>
    </select></label>
    <small role="status">{rows.length} of 16 prefixes · {c.won.length} gained · {c.lost.length} lost</small>
   </div>
   <p>The first number is the recorded token ID. The number in parentheses is the preview. Stop means token 151645.</p>
   {rows.length?<><table className="ed-prefixes">
    <caption className="micro">Recorded and projected tokens</caption>
    <thead><tr><th scope="col">Prefix</th><th scope="col">Wanted</th><th scope="col">{name(c.from)}</th><th scope="col">{name(c.to)}</th></tr></thead>
    <tbody>{rows.map(([id,expected,a,b,x,y])=><tr key={id}><th scope="row">{id}
      {a!==b&&<small>{expected===b?"Gained":expected===a?"Lost":"Changed"}</small>}</th>
      <td>{expected}</td>
      {[[a,x],[b,y]].map(([r,p],i)=><td key={i}>{token(r)} <span>({token(p)})</span><small>{r===expected?"Hit":"Miss"}{p!==r?" · preview differed":""}</small></td>)}
    </tr>)}</tbody>
   </table>
   <div className="ed-compact">
    {rows.map(([id,expected,a,b,x,y])=><section key={id}>
      <h2>{id}</h2><small>Wanted {expected}{a!==b?" · "+(expected===b?"Gained":expected===a?"Lost":"Changed"):""}</small>
      <dl>{[[a,x],[b,y]].map(([r,p],i)=><div key={i}>
        <dt>{name(i===0?c.from:c.to)}</dt><dd>{token(r)} ({token(p)}) · {r===expected?"Hit":"Miss"}</dd>
      </div>)}</dl>
    </section>)}
   </div></>:<p>No prefixes match. <button onClick={()=>set("all")}>Show all</button></p>}
 </>
}

function SaveReport({s,req,open,data}){
 const text=report(data)
 const draft=s.drafts.find(d=>d.id==="artifact")?.value
 const taken=draft?.dirty&&draft?.name?[...s.documents,{name:draft.name}]:s.documents
 const base=nameFor(data.overview)
 const target=taken.some(x=>x.name.toLowerCase()===base)?copyName(base,taken):base
 const [pending,wait]=useState(false),[saved,set]=useState(""),[error,say]=useState("")
 const lock=useRef(false),receiptLink=useRef(null)
 useLayoutEffect(()=>{if(saved)receiptLink.current?.focus()},[saved])
 async function save(){
   if(lock.current||!target)return
   lock.current=true
   wait(true);say("")
   try{
     const value=await req("tool",{command:"files.write",input:{name:target,text,base:0}})
     if(value?.name===target&&value.version===1)set(value.name)
     else say("Save did not finish. Check the file list before retrying.")
   }finally{wait(false);lock.current=false}
 }
 return <section className="ed-save">
    <h2>Comparison report</h2>
    <p>The new Markdown file includes counts, limits and source fingerprints. Draft text stays out of the report.</p>
    <div role="status">
     {saved?<p>Saved {saved} · v1</p>:error?<p>{error}</p>:<p>{target?"New file · "+target:"No unused name is available."}</p>}
    </div>
    {saved?<button ref={receiptLink} onClick={()=>open("artifact",{name:saved})}>Open in Files</button>:
     <button className="primary" onClick={save} disabled={pending||!target}>{pending?"Saving…":"Save new file"}</button>}
    <pre>{text}</pre>
 </section>
}

export function EditComparison({req,s,open,back}){
 const [[left,right],pair]=useState(["base","target"])
 const [tab,show]=useState("overview"),[id,select]=useState("oar")
 const [receipt,load]=useState(null),[retry,again]=useState(0)
 const head=useRef(null),nav=useRef(null)
 function jumpTo(key){
   show(key)
   nav.current?.querySelector('[data-view="'+key+'"]')?.focus({preventScroll:true})
   nav.current?.scrollIntoView({block:"start"})
 }
 useLayoutEffect(()=>{
   if(s.focus!=="weights")return
   const key=e=>{
     if(e.defaultPrevented||e.isComposing||e.shiftKey||e.ctrlKey||e.metaKey||!e.altKey||
        document.querySelector(".shade,.menu-back")||!head.current?.closest(".is-active"))return
     if(e.key==="ArrowLeft"){e.preventDefault();back();return}
     if(!/^[1-4]$/.test(e.key))return
     e.preventDefault()
     jumpTo(Object.keys(items)[Number(e.key)-1])
   }
   window.addEventListener("keydown",key)
   return()=>window.removeEventListener("keydown",key)
 },[s.focus,back])
 const data=receipt?.overview?.from===left&&receipt?.overview?.to===right?receipt:null
 useLayoutEffect(()=>{
   head.current?.focus({preventScroll:true})
   const area=head.current?.closest(".window-body")
   if(area)area.scrollTop=0
 },[])
 useEffect(()=>{
   let current=true
   load(null)
   req("edit-recording",{left,right}).then(r=>{if(current)load(r||false)})
   return()=>{current=false}
 },[left,right,retry,req])
 function read(k){
   select(k);jumpTo("writing")
 }
 const pick=(a,b)=>pair(a===b?[right,left]:[a,b])
 const handoff=()=>req("suggest",{source:"edit-study",left,right,case:id})
 return <div className="page ed-review">
  <div className="section-line">
    <button className="as-link" ref={head} title="Back to Model Lab · Alt + Left" aria-keyshortcuts="Alt+ArrowLeft" onClick={back}><Icon name="chevronLeft" size={15}/> Model Lab</button>
    <span className="micro">Maple Preview · Recorded runs</span>
  </div>
  <div className="ed-heading"><h1>Compare edits</h1>
   <button disabled={!data} onClick={handoff} title="Prepare a read-only task in Agents">Prepare agent review <Icon name="map" size={15}/></button>
  </div>
  <div className="ed-pair">
    <PickRun label="Reference" value={left} pick={k=>pick(k,right)}/>
    <button onClick={()=>pair([right,left])} aria-label="Swap reference and comparison" title="Swap runs">⇄</button>
    <PickRun label="Comparison" value={right} pick={k=>pick(left,k)}/>
  </div>
  <div className="ed-tabs" role="group" aria-label="Comparison views" ref={nav}>
    {Object.entries(items).map(([key,title],i)=><button key={key} data-view={key} title={"Alt + "+(i+1)} aria-keyshortcuts={"Alt+"+(i+1)} aria-pressed={key===tab} onClick={()=>show(key)}>{title}</button>)}
  </div>
  <p className={"ed-status"+(data?" ed-sr":"")} role="status">{receipt===false?"The recordings could not be verified.":!data?"Checking both recordings…":
    name(left)+" and "+name(right)+" · "+items[tab]+". Fixed development cases. No inference."}</p>
  {receipt===false&&<button onClick={()=>again(retry+1)}>Retry verification</button>}
  {data&&<div key={left+"/"+right}>
   {tab==="overview"&&<Outcomes data={data} read={read}/>}
   {tab==="writing"&&<Reading data={data} id={id} select={select}/>}
   {tab==="prefixes"&&<Prefixes data={data}/>}
   {tab==="report"&&<SaveReport {...{s,req,open,data}}/>}
   <div className="ed-footer">
    <button onClick={()=>jumpTo("overview")}>Back to outcomes</button>
    {tab!=="report"&&<button onClick={()=>jumpTo(tab==="writing"?"prefixes":"report")}>
       {tab==="writing"?"See first tokens":"Review report"} <Icon name="chevronRight" size={14}/>
    </button>}
   </div>
  </div>}
 </div>
}
