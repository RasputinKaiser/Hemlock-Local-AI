'use strict';
// Supplemental local view. Keep revisions to the model-facing incident protocol separate.
const { createHash } = require('node:crypto');
const { clean, shape, prepare } = require('./contract.cjs');
const { inspect, sentences } = require('../studio/writing-doctor-v1/analysis.js');
const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');
const requireValid = ok => { if (!ok) throw Error('INVALID_INPUT'); };

function inspectRuns(text) {
  requireValid(clean(text, 12000));
  const rows = sentences(text);
  requireValid(rows.length && rows.length <= 320);
  // Run the pinned sentence inspector on each segment separately. A second
  // identical sentence can still contain its own phrase cycle.
  const runs = [];
  for (const [i, row] of rows.entries()) {
    const event = inspect({ text: row.text }).events.find(e => e.kind === 'phrase');
    if (!event) continue;
    const copies = event.hits + 1, width = event.coverage / copies;
    const words = [...row.text.matchAll(/[\p{L}\p{N}]+/gu)];
    const at = words.findIndex(w => w.index === event.start) - width;
    const end = words[at + event.coverage - 1];
    requireValid(Number.isInteger(width) && at >= 0 && end && end.index + end[0].length === event.end);
    runs.push({ sentence: i + 1, start: row.start + words[at].index,
      repeatStart: row.start + event.start, end: row.start + event.end, width, copies });
  }
  return runs;
}
function report(input) {
  requireValid(shape(input, 'text') || shape(input, 'text', 'expected'));
  const { text } = input;
  requireValid(clean(text, 12000));
  let expected = null;
  if (Object.hasOwn(input, 'expected')) {
    requireValid(shape(input.expected, 'line', 'copies'));
    const {line, copies} = input.expected;
    requireValid(clean(line, 1200) && Number.isInteger(copies) && copies >= 1 && copies <= 320);
    const observed = text.split(line).length - 1;
    expected = { lineSha256: sha(line), copies, observed, matches: observed === copies };
  }
  const { evidence } = prepare('Inspect local word sequences.', text);
  return { ok: true, schema: 'hemlock.repeats.v1', textSha256: sha(text),
    units: 'UTF-16 offsets [start,end). Sentence numbers start at 1.',
    sentences: evidence.groups.map(g => g.ids), runs: inspectRuns(text), expected, inference: false };
}
module.exports = { inspectRuns, report };
