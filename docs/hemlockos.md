# HemlockOS on Windows

HemlockOS puts local agents, their work and the evidence for model changes in the same desktop. The fastest tour starts with a writing problem. Maple has repeated a sentence. Before reaching for a weight edit, check whether the writer actually asked for a refrain.

[Three short films and the development log](https://making-of-hemlockos.asputinkaiser.chatgpt.site) · [Repository](../README.md) · [Apple Silicon setup](getting-started.md)

![Model Lab on the development workstation](hemlockos/model-lab.png)

*The screenshots show a configured research workstation. Availability in the public build reflects the files on your computer.*

## Start from a clean checkout

Use 64-bit Windows, Node.js 24 with npm, and a Git checkout. For the offline automated tests, install Python 3.11 or newer on PATH. These commands were exercised with Node 24 and Python 3.14.

```powershell
git clone https://github.com/RasputinKaiser/Hemlock-Local-AI.git
cd Hemlock-Local-AI\dream-chat
npm.cmd ci
npm.cmd run check:os
npm.cmd run replay:os
npm.cmd run os
```

npm and Electron need access to download dependencies on first use. After installation, the desktop loads its built files locally. You can reopen it with **Open HemlockOS.cmd** in the repository root. Use the original **Launch Hemlock.command** for Apple Silicon.

Open **Model Lab → Letter workshop** and compare two drafts. Check **Decisions** against the draft that was current at the time. Use **Rows** to see what changed and **Preflight** to check a proposed text span. A token prediction can be correct even when the continuation fails the brief.

The desktop also supports **Ctrl + K** to find apps, side-by-side windows, versioned files, a notebook, experiments, plugin controls and a history of actions. Open **App Map** to see what agents can ask the host to do. A grant to read a file does not grant write permission.

## Inspect a repeating phrase

Choose **Model Lab → Check a draft**, paste a request and a draft, then choose **Inspect locally**. In **Repetition**, choose a phrase under **What repeats** to jump to its first copy. The underline marks the original span and the shading covers the later copies. The count includes the first copy. **Reset** clears the highlight. **Clear & start over** removes the active draft from this review.

![The lab shows zero sentence repeats and highlights a run of 120 copies in an unfinished segment](hemlockos/repeats.png)

*In this archived Maple example the words “my attic” appear 122 times. Two mentions come earlier in a list. The last 120 form one uninterrupted run. The offline desk is displaying an existing passage, so its model indicators read Absent.*

An agent can check the same evidence from `dream-chat` without a model or a desktop session. Supply one UTF-8 JSON object on standard input. Use `node scripts/inspect-repeats.cjs` or `npm.cmd run --silent inspect:repeats`.

```powershell
'{"text":"A rope, a brass key, a brass key, a brass key, a brass key, a brass key, a note."}' | node scripts/inspect-repeats.cjs
'{"text":"Leave the lamp on. She waited. Leave the lamp on.","expected":{"line":"Leave the lamp on.","copies":2}}' | node scripts/inspect-repeats.cjs
```

- `runs` checks each sentence and unfinished fragment for a sequence of 1 to 64 words that occurs at least four times in a row and covers ten or more words. Matching ignores case and punctuation. The displayed run covers the most words in that segment. Ties favor the shorter sequence, then the earlier start. A partial final copy falls outside the highlight.
- A loop can contain several clauses. For instance, a 15-word sequence that repeats 11 times shows up as 11 copies, even if the writer never finishes a sentence. Changing words, short runs and a second pattern within the same sentence can still escape review. English sentence boundaries are approximate.
- Each run has a 1-based sentence number, the word count per copy, the number of copies, and zero-based UTF-16 offsets. In JavaScript, `text.slice(start, repeatStart)` includes separating punctuation and spaces. `text.slice(repeatStart, end)` gives the later copies through the last repeated word. `sentences` separately groups matching complete sentences by number.
- Optional `expected` checks an exact, case-sensitive substring without overlap. Supply a literal line of up to 1,200 characters and 1–320 requested copies. This check includes quotations or dialogue where the literal appears. It cannot judge why a line returns.
- Use plain English text up to 12,000 UTF-16 units and 320 sentence segments. Exit 0 returns observations, even if the requested count differs. Invalid input returns `INVALID_INPUT` and exit 2. The tool returns offsets and hashes. Keep those local too, as a known passage can be recognized by its hash.

A reviewer still decides whether the passage stalls. The extra observations are kept out of the original model prompt and decision record. This command never starts inference, saves a draft, or grants permission to change a model.

## What is available

| Feature | Inputs | What it establishes |
| --- | --- | --- |
| Desktop, note and file tools, plugin controls | Source build | Local workspace behavior |
| Letter workshop and recorded draft comparisons | Checked-in study records | Observations for those particular drafts |
| `npm run replay:os` | Node.js and recorded data | Scripted delegation and three permission-checked reads |
| Model Lab vector practice and passage inspection | Pinned Python runtime in the app, or the offline CLI below | A synthetic exercise or archived text inspection |
| FP16 row trials | Exact local Maple export and the two generated inputs | A fixed-prefix forecast, with actual writing only where a matching recording exists |
| Chat and live agent tasks | Matching local model, backend, Python and workstation admission checks | New local model calls after approval |
| Blind requests | Local validation and optional clipboard export | Request preparation. Live execution requires a separate verified Windows operator |
| Test Lab archive, training status and Cedar receipt comparison | Original local runs | Only the evidence that passes the relevant reader |

A clean installation shows unavailable features when inputs are missing. A screenshot, a file being present and a complete verified run are different kinds of evidence.

### What the terminal replay does

`npm.cmd run replay:os` uses the actual task pool with a deterministic provider. A parent in the Qwen role delegates two questions. The Maple role asks the pattern tool about the repeated passage. The Liquid 3 role asks the evidence tool which row changed. The parent then compares the records. The host constrains the children to read access. The output lists each command and labels inference as false.

The recorded example has a 47-sentence span, a change on row 5499 and an edited draft 68 words below the required length. The script tests the host and the evidence readers. It gives no credit to a model for choosing those commands.

### Offline inspection for agents

Use one JSON object per invocation from `dream-chat`. The first command has a dedicated read-only allowlist. The second runs the standard-library Model Lab engine on a recorded passage index.

```powershell
'{"command":"model.studioEvidence","input":{"arm":"opened"}}' | node electron/studio_query.cjs
'{"command":"model.passages","input":{}}' | python -I -B -S electron/model_lab.py
```

The engine also has stateful commands. Run it only on requests you understand. The Electron app applies its own permissions and approvals in the host. Terminal access uses the caller’s local account.

## Optional Maple row experiments

The public repository excludes model weights. If you already hold the matching Maple Preview TQ2_0 export with an FP16 head, generate the local inputs from that file. Use its actual absolute path in place of the example.

```powershell
npm.cmd run lab:prepare -- --model "D:\Models\maple-preview-TQ2_0-head-F16.gguf"
npm.cmd run lab:check
npm.cmd run doctor:os
```

The preparer checks the 6,349,082,144-byte parent by SHA-256, extracts the four required rows through a read-only file handle and verifies both reconstructed files against their digests. The input directory is `local-model-lab/inputs` at the repository root. Keep it private. A different quantization or a renamed substitute will fail verification.

In **Model Lab**, choose **Check ledger for row trials**. With a verified local interpreter and prepared inputs, create a trial, state the intended effect, compare candidate and parent on fixed inputs and inspect any matched writing. A trial has at most 12 candidates and two edit levels. Branch selection affects the local trial. The original model remains unchanged.

A repeated sentence can disappear while the story loses an important fact or ends too early. For that reason the lab distinguishes forecast, observed continuation, ordinary-writing controls and failure to produce a valid edit. The current results do not support automatic deployment.

## Local runtime boundaries

The catalog in [lab_models.json](../dream-chat/electron/lab_models.json) describes Maple Preview TQ2_0 with FP16 output, Liquid 3 Q8_0 and Qwen4 EXL3. The app checks for its local model and runtime directories alongside this checkout. The Windows guard checks a specific Python 3.14 executable and DLL. A compatible package also needs the matching local guard at `workstation/Get-CedarWorkstation.ps1`, required templates, approved runtimes, disk and GPU headroom. None of those private assets are fetched at launch.

Run `npm.cmd run doctor:os` to inspect available files. **Staged** describes file presence. A live session still requires admission. No external inference service is configured as a fallback. Concurrent agent tasks can share a queue while model execution remains scheduled separately.

The Windows renderer uses isolated Electron contexts and a restricted preload. The host mediates file exchange, validates commands and records their effects. Windows operator approval is unavailable to agent commands. Keep the following directories local and out of public bug reports.

- `local-profile/` holds your workspace and desktop session.
- `local-results/` and `local-evidence/` may contain model replies, run details and private evaluation material.
- `local-model-lab/` holds generated model inputs and trial branches.
- `operator/` is reserved for the independent operator installation.

## Verification

Run these checks in `dream-chat`.

| Command | Scope |
| --- | --- |
| `npm.cmd run check:os` | Pinned public data and host inventory. Verifies prepared inputs if present. |
| `npm.cmd run verify:os` | Offline tests in a disposable source copy, followed by the Windows build. |
| `npm.cmd run smoke:os` | Opens a real hidden desktop with a fresh profile, compares recorded drafts, checks phrase highlighting and clearing, opens a blind request and confirms the host rejects an unregistered action. |
| `npm.cmd run test:os:lab` | Requires the pinned interpreter and both local inputs. Runs row experiments on disposable copies. |
| `npm.cmd run test:os:archive` | Requires original local archives and matching producer versions. Missing or changed evidence fails the replay. |
| `npm.cmd run verify:agent` | The original desktop’s host, UI and frontend build. Live Apple Silicon validation remains separate. |

The portable Windows tests use a test-only interpreter for the offline inspector inside the temporary checkout. Inference remains disabled. Archive-dependent tests identify themselves as skipped in ordinary runs. The historical format protocol has its own source identity. Its results are never silently assigned to the newer Windows runtime.

For Cedar, use the [read-only receipt guide](../scripts/cedar-training-desk/NEON.md). The separate training queue needs its own local source data and explicit authorization.

### When a check fails

- **Unexpected contents** usually means a pinned source or its line endings changed. Check out the matching version with its `.gitattributes`. Preserve your local files before switching versions.
- **Missing model inputs** means you can still use archived views. Use the preparer only if you have the exact parent.
- **Unverified result** means the reader could not establish the required file, identity or protocol checks. Keep the original archive unchanged and review its provenance.
- **Blank window after moving a checkout** warrants a fresh `npm.cmd ci`, then `npm.cmd run build:os` and `npm.cmd run smoke:os`. The app requires its built local assets.
