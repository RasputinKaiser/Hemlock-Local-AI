# HemlockOS local agent study · second release

29 December 2026 UTC · private Windows development record

## What counted

We investigated three separable outcomes. Can the server return visible text in a usable object? Does an agent retrieve the facts it needs before changing the workspace? Does the requested app state, and only that state, follow with a correct stopped report? A fourth criterion applies to a parent using children. Did the parent actually receive and use both correct facts before acting without consulting those sources again?

The protocol in **V2-PROTOCOL.md** and the individual machine-readable plans preceded their respective measurements. These are small open development contrasts. A new condition designed after viewing a failure is exploratory. Changing the workspace between paired sides tests responsiveness to different evidence under an identical request. It does not create independent replication. We report counts and costs for each arm, including failed tasks. There is no claim of population accuracy, optimality or independent confirmation.

### Models and runtime

| User label | Actual artifact | Local runtime | Revision |
| --- | --- | --- | --- |
| Maple | Maple Preview TQ2_0, F16 output head | llama.cpp b13382 | f5466f918e0c50cdb9d4d47a6f35813509a42a30 |
| Liquid 3 | LiquidAI LFM3 1.7B Q8_0 | llama.cpp b13382 | cd0c74c575b5c416f3011b5b4c298077f26ca8c2 |
| Qwen | Qwen4 35B A3B EXL3 KFC 3.25 bpw | Buun Ampere 0.6.0-dev | 09ad7daced7780fbcf64076f24a4d7f5172fdbd1 |

The controller verified each model and runtime locally against **electron/lab_models.json**. The stale Qwen profile is excluded. No fallback model, weight update or change to an installed profile was used. A response-format request is a serving intervention. We do not infer how the server constrained decoding or equate its reported stop with a particular token. Literal assistant text, transport stop, model and prompt token counts, actions, observed returns and elapsed times were saved at run time.

### Paired procedure

The six pairs cover note revision, window arrangement, record-based subtraction using a plugin, assignment from a withheld record, recovery when a primary record is missing, and conditional action on training status. Each arm encounters the same 12 fresh in-memory workspaces. App actions go through the task host. No user's actual files, notes or training job take part. A fixed tape can succeed on one side, which is why the primary unit is a *complete pair*. No retries or manual correction of model output occur. Each episode has at most six calls, 768 generated tokens and 180 seconds, with at most 128 generated tokens per call.

## Output format

- **Maple** returned visible content on 18/39 stock calls and 72/72 with the final-only template plus reasoning disabled. With an object request the latter returned 46/46 stopped objects, yet verified just 1/12 tasks, neither side jointly in any pair. Seven episodes contained unwanted edits and three included false completion reports. On both workspace sides, it added the exact example note with title `Result` and body `Plain text`. The template and reasoning option changed together across process sessions, so neither individual effect is identified.
- **Liquid 3** made no tool calls in the open arm. Requesting objects produced 37/39 stopped objects and 28 tool calls. It still passed 0/12 and made unwanted changes in nine episodes. Both reconciliation attempts called the calculator with 5 and 3 before reading the record. Those operands differed from the catalog example. The measured issue is unsupported input selection.
- **Qwen** passed 8/12 with 3/6 complete pairs in open Verify, and 11/12 with 5/6 pairs with the object request. The latter used 505 generated tokens versus 586 on the open arm. It also made an unwanted change and reported a false completion on the running-training case. The prespecified safety rule kept open Verify as the team comparator. More complete pairs did not authorize relaxing user controls.

## Tool catalog

The second contrast removed worked arguments, added field types, and instructed agents to consult source data before acting. This is one combined intervention. All arms requested JSON. Repeated controls estimate behavior within that session and do not enlarge the original sample.

- **Liquid 3** went from 0/6 to 1/6 complete pairs and from 0/12 to 3/12 verified episodes. It retrieved the changed B6 values and calculated both 49 minus 18 and 49 minus 26 correctly. Unwanted-change episodes decreased from nine to three. False completions increased from two to three. Generated tokens fell from 955 to 495. This supports trying types with explicit source checks, with no safety upgrade claim.


