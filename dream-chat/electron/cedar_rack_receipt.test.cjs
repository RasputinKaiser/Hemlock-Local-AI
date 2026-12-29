"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { readRackReceipt } = require("./cedar_rack_receipt.cjs");

const run = "benchmarks/cedar-native-hands-policy-dec17/cedar-practice/rack-fault-dev-v1-parent-787427";
async function fixture(t) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "cedar-rack-"));
  t.after(() => fs.rm(base, {recursive: true, force: true}));
  await fs.mkdir(path.join(base, run), {recursive: true});
  return base;
}

test("a fabricated job and success cannot produce a native evidence card", async t => {
  const base = await fixture(t);
  const id = "a".repeat(32) + ".job";
  const dir = path.join(base, run, "receipts/04-act-00");
  await fs.mkdir(dir, {recursive: true});
  await fs.writeFile(path.join(dir, "done.json"), JSON.stringify({id, status: "ok"}));
  const results = [];
  results[4] = {case: {index: 4, seed: 787427, mode: "short-carry"},
    actions: [{raw: " left -27 -54 -41 1\n", receipt: id}],
    outcome: {setup_qualified: true, done: true, corrected_by_model: false, passed: false, success: true}};
  await fs.writeFile(path.join(base, run, "verdict.json"), JSON.stringify({seed: 787427, completed: true, results}));
  assert.equal(await readRackReceipt(base), null);
});

test("reviewed case preserves raw text and failed grade, rejects altered copies", async t => {
  const source = path.resolve(__dirname, "../../..", run);
  try { await fs.access(path.join(source, "verdict.json")); }
  catch (e) { if (e.code === "ENOENT") return t.skip("local development receipt absent"); throw e; }
  const base = await fixture(t);
  const dir = path.join(base, run);
  for (const file of ["verdict.json", ...["setup","act-00","act-01","settle"].map(k => "receipts/04-" + k + "/done.json")]) {
    await fs.mkdir(path.dirname(path.join(dir, file)), {recursive: true});
    await fs.copyFile(path.join(source, file), path.join(dir, file));
  }
  const card = await readRackReceipt(base);
  assert.ok(card);
  assert.equal(card.rawAction, " left -27 -54 -41 1\n");
  assert.equal(card.execution, "recorded_live_policy");
  assert.deepEqual(card.setup, {origin: "scripted", mode: "short-carry", qualified: true});
  assert.equal(card.done, true);
  assert.equal(card.success, false);
  assert.equal(card.verification.independentlyRecomputed, false);
  const file = path.join(dir, "verdict.json");
  const original = await fs.readFile(file);
  const fake = JSON.parse(original.toString().replace(/^\uFEFF/, ""));
  fake.results[4].actions[0].receipt = "a".repeat(32) + ".job";
  fake.results[4].outcome.success = true;
  await fs.writeFile(file, JSON.stringify(fake));
  assert.equal(await readRackReceipt(base), null);
  await fs.writeFile(file, original);
  const action = path.join(dir, "receipts/04-act-00/done.json");
  await fs.writeFile(action, JSON.stringify({id: card.actionReceipt, status: "ok"}));
  assert.equal(await readRackReceipt(base), null);
});
