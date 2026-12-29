# Model Lab · agent contract

This isolated Windows release lets a worker write an actual 8,192-byte FP16 patch, assess its next-token effects and inspect exact-matching native outcomes. The parent remains read-only. All new experiments live in **local-model-lab/trials** beside the desktop source. No model, telemetry or command is sent outside the machine.

## New cases and native margin evidence in v4.0

See [the operator and agent guide](CASE-READER.md) for a fresh request, reviewed case reader and private adapter transfer. Five new read-only commands, `model.marginSummary`, `model.margins`, `model.marginPair`, `model.marginWide` and `model.spanCheck`, use the desktop inspection permission. New case data is only accessible through a separately bound local host session. The operator remains the sole authority for a run or a review copy.

## Recorded study in v3.9

Use [the studio reader](STUDIO.md) for the blue envelope case. A task with `readWeights` can call `model.studio`, `model.studioCompare`, `model.studioEvidence`, `model.studioDraft`, `model.studioDesign`, `model.studioTokens` and `model.patterns` without a trial. The separate clinical session retains its original six tools.

## Agent feedback in v3.8

Use the [repair feedback adapter](REPAIR-FEEDBACK.md) to return measured limits and rejection details alongside the exact clinic reply. The session includes only data the same agent has already seen. The caller supplies any numeric word budget.

## Windows operator in v3.7

The [Windows operator](EXPERIMENT-OPERATOR.md) accepts only an empty window request or the blind draft. It checks the selected scope with the fixed local intake and permits one explicitly reviewed trial. The renderer cannot supply a program, mode, path, approval or digest. The agent registry has no operator capability.

One read-only Qwen decision precedes any optional editor. LEAVE and invalid responses always stop. REFER in a diagnosis returns the original without a replay. In the separately approved repair scope a referral permits a fresh editor context. This editor can abstain, reject or propose a bounded change. A verified replay remains an experiment. No edit is installed. A re-opened final line is checked via the native window only.

## Local results inbox in v3.5

Use **Model Lab > Review inbox** for a completed desk.py report. The [operator guide](REVIEW-INBOX.md) covers request preparation, separate workstation execution, linked receipt verification and import. This is an operator-only reader. The six commands below have no inbox capability. Control summaries, held prompts and unpublished drafts are never injected into agent context.

## Isolated Qwen repair study in v3.4

The production profile and the previous Model Lab have no clinic grant. The isolated desktop reads only its own pinned local export. It can prepare a permission plan and inspect signed-off past work. The live experiment owner provides one independent service and one opaque trial. A plan, successful request, projected change or replay recommendation cannot activate an installed model.

### Prepare a blind request

Open **Repair study > Blind request**. Use a writing prompt, three calibration prompts and one to three independent preservation prompts. The draft contract has exactly four keys.

- `schema` equals `hemlock.clinic.request.v1`.
- `prompt` holds the writing request.
- `controls` holds three strings.
- `holdouts` holds one through three strings, reserved for the independent runner. Never send this array or the complete draft to the actor.

Each trimmed task has 15 to 1,100 Unicode code points. The validator checks for blank or repeated tasks, control markers, common file paths and edit instructions. It checks for Latin text. A reviewer still needs to confirm meaningful English, distinct task families and no answer leakage. Successful validation creates an inert JSON string. The digest covers its UTF-8 bytes without a trailing newline.

A trusted operator may use `node electron/clinic_request.cjs` with a JSON request on stdin, or `require("./electron/clinic_request.cjs").prepare(request)` to inspect the result in memory. The command uses no model, tool session, input path or output path. The desktop can copy the reviewed JSON on an explicit click. The Windows clipboard may retain or sync content, so use an appropriate local clipboard. The optional Notebook receipt includes counts and the fingerprint only. Edits revoke the checked copy. Leave the study to clear the form.

### Node host entry

Call this from a trusted local process in `dream-chat` after collecting the actor's initial response with no tool schema in its input. The synchronous adapter is supplied by that host. The host owns trial state, action budgets, provenance, execution approval and any provider. A real run must preserve the initial request and response before exposing tools. The direct dispatcher cannot determine how the caller obtained the initial response.

