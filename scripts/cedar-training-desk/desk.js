"use strict";
const $=id=>document.getElementById(id), token=document.querySelector('meta[name="nonce"]').content;
const labels={"replay-plan":"Replay plan","cpu-training":"Cedar training"};let st,key,exKey,busy=false,timer;
const el=(tag,t,c)=>{const x=document.createElement(tag);if(t!=null)x.textContent=t;if(c)x.className=c;return x};
const badge=s=>el("span",s,"badge "+(["Passed","Planned"].includes(s)?"pass":(["Failed","Did not pass"].includes(s)?"fail":"")));
const name=s=>s.replace(/[_-]/g," ").replace(/^\w/,x=>x.toUpperCase());
function jobs(){
 const target=$("jobs");target.replaceChildren();
 if(!st.jobs.length)target.append(el("p","No runs yet. Queue a replay plan or a CPU pilot.","hint"));
 for(const q of st.jobs.slice(0,7)){
  const d=el("article",null,"job"), h=el("div",null,"jobtop");
  h.append(el("strong","#"+q.id+" "+labels[q.recipe]),badge(q.state));d.append(h,el("div",q.budget+" rows · "+q.checkpoint+" · "+q.method,"hint"));
  if(q.state==="Running")d.append(el("div",null,"pulse"));
  if(q.result?.counts){const s=el("div",null,"counts");for(const [k,n] of Object.entries(q.result.counts))s.append(el("span",k+" "+n));d.append(s)}
  if(q.result?.held){let a=0,b=0;for(const m of Object.values(q.result.held)){a+=m.selected;b+=m.n}d.append(el("p",a+"/"+b+" held decisions after reload","hint"))}
  if(q.result?.error)d.append(el("p",q.result.error,"hint error"));target.append(d)
 }
}
function exps(){
 const target=$("experiments"), q=$("filter").value.trim().toLowerCase();
 const runs=st.experiments.filter(x=>(name(x.title)+" "+x.lane+" "+x.status).toLowerCase().includes(q));
 target.replaceChildren();$("matches").textContent=runs.length+" matching receipts · up to 18 shown";
 for(const x of runs.slice(0,18)){
  const d=el("details"),s=el("summary");
  s.append(el("span",name(x.title)+" · "+x.lane+" "),badge(x.status));d.append(s,el("p","Receipt "+x.digest.slice(0,16)));
  for(const z of x.rows)d.append(el("p",z.label+": "+z.passed+"/"+z.total+(z.violations==null?"":" · "+z.violations+" violations")));target.append(d);
 }
}
function render(data){
 st=data;$("online").textContent="● LOCAL WORKSPACE";$("receipts").textContent=st.experiments.length;$("checkpoints").textContent=st.checkpoints.filter(x=>x.verified).length;
 const n=st.jobs.filter(x=>x.state==="Queued").length,active=st.jobs.some(x=>x.state==="Running");
 $("count").textContent=n+(active?1:0);$("summary").textContent=active?"Training on CPU":n?n+" queued":"Idle";
 $("run").disabled=busy||active||!n;
 $("footer").textContent=st.disk_gib.toFixed(1)+" GiB free · Active model unchanged";
 const k=JSON.stringify([st.jobs,st.checkpoints,st.selected]);if(k!==key){
  const c=$("checkpoint");if(document.activeElement!==c||!c.options.length){c.replaceChildren();for(const z of st.checkpoints){const o=el("option",z.title);o.value=z.id;o.disabled=!z.verified;c.append(o)}c.value=st.selected}
  jobs();key=k;
 }
 const x=st.experiments.map(z=>z.digest).join();if(x!==exKey){exps();exKey=x}
}
async function load(){
 try{const r=await fetch("/api/state",{cache:"no-store"});if(!r.ok)throw Error();render(await r.json())}
 catch(_){$("online").textContent="● DESK UNAVAILABLE"}
 clearTimeout(timer);timer=setTimeout(load,1700)
}
async function action(path,body){
 if(busy)return;busy=true;const t=$("action");t.classList.remove("error");t.textContent="Working…";$("queue").disabled=true;$("run").disabled=true;
 try{
  const r=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json","X-Desk-Nonce":token},body:JSON.stringify(body)});
  const data=await r.json();if(!r.ok)throw Error(data.error);t.textContent=data.job?"Run #"+data.job+" queued":data.id?"Starting checkpoint selected":data.state;
 }catch(e){t.classList.add("error");t.textContent=e.message;}
 finally{busy=false;$("queue").disabled=false;await load()}
}
$("checkpoint").addEventListener("change",()=>action("/api/checkpoint",{id:$("checkpoint").value}));
$("form").addEventListener("submit",e=>{e.preventDefault();action("/api/queue",{recipe:$("recipe").value,method:$("method").value,budget:Number($("budget").value)})});
$("run").addEventListener("click",()=>action("/api/run",{}));$("filter").addEventListener("input",()=>{if(st)exps()});load();
