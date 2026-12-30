'use strict';
// Invoked only by scripts/smoke-recovery.cjs in its temporary profile.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {app}=require('electron');
const {createStation,profileAt}=require('./station.cjs');
const [phase,profile]=process.argv.slice(-2);
assert.ok(['interrupt','recover'].includes(phase));
assert.equal(process.env.CUDA_VISIBLE_DEVICES,'-1');
assert.ok(app.commandLine.hasSwitch('disable-gpu'));
assert.match(path.basename(profile),/^Hemlock-restore-[a-zA-Z0-9]{6}$/);
assert.equal(path.relative(os.tmpdir(),path.dirname(profile)),'');
assert.ok(fs.lstatSync(profile).isDirectory()&&!fs.lstatSync(profile).isSymbolicLink());
if(phase==='interrupt')assert.deepEqual(fs.readdirSync(profile),[]);
const file=path.join(profile,'workspace.json'),pending=path.join(profile,'drafts.pending.json');
const read=name=>JSON.parse(fs.readFileSync(name,'utf8'));
const title='harbor.txt',opening='The ferry left at 06:42. ☕',ending=' A rope hummed in the rain.';
const text=x=>x.drafts.find(row=>row.id==='artifact')?.value.text;
if(phase==='recover'){
  assert.equal(text(read(pending)),opening);
  assert.notEqual(text(read(file)),opening);
}
profileAt(profile);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function until(test,label){
  for(let i=0;i<180;i++){if(await test())return;await wait(35)}
  throw Error('Timed out waiting for '+label);
}
async function main(){
  const {win,state,ready}=createStation({show:false,profile,training:async()=>({runs:[]}),
    provider:async()=>assert.fail('no inference'),confirm:async()=>assert.fail('no agent grants')});
  const w=win.webContents,js=expr=>w.executeJavaScript(expr);
  const keys=async(keyCode,...modifiers)=>{
    for(const type of keyCode==='Enter'?['keyDown','char','keyUp']:['keyDown','keyUp'])
      w.sendInputEvent({type,keyCode,modifiers});
    await wait(37);
  };
  const active=selector=>until(()=>js('document.activeElement.matches('+JSON.stringify(selector)+')'),selector);
  const tab=async (selector,before)=>{
    for(let i=0;i<90;i++){
      if(await js('document.activeElement.matches('+JSON.stringify(selector)+')')){
        if(before)await before();return keys('Enter');
      }
      await keys('Tab');
    }
    throw Error('Could not focus '+selector);
  };
  const idle=()=>until(()=>!state.flush&&state.recovery.anchor&&!state.saveFault,'full checkpoint');
  const errors=[];
  w.on('console-message',e=>{if(e.level==='error')errors.push(e.message.slice(0,96))});
  await ready;
  w.setBackgroundThrottling(false);
  win.setContentSize(1120,810);
  await until(()=>js('!!document.querySelector(".canvas")'),'desktop');
  if(phase==='interrupt'){
    await keys('K','control');await active('.search-box input');
    await w.insertText('Files');await wait(55);await keys('Enter');
    await until(()=>js('!!document.querySelector(".window-artifact.is-active")'),'Files');
    await keys('N','control');await active('#file-name');await w.insertText(title);
    await keys('Tab');await active('.file-text');await idle();
    const before=fs.readFileSync(file);
    await w.insertText(opening);
    await until(()=>fs.existsSync(pending)&&text(read(pending))===opening,'pending draft');
    assert.deepEqual(fs.readFileSync(file),before);
    assert.equal(state.documents.length,0);
    assert.deepEqual(errors,[]);
    // Deliberately skip Station.shutdown. The next process must recover bytes
    // from disk, not from this renderer or an ordinary exit checkpoint.
    console.log(JSON.stringify({ok:true,phase,inference:false,drafts:1,savedFiles:0}));
    return;
  }
  assert.deepEqual(state.recoveredDrafts,['artifact']);
  await until(()=>js('!!document.querySelector(".draft-restored")'),'notice');
  await tab('.draft-restored button:first-of-type');
  await until(()=>js('!!document.querySelector(".window-center.is-active .work-link")'),'draft list');
  await tab('.window-center .work-link');
  await active('.window-artifact.is-active textarea.file-text');
  assert.equal(await js('document.activeElement.value'),opening);
  assert.equal(state.documents.length,0);
  await keys('End','control');await idle();
  // Simulate an unwritable profile until the retry gets focus. The UI should
  // keep the previous disk copy and all newer text in the editor. A layout
  // event from showing the notice can request another full checkpoint.
  const rename=fs.renameSync;
  let failures=0,blocked=true;
  try{
    fs.renameSync=(from,to)=>{if(blocked&&(to===pending||to===file)){failures++;throw Error('fixture failure')}return rename(from,to)};
    await w.insertText(ending);
    await until(()=>js('!!document.querySelector(".save-warning button")'),'retry');
    assert.equal(await js('document.querySelector(".file-text").value'),opening+ending);
    await tab('.save-warning button',async()=>{
      await until(()=>!state.flush,'pending failed flush');
      assert.equal(text(read(file)),opening);
      blocked=false;
    });
  }finally{fs.renameSync=rename}
  assert.ok(failures>0);

  await until(()=>js('!document.querySelector(".save-warning")'),'save warning cleared');
  await idle();
  assert.equal(text(read(file)),opening+ending);
  await keys('S','control');
  await until(()=>state.documents[0]?.versions.length===1,'save file');
  await until(()=>js('document.querySelector(".file-notice")?.textContent.includes("v1")'),'editor acknowledgement');
  await idle();
  // An exit error must keep this renderer alive even after a second close.
  let exitFailures=0;
  try{
    fs.renameSync=(from,to)=>{if(to===file){exitFailures++;throw Error('fixture exit fault')}return rename(from,to)};
    win.close();win.close();
    await until(()=>state.enabled&&state.saveFault&&!win.isDestroyed(),'kept open after failed exit');
    await until(()=>js('!!document.querySelector(".save-warning button")'),'exit warning');
  }finally{fs.renameSync=rename}
  assert.ok(exitFailures>0);
  assert.ok(!win.isDestroyed());
  win.close();await until(()=>win.isDestroyed(),'clean exit');
  assert.equal(fs.existsSync(pending),false);
  assert.equal(read(file).documents[0].versions[0].text,opening+ending);
  assert.equal(read(file).documents[0].name,title);
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({ok:true,phase,inference:false,failedWrites:failures,exitFailures,savedFiles:1}));
}
app.on('window-all-closed',()=>{});
app.whenReady().then(main).then(()=>app.exit(0)).catch(error=>{console.error(error);app.exit(1)});
setTimeout(()=>app.exit(2),60000).unref();
