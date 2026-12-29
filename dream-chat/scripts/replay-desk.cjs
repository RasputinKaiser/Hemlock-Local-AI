'use strict';
// Scripted routing through the real, in-memory host. No model, profile, GPU or network.
const { DeskPool } = require('../electron/desk_pool.cjs');
const { interact } = require('../electron/lab_workspace.cjs');
const { check } = require('./check-os.cjs');
const assert = require('node:assert/strict');

async function replay() {
  check();
  const host = { data: { events: [] } };
  const calls = [];
  const steps = new Map();
  const pool = new DeskPool({
    execute(command, task) {
      const response = interact(host, command, task);
      assert.equal(response.ok, true, response.code);
      calls.push({ actor:task.agent, command:command.command, input:command.input });
      return response;
    },
    infer(agent, messages) {
      const step = steps.get(agent) || 0;
      steps.set(agent,step + 1);
      const prior = step ? JSON.parse(messages.at(-1).content.split('Hemlock tool result\n')[1]) : null;
      let action;
      if (agent === 'qwen4') {
        if (step === 0) action = { delegate: [
          { agent:'maple', task:'Count the sentences in the repeated span in Thursday.' },
          { agent:'liquid3', task:'Which output rows changed in Opened?' }
        ] };
        if (step === 1) {
          assert.equal(prior.children.length,2);
          action = { command:'model.studioCompare', input:{left:'thursday',right:'opened'} };
        }
        if (step === 2) action = { final:'Opened fell short by ' + prior.value.right.shortBy + ' words.' };
      } else if (agent === 'maple') {
        action = step ? { final:prior.value.span.sentences + ' sentences' }
          : { command:'model.patterns', input:{arm:'thursday'} };
      } else if (agent === 'liquid3') {
        action = step ? { final:'Rows with changes: ' + prior.value.nonzeroRows.join(', ') }
          : { command:'model.studioEvidence', input:{arm:'opened'} };
      }
      assert.ok(action && step < 3);
      return { text:JSON.stringify(action), outputTokens:12, finish:'stop' };
    }
  });
  const id = pool.start({agent:'qwen4',task:'Compare the two recorded drafts.',permissions:['readWeights','delegate']});
  const jobs = await pool.wait(7000);
  assert.equal(jobs.length,3);
  for (const job of jobs) {
    assert.equal(job.root,id);
    assert.equal(job.phase,'complete',job.error);
    assert.deepEqual(job.effects,[]);
    if (job.parent) assert.deepEqual(job.permissions,['readWeights']);
  }
  assert.equal(calls.length,3);
  assert.equal(host.data.events.length,3);
  assert.equal(pool.pending.size,0);
  return { mode:'scripted routing over recorded evidence', inference:false, writes:0,
    calls, results:jobs.map(j=>({role:j.parent?'child':'parent',actor:j.agent,output:j.output})) };
}
if (require.main === module) {
  if (process.argv.length !== 2) throw Error('The read-only example accepts no input.');
  replay().then(report=>console.log(JSON.stringify(report,null,2))).catch(e=>{ console.error(e.message); process.exitCode=1; });
}
module.exports = { replay };