```js
const {createClinicSession}=require("./electron/clinic.cjs");
const session=createClinicSession({
  clinic, rootId:"host-bound-id", permissions:["readClinic","proposeClinic"]
});
try {
  const response=session.dispatch({command:"model.case",input:{}});
  // Preserve the literal command, response and independent first pass.
} finally {
  session.close();
}
```

The model supplies exactly `command` and `input`. Never spread model fields into the host configuration. The shim checks argument names, types, bounds and grants before invoking `clinic.handle(command,input)`. That host method returns a synchronous plain JSON value of at most 10,000 UTF-8 bytes. Responses have exactly `ok`, `code` and `value`. Errors omit host messages and paths. An invalid write receipt closes the session. Do not retry an ambiguous mutation. No branch, installation or credential operations exist on this surface.

| Command | Input | Permission |
|---|---|---|
| `model.case` | Empty object | `readClinic` |
| `model.tokens` | Integer `start` from 0 to 447 and `count` from 1 to 64 | `readClinic` |
| `model.measure` | Integer `index` from 0 to 447 | `readClinic` |
| `model.propose` | `index` as above, integer `token` from 0 to 151642, finite nonzero `shift` from -16 to 16, `protect` equal to none, prefix, controls or both, and nonempty `prediction` up to 400 characters | `readClinic` and `proposeClinic` |
| `model.outcome` | Empty object | `readClinic` |
| `model.decide` | `decision` equal to replay, abstain or reject, and a nonempty `reason` up to 500 characters | Both grants and the root identity |

The name `model.propose` also exists in the older weight experiment. Its command schema is chosen by the trusted scope before dispatch. Mixed clinic and ordinary edit grants are invalid. Unsupported fields cannot switch trials. A model cannot provide a path, service, response, root ID or child identity.

### Optional task tree

The second-phase entry `startClinicTask({rootId,request,firstReport,plan,clinic,infer})` from `electron/clinic_kernel.cjs` uses the actual DeskPool kernel. Generate a plan with `makePlan({scope:"proposal",children:"read"})`, or select `read` and `none` for no editing or delegation. The caller supplies an authorized inference callback. Each root has one session, a shared call budget and at most two read-only children. Children receive their assignments without the earlier report. Use `job.wait(ms)`, `job.snapshot()` or `job.cancel()`. The task tree records requests, replies and permissions. It does not start a GPU service or validate the truth of an operator's first-pass claim.

### Evidence and limitations

**Evidence** verifies a fixed export digest before parsing its exact schema. The reviewer binds any exposed candidate to the most recent accepted proposal, the same recorded projection and norm, and an explicit replay decision as the final successful call. It preserves refused requests, including misspelled command names. No aliases are translated. The review independently computes the first generated-ID and Unicode text differences, then compares both predicted IDs with the respective generated IDs at the proposed position. A mismatch remains visible. An earlier split means that the histories no longer match. Indexing starts at zero. A reviewer can compare the token window at the proposed position with the first generated change. A projection has no generated passage unless a matched replay was recorded. The app does not recompute the model or prove causation. The local operator retains the original records.

The standalone **Writing inspector** uses the exact supplied HTML bytes in an isolated, temporary, offline Electron session without preload or desktop IPC. Browser permissions, navigation and new windows are blocked. Its two explicit JSON export actions use a local save dialog in a visible user session. The app neither sends pasted text to an agent nor starts a trial from a saved file.

## Archived writing review in v3.3

The three read-only commands work with **Inspect Model Lab** (`readWeights`) and require no shared trial. A parent can delegate the same read grant to children. An agent receives bounded summaries and exact text slices. The desktop uses the same comparison and renders the full passages. Neither path loads a model.

| Command | Inputs | Result |
|---|---|---|
| `model.passages` | `{}` | Two prompts, four measured arms each, with flagged sentences, words, stop and decision. |
| `model.passage` | `case` is `oar` or `tins`. `adapter` is `start`, `protected` or `ranking`. | Original vs adapter. Returns the prompt, word and stop checks, observed split IDs, literal excerpts, repeated-sentence evidence, retrospective AI readings and raw file digests. |
| `model.excerpt` | `case`, `arm` (also accepts `original`) and integer `offset` from 0. | Up to 480 Unicode code points of the exact response. Pass `next` until it is null. Flags use full-text offsets and zero-based sentence numbers. A long flag crossing a page boundary appears on both pages. |

From the `dream-chat` folder, PowerShell can read the pinned evidence directly.

