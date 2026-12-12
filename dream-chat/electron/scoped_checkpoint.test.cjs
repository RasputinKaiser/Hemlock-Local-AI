const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const test=require('node:test');
const {ThreadManager}=require('./thread_manager.cjs');

function setup(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'hemlock-scoped-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const workspace=path.join(root,'project');fs.mkdirSync(workspace);
  const options={root:path.join(root,'runtime'),defaultWorkspaceRoot:workspace};
  const manager=new ThreadManager(options);
  const first=manager.createThread({workspaceRoot:workspace,taskId:'current'});
  const second=manager.createThread({workspaceRoot:workspace,taskId:'current'});
  return {manager,first,second,options};
}
test('current task resumes from its own durable checkpoint, even if a newer foreign task checkpoint occupies the thread', t=>{
  const {manager,first,second,options}=setup(t);
  const scope={taskId:'current',projectId:first.projectId};
  const old=manager.checkpoint(first.id,{taskId:'current',evidenceRefs:['receipt:a']});
  const want=manager.checkpoint(first.id,{taskId:'current',evidenceRefs:['receipt:b']});
  // Pick exact last-saved record under same-millisecond ID ties even if filenames are unordered.
  assert.equal(manager.latestCheckpoint(first.id,scope)?.id,want.id);
  manager.checkpoint(first.id,{taskId:'superseded',evidenceRefs:['receipt:stale']});
  manager.checkpoint(first.id,{taskId:'current',projectId:'different-project',evidenceRefs:['receipt:foreign']});
  manager.checkpoint(second.id,{taskId:'current',evidenceRefs:['receipt:separate-thread']});
  const restored=new ThreadManager(options);
  const usable=restored.latestCheckpoint(first.id,scope);
  assert.ok([old.id,want.id].includes(usable?.id));
  assert.ok(['receipt:a','receipt:b'].includes(usable?.evidenceRefs[0]));
  assert.equal(restored.latestCheckpoint(first.id,{taskId:'nonexistent',projectId:first.projectId}),null);
  assert.equal(restored.latestCheckpoint(first.id,{taskId:'current',projectId:'different-project'}),null);
  assert.equal(restored.latestCheckpoint(first.id,{taskId:'current'}),null);
  assert.equal(restored.latestCheckpoint(first.id,{taskId:null,projectId:first.projectId}),null);
});
test('all three structured-action entry points bind context to live task and project',()=>{
  const source=fs.readFileSync(path.join(__dirname,'main.cjs'),'utf8');
  const locations=[...source.matchAll(/compileThreadContext\(task\.threadId \|\| agentTask\.threadId, \{ compact: true, taskId: task\.id, projectId: task\.projectId \}\)/g)];
  assert.equal(locations.length,3);
  assert.match(source,/options\.compact[\s\S]{0,100}latestCheckpoint\(thread\.id, \{ taskId: options\.taskId, projectId: options\.projectId \}\)/);
});
