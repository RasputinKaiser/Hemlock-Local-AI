'use strict';
// Verify an actual disposable Electron window. Never authorize a model or a user document.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
if (!fs.existsSync(path.join(root, 'dist-os/os.html'))) throw Error('Run npm run build:os first');
const env = { ...process.env, CUDA_VISIBLE_DEVICES: '-1' };
delete env.ELECTRON_RUN_AS_NODE;
const flags = ['--disable-gpu', '--disable-background-networking', '--disable-features=HardwareMediaKeyHandling'];
const proc = spawnSync(require('electron'), [...flags, path.join(root, 'electron/station_start.cjs'), '--workspace-check'],
  { cwd: root, windowsHide: true, encoding: 'utf8', env, timeout: 40000, maxBuffer: 500000 });
if (proc.error) throw proc.error;
if (proc.status !== 0) throw Error('Desktop check failed. ' + String(proc.stderr || '').slice(-600));
const results = proc.stdout.split(/\r?\n/).filter(line => line.startsWith('{"ok":')).map(s => JSON.parse(s));
const [report] = results;
if (results.length !== 1 || !report.ok || report.inference !== false || report.profile !== 'disposable' ||
    report.apps !== 18 || report.status?.api !== 'function' || report.status?.fail !== false || report.status?.checks?.length !== 5 ||
    !report.status.checks.includes('phrase count and private clear'))
  throw Error('No verified disposable desktop result');
console.log(JSON.stringify({ ok: true, title: report.status.title, apps: report.apps, checks: report.status.checks, profile: report.profile, inference: false }));