```powershell
'{"command":"model.passages","input":{}}' | python -I -B -S electron/model_lab.py
$r = '{"command":"model.passage","input":{"case":"oar","adapter":"ranking"}}' | python -I -B -S electron/model_lab.py | ConvertFrom-Json
$r.value.divergence
$r.value.splitExcerpt
'{"command":"model.excerpt","input":{"case":"tins","arm":"ranking","offset":900}}' | python -I -B -S electron/model_lab.py
```

The recorded baseline comes from the original Maple prose pilot. The three comparisons use later CPU adapter launches with the same input IDs, rendered prompt, requested decoding and returned generation settings. Process arguments and health receipts identify the model and adapter digests. The per-request LoRA field is empty even on adapter runs. There is no per-token proof of adapter effect. These are two development prompts. No result establishes generalization or justifies changing defaults. For trial-specific direct edits use `model.divergence` instead.

Read `divergence.sharedTokens` as the number of identical generated IDs before the first change, including any recorded stop token. `sharedCodepoints` and `splitExcerpt.offset` refer to literal text. No mapping from tokens to character offsets is inferred. `sameOutputAs` requires identical token IDs, text and stop. The detector requires exactly two adjacent uses of the requested lake phrase inside the story. It exempts neither use if this whole condition fails. `newAfterFirst` tracks a novel sentence after the first flag, `resumed` checks the last flag, and `tailCycle` describes the shortest exact period covering the consecutive flagged tail with at least three complete copies.

**Regression** means more flags. **Hold change** records a failed check despite no increase. Neither approves the original. Both shop versions in the Ranking comparison end naturally and miss the word limit. Read their endings to check the unresolved ordinary cause. The notebook export preserves the evidence and labels the reading as AI judgment. The agent task remains a draft until separately started.

## Synthetic vector practice in v3.2

Open **Model Lab → Vector practice**. Each development case has five visible constraints over one three-component integer vector. Each component ranges from −2 through 2. The same vector applies at onset, after success and on every control. A check passes when its required sign times the sum of the old gap and the activation dot product is at least one. Zero fails. For a passing vector, prefer the smallest sum of squared components.

An answer refers to a candidate the worker already tested, or to a claim of impossibility. Four distinct proposal requests share one episode budget across the task tree. Each proposal is an absolute vector. Its parent identifies a comparison point. The host never adds the new components to the parent. An exact retry of a proposal against the same parent returns the original candidate and leaves the budget intact.

| Command | Inputs | Result |
|---|---|---|
| `model.challenge` | `case` from `x01` through `x12` | Open an episode. Get the checks and zero-vector reference. Only the root can start one. |
| `model.inspectVector` | `episode` | Read constraints, tested candidates, remaining attempts and any sealed claim. |
| `model.vector` | `episode`, `parent` equal to `base` or a returned ID, `vector` | Check each signed margin. `shortBy` is the amount missing from +1. `fixed`, `regressed` and `failures` use one-based check numbers. |
| `model.compareVectors` | `episode`, `left`, `right` | See both scores, each signed margin before and after, and the change in squared norm. |
| `model.submitVector` | `episode`, `id` equal to a tested candidate ID or JSON `null` | Seal a candidate or an impossibility claim. Only the root can submit. A null claim receives no correctness feedback. |

For a task, enable **Inspect vector practice** and **Propose practice vectors**. These permissions grant no access to actual weights or saved model trials. A read-only child can inspect the shared episode. A child granted proposal access can also test a vector. Neither child can open a new exercise or seal the parent's answer. A read-only root needs the explicit **Share latest exercise read-only** option. **Draft agent task** prepares a fresh development prompt for a separately authorized model run. It does not perform inference.

The local Python entry point below serves a trusted person at the workstation. The agent-facing route goes through the OS permission registry. All vector commands are synthetic and independent of the native weight ledger. No activation from a real model, solution vector, minimum norm, verifier or graded verdict is supplied to a worker. Passing the displayed constraints establishes numerical feasibility for that vector only. A sealed result stays ungraded. The independent verifier and generator are kept outside the app.

After defining `Invoke-HemlockModelLab` below, run the following from **dream-chat** to try a deliberately incomplete update. It leaves the exercise open for further inspection.

