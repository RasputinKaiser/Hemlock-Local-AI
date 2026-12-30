# HemlockOS

**A local desktop for running agents, inspecting their work and testing changes to models.** Open a writing experiment, follow the decision that changed a draft, and see what the edit cost on a different request.

[Watch the making of HemlockOS](https://making-of-hemlockos.asputinkaiser.chatgpt.site) · [Windows guide](docs/hemlockos.md) · [macOS setup](docs/getting-started.md) · [Contributing](CONTRIBUTING.md)

![HemlockOS Command Center with app pairs, the local agent roster and the Dock](docs/hemlockos/workspace.png)

*Development workstation with three models staged. The source release includes the desktop and recorded studies. The model files stay on your machine.*

## Try it on Windows

Use Node.js 24 with npm and Git. From the repository root in PowerShell, run

```powershell
cd dream-chat
npm.cmd ci
npm.cmd run os
```

Electron may download its desktop runtime on first use. After installation, you can also open **Open HemlockOS.cmd** at the repository root. No model or GPU is required to explore the desktop.

Press **Ctrl + K**, open **Model Lab** and select **Letter workshop**. Compare the two drafts, then switch to **Decisions** to check which text the reviewer actually quoted. The recordings expose a case where a proposed change relied on words missing from the active draft.

For a hands-on edit, open **Files**, save a short draft, and choose **Check repeats**. You can jump directly to either copy of a sentence. **Agent review** prepares a task for a single saved file. Review the proposed change before saving it, then compare versions. [Follow the keyboard walkthrough](docs/hemlockos.md#edit-and-review-a-file).

### Replay the agent workflow

Run `npm.cmd run replay:os` in `dream-chat` for a read-only terminal example. A scripted Qwen parent sends Maple and Liquid 3 separate questions about the same experiment. The host checks permissions and returns the two observations before the parent compares drafts. All three reads use recorded data. The script makes zero model calls.

| Surface | What you can inspect |
| --- | --- |
| **Desktop** | [18 apps and reversible pairs](docs/hemlockos.md#pair-two-apps), workspace search, 100–200% app size, keyboard navigation and versioned drafts |
| **Agents** | Parent and child tasks with separate grants, approval requests, cancellation and receipts |
| **Plugins** | Calculator, Tables, Record lookup and a bounded physics simulator |
| **Model Lab** | Source passages, repeated spans, token changes, projected scores and measured results where available |
| **Experiments** | Proposed memory, adapter and training work with explicit ownership and review |
| **Training Desk** | [Read-only Cedar receipt checks](scripts/cedar-training-desk/NEON.md) and a separate local training queue |

![Tiled HemlockOS windows on the Windows development workstation](docs/hemlockos/tiled.png)

Live Windows model work requires the matching local models, pinned runtimes and workstation guard. The private repair operator, checkpoints, generated weight rows and raw experiment archives are excluded. [Check what runs in a clean checkout](docs/hemlockos.md#what-is-available).

## Apple Silicon and Maple

The original macOS app runs Maple on MLX using the fork included here. Use `npm run desktop` for that app. Its agent can chat, build artifacts, edit a scoped workspace, run deterministic physics experiments and propose training. The host validates each requested action, records evidence and enforces approvals. Live Maple inference, Metal kernels and training need verification on Apple Silicon.

[Workspace controls](docs/gui-workspace.md) · [Setup and troubleshooting](docs/getting-started.md)

`Hemlock.app` launches the adjacent source checkout. Upstream-derived GitHub test jobs skip this fork. Use the verification commands below for the macOS host, and the [Windows checks](docs/hemlockos.md#verification) for HemlockOS.

## The agent loop

An intent becomes a durable plan; Maple then proposes one structured JSON
action at a time — or a `{"actions":[...]}` batch envelope executed step by
step. The host validates it against the live allowlisted command registry,
executes one bounded operation, records an observation with evidence
references, and asks for the next step. Prose is never executed.

- **Graduated autonomy** — `supervised` (approve every plan) → `guided` (plans
  auto-approve; sandboxed artifact/preview commands run unclicked) →
  `autonomous`/`campaign:` (everything except training, which always stays
  explicit). Budgets, allowlists, and receipts bind at every level.
- **Full control mid-run** — pause at a step boundary, resume without losing
  state, `steer:` injects guidance into the next decision, cancel is terminal.
- **Scored action selection** — `/v1/score` teacher-forces candidate action
  envelopes against a shared prefilled KV cache and picks the argmax, instead
  of generating JSON autoregressively; `/v1/decide` scores labeled options on
  forked caches for calibrated confidence, with confidence and top1−top2
  margin gates falling back to generation on weak calls. Complete envelopes
  execute with zero generated tokens (structurally incapable of invalid
  JSON); prefix winners fall through to generation only for free fields.
- **Self-describing** — `agent.capabilities` returns the live command registry
  with input contracts; `agent.self` reports task, budget, queue, pending
  approvals, and recent failures with host-authored recovery hints; every
  command carries an `inputHint`.
- **Self-correcting** — a missing required input gets one bounded repair
  inference; `plan.revise` lets Maple replan the unexecuted suffix
  mid-task (validated, receipted); decide divergences are logged, not hidden.
- **Self-improving** — Maple can read this repo, `improve.propose` a bounded
  change (receipt'd, never auto-applied), `code.apply` it under an approved
  plan, `verify` with real build/test profiles, and `remember` the lesson via
  `memory.note`. `shell.exec` runs bounded allowlisted executables against
  the workspace.
- **Resident and warm** — a persistent multi-entry prompt cache survives
  restarts and lane switches, and the host warm-prefills the shared action
  prefix on server-ready and thread-switch, so first steps are cache-hot.
- **Multi-lane** — Maple is the default; Codex and Claude lanes exist, and a
  configured fallback lane retries transport-death inference once — receipted
  with `fallbackFrom` so the record never claims Maple did the work.

## The Grove

Maple exists as a hooded figure in a 3D world (`dream-chat/src/groveScene.js`).
`experiment.run` executes deterministic physics sims (pendulum, projectile,
orbit, spring, collision, terminal) in a bounded sandbox — each run emits a
receipt **and** a trail of real integration samples that the grove replays at
Maple's lab bench while Maple physically works. `experiment.suggest` picks
the next run from coverage gaps and open hypotheses; `world.place` lets Maple
leave persistent markers in the world it inhabits. Findings feed the Dream
dataset. World → experiment → receipt → finding → dataset → adapter → behavior.

## Dream training → graft → fuse

Dream Lab prepares a token-budgeted dataset — facts, conversations, coding
examples, **and durable agentic action traces** (real system-prompt bytes,
step context rebuilt at each action's own timestamp, only completed actions
with passed observations) — with `dream.dataset.preview` auditing the mix
before anything trains. Then real MLX LoRA training runs with isolated
adapters and base-weight provenance. An idle-dream scheduler *proposes* a
cycle when enough new findings have landed; training itself always stays
explicitly approved. A verified adapter can be:

- **grafted** — served via `--adapter-path`, detachable (`dream.detach`),
- **fused** — `dream.fuse` merges it into a *new* checkpoint and serves that;
  the base stays on disk as a free rollback,
- **promoted by SIPS** — after a base-vs-adapter comparison lane decides.

Base weights are hashed before/after every run as provenance; mutation is an
explicit, auditable act — never silent.

## Surfaces

Chat · Artifact Studio (versioned live previews, sandboxed) · Command Center
(host loop, intent queue, metrics, notification history) · **Threads**
(search, checkpoints, fork, full lifecycle) · Understory Grove · Dream Lab ·
Memory Garden (staleness/provenance-ranked recall, near-dupe consolidation) ·
SIPS · Activity · Receipts (expandable, cross-window deep links) · Project
Map · Settings (runtime tuning: KV-cache quantization, context ceiling,
prefill step, prompt-cache slots, fallback lane, dependency probes).
Ordinary conversation stays ordinary — creation verbs alone don't trigger
plans.

## Run it

Requires macOS on Apple Silicon, [uv](https://docs.astral.sh/uv/), and native
arm64 Node.js with npm. The setup script creates a Python 3.12 virtual
environment; the Electron frontend has a separate locked install.

```sh
git clone https://github.com/RasputinKaiser/Hemlock-Local-AI.git
cd Hemlock-Local-AI
./setup.sh
source .venv/bin/activate
# Ensure the model-download CLI is available in this environment:
uv pip install huggingface_hub
hf download deepgrove/maple-2bit-mlx --local-dir maple-2bit-mlx
cd dream-chat
npm ci
npm run build
cd ..
```

Keep `Hemlock.app` beside `dream-chat/` and `scripts/`, then double-click it,
or run `./"Launch Hemlock.command"` from the repository root. The launcher
uses the built UI and starts the local model server. It may terminate an
existing `mlx_lm` listener on port 8080; stop any intentional server first.

For frontend development with hot reload, run this from the repository root:

```sh
./scripts/launch-hemlock.zsh --repo-root "$PWD" --dev
```

[Model/interpreter overrides, launch logs, and first-run checks](docs/getting-started.md).

CLI without the app, from the repository root with `.venv` active:

```sh
python -m mlx_lm chat --model ./maple-2bit-mlx --trust-remote-code --max-tokens -1 \
  --temp 1.0 --top-p 0.95 --flash-head
```

## Verification

From the repository root:

```sh
cd dream-chat
npm run test:agent      # host harness: orchestrator, queue, contracts, receipts,
                      # durable-io recovery, session restore, real-main soak
npm run test:ui         # renderer projection tests
npm run verify:agent    # all of the above + production build
```

The optional real-Electron smoke requires Playwright in addition to the built
UI; see [workspace verification](docs/gui-workspace.md#verification) for its
setup and isolated data directory. It does not establish live-model behavior.

Python inference tests are separate. From the repository root with `.venv`
active:

```sh
uv pip install requests
python -m unittest discover -s tests -p 'test_server.py'
```

This suite uses MLX and loads a Hugging Face test model, so it needs compatible
hardware and model/network access. It is not the Maple kernel suite; see
[`tests/test_maple_kernels.py`](tests/test_maple_kernels.py) for that separate
check. List the actual commands and results in a PR, including any checks that
were not run.

Maple is a 20B-A1B ternary MoE — 24 layers, 256 experts, top-8, 512-token
sliding window on 3 of 4 layers, 2-bit packed `{-α, 0, +α}` weights.
Inside Hemlock the decode path additionally runs fused custom Metal kernels
for the expert block (one dispatch for gate+up+SwiGLU across all 8 active
experts, another for weighted down-projection), and `HEMLOCK_KV_BITS=8`
opt-in quantizes the six full-attention KV caches past a configurable start
token — lifting the practical context ceiling from ~24k to ~61k tokens while
sliding-window layers stay exact.

| chip | head | decode tok/s | prefill tok/s | peak |
| --- | --- | --- | --- | --- |
| M4 | exact (default) | 169 | 1075 | 6.51 GB |
| M4 | `--flash-head` | **218** | 1075 | 6.69 GB |
| M5 Pro | exact (default) | 359 | 3773 | 6.73 GB |
| M5 Pro | `--flash-head` | **395** | 3857 | 6.92 GB |

## Convert

```sh
python -m mlx_lm.ternary /path/to/maple-bf16 -o maple-2bit-mlx --flash-head
```

Streams shard by shard — the 38 GB bf16 source is never fully resident.
`--flash-head` runs ~2 min of k-means over vocabulary-cluster centroids and
scores only the top 512 clusters exactly; greedy is exact whenever the true
argmax is in a probed cluster. `--group-scales` expands `row_alpha` per group
(+0.6 GB) for generic quantized-checkpoint tooling.

## Diff vs upstream mlx-lm

| file | what |
| --- | --- |
| `mlx_lm/models/maple.py` | the model (also bundled into every converted checkpoint) |
| `mlx_lm/ternary.py` | bf16 → ternary converter + FlashHead generator |
| `mlx_lm/server.py` | `--flash-head`, `--adapter-path`, `/v1/score` candidate scoring |
| `mlx_lm/speculative*.py`, `maple_draft.py` | speculative decode + draft models |
| `tests/test_maple_kernels.py` | kernel + precision self-check |
| `dream-chat/` | the Hemlock workstation itself |
| `setup.sh` | uv venv + editable install |