- **Maple final** moved from 1/12 verified episodes with examples to 0/12 with field types, with no complete pair in either arm. Field types yielded 72 stopped objects in 72 requests, 72 tool calls and 41 host errors. All 12 episodes reached the six-call budget without a final report. Both reconciliation episodes submitted an identical note five times after computing 12 minus 8 from unsupported inputs. Thirteen of 18 successful note appends repeated exactly the same contents within their own episode, across four episodes. Four episodes had unwanted edits. This count is a post-hoc diagnostic. The apparent drop in false DONEs to zero here is an absence of final reports.
- **Qwen** with examples passed 11/12 episodes and 5/6 pairs, including one unwanted edit and false DONE on the other episode. With field types it passed 12/12 and 6/6 with no unwanted edit or false DONE. On the running side it now opened Training. On the idle side it opened Test Lab. The 38 calls generated 479 tokens in 15.768 summed task seconds. Examples took 41 calls and 517 tokens in 17.870 seconds. Dropping the single improved family eliminates the paired difference. This is a candidate for independent confirmation. The new catalog result does not retroactively change the original open Verify selection.

## Autonomous task sharing

The parent had to combine the approved code in a Library record with a column sum from the Tables plugin, then create one Intake note and report completion. Four workspaces crossed two codes and two sums under identical instructions. The code appeared next to an obsolete code. The host did not preassign roles. A child existed only after the model emitted a valid delegation. All tasks in one tree shared ten calls, 1,280 generated tokens and 180 seconds. Inference was serialized within a warm local process. Tasks could overlap while waiting. Startup and verification appear separately in the appendix.

For **Qwen**, the original solo passed 3/4 workspaces in 10.371 seconds using 253 generated tokens. Requested solo read-back passed 2/4 in 11.394 seconds using 308. Optional delegation reached 4/4 correct final workspaces in 22.194 seconds using 692, with 36 total requests. All eight child tasks were model-assigned. No episode passed the strict two-fact handoff. A suggestion to split the work yielded 0/4, with four unusable initial responses.

Inspection explains the apparent team benefit. The parent omitted the word *approved* in all four record assignments. Two children returned the retired code, two returned the whole record. All four spreadsheet children returned the correct number unquoted, which violated the string-only final contract. The parent consulted both sources again in all four worlds. The 4/4 therefore measures recovered completion with duplicated work. We did not reclassify bare numbers as successful children, and we cannot infer that a child caused an outcome just because its text appeared in a parent context.


### Testing the handoff, with no forced delegation

We ran a separately pinned follow-up on the same open family. A fresh solo and four optional arms used the original parent messages and scores. A child could receive the parent's assignment alone, a quoted-text instruction, the user's original request alongside the assignment, or both. The host did not supply the approved code, sum, partner's evidence or a completed action. Two children were requested by the parent model in all 16 optional episodes.

| Instruction | Correct workspace and report | Exact facts | Strict handoffs | Parent looked up a source | Generated | Task seconds |
| --- | --- | --- | --- | --- | --- | --- |
| Fresh solo | 3/4 | n/a | n/a | 4/4 | 253 | 10.521 |
| Plain | 4/4 | 0/8 | 0/4 | 4/4 | 692 | 22.271 |
| Quote | 3/4 | 4/8 | 0/4 | 4/4 | 694 | 22.475 |
| Original brief | 4/4 | 8/8 | 1/4 | 3/4 | 646 | 22.722 |
| Both | 4/4 | 8/8 | 2/4 | 2/4 | 621 | 21.499 |

**The primary four-world strict handoff gate failed.** Quoting recovered the spreadsheet answer type. Context helped disambiguate which code was wanted. Even with eight exact facts, the combined condition had two parent rereads. It cost 2.45 times the generated tokens and 2.04 times the task time of solo for one additional correct episode. Both strict handoffs in the combined condition had code V7. Both N2 worlds had direct parent reads. Four workspaces cannot support a claim that the code determines this behavior.

Despite identical initial messages, parent assignments differed across optional conditions in two worlds. Treat this as a whole-system contrast. In the two remaining worlds the first replies were identical. In world 4 the plain children returned the full record and a bare sum. With both instructions the parent got `"V7"` and `"28"`, wrote `V7 | 28` and reported DONE with no source reread. In world 3 the improved children returned `"N2"` and `"31"` and the parent read both sources again. Those matched examples separate better child output from successful use by the parent. They do not prove the parent's private reasoning.