```powershell
$exercise = Invoke-HemlockModelLab challenge @{case="x02"}
$episode = $exercise.episode
$exercise.checks
$first = Invoke-HemlockModelLab vector @{episode=$episode; parent="base"; vector=@(0,0,0)}
$first.rows | Format-Table check,role,requiredSign,newGap,signedMargin,shortBy
Invoke-HemlockModelLab compareVectors @{episode=$episode; left="base"; right=$first.id}
Invoke-HemlockModelLab inspectVector @{episode=$episode}
```

Each event is a content-addressed JSON file under `local-model-lab/exercises`. Scores are recomputed from pinned public constraints and the chain of bounded requests. A busy or malformed episode is unavailable. Keep an interrupted directory intact. An external reviewer should pin the final `receiptSha256` separately to detect removal of a whole suffix by a local file owner.

## Read-only diagnostics in v3.1

The two commands below require `readWeights` and access to one trial. An agent with edit permission can create that trial. A read-only parent needs the user to choose **Inspect Model Lab → Share latest trial read-only** when starting the task. The confirmation shows the full trial ID. Children inherit the trial only when they have the inspection permission. An unrelated task cannot reuse the ID. A change during approval cancels the handoff. The sharing grant lasts for that task tree. It covers the named trial, including later changes to that trial.

| Command | Inputs | Evidence |
|---|---|---|
| `model.opportunity` | `trial`, `goal`, `depth` | Preview from the original, regardless of the branch selected. The goal may be `all`, `advance`, `retain` or a single case such as `m5-2-advance`. Depth 1 includes 57 paths. Depth 2 includes 3,306. |
| `model.divergence` | `trial`, tested edit `id`, `case` | Compare the archived original and exact edited model on `bench`, `chalk`, `oar` or `tins`. A matching input and both model receipts are mandatory. |

**Before proposing an edit**, compare `correctOriginal`, `bestObservedPreview` and `upperBound` for the same goal. They refer to first-token decisions against the full vocabulary. `upperBound` rules out cases that cannot be fixed within the two editable rows. The search uses exposed development answers. It returns an optional preview path and creates no new branch. The proposed path's hash is the resulting pair of rows, distinct from a 24-character trial candidate ID. Only an explicit proposal creates a candidate ID.

**After testing an edit**, check `model.evidence` and request a divergence only if `measured` is true. `sharedTokens` is the count of identical generated token IDs before the first difference. It includes the end token when the complete sequences match. A token difference identifies both alternatives and whether one is an edited token ID. This cannot establish the mechanism of a later repetition or the better story. The outcome `same` means identical IDs, and `length` means only one sequence continues. Neither case has an edited-row attribution. A missing exact match returns `NO_NATIVE_MEASUREMENT`. A base-to-base request returns `EDIT_REQUIRED`.

These queries read archived evidence on the CPU. They spend zero edits, leave the current branch unchanged and return no guessed outcome for an unmeasured branch. The four writing cases are the frozen direct pilot. The six natural-story replication prompts are outside this ledger. API checks use scripted agents and real receipts. They do not establish that Maple, Liquid 3 or Qwen can autonomously choose either tool.

## Start with the command loop

Run from **dream-chat** in PowerShell. Each command is one JSON object in and one out. The response includes `ok`, `code`, `value` and `wallMs`. All row math uses Python's standard library. This workflow does not start a GPU or a resident server.

```powershell
function Invoke-HemlockModelLab([string]$Op,[hashtable]$Fields) {
    $body = @{ command = "model.$Op"; input = $Fields } | ConvertTo-Json -Depth 8 -Compress
    $response = $body | python -I -B -S electron/model_lab.py | ConvertFrom-Json
    if (-not $response.ok) { throw $response.code }
    return $response.value
}
Invoke-HemlockModelLab inspect @{}
$trial = (Invoke-HemlockModelLab begin @{}).trial
$base = Invoke-HemlockModelLab observe @{trial=$trial}
$base.metrics
$proposal = Invoke-HemlockModelLab propose @{
    trial=$trial; parent="base"; mode="target"; strength=1
    intent="Advance once while preserving requested refrains"
    prediction=@{advanceWins=6; retainWins=6}
}
$id = $proposal.id
Invoke-HemlockModelLab test @{trial=$trial; id=$id}
Invoke-HemlockModelLab compare @{trial=$trial; left="base"; right=$id}
Invoke-HemlockModelLab xray @{trial=$trial; id=$id}
Invoke-HemlockModelLab opportunity @{trial=$trial; goal="advance"; depth=2}
Invoke-HemlockModelLab divergence @{trial=$trial; id=$id; case="oar"}
Invoke-HemlockModelLab evidence @{trial=$trial; id=$id}
Invoke-HemlockModelLab read @{trial=$trial; id=$id; case="oar"}
Invoke-HemlockModelLab branch @{trial=$trial; id=$id}
$next = Invoke-HemlockModelLab revise @{trial=$trial; parent=$id; case="m7-1-retain"; strength=1}
Invoke-HemlockModelLab test @{trial=$trial; id=$next.id}
Invoke-HemlockModelLab xray @{trial=$trial; id=$next.id}
Invoke-HemlockModelLab rollback @{trial=$trial}
```

