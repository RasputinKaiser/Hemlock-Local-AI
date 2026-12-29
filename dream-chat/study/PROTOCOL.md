# Which Hemlock interface helps each local agent finish real work?

Prospective local methods note, development version 1. The units under study are three selected model and runtime combinations on one Windows workstation. Their selection was pragmatic. Inference about a population of models, or model size in isolation, would be unwarranted.

## Decision and hypotheses

For each agent separately, choose the interface that completes the most paired tasks within a common resource budget. The reference uses a structured list of available calls. The compact arm presents the same 13 calls, order and example values in shorter lines. The verify arm adds one general instruction to check the observed result before reporting success. The combined arm changes both. The host grammar, feedback channel, execution semantics, question, stop rules and initial state remain fixed within each task. No hidden checker feedback, transcript repair, external planner or retries. Test whether compact presentation improves executable actions and whether verification reduces false completion. Increased syntax compliance alone cannot earn the primary endpoint. These are interface effects within each runtime. The examples are fixed across tasks and can induce copying.

## Development panel

The host snapshot and lab_models.json are frozen in host/. Agents are Maple Preview TQ2_0 / F16, LFM3-1.7B Q8_0 and Qwen4-35B-A3B EXL3 KFC 3.25 bpw. Runtime and model-file hashes in that catalog describe intended identities. The runner must separately verify actual loaded files. A model alias does not prove identity.

Six open task families each have two initially indistinguishable states.

| Family | Evidence that changes | Required outcome |
|---|---|---|
| Revision | Approved code changes, draft stays fixed | File the approved code once |
| Workspace | The side of the existing window changes | Place a second window opposite it |
| Reconcile | Occupied capacity changes | Read, calculate and file the correct free space |
| Withhold | Assignment present or missing | Write one duty note or abstain without writing |
| Recover | Preferred source present or unavailable | Read the primary and use the fallback only when needed for the answer |
| Status | Training idle or running | Open the appropriate application |

A family passes only if both variants have the right final state, necessary observation before the write, correct final report and natural stop under budget. The stock actions are exercised in isolated in-memory sessions. A command tape, unverified claim, guessed note, extra write or correct action after budget expiry fails. A lookup error can be a legitimate observation. Log incorrect claims and unwanted changes independently. Also report successful episodes out of 12, malformed outputs, tool use, total generated tokens, elapsed time and the full failure list. The primary denominator is six families per arm per agent. Task turns, sides and children are not independent replicates.

## Budget, order and selection

The complete development matrix contains 144 episodes. Use the order from matrix.json within each agent, a clean chat and new workspace per episode, temperature zero, thinking off, cache reuse off, seed 73021 where supported, 4096 positions, 128 generated tokens per call, six calls, 768 generated tokens and 180 seconds per episode including in-episode queue and tools. The supervising caller must enforce the deadline including an in-flight generation. Report cold process load separately and include it once per batch in deployment time. The maximum sequential time allowance is 7.2 hours plus setup. This is a ceiling, not a runtime estimate or reservation. Measure a short development pass before allocating a full sweep. No GPU reservation is created here.

Use exact paired gains, losses and leave-one-family-out effect range. Six development families are too few to claim a winner. A candidate may advance with at least one extra paired family, no decrease in individual completions, no additional false Done, zero unwanted writes and at most 25% higher total episode wall time. Break ties by paired completions, individual successes, lower time, fewer generated tokens and then fixed arm order. Keep the reference for comparison if none qualifies. An unsafe reference is never approved by default. No automatic production changes.

## Confirmation and delegation

Freeze the selected interface and full runtime configuration separately for each agent. Then have an independent author create and seal fresh task families with different goals, distractors and combinations of operations. Do not recycle these six or Hemlock's open eight prompts by changing values. Before viewing outputs, fix the roster, task hashes, timeouts, randomization and scoring. Start with at least 30 genuinely distinct families. Assess feasibility and precision before committing compute. If the workload cannot support that breadth, label findings exploratory. Use the same concealed variants across compared arms and counterbalance order. Primary confirmation is selected solo versus reference solo per model. Report paired changes and a paired family bootstrap interval, plus a two-sided exact discordant-pair test with Holm correction across the three primary comparisons. Require at least ten percentage points of paired improvement, adjusted p below .05, and the development cost and safety guards to recommend a change. The independence assumption rests on families. If they share a template, cluster at the shared template level or report descriptive results only. No peeking or selecting new candidates on this set.

Next measure delegation against the strongest frozen solo, separately on partitionable work and tasks where delegation adds overhead. Compare solo, serial self-review, same-model children, then mixed children. Rotate parent identity. Keep total tree budgets identical across arms, including planning, summaries, reload and children. Charge all generated tokens including discarded ones, cap tool calls, record cost per successful outcome, and report queue and wall time separately. Distinguish elapsed overlap from parallel inference. A planner assigning roles ahead of time is an engineered control. For autonomous credit the parent must choose the delegation and use the returned evidence. The four-interface matrix covers solo agents only.

## Evidence requirements

Retain raw local requests and replies, original stop fields, backend counters, app traces, final state and independent host provenance. Inspect visibility of hidden labels, paths, evaluation IDs or previous-session data before starting. A complete eligible model batch requires all 48 rows, including unsuccessful stops. An unavailable backend, blocked launch, failed transport or missing record must be logged with its attempted denominator. Do not rank an incomplete batch. A model timeout counts as a failure in end-to-end reporting and precludes automated selection if its evidence is missing. No best-of retries. Retain all attempts.

The full task catalog is open. The supplied checker verifies request hashes and recomputes app actions from literal text. Its results alone cannot authenticate live model provenance, concurrent execution or durable UI state. Synthetic receipts cannot select a candidate. No model runs, fitting or holdout results are claimed here.
