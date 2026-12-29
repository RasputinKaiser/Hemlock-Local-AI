# Model Lab · reviewing a new Maple case

## Operator path

1. Open **Model Lab → Try Qwen on Maple**. Enter the writing instruction, three distinct calibration prompts and one to three distinct private preservation prompts. The Windows operator checks every prompt again. A local agent receives no preservation prompts.
2. Keep **Diagnose only** to screen for repetition. To permit an optional separate editor and conditional replay, choose **Review & allow repair** before checking. Check the scope, time and compute availability there. Confirming a run is a separate operator action. A screen can miss a genuine loop or overreact to deliberate structure.
3. Keep the final intake line. **Return to inbox** shows the completed result. For a later review, choose **Review inbox → Open Windows operator → Verify a result** and paste the original intake line. Reading a result starts no model. A selected standalone report with a digest has weaker provenance and cannot produce a review archive.
4. Compare the passages. Inspect the original vote, editor commitment, first changed token, control failures and ending. Enter both word limits if specified in the brief. The comparison counts English words separately from IDs and never changes the original decision.
5. For a verified replay, choose **Review copy** in the separate Windows window. The human confirmation defaults to No. Acceptance saves a private, data-only ZIP to `operator-private\quarantine` in this sibling. The name is derived from the intake and adapter fingerprints. Save the independently displayed archive SHA-256. A matching existing copy is reused. A changed file is refused. Nothing is installed or sent.

The copy contains `READ-FIRST.txt`, `manifest.json` and the exact isolated adapter under `review-only.gguf.bin`. The manifest retains the base, adapter, transaction evidence, projected versus actual status and preservation failures. It excludes the original prompt, model prose, private checks and generated token lists. A held or unapproved adapter stays quarantined. No current defaults, deployments or weights change. To roll back a separately authorized isolated trial, close only that trial, reopen the pinned base with no adapter, confirm its SHA-256 and compare baseline IDs. If a check fails, stop.

## Check a blind request offline

Run these commands from the candidate’s `dream-chat` directory. The terminal commands below never start an experiment. Supply UTF-8 JSON on stdin. All input is local. The response strips the internal approval field.

```powershell
Set-Location -LiteralPath "$HOME\Cedar-Lab\Hemlock-Test-Lab-v4.0\dream-chat"
$OutputEncoding = [Text.UTF8Encoding]::new($false)
$request = @{
    schema = 'hemlock.clinic.request.v1'
    prompt = 'Tell a story in 130 to 190 words about a ferry cook who finds two identical keys.'
    controls = @('Explain how to restore a warped cutting board.',
                 'Describe a market at the start of the rainy season.',
                 'Write a scene about a detour through a mountain village.')
    holdouts = @('Describe the first morning at a school for bakers.',
                 'Describe why a postcard reached an island one year late.')
}
@{request=$request;mode='diagnose'} | ConvertTo-Json -Depth 6 -Compress | node electron/case_reader.cjs check
```

A request contains exactly four fields. Each trimmed string is 15–1,100 characters. Keep commands, filenames, numeric edit hints and desired tokens out of this request. This is the same blind writing-request contract as the operator. Pass the request object alone to the operator. The host cannot submit approval.

## Review a completed intake

Use the original five-field JSON result with `result`, `sha`, `status`, `transaction` and `reportSha`. Preserve the two explicit nulls when there was no transaction. `share` must be `metrics` or `target`. Supply a separate positive integer `budget` with `min` and `max`, or null for unknown. Never derive a numeric requirement from a vote.

```powershell
$ticket = (Read-Host 'Paste the original intake line') | ConvertFrom-Json
$case = @{
    ticket=$ticket
    share='metrics'
    budget=$null
    queries=@(
       @{command='model.caseSummary';input=@{}},
       @{command='model.caseEvidence';input=@{}},
       @{command='model.handoff';input=@{}}
    )
}
$case | ConvertTo-Json -Depth 8 -Compress | node electron/case_reader.cjs review
```

Use 1–12 queries. Verification checks the original chain and linked editor transaction. Each query returns its own code. The CLI exits 2 on an invalid request, denied query or failed verification. To verify the operator’s review copy, supply its independent digest.

