"use strict";
const { createHash } = require("node:crypto");
const { checkedTail } = require("./cedar_training_monitor.cjs");

const run = ["benchmarks", "cedar-native-hands-policy-dec17", "cedar-practice",
  "rack-fault-dev-v1-parent-787427"];
// One reviewed development case. Pins identify the files, not the correctness of the physics.
const pins = {
  verdict: "fb7e2b4a94a8ed7894660e6d3ebd5f7aca472d70e020d4bf083f895eed794075",
  setup: "f1f4819282d0e2f904f3e5e31fe323fdd1574e0e17e9f4e85717563c87952822",
  "act-00": "a54603bc288acea64c2745f5166b454e0787409e9e5ab8b589f3f2df0df77fc1",
  "act-01": "eef4b55606139b970638a58c537ef68aeeac3066e2450c5cf27e771efad0e981",
  settle: "cf98c54a5fdf89e7774aa05c16f76f9cd52e2d614b6a60624b158cddce9b042f",
};

async function readPinned(base, key) {
  const verdict = key === "verdict";
  const parts = verdict ? ["verdict.json"] : ["receipts", "04-" + key, "done.json"];
  const file = await checkedTail(base, [...run, ...parts], verdict ? 65536 : 16384);
  if (!file || createHash("sha256").update(file.raw).digest("hex") !== pins[key]) return null;
  return JSON.parse(file.raw.replace(/^\uFEFF/, ""));
}

// Host-supplied lab root only. Missing or changed evidence yields no card.
async function readRackReceipt(base) {
  try {
    const v = await readPinned(base, "verdict");
    if (!v || !v.completed || v.seed !== 787427) return null;
    const r = v.results[4];
    const o = r.outcome;
    if (r.case.index !== 4 || r.case.seed !== v.seed || r.case.mode !== "short-carry" ||
        o.setup_qualified !== true || o.success !== (o.done && o.corrected_by_model && o.passed)) return null;
    const links = {setup: r.setup_receipt, "act-00": r.actions[0].receipt,
      "act-01": r.actions[1].receipt, settle: r.settle_receipt};
    for (const [key, id] of Object.entries(links)) {
      const job = await readPinned(base, key);
      if (!id || job?.status !== "ok" || job.id !== id) return null;
    }
    return {
      kind: "native-rack-recovery", execution: "recorded_live_policy", policy: "cedar",
      scope: "development", seed: v.seed, case: r.case.index,
      setup: {origin: "scripted", mode: r.case.mode, qualified: o.setup_qualified},
      rawAction: r.actions[0].raw, actionReceipt: links["act-00"],
      done: o.done, correctedByModel: o.corrected_by_model, success: o.success,
      verification: {source: "rack_fault_dev_contract_v1.py#score",
        receiptLinksMatched: true, independentlyRecomputed: false}
    };
  } catch {
    return null;
  }
}
module.exports = { readRackReceipt };
