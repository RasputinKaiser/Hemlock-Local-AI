'use strict';
// Test-only transport for the offline standard-library inspector. Never loaded
// by Electron. This helper cannot supply an executable for guarded inference.
const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const parent = path.basename(path.resolve(__dirname,'../../..'));
if (!/^Hemlock-tests-[A-Za-z0-9]{6}$/.test(parent) || process.versions.electron ||
    process.env.CUDA_VISIBLE_DEVICES !== '-1') throw Error('Expected isolated test directory');
const chosen = process.env.HEMLOCK_TEST_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const probe = spawnSync(chosen,['-I','-B','-S','-c','import sys; print(sys.executable)'],
  {encoding:'utf8',timeout:10000,shell:false,windowsHide:true});
if (probe.status !== 0 || !path.isAbsolute(probe.stdout.trim())) throw Error('Python missing from test environment');
const python = fs.realpathSync.native(probe.stdout.trim());
const key = require.resolve('../electron/runtime47.cjs');
const original = require(key);
const mock = Object.freeze({
  environment: original.environment,
  python(scope) {
    if (scope !== 'inspect') throw Error('Test fixture refuses live inference');
    return python;
  }
});
require.cache[key].exports = mock;
