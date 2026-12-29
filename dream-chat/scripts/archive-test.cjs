'use strict';
// Raw local transcripts, prompts and workstation telemetry are never distributed.
// Keep the full assertions. A requested replay fails on missing or altered inputs.
const { test } = require('node:test');
const requested = process.env.HEMLOCK_TEST_ARCHIVES === 'required';
module.exports = function archived(name, body) {
  test(name, { skip: requested ? false : 'Archived workstation evidence required (test:os:archive)' }, body);
};
