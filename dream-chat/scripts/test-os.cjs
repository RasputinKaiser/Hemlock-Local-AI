'use strict';
// Run the same source with an empty workspace and no sibling models. A test
// must explicitly request any real evidence it depends on.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const mode = args[0] || '--offline';
if (args.length > 1 || !['--host','--offline','--prepared','--archive'].includes(mode))
  throw Error('Expected --host, --prepared, --archive or no arguments');

const dedicated = new Set((
  'agent_panel agent_pool boundary cedar_rack_receipt cedar_training_monitor clinic clinic_inbox ' +
  'change_preview clinic_request clinic_review command_guide compare_calls desk_pool direct_file draft_recovery edit_evidence edit_forecast edit_window passage event_monitor file_proof file_tools focused_lookup review_set forecast_reader headroom intake_review model_lab ' +
  'model_research operator_gate passage_finder passage_review phrase_review repair_feedback repeat_note reader reply_check reply_failures response_profile result_pages review_pool ' +
  'lookup_guide lookup_set lookup_proof read_watch saved_search search_scope session session_drafts session_receipt station_host station_pair studio study_file task_access vector_practice vector_team windows_cedar_lab ' +
  'windows_local_chat windows_model_hub release'
).split(' '));
const prepared = new Set(['model_lab', 'model_research']);
const tests = [];
for (const dir of ['electron', 'electron/selection', 'electron/workshop', 'study']) {
  for (const name of fs.readdirSync(path.join(root,dir)).sort()) {
    if (!name.endsWith('.test.cjs')) continue;
    const key = name.slice(0, -'.test.cjs'.length);
    const host = dir === 'electron' && !dedicated.has(key);
    if ((mode === '--host') !== host) continue;
    if (prepared.has(key) !== (mode === '--prepared')) continue;
    tests.push(dir + '/' + name);
  }
}
if (!tests.length || (mode === '--prepared' && tests.length !== prepared.size)) throw Error('Test roster missing');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'Hemlock-tests-'));
let exit = 1;
try {
  let cwd = root;
  const env = { ...process.env, CUDA_VISIBLE_DEVICES: '-1', PYTHONDONTWRITEBYTECODE: '1', PYTHONUTF8: '1',
    HEMLOCK_COMPUTER_HISTORY_ROOT: path.join(temp,'empty-history'),
    HEMLOCK_TEST_ARCHIVES: mode === '--archive' ? 'required' : 'absent' };
  if (!['--host','--archive'].includes(mode)) {
    const { check } = require('./check-os.cjs');
    const report = check();
    if (mode === '--prepared' && report.labInputs !== 'verified')
      throw Error('Prepare the exact local model inputs first. See docs/hemlockos.md.');
    cwd = path.join(temp, 'checkout', 'dream-chat');
    fs.mkdirSync(cwd, { recursive: true });
    // Copy source and reviewed fixtures only. Never touch another session's trials.
    for (const entry of ['electron','study','src','lab-fixtures','scripts','public','package.json','os.html']) {
      fs.cpSync(path.join(root,entry),path.join(cwd,entry),{ recursive:true, dereference:false,
        filter: p => !fs.lstatSync(p).isSymbolicLink() && !['__pycache__','node_modules'].includes(path.basename(p)) });
    }
    // Only the optional known laboratory template can enter this disposable fixture.
    const rel = 'benchmarks/cedar-maple-win-final-dec17/final-only.jinja';
    const template = path.resolve(root,'../..',rel);
    if (fs.existsSync(template)) {
      const stat = fs.lstatSync(template);
      if (!stat.isFile() || stat.nlink !== 1 || stat.size !== 3303 ||
          path.relative(template,fs.realpathSync.native(template)) ||
          require('node:crypto').createHash('sha256').update(fs.readFileSync(template)).digest('hex') !==
          '3f9f91adce23f26eaac67d9f71cb6bd3042dcdfc613a946945167198cafd53dd')
        throw Error('Optional model template changed');
      const dest = path.resolve(cwd,'../..',rel);
      fs.mkdirSync(path.dirname(dest), {recursive:true});
      fs.copyFileSync(template,dest);
    }
    console.log('Optional Maple template: ' + (fs.existsSync(template) ? 'verified' : 'absent'));
    if (mode === '--prepared') {
      const dest = path.join(cwd,'../local-model-lab/inputs');
      fs.mkdirSync(dest,{recursive:true});
      for(const name of ['activation-ledger.json','model_vocab.json'])
        fs.copyFileSync(path.join(root,'../local-model-lab/inputs',name),path.join(dest,name));
    }
  }
  console.log('Hemlock ' + mode + ' | ' + tests.length + ' suites | no inference');
  const fixture = mode === '--offline';
  if (fixture) console.log('Test-only Python for offline telemetry. No live runtime permitted.');
  const preload = fixture ? ['--require',path.join(cwd,'scripts/fixture-inspector.cjs')] : [];
  const proc = spawnSync(process.execPath,[...preload,'--test','--test-concurrency=2','--test-reporter=tap',...tests],
    { cwd, env, stdio:'inherit', windowsHide:true, shell:false });
  if (proc.error) throw proc.error;
  exit = proc.status ?? 1;
} finally {
  if (path.dirname(temp) === os.tmpdir() && path.basename(temp).startsWith('Hemlock-tests-'))
    fs.rmSync(temp, {recursive:true, force:true, maxRetries:3, retryDelay:150});
}
process.exitCode = exit;
