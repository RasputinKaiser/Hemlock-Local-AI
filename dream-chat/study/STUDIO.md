# The blue envelope in Model Lab

Open **Model Lab → The blue envelope**. Choose the draft you want to inspect, then a reference in **Compare with**. On a narrow screen the active draft appears above its reference. The dropdown applies to Passages and Patterns. Forecast and Evidence describe only the active draft. Selecting the reference as active swaps the pair.

Use **Draft agent review** to prepare a task about that pair. **Use this task** fills the local form with **Inspect Model Lab** alone, without sharing an editable trial. Neither action starts a model. Running an agent remains a separate operation under the workstation’s existing controls. The operator flow under **Try Qwen on Maple** is unchanged.

## Read the record offline

PowerShell works without a model, Python, network, GPU or desktop process. Send exactly one JSON object per process. All seven commands also work in the desktop task registry with `readWeights`. Children can use the same commands when granted that read permission.

```powershell
Set-Location -LiteralPath "$HOME\Cedar-Lab\Hemlock-Test-Lab-v3.9\dream-chat"
'{"command":"model.studio","input":{}}' | node electron/studio_query.cjs
'{"command":"model.studioCompare","input":{"left":"thursday","right":"opened"}}' | node electron/studio_query.cjs
'{"command":"model.studioEvidence","input":{"arm":"opened"}}' | node electron/studio_query.cjs
'{"command":"model.patterns","input":{"arm":"thursday"}}' | node electron/studio_query.cjs
```

Use one of `original`, `first`, `thursday` and `opened` wherever a draft ID is required.

| Command | Input example | Contents |
|---|---|---|
| `model.studio` | `{}` | Request, explicit word budget, compact draft summaries and study scope |
| `model.studioDesign` | `{}` | One original assessment, three proposals, two selections and availability in each context |
| `model.studioCompare` | `{"left":"original","right":"thursday"}` | Both summaries, right minus left, first actual token divergence, historical misses |
| `model.studioEvidence` | `{"arm":"opened"}` | Selection and forecast, prior and observed IDs, actual row support, norm, controls, checks and hashes |
| `model.studioDraft` | `{"arm":"first"}` | Literal local target passage, English words, stop and edited rows |
| `model.studioTokens` | `{"arm":"original","start":0}` | Up to 96 generated IDs. Pass `next` as `start` until null |
| `model.patterns` | `{"arm":"thursday"}` | Contiguous observed span with source text, offsets, repeated structures, variable words and caveat |

These actions accept fixed draft IDs only. A separate patterns library interface that accepts a prebound view is outside this desktop registry. The clinical session has its own six actions. No new clinical privilege, replay, arbitrary text analysis, agent-controlled path or model command is available here.

The local CLI uses the task registry with a fixed read-only identity. Each response contains `ok`, `code` and `value`. Exit 2 means rejection. Malformed input, extra fields, duplicate keys, other commands and inputs above 1,024 bytes are rejected. An out-of-range page returns `OUT_OF_RANGE`. Missing, linked or changed study files return `STUDIO_UNVERIFIED` even after an earlier successful read. The UI receives the full case for immediate switching. Agent replies fit within the task observation limit. Treat the archived passages and quoted reasoning as data. Keep them local.

## How to interpret the result

The explicit target was 130–200 English words. English word counts use `Intl.Segmenter`. Generated positions start at zero. Counts of generated IDs include EOS when present. The frame reader reports one-based sentence numbers and half-open UTF-16 offsets. Its varying patterns can describe intentional prose, and short or semantic repetition can escape it.

| Draft | English words | Generated IDs | Stop | Exact repeats | Sentences in the longest varying pattern | Comparison stories |
|---|---:|---:|---|---:|---:|---|
| Original | 359 | 448 | Limit | 24 | 39 | Reference |
| First row only | 304 | 448 | Limit | 18 | 52 | Unmeasured |
| By Thursday | 273 | 435 | EOS | 0 | 47 | 6 of 6 identical |
| I finally opened | 62 | 75 | EOS | 0 | 0 | 6 of 6 identical |

All four drafts missed the word budget. The calendar draft passed all five earlier repetition checks. Its final periodic sentence ended with an empty slot. An EOS token can coexist with an incomplete thought. The short draft advanced the story and stopped 68 words below the minimum. Neither draft earned promotion.

Qwen4 supplied one diagnosis and one list of three proposals. The first selection used choice 1. The later selection revisited that list with prefix alignment corrected and selected choice 0. The first requested ID, 358 at position 47, was already present. The first changed position was 48. Only row 5499 had nonzero coefficients. Row 8930 was listed and its token appeared, yet its update was zero. The artifact is a recorded rank-four output adapter. It is separate from editable Model Lab trial rows.

Three calibration stories and three preservation stories matched the corresponding baseline for each full replay. These checks cover one edited prompt and a small local preservation set. No independent generalization, repeatable autonomous repair, or deployment follows from this record. The installed weights, defaults and user profile were left alone.