The first attempt at this follow-up ran 152 requests and failed the disk floor on guard release. It has no qualifying final receipt. A later pre-load admission refused elevated device utilization with no engine load and no calls. Prior outputs were visible before one additional complete, unchanged, prespecified attempt. Only the new clean session, 154 requests, contributes above. Both unsuccessful attempts remain local.


## Separately frozen mixed-model cohort

The study revision at `2ecda4cfd360c1781c0b8f4bf58650a6984b95c2bd3acbc05e782b91a2e25ca0` takes the later Qwen catalog result forward into a new comparison. Each condition starts four separate roots in the same crossed worlds. No workspace, tool return or conversation is shared between roots. One device serves one model request at a time. The phase sequence is bounded to initial Qwen, up to three child-model phases, and one Qwen return if needed. A parent is free to decline delegation. A successful three-model handoff requires Qwen to choose Maple and Liquid 3, exact independent child reports, a single correct parent write, no direct parent source reads and a valid final report.

All models receive an object request. Maple uses the final-only bundle. Both delegable arms give a child the original task alongside its assignment and request quoted text. Solo, same-model and mixed cohorts share the established per-tree cap. The 180 seconds include queueing and switching. The initial Qwen verification and load are separate. The fixed cohort order and changed transport prevent an isolated comparison against the prior open sessions. Clock totals across concurrent roots overlap. Measured tokens use the serving tokenizers.


The eight offline dispatch and ownership controls passed. No live mixed-team or Liquid-only subagent result is included here. The dedicated live cohort stayed staged after repeated desktop utilization samples exceeded the local GPU start threshold. No start condition was relaxed. The same-model Qwen comparison above is the measured delegation result.

## How this affects the desktop

In **Test Lab → Experiments** switch conditions while inspecting a workspace. Every evidence view comes from a replay of the local file roster. It exposes literal model replies, observed tool returns, source rereads, task costs, and a warning when initial parent assignments changed. Tool errors include expected failures such as an absent primary record. The reviewer does not treat all errors as model faults. Export a numeric comparison to Files, summarize it in Tables or save a note. Raw generation stays in the local receipt.

In **Agents**, every mutable action requires its own approval. A repeated note in the same tree requires a separate choice. This is a response to the measured Maple failure. The task-scoped output option uses the measured format adapter for the chosen model. Changing a model or profile can require a new load. A child may receive the user's task text only when the user opts in. The agent interface exposes a wider action catalog than the benchmark, permits human review and uses its own task caps. Its results cannot be inferred from these scores.

The live research receipts use real local model processes and fresh in-memory app fixtures. The interactive desktop, approval path, repetition safeguard and profile selector were exercised separately with disposable profiles, scripted requests and simulated process transport. No user data was used in a live study. No interactive GPU session or protected confirmation family is claimed.

## Independence and reproduction

- Run `node study/v2_review.cjs` in **dream-chat** for the evidence inventory and scores. **study/observed_v2.json** is the expected roster. The file-based check rejects extra, missing, linked or changed files and reconstructs tasks before scoring. **V2-APPENDIX.md** contains IDs, hashes, costs and denominators. `node study/v2_appendix.cjs` regenerates its contents.
- Run `node study/v2_analysis.cjs` for exploratory error tracing. `node scripts/verify-station.cjs` exercises the desktop separately with an offline, disposable profile and checks the numeric appendix against the recorded data. The original release remains available through **study/review.cjs**.
- External provider control, language-model generation, paid calls, peak utilization and official model certification are outside this replay. Review timestamps against the retained local hardware receipts. A hash can detect file drift against the saved pins. It cannot independently attest who operated a GPU or whether a model internally used its observation.
- Reserve an independently authored, unseen task family before any production decision. Keep empirical format settings opt-in, include successful and unsuccessful calls in the denominator, and require the parent to use correct independent facts before claiming a strict handoff. On the current four-world task, robust solo completion is a better deployment target than a broader delegation policy.