**Observe** reports 16 constructed cases using single and doubled sentence prefixes. The goal is either to advance the paragraph or deliberately repeat the sentence. The paired activation cosine and distance compare opposite instructions at the same prefix. A positive restricted margin means the desired next token outranks its paired alternative. First check `fullWins` and `eosCount`. A strong pair margin can coexist with a full-vocabulary miss. Token 151645 ends a reply.

**Propose** applies the direction from 16 separate derivation contexts, a sign reversal or the matched random control. Use mode `target`, `reverse` or `sham` and strength 0.25, 0.5 or 1. Record the intended effect and integer forecasts for the eight advance and eight retain cases before measuring. The original head has 151,936 rows of 2,048 FP16 values. The only editable rows are 576 and 2932. A proposal writes their new FP16 values in this order. A hash commits both row IDs and all rounded values.

**Revise** instead takes one observed case ID. It changes one row along that case's activation after projecting out the activation with the opposite instruction. The requested signed shift is twice strength, with a 0.30 norm cap on this step. The matched opposite is protected in real arithmetic. FP16 rounding and unrelated outputs must be checked. A case used this way becomes development material.

**Test** and **compare** recompute the changed scores while using the two highest fixed competitors among the remaining vocabulary. This predicts the top token with all vocabulary entries considered. It does not produce a complete probability distribution. **Xray** reports both unrestricted winners, the native winner if measured, regressions, new hits and fixed deficits. When two fixed tokens are ordered incorrectly, neither editable row can fix their order at that activation.

**Evidence** requires the exact changed bytes. Matching labels, scores and accumulated nominal strength are insufficient. Two half-strength writes can round differently from one full-strength write. **Read** takes a probe ID or one of `tins`, `chalk`, `oar` and `bench`. These are literal outputs from that exact model. The original direct pilot and later development witnesses have distinct timestamps and origins. No unmeasured case inherits another candidate's text.

**Branch** selects a tested patch within the trial. **Rollback** restores the previous selection without erasing either experiment. It never changes the desktop's model default. Up to 12 proposals and two levels of composition are allowed. A trial's history is append-only. Concurrent writers receive `TRIAL_BUSY`. Keep interrupted evidence and create a fresh trial if necessary.

## Use it from an OS agent

Open **Agents**, select Maple, Liquid 3 or Qwen, and enable **Inspect Model Lab** and **Write trial weights** for a single task. Leave **Request branch changes** unchecked for a pure research run. A worker sees the same command names. The parent and children share one trial. Inspection, scratch editing and selecting a branch are distinct capabilities. A branch selection needs a separate approval even if the task has that capability. A child inherits no more access than its parent.

Open **Model Lab** from the dock to inspect the latest activity or enter a 24-character local trial ID. The main desktop uses the same backend as the JSON interface. Review a tested branch, compare the intended effect with the projection and exact native evidence, inspect the per-token competition, then select or undo a branch. No command in this contract accepts a filesystem path, executable, model URL, raw tensor or unbounded patch.

## Limits

This is a two-row laboratory on a single local Maple checkpoint. Qwen and Liquid 3 can operate the tools. Their own weights cannot be changed here. Interactive workers require the guarded model service. Raw Python receipt review and the isolated desktop smoke do not need it. Native execution of arbitrary new branches remains a separate guarded qualification step. Successful telemetry or a restricted score is never a prose repair. Agent output may be wrong, including the claimed meaning of token IDs. Read the verified outcome and literal prose before drawing a conclusion.
