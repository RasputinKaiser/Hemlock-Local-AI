'use strict';
// Inventory only. No model, process probe, user profile, backend or Electron launch.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const cwd = path.join(__dirname, '..');
const host = path.join(cwd, 'electron');
const frozen = require('../electron/frozen_assets.cjs');
const { APPS, PLUGINS, ACTIONS } = require('../electron/lab_workspace.cjs');
const { inventory } = require('../electron/lab_client.cjs');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
function exact(file, sha) {
  const st = fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || st.nlink !== 1 || st.size > 2097152 ||
      path.relative(file, fs.realpathSync.native(file)) || hash(fs.readFileSync(file)) !== sha)
    throw Error('Unexpected contents of ' + path.basename(file));
}
function check() {
  const assets = Object.keys(frozen.pins);
  const prepared = ['electron/activation-ledger.json', 'electron/model_vocab.json'];
  const core = assets.filter(file => !prepared.includes(file));
  if (core.length !== 24 || Object.keys(APPS).length !== 18 || Object.keys(PLUGINS).length !== 4 ||
      Object.keys(ACTIONS).length !== 87 || !ACTIONS['notebook.search'] || !ACTIONS['threads.search'] || !ACTIONS['threads.passage'] || !ACTIONS['threads.check'] || !ACTIONS['threads.reviews'] || !ACTIONS['threads.result'] || ACTIONS['desktop.pair'] !== '{"first":"artifact","second":"crew"}' || !ACTIONS['files.preview'] || !ACTIONS['model.editEffects'] || !ACTIONS['model.editText'] || !ACTIONS['model.editWindow'] ||
      !['search','locate','history','revision','compare','check','replace'].every(k => Object.hasOwn(ACTIONS, 'files.' + k))) throw Error('OS manifest changed. Review asset and app counts.');
  core.forEach(frozen.file);
  exact(path.join(cwd, 'src/station/mapleWindow.json'), 'a4d8cfaeb156434fdde0a33f453fe110521e6f59f7bf7008fcdeb7a901443f21');
  exact(path.join(cwd, 'lab-fixtures/contrast-features.json'), '14aea3caae5413c57812f999de91239925b2b6c43531ab7b3e1d3af440410193');
  exact(path.join(host, 'model_lab.py'), 'ff0f988f84ec6511b8fe4b373114d7c39bbdaa1c2388b28fef8d514f53af3065');
  exact(path.join(host, 'lab_models.json'), '64b72cec5ce30d44198e21da44f12864cfeb7a8c931435aa962d94dceec475b7');
  exact(path.join(host, 'lab_service.py'), '4d12facf8398f254e9acf42dfd94894229ea2f81459d3211049a5e59b890a66c');
  const ledger = path.join(cwd, '../local-model-lab/inputs');
  const present = fs.existsSync(ledger);
  if (present) prepared.forEach(frozen.file);
  return { assets: core.length, apps: Object.keys(APPS).length, plugins: Object.keys(PLUGINS),
    actions: Object.keys(ACTIONS).length, labInputs: present ? 'verified' : 'optional, absent', inference: false };
}
function doctor() {
  const status = check();
  let inspect = false;
  if (process.platform === 'win32') {
    try { inspect = !!require('../electron/runtime47.cjs').python('inspect'); } catch {}
  }
  const models = inventory().map(({name, staged, missing}) =>
    ({ name, filesPresent: staged, missingFiles: missing.length }));
  const dist = path.join(cwd, 'dist-os/os.html');
  return { ...status, platform: process.platform, node: process.versions.node,
    runtime: require('./runtime-check.cjs').status(),
    compiled: fs.existsSync(dist), pinnedInspector: inspect, models,
    guardScriptPresent: fs.existsSync(path.join(cwd, '../../workstation/Get-CedarWorkstation.ps1')),
    notes: [
      'File presence is not model verification or permission to run.',
      'The offline desktop needs Node and Electron. Run npm run os to build and open it.',
      'Optional Maple input preparation and guarded inference are documented in docs/hemlockos.md.'
    ] };
}
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--doctor')) throw Error('Expected --doctor or no arguments');
  process.stdout.write(JSON.stringify(args.length ? doctor() : check(), null, 2) + '\n');
}
module.exports = { check, doctor };
