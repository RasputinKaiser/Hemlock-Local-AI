'use strict';
// Exercise the packaged renderer and IPC in a separate temporary profile.
// Never allow the interactive desktop or local models in this mode.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
if(!fs.existsSync(path.join(root,'dist-os/os.html')))throw Error('Build HemlockOS first with npm run build:os');
const env={...process.env,CUDA_VISIBLE_DEVICES:'-1'};
delete env.ELECTRON_RUN_AS_NODE;
const flags=process.argv.slice(2);
if(!['','--forward-only','--edits','--edits --forward-only','--ledger','--changes','--results','--reviews','--direct','--answers','--search','--bench-search','--edit-window','--forecast','--reader','--passages','--reads','--focused','--lookup','--cycles','--replies','--unsent','--agent-drafts','--task-access','--pairs'].includes(flags.join(' ')))throw Error('Use [--edits] [--forward-only], --changes, --results, --reviews, --direct, --answers, --search, --bench-search, --edit-window, --forecast, --reader, --passages, --reads, --focused, --lookup, --cycles, --replies, --unsent, --agent-drafts, --task-access, --pairs or --ledger');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'Hemlock-access-'));
let checkout;
try{
 let work=root;
 if(flags[0]==='--ledger'){
   if(require('./check-os.cjs').check().labInputs!=='verified')
     throw Error('This optional check needs the prepared ledger. See docs/hemlockos.md.');
   require('../electron/runtime47.cjs').python('inspect');
   checkout=fs.mkdtempSync(path.join(os.tmpdir(),'Hemlock-ledger-'));
   work=path.join(checkout,'dream-chat');
   for(const entry of ['electron','scripts','src','study','dist-os','package.json']){
     fs.cpSync(path.join(root,entry),path.join(work,entry),{recursive:true,
       filter:p=>!fs.lstatSync(p).isSymbolicLink()&&!['node_modules','__pycache__'].includes(path.basename(p))});
   }
   // Resolve main-process dependencies before Electron can open a native error dialog.
   require(path.join(work,'electron/station_host.cjs'));
   const target=path.join(checkout,'local-model-lab/inputs');
   fs.mkdirSync(target,{recursive:true});
   for(const name of ['activation-ledger.json','model_vocab.json'])
     fs.copyFileSync(path.join(root,'../local-model-lab/inputs',name),path.join(target,name),fs.constants.COPYFILE_EXCL);
 }
 const r=spawnSync(require('electron'),['--disable-gpu','--disable-background-networking','--disable-domain-reliability',
   path.join(work,'electron/access_check.cjs'),...flags,temp],{cwd:work,env,timeout:90000,encoding:'utf8',windowsHide:true,maxBuffer:400000});
 if(r.error)throw r.error;
 if(r.status!==0)throw Error('Accessibility workflow failed. '+String(r.stderr||r.stdout).slice(-1000));
 const lines=r.stdout.split(/\r?\n/).filter(x=>x.startsWith('{"ok":')).map(s=>JSON.parse(s));
 if(flags[0]==='--bench-search'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.profile!=="disposable"||row.inference!==false||row.approvals!==0||row.agent!=="none"||
      row.schema!=="hemlock.search-bench.v1"||!row.unchangedAndChangedChecked||row.files!==62||row.notes!==100||
      row.samples?.rare?.count!==18||row.samples?.many?.count!==18||row.samples?.typing?.count!==40)throw Error("Incomplete search benchmark");
 }else if(flags[0]==='--pairs'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='none'||row.profile!=='disposable'||row.approvals!==0||
      row.checks?.length!==4||!row.checks.includes('restore layout and reopen draft through shortcuts'))throw Error('Incomplete pair check');
 }else if(flags[0]==='--task-access'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.authorizations!==0||
     row.requests!==0||row.checks?.length!==6||!row.checks.includes('read-only child loses trial and branch commands')||
     !row.checks.includes('clearing access retains the standard list and focus'))throw Error('Incomplete command access workflow');
 }else if(flags[0]==='--agent-drafts'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.authorizations!==2||
     row.requests!==1||row.checks?.length!==6||!row.checks.includes('custom text and model restored without trial permissions')||
     !row.checks.includes('no hidden question in the request or workspace'))throw Error('Incomplete agent draft workflow');
 }else if(flags[0]==='--unsent'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.authorizations!==3||
     row.requests!==2||row.checks?.length!==6||!row.checks.includes('unsent text stays out of the profile and model')||
     !row.checks.includes('stale context and overwrite blocked at 200 percent'))throw Error('Incomplete draft workflow');
 }else if(flags[0]==='--replies'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.authorizations!==3||
     row.requests!==4||row.checks?.length!==5||!row.checks.includes('explicit partial context is bound to one reply'))throw Error('Incomplete reply workflow');
 }else if(flags[0]==='--focused'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.authorizations!==2||
     row.requests!==5||row.checks?.length!==6||!row.checks.includes('the search reopens the exact excerpt')||
     !row.checks.includes('keyboard returns to the surviving original'))throw Error('Incomplete focused lookup check');
 }else if(flags[0]==='--lookup'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.authorizations!==3||
     row.requests!==6||row.checks?.length!==10||!row.checks.includes('no lookup is visible in history')||
     !row.checks.includes('return to the same expanded thread at 200 percent'))throw Error('Incomplete Qwen lookup check');
 }else if(flags[0]==='--cycles'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.authorizations!==1||
     row.requests!==7||row.checks?.length!==7||!row.checks.includes('resumed at call seven')||
     !row.checks.includes('compare a nonadjacent pair and return to all calls without rerunning')||
     !row.checks.includes('find repeated requests with a keyboard at 200 percent'))throw Error('Incomplete read-cycle check');
 }else if(flags[0]==='--reads'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.authorizations!==0||
     row.requests!==8||row.checks?.length!==9||!row.checks.includes('full search and exact phrase without exposing it to the reviewing agent')||
     !row.checks.includes('open the original reply beyond a preview without matching the new question')||
     !row.checks.includes('a rechecked search opens the highlighted original note by keyboard')||
     !row.checks.includes('checked passage at 200 percent')||!row.checks.includes('the saved request and clipped reply stay distinct'))throw Error('Incomplete read check');
 }else if(flags[0]==='--forecast'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||
     row.approvals!==1||row.requests!==2||row.checks?.length!==5||
     !row.checks.includes('no model handoff from pasted data')||
     !row.checks.includes('a second provider reply confirms receipt of the exact first calculation'))throw Error('Incomplete forecast handoff check');
 }else if(flags[0]==='--edit-window'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.profile!=='disposable'||row.authorizations!==0||row.requests!==0||
     row.checks?.length!==11||!row.checks.includes('the packaged projection and the agent report agree')||
     !row.checks.includes('a named passage changes at step eight and a contradictory verdict is flagged')||
     !row.checks.includes('200 percent with no hidden decisions or horizontal scroll')||
     !row.checks.includes('edits invalidate the previous report and duplicate keys fail closed')||
     !row.checks.includes('filter and focus restored without a model, request or trial'))throw Error('Incomplete edit forecast');
 }else if(flags[0]==='--reader'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.profile!=='disposable'||row.authorizations!==0||row.requests!==0||
     row.checks?.length!==9||!row.checks.includes('go to line cannot submit the underlying draft form')||!row.checks.includes('select the second match in the CRLF file')||
     !row.checks.includes('200 percent high contrast, no overflow or hidden shortcut'))throw Error('Incomplete reader check');
 }else if(flags[0]==='--passages'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.authorizations!==0||row.requests!==0||
      row.checks?.length!==10||!row.checks.includes('partial words return without losing the query')||
      !row.checks.includes('a whole word can skip an unrelated later note and a partial occurrence in the right note')||
      !row.checks.includes('required term counts cover the entire collection and open only selected occurrences')||
      !row.checks.includes('combining missing and present terms can be undone and editing clears requirements')||
      !row.checks.includes('term membership and UTF-16 offsets agree with agent search')||
      !row.checks.includes('200 percent reflow and next match by keyboard'))throw Error('Incomplete passage search');
 }else if(flags[0]==='--search'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.authorizations!==0||
     row.requests!==0||row.checks?.length!==6||!row.checks.includes('search stays usable at 200 percent'))throw Error('Incomplete workspace search');
 }else if(flags[0]==='--answers'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.authorizations!==1||
     row.requests!==1||row.checks?.length!==5||!row.checks.includes('unsaved copy survives another request'))throw Error('Incomplete answer check');
 }else if(flags[0]==='--direct'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.authorizations!==2||
     row.requests!==1||row.checks?.length!==4||!row.checks.includes('one attached call at 200 percent'))throw Error('Incomplete direct review');
 }else if(flags[0]==='--reviews'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.authorizations!==2||
     row.reviews!==5||row.requests!==9||row.checks?.length!==5||!row.checks.includes('exact quote opens the saved passage')||!row.checks.includes('set summary omits private file text and names'))throw Error('Incomplete review set check');
 }else if(flags[0]==='--results'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.approvals!==0||
      row.versions!==1||row.checks?.length!==4||!row.checks.includes('reset restores the list and keyboard focus'))throw Error('Incomplete thread evidence workflow');
 }else if(flags[0]==='--changes'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='scripted'||row.profile!=='disposable'||row.approvals!==2||
      row.versions!==2||row.checks?.length!==3||!row.checks.includes('one approved change and complete readback'))throw Error('Incomplete preview workflow');
 }else if(flags[0]==='--ledger'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='none'||row.profile!=='disposable'||row.approvals!==0||
     row.checks?.length!==4||!row.checks.includes('candidate identity agrees with row bytes'))throw Error('Incomplete ledger check');
 }else if(flags[0]==='--edits'){
   const row=lines[0];
   if(lines.length!==1||!row.ok||row.inference!==false||row.agent!=='none'||row.profile!=='disposable'||row.approvals!==0||
      row.forwardOnly!==flags.includes('--forward-only')||row.checks?.length!==5||!row.checks.includes('prepared an isolated review without starting a model'))throw Error('Incomplete study workflow');
 }else if(lines.length!==1||!lines[0].ok||lines[0].inference!==false||lines[0].agent!=='scripted'||
    lines[0].forwardOnly!==!!flags.length||lines[0].profile!=='disposable'||lines[0].versions!==3||lines[0].approvals!==1||
    !lines[0].checks?.includes('versioned replacement and recovery'))throw Error('Missing verification report');
 console.log(JSON.stringify(lines[0]));
}finally{
 if(checkout)fs.rmSync(checkout,{recursive:true,force:true,maxRetries:5,retryDelay:150});
 fs.rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:150});
}
