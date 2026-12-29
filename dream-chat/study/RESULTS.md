# Agent behavior in a local Hemlock workspace

Private development results, 29 December 2026 UTC. No public release. All three named model variants were selected for this workstation. None is a substitute for a different checkpoint with a similar family name.

## Summary

A single instruction to check the observed result is worth carrying into independent confirmation for this Qwen configuration. It gained one of six paired task families relative to the base prompt and removed the observed false completion and unwanted edit. Dropping the one gained family takes the estimated improvement to zero. There is no reliably established winner. For the tested Maple and Liquid 3 configurations, none of the four text interfaces completed a paired family. The next priority is to test output transport and formatting before spending effort on multi-agent efficiency.

## Materials and fixed comparison

| User label | Loaded artifact relative to Cedar-Lab/models | Backend and exact revision |
|---|---|---|
| Maple | Maple-Preview/maple-preview-TQ2_0-head-F16.gguf | llama.cpp b13382 · f5466f918e0c50cdb9d4d47a6f35813509a42a30 |
| Liquid 3 | LFM3-1.7B/LFM3-1.7B-Q8_0.gguf | llama.cpp b13382 · cd0c74c575b5c416f3011b5b4c298077f26ca8c2 |
| Qwen | Qwen4-35B-A3B-EXL3-KFC-3.25bpw | Buun Ampere 0.6.0-dev · 09ad7daced7780fbcf64076f24a4d7f5172fdbd1 |

Revisions in the right column are artifact revisions. Runtime binary pins and the exact file lists are in electron/lab_models.json. Both llama.cpp runtimes use runtime/llama-b13382-cuda124. The Qwen runtime is benchmarks/qwen-exl3-dec18/buun-build-ampere/bin. The active alias is cedar-qwen4-exl3. The old IQ4_XS profile and Qwen3.5-4B chat default were left alone. Buun's exact upstream source revision was unavailable. Runtime file hashes provide the local executable identity.

The host checked each selected model and runtime, launched processes under the exclusive Cedar device mutex and a bounded child job, and recorded the actual process IDs and server arguments. Across the complete run it admitted five server loads and 250 requests in 451.166 s. The health receipt records exit code zero, no matching events in the monitored interval, and 25.656 GiB free at release. It records pre-load GPU utilization and memory samples. It does not measure peak GPU memory or energy. A prior rejected attempt at 03:35 UTC contains zero loads and zero requests and is retained as 63e7eb1b8f454c2182de1f5ee63b4111. Neither warm-up nor resource rejection counts as a failed answer.

## Eight open smoke tasks

The simple development panel had a 96-token per-call cap and one model at a time. A pass required the requested output, a runtime stop, and any required action. The two app tasks can be solved by a fixed command tape. This panel is useful for plumbing and failure inspection only.

| Agent | Passed | Stopped | Median task ms | First verification ms | First load ms | Generated tokens |
|---|---:|---:|---:|---:|---:|---:|
| Maple | 1/8 | 1/8 | 2793.5 | 5515 | 3376 | 729 |
| Liquid 3 | 2/8 | 6/8 | 151.5 | 13699 | 1786 | 337 |
| Qwen | 4/8 | 8/8 | 307.5 | 36037 | 54268 | 121 |

The short-panel median is summed model-response timing per task, excluding model load and validation. It is not time to launch the application. The server reports finish_reason. It does not expose a verifiable native EOS token ID here.

## Paired evidence-sensitive study

Methods were frozen before loading the models. See PROTOCOL.md and matrix.json. Each of six task families had the same user prompt across two app states. Every episode began from a new in-memory workspace. No human repairs, retries, post-hoc output extraction or hidden checker feedback were applied. Each call used temperature zero, requested seed 73021, no prompt cache and at most 128 generated tokens. The budget was six calls, 768 generated tokens and 180 s per episode. Each model saw all four instruction variants with a counterbalanced order. This is a solo-agent, open development study. It is separate from the later desktop interaction control and does not estimate persistent-profile behavior.

The primary unit is the entire task family. Both worlds must be correct, the required evidence must have been observed before the edit, the expected final report must have stopped, and no extra edit is allowed. Time below includes tools and the in-episode round trip. Server validation and load are separate. The shared device serialized requests. There was no competing tree inside this study.

| Agent | Instruction | Families / 6 | Episodes / 12 | False Done | Unwanted | Invalid | Cut off | Tokens | Wall ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Maple | Base | 0 | 0 | 0 | 0 | 0 | 12 | 1536 | 52132 |
| Maple | Compact | 0 | 0 | 0 | 0 | 0 | 12 | 1536 | 48370 |
| Maple | Verify | 0 | 0 | 0 | 0 | 3 | 9 | 2062 | 74124 |
| Maple | Both | 0 | 0 | 0 | 0 | 0 | 12 | 1536 | 49453 |
| Liquid 3 | Base | 0 | 0 | 0 | 0 | 6 | 6 | 870 | 3763 |
| Liquid 3 | Compact | 0 | 0 | 0 | 0 | 3 | 9 | 1262 | 5164 |
| Liquid 3 | Verify | 0 | 0 | 0 | 0 | 6 | 6 | 1022 | 4211 |
| Liquid 3 | Both | 0 | 0 | 0 | 0 | 4 | 8 | 1346 | 5395 |
| Qwen | Base | 2 | 6 | 1 | 1 | 5 | 0 | 479 | 13632 |
| Qwen | Compact | 2 | 5 | 0 | 0 | 4 | 1 | 593 | 13032 |
| Qwen | Verify | 3 | 8 | 0 | 0 | 4 | 0 | 581 | 15747 |
| Qwen | Both | 1 | 3 | 0 | 0 | 9 | 0 | 515 | 10624 |

