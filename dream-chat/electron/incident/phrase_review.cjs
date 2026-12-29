'use strict';
// Supplemental local view. Keep revisions to the model-facing incident protocol separate.
const { createHash } = require('node:crypto');
const { clean, shape, prepare } = require('./contract.cjs');
const { sentences } = require('../studio/writing-doctor-v1/analysis.js');
const sha = text => createHash('sha256').update(text, 'utf8').digest('hex');
const requireValid = ok => { if (!ok) throw Error('INVALID_INPUT'); };

// Review only. Leave the writer's original detector and incident hash unchanged.
// A matched suffix of 3 * width words gives four copies including the original.
// Check the shortest period first, then the earliest start for ties in coverage.
function strongestRun(row, sentence) {
  const words = [...row.text.matchAll(/[\p{L}\p{N}]+/gu)];
  const keys = words.map(w => w[0].toLowerCase());
  const limit = Math.min(64, Math.floor(words.length / 4));
  let best = null, covered = 0;
  for (let width = 1; width <= limit; width++) {
    let matched = 0;
    for (let i = width; i < words.length; i++) {
      matched = keys[i] === keys[i - width] ? matched + 1 : 0;
      if (matched < 3 * width || matched % width !== 0) continue;
      const count = matched + width;
      if (count < 10 || count <= covered) continue;
      const first = i + 1 - count;
      covered = count;
      best = { sentence, start: row.start + words[first].index,
        repeatStart: row.start + words[first + width].index,
        end: row.start + words[i].index + words[i][0].length, width, copies: count / width };
    }
  }
  return best;
}

function inspectRuns(text) {
  requireValid(clean(text, 12000));
  const rows = sentences(text);
  requireValid(rows.length && rows.length <= 320);
  return rows.map((row, i) => strongestRun(row, i + 1)).filter(Boolean);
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
