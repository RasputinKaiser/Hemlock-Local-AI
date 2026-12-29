'use strict';
// Accept one UTF-8 JSON value. Never open a caller-supplied path or return an excerpt.
const { readJSON } = require('../electron/desktop_actions.cjs');
const { report } = require('../electron/incident/phrase_review.cjs');
const limit = 96 * 1024;
async function main() {
  if (process.argv.length !== 2) throw Error();
  let size = 0;
  const chunks = [];
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > limit) throw Error();
    chunks.push(chunk);
  }
  const text = new TextDecoder('utf-8', {fatal:true}).decode(Buffer.concat(chunks));
  const result = report(readJSON(text,limit));
  process.stdout.write(JSON.stringify(result) + '\n');
}
main().catch(() => {
  process.exitCode = 2;
  process.stdout.write('{"ok":false,"code":"INVALID_INPUT"}\n');
});