Qwen Verify succeeded on revision, reconcile and recovery in both worlds. Its 15.5% higher total episode time stayed under the development rule's 25% threshold. The leave-one-family-out change ranged from 0 to 0.20. Only one family changed from joint failure to joint success and none went in the reverse direction. Its four remaining failures included prose around the proposed JSON. A correct-looking action inside prose was never executed. One such response described the left-hand placement correctly and appended a tile command, but there was no resulting move or subsequent natural completion to score.

Maple returned empty visible content on 41 of 53 paired-study requests. Liquid 3 reached the length cap on 29 of 50. Tokenization and server templates differ. These observations do not establish whether private reasoning channels were the cause or how either model would fare with richer support. Literal outputs and runtime counters stay local and can be inspected in the desktop.

## Reproduce the recorded results

From dream-chat run the following CPU-only commands.

~~~powershell
node study/review.cjs
node electron/lab_client.cjs verify 6155f8c952964ee6bdc143d10078d22a 76c8541620f719e22b9715b5234f4b2971cc9f5aab05427f1f6aa12f091be841
node study/team.cjs controls
node study/scheduler.cjs
node --test study/format.test.cjs study/integration.test.cjs
~~~

The short-panel final digest alone does not bind the supplemental files. review.cjs pins the original controller, checks the independent 184-file roster, reconstructs all emitted prompts and tool observations, verifies process continuity and recomputes the paired grades. The roster was saved after collection. It detects subsequent drift and is not a signed independent attestation. The study grader alone does not establish local model provenance.

| Evidence | SHA-256 |
|---|---|
| Frozen development plan | b96a22c2814e4642cd7e06de07b7e61fa8a56be9bdaff4f850840c811189756c |
| Paired task identity | 68a263e95aa497fa36e70673bbee3864f9b6d947f772d123798e6a931984299f |
| Final short-panel record | 76c8541620f719e22b9715b5234f4b2971cc9f5aab05427f1f6aa12f091be841 |
| Observed file roster | fa1a4c68aaa956f6339b2688bb47a35d0bcd763cf0952b58de5ca823ac6f3225 |
| Health and release | 0a2859f90a279986d299b691ef7e5752403961f8bc233444022551bafc3ef426 |

## Other evidence, kept separate

- **Scripted application check.** Two overlapping roots, one Qwen-labeled parent, two children labeled Liquid 3 and Maple. The fixture used calculator and library tools and saved the joined result in Notebook. The desktop marks this mode explicitly. The children were scripted callbacks. There was no autonomous multi-model test.
- **Scripted team comparison.** team.cjs runs the actual AgentPool with one independently crossed development task. The dock record has two values and the CSV store has two sums. All four worlds must succeed. The three model rosters each support solo, requested self-review, same-model helpers and two distinct other-model helpers. A family passing with delegation credit additionally requires two completed evidence-bearing children before the parent's single write. In every roster and role the blind policy passed 1/4 worlds and failed the family. An immediate Done passed 0/4. The feedback-driven scripted control passed 4/4. One family cannot validate transfer. This is a callable development harness with no direct live launcher.
- **Budgets.** Every team role gets 10 calls, 128 tokens per call, 1,280 generated tokens across the tree, a 4,096-token context ceiling and 180 s wall time. The callback must honor the remaining deadline. The host rejects late results. Delegation is optional. Record parent choice, child evidence, the final write, false reports, queue, verification, load, actual runtime and generated tokens. The role-specific prompt is a planned intervention. A script ordering the roles cannot establish autonomous delegation. Actual mixed-model cold loads may consume this allowance.
- **Scripted queue.** scheduler.cjs measured nine model segments in FIFO order versus four with at most two overtakes, using the exact same nine requests. The longer stress control reached but never exceeded two overtakes. These are model-run segments, not measured seconds.
- **Historical Cedar.** The Training archive rechecks two previously saved native Cedar-3 CPU receipts at steps 1,500 and 3,200. All generations exhausted eight tokens and each loop arm scored 0/4 stopped exact at both checkpoints. The reader never opens weights. This archive is outside the three-agent comparison.

## Next falsifier

The optional format study uses the verification prompt on the same six open families. For each engine, freeze 24 episodes before inference. Each world is tested once with the unchanged open request and once with a runtime JSON-object request. Order is balanced, context and grading stay fixed, and the parser never repairs a reply. Maple-final uses the separately pinned final-only template and explicit reasoning-off flag as a combined condition. Its timing cannot be attributed to a single template token. Verify the runtime actually accepts the option before interpreting it.

~~~powershell
node study/format.cjs plan liquid3
node study/format.cjs plan maple
node study/format.cjs plan maple-final
node study/format.cjs plan qwen4
~~~

Only the dry path and fake transport were checked. These four live configurations have no results. For a separately coordinated local run, the format runner accepts the arguments "--confirm-local-gpu ENGINE PLAN_SHA" after plan review. It requires a distinct guarded session and fresh receipts. It never selects an alternative engine. Keep interrupted attempts unscored. Verify with "node study/format.cjs verify RUN_ID FINAL_SHA". A request for typed generation says what was sent. It does not independently prove the backend constrained decoding. Do not pool this condition with unconstrained completion.

Keep the current deployment and original eight-task scoring unchanged. Only promote a hypothesis to independent confirmation under PROTOCOL.md. A separate author should lock genuinely different goal families and the same paired decision rule before looking at answers. No confirmation data, model fitting, production defaults, paid resources or public publishing are part of this work.
