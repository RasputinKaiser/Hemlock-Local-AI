# Model Lab proposal feedback

The agent chooses the edit. Hemlock reports what the last submission did, what failed, how much text precedes it, and which read-only inspection tools are available. The separate Windows operator still owns approval. No new command can invoke an operator.

## Use an existing clinic

From `dream-chat`, a trusted CommonJS host can wrap its original synchronous adapter.

```js
const { createRepairSession } = require('./electron/repair_session.cjs')
const s = createRepairSession(
  { rootId, permissions, clinic },
  { wordBudget: userSuppliedBudget ?? null }
)
try {
  for (const agentAction of boundedTrialActions) {
    const { reply, feedback } = s.dispatch(agentAction)
    // Append reply verbatim. When present, include feedback in the same tool turn.
    deliverToSameAgent({ reply, feedback })
  }
} finally {
  s.close()
}
```

Keep the session alive for one trial, including observations and any subsequent proposals. For scheduler-owned tasks use `dispatchFor(agentAction, trustedTask)`. Each task sees only its own transcript. Each submission goes through the original validator and handler at most once. Child decisions, extra grants and new commands remain unavailable. Only the direct reply has authority. No automatic retry occurs, including when diagnostics are missing. The adapter retains at most 32 steps for each of 32 tasks and returns no feedback beyond those bounds. Close the session when the trial ends.

## Annotate an existing tool transcript

For a separate bridge, pass plain JSON to the pure function after the actual tool replied. Use a single data source per task. Do not accept budgets, histories, measurements or capabilities supplied by the model.

```js
const { feedback } = require('./electron/repair_feedback.cjs')
const sidecar = feedback({
  steps,                      // [{submitted: {command, input}, reply: {ok, code, value}}]
  wordBudget: {min: 130, max: 200},  // example of explicit caller constraints
  words: true,                // only for a host with the separate model.words lookup
  prior: publicPriorEdits     // optional list of {index, token, shift, protect}
})
```

Supply only public steps through the current response. Keep calibration stories, retained examples, scoring data and private editor fields out of the packet. The direct adapter has no word lookup and grants none. The pure function uses `words:true` for a tool hint only. Four successful lookup calls remove that hint. It cannot determine a host-specific remaining action or time budget.

Accepted `model.case` and `model.tokens` responses supply the visible original and its indexed pieces. If a public case was shown outside those steps, the trusted host can pass `text`, `tokens` (the original complete integer ID array), and optionally `pieces` (an equally long array of exact visible token strings). Only supply information already visible to this agent. Missing coverage stays unknown. The host must bind the transcript to the right case and confirm its provenance before annotation.

The same function is available via `node electron/repair_feedback.cjs` on stdin. It accepts one UTF-8 JSON packet up to 512 KiB and writes one JSON value. Malformed evidence exits 2 with a generic message. The API returns null for non-proposals and scope, permission or unavailable-receipt errors. Errors in separate diagnostic processing never justify resubmission.

## Reading the response

- `code` mirrors the original reply. A tool-level `OK` can still contain a failed projection. Only the original controller decides eligibility.
- `invalidStreak` counts consecutive invalid proposals with identical index, token, shift and protection. Changing prediction wording does not alter this signature. `repeatedProposal` covers a previously submitted signature, including optional caller-provided history. Identical projected winners at the same position are flagged separately. Neither comparison proves equal weight bytes or equal generated passages.
- `original` and `prefix` split emitted ID count from `Intl.Segmenter('en', {granularity:'word'})` word-like segments. Position zero has an empty prefix. Only contiguous visible ordinary pieces that match the start of the draft contribute to a prefix. Replacement characters and incomplete coverage yield null. A token can divide a word. `insideWord` signals that boundary in the original sentence.
- `wordBudget` is null unless the host explicitly supplies integer bounds. `prefix.ifEndedHere` reports the difference from those bounds if the fixed text stopped immediately. A continuation may extend or join the last word. An unprotected edit may alter earlier text. These are conditional counts, never a guarantee of reachability or an interpretation of the prompt.
- `ranked` counts editable entries among visible competitors. The number covers the observed list only. An end marker may appear there but cannot be edited. No alternative position, row, amount or winner is selected.
- `measured` reports solver norm (maximum 0.60), drift and shift error (strictly below 0.0001) and attempts remaining when available. Calibration and earlier-position shifts describe the original-state projection. A top change on calibration positions is a warning. Zero projected flips do not certify an unchanged replay. Missing forecasts are null.
- `notes` explain failures and uncertainty, and `inspect` names tools. They provide no commands or approval.

## Offline check

```powershell
node --test --test-concurrency=1 electron/repair_feedback.test.cjs
```

The test uses a synthetic 233-ID / 189-word control. The separate archive replay verifies real recorded failures with no inference. No repair effectiveness, editor improvement, deployment or changed operator behavior is claimed.