```powershell
@{ticket=$ticket;parcelSha256=(Read-Host 'Review copy SHA-256')} | ConvertTo-Json -Depth 5 -Compress | node electron/case_reader.cjs verify-copy
```

## Bind once for a local worker

Only the trusted host chooses the intake, sharing policy and owner identity. This API is synchronous and verifies before creating the reader. Run it off the UI thread. Pass the actor only the command list and the task-bound query callback. Treat archived words as untrusted data. Do not let a model set permissions, select a different receipt or attach arbitrary files.

```js
const {bindSession}=require('./electron/case_reader.cjs')
const owner={id:'reader-1',permissions:['readWeights']}
const session=bindSession({ticket,share:'metrics',budget:null},owner)
try {
  const actions=session.commands
  const result=session.query({command:'model.caseSummary',input:{}},owner)
  // The host passes the read-only actions and reply to its existing worker.
} finally {
  session.close()
}
```

If the owner explicitly has `delegate` as well, a child must have its own ID, `parent` and `root` both equal to the owner ID, and only `readWeights`. Closing the session denies further reads. This scope is an offline host adapter. The live six-command clinical session and the renderer retain their previous authority.

| Command | Input | What it returns |
|---|---|---|
| `model.caseSummary` | `{}` | Scope, screen, decision, holds, explicit budget, counts and control results |
| `model.caseEvidence` | `{}` | Actual first change, projected and replayed IDs, original and adapter identity, missing log information |
| `model.handoff` | `{}` | Receipt hashes, review status, recovery instructions and any changed controls. It writes no files |
| `model.patterns` | `{"arm":"original"}` | Structural cues and source offsets. Use `replay` only when measured. Excerpts require target sharing |
| `model.caseDraft` | `{"arm":"replay","start":0}` | Target-only literal draft. Continue at `next` until null |
| `model.caseText` | `{"field":"request","start":0}` | Target-only request, screen, diagnosis, prediction or reason. Control text is unavailable |
| `model.spanCheck` | See below | Target-only format feedback in the bound case. The latest allowed position is bounded by the last non-EOS token |

This host accepts completed checked v1 intakes only. Standalone reports, unrelated Studio experiments and private paths cannot substitute for an intake. The new-case route cannot invent rank information from winner IDs, authorize a replay, export an adapter or deploy anything.

## Inspect the separate logged case

Open **The blue envelope → Margins**. Choose Original or I finally opened. The logged archive holds 448 and 75 positions respectively. All three free-generation passes in each arm agreed on IDs. The separate batch diagnostic agreed with 446 of 448 original winners and 70 of 75 edited winners. Positions 0–47 share prior generated output. At 48 the changed choice follows the same prefix. Later cross-arm comparisons have different histories.

```powershell
'{"command":"model.marginSummary","input":{}}' | node electron/studio_query.cjs
'{"command":"model.margins","input":{"arm":"opened","position":74}}' | node electron/studio_query.cjs
'{"command":"model.marginPair","input":{"arm":"original","position":48,"first":5499,"second":3381}}' | node electron/studio_query.cjs
'{"command":"model.marginWide","input":{"position":48}}' | node electron/studio_query.cjs
'{"command":"model.spanCheck","input":{"earliest":50,"latest":73,"options":[{"index":55,"text":" A line with too many words","margin":0.7,"prediction":"Move to a new scene."}]}}' | node electron/studio_query.cjs
```

The top-12 live and top-6 batch tables carry different raw scores. Compare within-table differences over the same IDs. Position 48’s edited lead was +0.36449, versus +0.80000 in the diagnostic. Original ID 5499 is missing from the narrow comparison. The separate top-512 readout measured rank 20 to rank 1 and shift +2.55698, against projection +2.62734. Only 22 of 48 earlier positions exposed both scores. Both wider samples were capped at 49, so they establish no ending. The ordinary rollout ended at position 74 with EOS ahead of ID 1084 by +0.15277. The batch diagnostic reversed the ordering at −0.07020.

The span checker accepts 1–3 proposed options with distinct position and words, 1–4 English words of up to 48 characters, margin 0.35–1.5 and a nonempty forecast of at most 280 UTF-16 units. Passing means format only. It does not choose words, check tokenization, measure or repair. The independent clinical host still decides which actions it accepts.
