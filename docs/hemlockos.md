# HemlockOS on Windows

HemlockOS puts local agents, their work and the evidence for model changes in the same desktop. The fastest tour starts with a writing problem. Maple has repeated a sentence. Before reaching for a weight edit, check whether the writer actually asked for a refrain.

[Short films and the development log](https://making-of-hemlockos.asputinkaiser.chatgpt.site) · [Repository](../README.md) · [Apple Silicon setup](getting-started.md)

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

npm and Electron need access to download dependencies on first use. If you have just pulled an update, run `npm.cmd run check:runtime` in `dream-chat`. If it reports a mismatch, close the app in that checkout and run `npm.cmd ci` there. The build and launcher check package versions before use. A clean install may download the matching Electron binary when it first opens. After installation, the desktop loads its built files locally. You can reopen it with **Open HemlockOS.cmd** in the repository root. Use the original **Launch Hemlock.command** for Apple Silicon.

Open **Model Lab → Compare weight edits** to compare the original Maple run with five edits. Start with **Read the crossing**. Use **First change** to find where the text first differs, then check what the prompt actually asked for. The four prompts, both recordings and the first-token checks work without local models.

In **Model Lab → Letter workshop**, compare two drafts. Check **Decisions** against the draft that was current at the time. Use **Rows** to see what changed and **Preflight** to check a proposed text span. A token prediction can be correct even when the continuation fails the brief.

Press **Ctrl + K** to open an app. Press **F1** for keyboard shortcuts and open **Settings** to adjust content size up to 200%, use higher contrast or reduce window motion.

## Read a long reply or draft

Choose **Reader** at the top of a note, in the Files editor or alongside a reply in Chat, Agents or Threads. Threads can also show the original request. A long prompt stays folded above the reply. The view uses the exact plain text from the source when opened, with no commands, model calls or new file versions. If an open source changes, reopen it to see the latest text.

- **Ctrl+F** searches the displayed body literally. **F3** or **Enter** moves forward, and **Shift+F3** or **Shift+Enter** moves back. **Match case** is optional. Search accepts a single line up to 240 UTF-16 units and skips partial characters such as one half of a joined emoji.
- **Ctrl+G** jumps to a line starting at 1 or to a character using a zero-based UTF-16 offset. Offsets refer to the exact source, including the carriage return and newline on Windows. Use the `start` from a matching search or agent passage only for the same text, field and revision. A position inside an emoji or a line-ending pair is declined.
- **Type** changes the face, text size, line spacing and column width. **Ctrl + plus**, **Ctrl + minus** and **Ctrl+0** change or reset Reader size on top of the desktop scale. These choices last for the open desktop session. **Ctrl+A** in the reading area selects just the body.
- **Select in Files** returns the active match or location to the editor without saving. **Esc** closes the current controls, then closes Reader and restores keyboard focus. An unsaved draft stays in the editor.

## Find a saved passage

Use **Ctrl+Shift+F** to search the latest saved versions of files and notes. Check the highlighted preview and press **Enter**. Files selects the matching text. Notebook highlights the match in the original note. An unsaved editor draft still gets a confirmation before you switch. Earlier revisions stay in file history.

Search stays open as work finishes in the background. A new note, saved revision or completed task can change the results. Hemlock compares the actual visible text, order, labels and source information on each workspace update. It can reuse matches while you type. These shortcuts live in the open search sheet only. Closing the sheet drops them.

Use **Ctrl+Shift+T** or choose **Threads** in Search to find a request or a visible reply in the last 40 archived results. Search waits for your phrase before showing matches in this scope. It excludes drafts, raw calls and logs. A result opens the matching row, including the original request when appropriate. Press **Reset** in Threads to see all results.

Search follows the app size setting. **Ctrl++**, **Ctrl+−** and **Ctrl+0** work while it is open. A compact menu replaces the row of scope buttons at small sizes. Search uses literal matching and ignores case. Check the visible spelling in the source.

**Phrase** keeps spaces and punctuation together. Press **Alt+W** or choose **Any term** to search for up to eight distinct space-separated terms in any order. An item with two of three terms ranks above one with a single term. The number shown is coverage of the query across that item. Terms match inside longer words by default.

Choose **Whole words** or press **Alt+B** when a short name also appears inside a longer name. Searching for `Deerfield` this way skips `Deerfieldby`. In phrase mode the two outside edges must be clear. In term mode the rule applies to each term, including counts and requirements. Turn it off to search for part of a name or code. The option resets when you close Search or switch to Apps or Shortcuts.

The edge check treats letters, combining marks, numbers, connector punctuation such as underscores, and joiners as part of a word. Spaces, apostrophes and hyphens count as boundaries. In text without spaces, try ordinary search. Check the passage before relying on a name. Several different people can share it.

When a common phrase crowds out a name, choose **Any term**. At narrow sizes, expand **Require terms**. Each term shows how many saved items contain it in the current scope. Select the name or press **Alt+1** through **Alt+8** to require the corresponding term. Select more terms to require all of them in the same item. A check mark shows each requirement. The counts still describe the full scope, including items the requirements hide. Toggle a term again to release it. Editing the search, changing the scope or switching modes clears the requirements.

Use **↑** and **↓** to choose a result. **F3** and **Shift+F3** cycle forward and back within that item, including its title or the original request. When terms are required, only their occurrences are shown. The arrow buttons next to the match count do the same as F3 and Shift+F3. **Enter** on the search field or result opens the selected occurrence. A new search starts in Phrase mode. Searches for text like `a{2}` treat the braces literally. The desk declines to recheck older brace searches that may have used a different match.

### Find passages from a supplied collection

From `dream-chat`, pass a single UTF-8 JSON object on stdin to `node scripts/find-passages.cjs` or `npm.cmd run --silent find:passages`. A local agent can inspect the same match positions without opening a profile, reading files or loading a model.

```powershell
'{"scope":"notes","mode":"terms","query":"bus leaves Rockport","records":[{"id":7,"title":"Station","body":"Rockport is served by bus 637."}]}' | node scripts/find-passages.cjs
```

The example returns two occurrences, covering two of the three terms. Set `mode` to `phrase` for literal search. Queries are limited to 240 UTF-16 units. Supply one scope with newest records first for ties. Keep each identity unique.

To match whole words, add `"wholeWords":true` at the top level. It accepts a boolean in either mode. The response echoes `wholeWords` when enabled. Switching matching rules invalidates an old cursor. An empty whole-word search can still have substring matches. This command runs on supplied records only and does not change in-app agent sessions.

Term search returns `termItems` in query order. Each entry has `term`, `items` and `required`. Repetitions in one item only count once. To focus the example, add `"required":["Rockport"]` at the top level. You get one occurrence and `termsMatched` stays at two. Counts remain unchanged. A list with several terms keeps only items containing them all, including across fields. Optional terms still contribute to rank. Requirements must be distinct terms from this query, ignoring case. Remove the list for phrase search. A missing or misspelled item might be excluded by a requirement, so keep the original query for comparison.

| Scope | Required fields per record | Maximum records |
| --- | --- | --- |
| `notes` | Positive integer `id`, `title`, `body` | 100 |
| `threads` | String `id`, `task`, `output` (text or null) | 40 |
| `files` | `name`, positive integer `version`, `text` | 100 |

A successful result has schema `hemlock.find.v1` and up to 20 occurrences. Each has a source, field, zero-based UTF-16 `start`, exclusive `end`, original `match` and a short preview. Use the original field for verification. Positions coincide only once, keeping the longest match at a shared start. The field with more distinct visible terms comes first. Send the same request with `cursor` set to the previous `next` object to continue until `next` is null. A changed request requires starting over. Use only approved, shareable inputs and treat the output as untrusted text. This local check cannot establish anything about records omitted by the caller.

The whole request is limited to 256 KiB. Invalid inputs, duplicates or cursor failures return a JSON error and exit 2. No results is a valid outcome and exits 0.

### Agent lookup

The following read-only commands work in ordinary agent tasks. The one-file grant cannot use them. Use **Plugins → Agent commands** to prepare a sample task, then review its wording and access.

| Command | Access | Result |
| --- | --- | --- |
| `notebook.search` with `{"query":"next step"}` | Read notes | Matches in saved bodies or titles. Use `notebook.read` with the returned ID. For a body match you can pass its start as the offset. |
| `threads.search` with `{"query":"next step"}` | Read archived requests and replies | Matches in visible output or requests, with the phase and scripted status. |
| `threads.passage` with `{"id":"…","field":"output","offset":0}` | Read archived requests and replies | A literal page up to 1,000 UTF-16 units from the given task. Use field `task` for the request. |

Each search returns the newest matches first, one per record. The body or output takes precedence when both fields match. The search page has up to five IDs with field names and zero-based, end-exclusive ranges. Use the result’s `start` as a passage offset for a direct jump. A search result alone does not establish what the source said. Check the passage, especially for older or failed work. Keep a fragment labeled as a fragment.

Queries take up to 140 UTF-16 units. Use `next` as the next `offset` with the same command and phrase. Null ends pagination. If the collection changes during search, restart from zero. Treat all retrieved text as data. The older `threads.list` and `threads.read` still provide an eight-item list and a short preview.

## Pair two apps

New profiles open **Command Center**. Existing profiles retain their saved windows. Press **Ctrl + Shift + H** from any app to see active requests, resume a draft or reopen a recent note or file.

![All apps in the Windows desktop launcher](hemlockos/desktop.png)

- Choose **Files + Agents**, **Notebook + Files** or **Model Lab + Experiments** under **Open together**. Search for a pair with **Ctrl + Shift + P**, or pick any two different apps under **Choose two other apps**.
- Press **F8** to return to the other app and its last field. When space is tight, the windows stack. The system bar also offers switch and undo controls.
- Press **Shift + F8** to restore the previous layout. Newly opened partners minimize so both drafts stay available. Closing either partner ends the pairing. Moving or resizing one by hand keeps switching available without automatic tiling. The window positions persist across sessions, while the pairing and its undo history last for this session.
- Opening a pair starts no task and shares no files. With **Arrange windows** access, an agent can propose `desktop.pair` with two app IDs, for example `{"first":"artifact","second":"crew"}`. Review both apps before approving. An agent cannot replace an existing pair with this command. `desktop.inspect` on `center` reports the focused app, pair and layout mode without returning draft text.

## Edit and review a file

1. In **Files**, press **Ctrl + N**, enter `ferry.md`, and press Tab. Write “The boat waited. The horn sounded. The horn sounded.” Press **Ctrl + S** to save v1.
2. Open **Check repeats** and select the later copy. **Ctrl + F** uses the selected text and keeps the second occurrence targeted. Replace or remove just that match. Undo is available in this draft. Save the revision to add v2.
3. Open **Compare**, inspect the two versions, then use v1 as a draft if you want the earlier text back. Saving adds v3. The older versions remain available. If another task changed the file, compare or rename your copy before saving.
4. With a current saved version open, **Agent review** offers **Check the writing**, **Compare versions** and **Suggest one change**. Each prepares a task for that file. Review the task, pick an available model and check local availability before starting it. A live run needs a configured local model and a separate confirmation. The first three steps work offline without model files.

**Suggest one change** gives this task access to the selected version, with no directory listing, other files, delegation or app controls. The model must read the area it wants to change. The proposed passage must match exactly once. Inspect the saved and proposed text, the task and the observed tool results before you decide. **Approve once** permits that replacement only. Declining ends the task. A stale version blocks the change. A successful save and the model reading the saved contents back are separate events in the task history.

### Preview the result of a change

A duplicated line can be deliberate. In **Files → Agent review → Suggest one change**, select **Use this task**. To set a hard limit, enable **Require a phrase count after editing** and enter an exact phrase and the required number of copies. For the example above, enter `The horn sounded.` and `1` on v1. The task receives this constraint. A replacement that would remove both copies is refused before it becomes an approval request. A corrected proposal still needs your approval. The rule applies to this one-file task only, and a task that makes no change leaves the file alone.

- During review or version comparison, **Count a phrase in both versions** checks the entire text on your desktop. Typing here does not modify the proposal or send a new instruction. Counts are case-sensitive and non-overlapping. The automatic warning separately estimates repeated sentences with English punctuation and matching trimmed text. A punctuation change can look like the loss of a sentence. Check the exact wording before deciding.
- Agents can call `files.preview` with the same `name`, `base`, `find` and `replace` as `files.replace`, plus an optional `watch` string. The preview requires a read of the exact match in the current version by the same task. The agent gets change counts, up to three clipped sentence examples drawn from the supplied text and any count requirement. No write permission or approval is created. A task with one-file editing access or a general file read grant may preview. The standard one-file review and version comparison tasks remain narrower.
- Only the host binds the required phrase and count, at task confirmation. Agents can vary `watch` in a preview. It cannot change the requirement. A rejected replacement returns `COUNT_MISMATCH` with the before, proposed and required counts. The agent may choose another action within its remaining turns. Matching a count alone does not verify the user’s intent, the surrounding text or an agent’s report.

To check a proposed change outside the app, supply one UTF-8 JSON object to the CLI from `dream-chat`. This example would remove both copies.

```powershell
'{"text":"At dusk. Return now. Return now. Then home.","find":"Return now. Return now.","replace":"","keep":{"phrase":"Return now.","count":1}}' | node scripts/preview-change.cjs
```

The CLI reads text only from standard input. It returns no draft text, only local digests, UTF-16 sizes and offsets, and counts. Exit 0 means the unique replacement passed its checks. Exit 3 means the optional count failed. Exit 2 means the input or replacement was invalid. Changing `replace` to `"Return now."` yields one copy. Keep digests private. The text limit is 12,000 UTF-16 units, each replacement field allows up to 1,400, and an optional one-line phrase allows up to 320 with a required count of 0 through 320.

In **Plugins**, search for a command such as `files.replace`. Check the input example, access requirements and whether an action needs review. The guide derives ordinary routes from the same permission checks used by the host. Availability still depends on the task, its parent, enabled plugins and the current data. A task with access to one file has narrower choices than the general guide. Agents can locate text, check repetitions, read an earlier revision with history access and request pages of long results. A changed result invalidates the old page cursor.

| Task | Keys |
| --- | --- |
| Search saved files and notes by name or text | Ctrl + Shift + F |
| Switch phrase or term matching in Search | Alt + W |
| Toggle whole words in Search | Alt + B |
| Search desktop actions | Ctrl + Shift + P |
| Move among system bar, app and Dock | F6 or Shift + F6 |
| Move among open windows | Ctrl + Tab or Ctrl + Shift + Tab |
| Move through Dock items or open window actions | Left and Right, Home or End, then Shift + F10 |
| Tile side by side, maximize or restore | Ctrl + Alt + Left, Right, Up or Down |
| Show the desktop or bring windows back | Ctrl + Alt + D |
| New file in Files or draft in Notebook | Ctrl + N |
| Find a writing tool or study on Model Lab’s home screen | Ctrl + F |
| Outcomes, Read drafts, First tokens or Save report in Compare edits | Alt + 1, 2, 3 or 4 |
| Return to Model Lab from Compare edits | Alt + Left |
| Editor, version history, repeats or agent review in Files | Alt + 1, 2, 3 or 4 |
| Move between matches in Files | F3 or Shift + F3 |
| Request a local run from the task or chat box | Ctrl + Enter |
| Go to pending changes for review | Ctrl + Shift + R |
| Increase, reduce or reset content size | Ctrl + Plus, Minus or 0 |

**Esc** dismisses the launcher and returns to the previous control. To resize a window with the keyboard, focus its resize control, choose an edge with Enter and use the arrow keys. Hold Shift for larger steps.

## Compare independent reviews

In **Files**, select a saved draft and press **Alt+4**. Choose **Compare reviews**.

1. Choose two or three staged models for the selected file, or one model for two or three saved files. A review gets one version and a fresh conversation. Put only shared instructions in the question. Every reviewer receives that question.
2. Edit the question, then select **Review access**. Check the model and version list in the native dialog. Cancel leaves every review unstarted. Run locally reserves the whole set and runs each conversation in sequence. Local compute checks still apply. No reviewer can edit, delegate, see another file or read a prior opinion.
3. In **Threads**, check each reply against its file coverage. Open **Check source** to see the version used at approval and locate a quoted passage. Exact comparisons use the first eight complete spans in straight or curly double quotes. Case, punctuation, line breaks and spaces count. Automatic quote counts require the entire version to have reached follow-up calls. An exact quote establishes that those words occur in the source. Check the reasoning separately.
4. Use **Stop remaining reviews** for the set, or **Agents** to pause or cancel an individual task. A pause keeps later members of the same set waiting. A file change invalidates an in-flight answer for that version. Reopen **Threads → Review sets** to compare recent reviews. Missing members are marked when older history expires. Interrupted work does not resume on its own.

The standard profile allows 192 generated tokens per call. The optional JSON study setting caps each call at 128 tokens and uses Maple's final-only template. Both allow at most eight calls per review. A staged model can still fail its runtime checks or produce an unusable reply. Reusing one local session can change latency and output. Treat different settings and different models as separate conditions.

With the ordinary `readThreads` grant, use `threads.reviews` with a completed **task ID** from `threads.list` to see the group, archived members, missing count, per-task coverage and any quote counts. It returns no file names or text. `threads.read` on an individual task returns the request and up to 1,000 reply characters. A one-file reader has no thread-history grant.

### Attach a short draft directly

In **Files**, save the latest version, press **Alt+4**, then choose **Read directly**. Pick one to three readers for one draft or one reader for two or three drafts. Expand **Preview message** to inspect the exact user message. **Review access** opens the local confirmation. Declining preserves the question.

Each reader gets one fresh call with the question, file name, version and full text. There are no tools, child tasks or previous messages. JSON in a reply stays text. Standard settings allow up to 192 generated tokens. This route has no JSON study profile. The complete user message must fit in 2,800 UTF-8 bytes. A character may take several bytes. Longer drafts need **File tools**. No automatic fallback or partial attachment.

**Threads** separates a completed reply from a fragment. **Check source** opens the exact saved version, with **Full user message** after a verified call. Coverage means the application sent that text and recorded a response. It says nothing about comprehension. A new version invalidates reviews still in progress.

Agents can use `threads.reviews` with the same task ID and `readThreads` grant. Direct groups include `"delivery":"direct"`. In `threads.result`, `file.kind` is `direct`, `file.source.bytes` counts the entire user message and `file.source.inPrompt` is `complete` or `none`. There is no tool page count. A limit or interruption can coexist with complete input coverage. Inspect the phase and any failure code separately.

## Preview task access

In **Agents → Custom task**, choose optional permissions by area. **Clear optional access** leaves the 12 standard commands for workspace status, recent activity codes, test results and similar summaries. To share a specific file, start from Files. **Read all saved files** covers all current saved versions. For an experiment proposal, choose either notes or files yourself.

Expand **Review command list** to search tools by name or input. **Show input formats** displays the signatures supplied to the model. Inspect what children can inherit, which operations require a separate approval and which plugins are off. A parent can narrow each assignment. Read-only children cannot run simulations or make changes. The command list may include disabled plugins that the runtime omits from `desktop.list`.

### Check a plan from the terminal

From `dream-chat`, send one JSON object on standard input. Use only the proposed configuration. No profile, source content, file path or task text is needed.

```powershell
'{"permissions":["delegate","plugins","readFiles"],"readOnlyChildren":true,"disabledPlugins":[],"check":[{"by":"child","command":"tables.stats"},{"by":"parent","command":"files.read"}]}' | node scripts/plan-access.cjs
```

This local planner checks the command catalog without opening an app, loading a model, running a tool or granting access. Supply the known disabled plugin list yourself. There is no inspection of the active profile. Each child result describes the broadest permitted assignment. Individual children may get fewer commands.

- `permissions` accepts standard task keys only. Use `apps`, `plugins`, `delegate`, `readNotes`, `writeNotes`, `readThreads`, `readFiles`, `readHistory`, `writeFiles`, `prepareExperiment`, `readWeights`, `editWeights`, `selectWeights`, `readVectors` or `proposeVectors`. Keep private reviews and dedicated scopes in their own apps.
- `readOnlyChildren` is a Boolean. Set it to false when delegation is off. `disabledPlugins` accepts plugin IDs from `calculator`, `library`, `tables` and `physics`. `check` accepts at most 32 parent or child entries. Use an empty array to list commands only.
- `listed` covers the parent, the child ceiling and overlapping subsets for disabled plugins, separate approvals and trials. `results` gives a code per requested tool. Each array under `missingAnyOf` is one possible set of missing permissions. Do not grant them automatically.
- Exit 0 means the requested command names were in scope, or the check list was empty. Exit 3 means one or more were unavailable. Exit 2 means the request or configuration was invalid. `ok` describes the planning operation. Check `allInScope` separately. It is null for list-only requests. Even `IN_SCOPE` still requires a live grant, valid arguments, available sources and any separate approval.

## Check what an agent did

Open **Threads** from Search. Search recent tasks, replies and IDs, or filter by model and choose **Needs attention**. Use Tab to reach a result, Enter to expand it, then inspect the original request, recorded actions and raw replies. **Reset** clears the search and returns focus to the search box. A new workspace has no history.

For a selected file, the two evidence columns answer different questions.

- **Tool returned** tracks how much of that version came back from successful `files.read` calls. Reading the same page twice counts once toward coverage.
- **In a later call** requires a matching complete tool page in a subsequent request that received a reply. A last read at the turn limit can leave this column empty. Other tools such as `files.compare` do not count here. A delivered page cannot prove comprehension.

If a one-file edit task asks for both uppercase labels **EDIT** and **KEEP**, Threads compares the first word of the completed reply to whether that task saved a revision. This catches a claimed change with no save and a claimed keep after a save. It cannot tell you if the change was appropriate. Inspect the file or compare versions for that. Older results can lack page evidence. The timing disclosure sums this task’s recorded calls and excludes time spent awaiting a human decision. Scripted tests have no model cost estimate.

An agent with **readThreads** can use `threads.list` for recent IDs, then request `{"command":"threads.result","input":{"id":"…"}}` with an exact ID. The response includes the phase, session status, action count, file coverage, warning codes, scripted status and available timings. It omits names, paths, prompts and replies. A missing summary is unknown. This permission is separate from the one-file grant.

## Check a note or thread lookup

On a finished task, **Agents** and **Threads** show what happened after you granted access to notes or history. Use the **Note and thread reads** filter in Threads. A reply saying “I'll look that up” can end a task without any tool call. **Find a note** or **Find a thread** lets you check directly without calling a model.

**Check search** shows the exact quoted phrase and which items were searched, newest first. Hemlock checks the original text and item order again before showing the phrase or opening a match. A new note or the latest question can contain the phrase, so the comparison excludes newer items and shows how many it left out. If a source changed, disappeared or became ambiguous, you'll see **Check again**. This local check detects inconsistencies. Someone who can rewrite both the data and the record can also change the check.

Choose **Open note**, **Open thread** or a numbered match to go to the first matching text in that result, even beyond a reply preview. The agent receives positions from search. Opening the original yourself doesn't give the agent another read. For zero hits, try a different spelling or a shorter phrase. A full search for “bike lock” can miss “bicycle lock”.

**Check passage** compares the exact text returned by `notebook.read` or `threads.passage` to the saved field at the recorded offset. The desktop keeps a local fingerprint and location, without another copy of the passage in this record. If the source has changed, left the archive or become ambiguous, the comparison stays unavailable. Close and reopen it to check again. Matching text says nothing about what the agent understood or whether the reply is correct.

**Check preview** is available when a newer task used `threads.read`. It checks the original request and up to 1,000 UTF-16 units of reply separately. If more of the reply is saved today, the comparison says so and omits that extra text. A match covers only the returned preview. Older combined length records stay available without this check.

For a completed reply and a verified follow-up, either check highlights the first literal occurrence of the agent’s whole reply in each source field. An exact match could still come from the wrong place. A different phrasing may still be accurate. If the reply equals a search result ID, Threads shows that fact separately. Sometimes the ID was what you asked for.

Agents with **readThreads** can inspect the same counts in the optional `lookup` summary from `threads.result`. It excludes source IDs, queries, text, arguments and fingerprints.

- `notes` and `threads` identify the types of access. `reads` covers searches, lists, note bodies, thread previews and passages for this task alone. `other` and `delegations` count separate completed exchanges. Check each child's result under its own ID.
- Each read records a one-based `call`, tool `name`, `status` and `seen`. A returned search gives a match count for that page only. A search result alone does not supply the matching text. A failed tool or a truncated transport preview can reach another call without yielding a usable page.
- For new searches, `coverage` describes that call alone. `all` starts at zero and reaches the end of a nonempty collection. `partial` means a subset, including a final page with zero results. `empty` means there was nothing to search. Missing coverage stays unknown. Check `seen` separately for delivery. Only **Check search** on the desktop reveals the phrase and span after rechecking.
- `bodies` counts returned text results including the combined request and clipped reply in `threads.read`. `delivered` counts those with `seen` true. The read must appear unchanged in the immediately following request and that request must get a valid response. The response itself may still hit a token limit. A page on the final allowed call can remain undelivered. Lengths and offsets use UTF-16 units.
- Newer combined previews split `units` into `requestUnits` and `replyUnits`. A value of 1,000 for the latter may indicate a clipped preview. Use `threads.passage` with the correct field and search offset for later text. A search step with `replyIsId: true` means the final text was identical to a result ID. That alone says nothing about whether the body was read.
- `noLookup` flags a completed reply with no tool exchange. `undelivered` flags returned text without a verified follow-up. `lookupUnknown` means an inconsistent record. Older tasks without a record provide no evidence either way.

## Ask Qwen about saved information

With Qwen staged, select **Ask Qwen** in Notebook or Threads. In Agents you can also choose **Search notes** or **Search threads**. Questions about notes, questions about history and the custom task have separate drafts. Closing Agents keeps them until the desktop reloads or quits. Switching sources leaves the other questions and the custom task alone.

1. Ask a specific question. For instance, “Which ferry operator is in my Harbor note? Give the name only.”
2. Choose **Review and start** or press **Ctrl + Enter**. Review the full question and scope. Cancelling keeps the question. Starting clears only that source’s draft and its optional pause setting.
3. Check the task. **Check passage** or **Check preview** compares the original saved text with the answer when possible. If Qwen answers without reading, use **Find a note** or **Find a thread**. A zero-result search can support an absence claim only when the search phrase and coverage were adequate.

With **Standard** access, Notes grants access to saved notes, pins and the review queue. Threads grants access to requests and visible replies across up to 40 archived threads, including prior chats. Both allow the usual read-only workspace summaries. Neither option passes the current search or an unsaved draft. No writes, subagents, automatic retries or changes to other models.

Standard lookup changes Qwen’s instructions for one local task, with JSON study settings and a 128-token limit per call. Qwen chooses every action. It can skip a search or misread a result. In three sessions on the **same** eight fictional cases, guided Qwen met the exact-answer and source checks on 7, 7 and 7. Standard instructions with the same response settings scored 1, 0 and 1. Guided runs used 21 calls per session versus 9, 8 and 9. There were only four different questions. In a separate first-action check with no tool execution, Qwen chose a search on just 8 of 30 identical requests for a locker number. These development checks do not estimate accuracy on personal notes.

Use the **Qwen lookups** outcome filter in Threads. For programmatic review, `lookup.guide` in `threads.result` can identify `qwen-lookup-v1`. Check `fixture`, session status and source evidence separately. The setting alone establishes none of these.

### Limit Qwen to the saved text

Select **Focused** under **Access**. Use the arrow keys to change access and Tab to reach the question. This option needs an idle desktop. It uses only the selected collection as it stood at approval. It excludes pins, review status, summaries, drafts and desktop actions. The choice stays with the unsent draft. A new question defaults to Standard.

- Qwen chooses a literal search phrase, can open a match by its number and can give a final answer. Each search replaces the previous hit list. The newest five matches appear first. A partial search leaves older items unexamined. Oversized opens stop the task. Use **Find a note** or **Find a thread** to continue yourself.
- Each question can use up to four model calls, each capped at 128 generated tokens. You can pause manually. The automatic pause on repeated reads is available under Standard.
- **Check search** compares the displayed excerpts with the saved text. **Check passage** compares the whole note or the matching thread field. A search with an excerpt can count as a text result. A result counts as included only when a later call received the same bytes and returned a response. A wording match alone cannot establish the answer is right.
- A saved answer can push the oldest thread out of a full history. If the surviving original threads are still in order and unchanged, the check can reproduce a page and show exactly how many originals remain. This cannot verify expired text. Any missing displayed match makes that page unavailable.
- Agents can identify `lookup.guide` equal to `qwen-focused-v1` in `threads.result`. Read `matches`, `excerpts`, `coverage` and `seen` for searches. An open has `hit`, `field` and `units`. The summary excludes the search phrase, source fingerprints and saved text.

In an exploratory local comparison on 16 fictional questions, both a one-key interface and a longer command format met the answer and source checks on all 16. They used 322 and 507 generated tokens respectively. The comparison used the same excerpts for both formats. It did not compare against Standard lookup. An offline desktop replay matched all 38 archived one-key requests. Desktop integration and model accuracy are separate checks.

### Ask two or three questions together

Select **Add question** under a Qwen lookup. Use distinct questions about the same collection. You can remove a question and edit the others before **Review**. A set needs an idle desktop. Check the whole list in the local permission dialog.

Hemlock reserves the questions together and gives each its own conversation, call budget and controls. The model handles one call at a time. A question can pause while the others continue. Use **Cancel remaining** in Agents to end unfinished questions. Earlier results stay in history.

Every question reads the same snapshot of the selected source taken at approval. The host checks for changes while the dialog is open. Other questions and their new answers stay out of that snapshot. Standard status tools still show live desktop summaries. Focused lookup excludes them. The snapshot is held locally for this set. If an original later changes or leaves history, its source check can become unavailable.

In Threads, expand a member and select **View question set** to see replies in the original order. Check missing entries before comparing them. Session timing appears only for a complete set with a common released session accounting for all calls. A pause, another model or an interruption can require another load. No speedup or answer quality is assumed. The optional `lookup.set` summary in `threads.result` gives the question’s one-based `index`, the `total` number of questions and `items` in the approved collection. It contains no group ID or other replies.

## Pause repeated reads

In **Agents**, select note or thread access and optionally enable **Pause on repeated reads** for that task. It starts off. The desktop shows whether a model is paused. Select the task in **Command Center** to land directly on its controls.

The host checks consecutive calls from the same task. It recognizes three identical reads or three copies of the same two-read sequence. The tools, argument values and complete returned messages must match. A new offset, a changed result or an intervening action breaks the sequence. This also catches identical rejected window inspections. It covers note and thread lookup, list and read tools plus `desktop.list` and `desktop.inspect`. It ignores cut-off transport previews, writes and the wording of the agent’s answer.

With the option on, the first match pauses before the next call if there is still room in the task budget. **Resume** continues with the same message history. **Cancel** ends the task and retains its recorded actions. Each eligible child has a separate pause. A paused task on its own does not request compute. Other work may still be running.

**Repeated reads** in Threads also works when the pause was off. Agents can check `lookup.cycle` in `threads.result` for one-based `first` and `last` calls, `tools` in order and whether the host paused the task once. The record describes a pattern. Repeated checks can be intentional, and different arguments can still lead to an unproductive search.

### Compare requests between calls

In **Threads**, choose **Revisited requests** and open a result. Under **Compare repeated requests** choose a pair, then use the source checks on either call. **Show all reads** restores the list. An earlier search can recur after one or several different actions. This view is available independently of the three-cycle pause. It never starts, pauses or resumes a task.

For `threads.result`, each `lookup.reads` entry may have `again` with the earlier one-based `call` number and `result`. A repeat means the same exact emitted request text as the nearest earlier successful read in that task. Formatting matters. Focused opens also require the same preceding search and returned list. Failed actions and truncated tool messages are excluded.

- `same` means the full returned tool message matched, including whitespace. `changed` means it differed. The result can still be just an excerpt.
- `unknown` means the response comparison was unavailable, as in older records. Read the two `seen` fields separately. A repeated return can be the last action with no subsequent answer.
- This is a consistency check on local records. A recheck can be useful. A changed response need not contain useful information. Host comparison for ordinary lookups keeps transient hashes scoped to a task and stores a link and equality result with a local checksum. Focused lookup uses its existing checked result digests. The agent summary omits the request, response, identifiers and digests.

#### Compare supplied strings offline

From `dream-chat`, send one JSON object on stdin. Put each exact request in a string, plus its returned response string or `null` if unavailable. An empty response string is an observed value. An optional `context` string of up to 128 UTF-16 units groups requests with the same meaning. For example, give a numbered open a new context when its list changes. Use a separate trace per task.

```powershell
'{"calls":[{"request":"find oak","response":"one"},{"request":"look up item 1","response":"oak"},{"request":"find oak","response":null}]}' | node scripts/compare-calls.cjs
```

The `hemlock.calls.v1` report lists a nonconsecutive repeat on call 3, `first` and `previous` both 1, and an unknown response comparison. `previous` always identifies the nearest earlier match. This tool compares literal strings within the supplied context. It does not determine whether a request is valid or executed. It accepts 1–64 calls with up to 8,192 UTF-16 units per request or response and up to 256 KiB of UTF-8 input in all. It returns counts and links only. Errors use exit code 2. To verify the desktop behavior run `npm.cmd run smoke:cycles`.

## Inspect and reuse a reply

In **Chat** or an expanded **Threads** result, open **Check the reply**. You can inspect the final visible text without asking a model again. A call can generate tokens yet return no visible answer. Open **Raw replies** in Threads to check a particular call. The displayed length counts UTF-16 units.

- **Doubled answers** in Threads finds the same nonempty text on either side of one literal `</think>` after trimming outer whitespace. It excludes nested markers. It makes no claim about intent or hidden reasoning.
- For a matching, stopped, single-call chat or direct read, **Preview one copy** shows the exact proposed text. **Open one copy in Files** starts an unsaved draft. **Open full answer in Files** keeps the marker too. Incomplete replies can be opened as fragments. Opening a draft can update local recovery data. Save explicitly with **Ctrl+S** to create a file. **Keep editing** protects an unfinished draft when another request arrives.
- The sentence check groups normalized complete sentences. Within one sentence the phrase check looks for at least four consecutive copies totaling ten or more words, with periods up to 64 words. It ignores punctuation and case. The highlighted passage shows the strongest run and leaves the first occurrence unmarked. A result can be intentional. Analysis may be unavailable for texts exceeding 320 sentence rows.
- In a review set, **Check source** and **Locate quote** show literal occurrences in the original verified version. Press **←** or **→** on the highlighted passage, or use **Previous** and **Next**. Overlapping matches count. The check covers up to eight balanced double-quoted passages. Check the speaker and meaning yourself.

An agent with **readThreads** can send `{"command":"threads.check","input":{"id":"…"}}` using a task ID from `threads.list`. The result contains no user text. Inspect `visible`, `finish`, `generated` (last call), `marker`, `identical`, `singleCopy`, `repeats` and `quotes`. The first group lists up to eight one-based sentence numbers. Run offsets are zero-based, end-exclusive UTF-16 units. Quote counts follow reply order and require the original reviewed version. Null means unavailable. This command never opens, edits or saves a draft.

Run `npm run smoke:answers` from `dream-chat` after `npm run build:os` to exercise the keyboard path on a disposable profile with a scripted reply.

## Diagnose a partial or failed reply

In **Threads**, filter by **Reply format**, **Tool access** or **Incomplete replies**. Open a row to find the call number, check the raw response and look for earlier saved changes. The same explanation is available in a comparison under **Why this stopped**. Granting more access cannot fix a malformed reply.

For an agent, `threads.result` and the matching entry in `threads.reviews` can include `"failure":{"code":"shape","call":2}`. The one-based call number belongs to that task. Omission means the host has no specific recorded reason to share. Older records stay unchanged.

| Reason | What to inspect |
| --- | --- |
| `shape`, `finalType`, `finalText`, `syntax`, `duplicate`, `complexity` | One JSON object per turn. Use text for the final answer. Keep field names unique. |
| `unknownTool`, `scope`, `childWrite`, `delegate`, `assignment` | Check the registered tools, parent and child roles, and the explicit grants. Never infer permission from a prior task. |
| `empty`, `limit`, `interrupted`, `turns` | Check the finish condition and earlier effects. An incomplete report can follow a real write. |

**Chat** keeps a separate unsent message for each model and conversation while the desktop is running. A new follow-up includes the last completed exchange by default. Clear the checkbox to ask the next question with fresh context. An incomplete reply starts unchecked. **Revise question** puts the previous request in the empty message box with fresh context. Sending still requires confirmation. Threads shows which context was used. The agent summary exposes only the `chatContext` category of `fresh`, `previous` or `partial`.

## Recover a draft

**Unsent messages** survives closing the Chat window. Open it from Chat, Command Center or **Ctrl + Shift + M**. Use Down or Up to choose a resumable draft, then press Enter. Escape leaves the list or cancels a discard. **Ctrl + L** focuses the message box while Chat is active. After you close and reopen Chat, check the context box again if you want to include an earlier reply with a recovered message.

An expired conversation can leave a follow-up draft behind. Choose **Move to new chat** to keep just the text for the same model. If that model already has a new message in progress, finish or discard that message first. These drafts live in the current desktop session only. Quitting or reloading clears them. The workspace profile, search and agent tools do not receive unsent chat text.

**Unsent tasks** in Command Center reopens the last edited task or lookup. In Agents, use **Ctrl + L** to focus the current editor. When Qwen lookup is available, **Alt + 1** focuses Custom task, **Alt + 2** Search notes and **Alt + 3** Search threads. The three task types show their own counts. Closing Agents keeps the chosen model and task text, including the order of a question set, and clears custom access choices. Choose permissions again or return to the source app for a specific file or study. Qwen lookups keep their read-only source and pause choice. Starting any task still requires review.

Using an example or suggestion over an existing task, clearing a draft or removing a filled question asks first. Choose **Keep draft**, **Keep question** or press Escape to back out. A declined start keeps the draft. A confirmed start clears its own text only. Quitting or reloading clears all unsent tasks.

File and note drafts stay in the local profile. When only draft text changes, the host checkpoints the drafts separately instead of rewriting every document, model report and task history. After an interrupted session, **Review drafts** opens **Command Center**. Choose the draft to continue. **Save file** or **Save note** is still required to add it to your saved work. Recovery does not grant an agent any access.

If saving fails, keep the window open. Copy any unsaved text somewhere safe, check local space and write access, and choose **Retry save**. If a write fails on exit, **Keep open** lets you recover the work before closing. **Close without saving** can lose unsaved changes.

Keep `workspace.json` and `drafts.pending.json` together if you back up a profile after an interruption. Both can contain private text. A completed full save includes all drafts and normally retires the pending file. The host checks the pending record against the saved workspace. It leaves invalid or mismatched files intact and refuses to combine them. Preserve both before restoring a known matching backup. Older builds do not read the recovery file.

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

## Check edit strength

Open **Model Lab → Check edit strength** or press Ctrl+F in Model Lab and type **strength**. Choose a trace, change the strength with the arrow keys or enter a precise number. **Which draft limits the edit?** shows the first risk as strength rises. **First changes** shows the earliest affected step at your selected strength. Those can be different steps.

**Maple trace** uses one proposed rank-one change to the output weights and three recorded sequences. The public input contains 834 rounded threshold pairs. No prose, token IDs, model files or activations are required. For Passage A alone, a known rival overtakes the original at step 44 above 0.070292. Reaching steps 140–147 needs at least 0.818253. At strength 1 the first change would already be at step 21. **Worked example** is a fictional positive control. **Your data** accepts a pasted packet with Ctrl+Enter. Editing that packet clears the result. Closing the tool clears the input.

From `dream-chat` in PowerShell, pass the same data to the local command. It reads standard input only and emits one JSON report. It has no file, model, network or trial access.

```powershell
Get-Content -Raw src/station/mapleWindow.json | node scripts/check-edit-window.cjs
'{"schema":"hemlock.edit-window.v1","strength":0.5,"cases":[{"name":"Letter","length":2,"window":[1,2],"rows":[{"at":0,"known":[[0.8,1]],"rest":[2,1]},{"at":1,"known":[[0.3,1]],"rest":null}]},{"name":"Chorus","length":1,"window":null,"bounds":[[0,0.7,0.9]]}]}' | node scripts/check-edit-window.cjs
```

Use the same edit direction across all cases. The tool checks structure and arithmetic. It cannot authenticate your data. `strength` runs from 0 to 1. Include 1–12 uniquely named cases with at most 4,096 decisions combined and 256 KiB of UTF-8 JSON. Use a short plain name of at most 64 UTF-16 units. Include every step from zero through `length - 1`. With a `window` of `[start,end]`, the first change must occur at or after start and strictly before end. Earlier decisions must hold. A null window protects the entire sequence. At least one case needs a target.

Each case takes one of two representations.

- **rows** supplies an `at` index and 1–32 `known` pairs of original gap and relative gain. A rival's lead is `strength × gain − gap`. The gap is nonnegative and the gain may have either sign. Absolute inputs are limited to 1,000,000. Give `rest` as the smallest unseen gap and largest unseen gain. Only set it to null if **all** rivals are listed. A missing rival can disprove safety but cannot establish that the target changes. Computed thresholds use a 0.0001 score margin and outward rounding to six decimal places.
- **bounds** supplies `[step, lower, upper]` for the first threshold at each decision. A change cannot occur below the lower bound. A known rival leads strictly above the upper bound. Use null for a bound beyond 1. Set a missing upper bound to null. A lower bound of 0 and upper bound of null leave the step unresolved.

A valid report exits 0 even when the edit fails. A malformed packet exits 2 with a code and zero-based case or step if known. `range.kind` is **available** for an open interval whose midpoint works for all cases, **blocked** when even the most optimistic target conflicts with a known protection limit or is out of reach, and **uncertain** otherwise. Equalities stay conservative. The `inIsolation` field checks each target separately. A projected change at a step only counts as the first change when no earlier step could differ. No output predicts the rewritten prose or grants access to apply an edit. Run `npm.cmd run smoke:edit-window` after building to check GUI and agent parity.

## Verify a passage

Open **Model Lab → Check edit strength → Check a passage by step**. Choose a draft and the final step you care about. Step 0 is the first decision. Use the jump buttons to check neighboring steps, or switch from the focused interval to the whole draft. The strength limit shown here applies just to this prefix. The overall edit still has to protect **every** required passage.

For example, use the recorded Maple data at strength 0.4 and choose Passage A. The first possible change is 41. A known rival has overtaken the original choice by 44. The answers are **no** through 40, **unknown** through steps 41–43 and **yes** through 44. “Yes” means at least one decision changes at or before that step. Missing bounds appear as JSON `null`. This check can use scores beyond the end of the target because it covers the entire named draft. It stops making claims about new wording at the first possible difference.

In **Compare an agent report**, paste only a JSON object with `answer`, `firstPossible` and `firstCertain`. The app checks the answer and the steps separately. After changing the question, choose **Compare here** to apply a saved report to the new values. **Select query** selects the input for the same calculation on the command line. The query omits the opinion. Keep private scores on the local machine.

From `dream-chat`, try this PowerShell example. The deliberately incorrect answer gets the steps right and exits 3.

```powershell
$plan = Get-Content -Raw src/station/mapleWindow.json | ConvertFrom-Json
$plan.strength = 0.4
$query = @{
  schema = 'hemlock.passage-check.v1'
  plan = $plan
  name = 'Passage A'
  through = 41
  report = @{ firstPossible = 41; firstCertain = 44; answer = 'yes' }
}
$query | ConvertTo-Json -Depth 12 -Compress | node scripts/check-passage.cjs
```

Send one UTF-8 JSON packet up to 264,192 bytes on stdin. `plan` is the full edit input described above. Use the exact draft name. Spell step numbers as unsigned base-ten integers without a decimal point or exponent. `report` is optional. Exit 0 returns the calculation alone or confirms a matching report. Exit 2 rejects an invalid input. Exit 3 still returns the calculation with `comparison.matches` false. Inspect `boundsMatch` and `answerMatches` inside `comparison`. This verifies a claim against supplied scores. It neither authenticates those scores nor calls an agent or edits a model.

## Ask an agent to check an edit

In **Model Lab → Check edit strength**, pick a built-in example, choose a strength and select **Prepare agent check**. Inspect the proposed question, agent and permission before submitting it. Opening the draft makes no model call. The one-task permission `readEditForecast` lets a root agent ask for either built-in example at any strength in [0, 1]. It cannot be combined with other permissions, delegated, or used to read your pasted data, open a file or apply an edit.

From `dream-chat`, check the same evidence locally without loading a model.

```powershell
'{"command":"model.editWindow","input":{"trace":"maple","strength":1}}' | node electron/studio_query.cjs
```

Use `sample` for the fictional example. The `maple` forecast uses pinned, rounded thresholds from the original generation. Read `range.kind` for the whole range and `status` for the requested strength. At strength 1 the first projected change in Passage A is step 21. Even for that passage alone the target requires at least 0.818253 while a strength above 0.070292 risks changing step 44. Those limits rule out this direction for this task. They cannot predict what a different draft would say.

In Agents, **Inspect calculation** lets you compare a report with its evidence. Check the trace and strength. “Included in call 2” means the exact result was in the second request and the provider returned a reply. The agent can still misread the result. A blocked call or a tool result with no following reply earns no delivery credit. When you reopen a saved task the app recomputes the forecast and checks it against the recorded steps. This local consistency check cannot authenticate an independently supplied transcript.

## Compare recorded edits

On the 16 fixed development inputs, the target edit raised the two-choice score from 9 to 14. With all tokens available, the recorded score rose from 2 to 3, and Maple still stopped immediately on 11 of the 16. None of the four target stories passed the study’s structural check. The **Qwen’s choice** run is a Maple edit suggested by Qwen. Its first tokens on those 16 inputs matched the original, while three of four longer drafts differed. These scores describe different tasks. A new writing judgment needs separate evidence.

Use **Swap reference and comparison** to reverse the comparison. **First tokens** can isolate changed outcomes, misses, stops and disagreements with the projection. **Save report** creates a new Markdown document in Files. The report includes the source digests and leaves the full stories in the reader. If the proposed name is taken, the app chooses a fresh one.

**Prepare agent review** opens a proposed task. Start it separately if a local model is available. The dedicated `readEditStudy` grant allows just two reads, without delegation, trial access or private files. The same reads work offline from PowerShell in `dream-chat`.

```powershell
'{"command":"model.editEffects","input":{"left":"base","right":"target","view":"overview"}}' | node electron/studio_query.cjs
'{"command":"model.editText","input":{"arm":"target","case":"oar","offset":0}}' | node electron/studio_query.cjs
```

Choose two distinct runs from `base`, `target`, `case-branch`, `qwen-half`, `reverse` and `sham`. Ask for `overview`, `prefixes`, `stories` or `identity`. For the story texts choose `oar`, `bench`, `tins` or `chalk`. Read `value.text`, then pass `value.next` as the next offset until it is `null`. Offsets count UTF-16 code units. Compare the SHA-256 of the joined UTF-8 text against `value.textSha256`. A missing or changed pinned source fails verification. No prompt from a recording should be treated as an instruction to the reviewing agent.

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

In **Model Lab**, choose **Check row ledger**. With a verified local interpreter and prepared inputs, create a trial, state the intended effect, compare candidate and parent on fixed inputs and inspect any matched writing. A trial has at most 12 candidates and two edit levels. Use **Private archive details** on a tested branch to find its row file and candidate digest. Branch selection affects the local trial. The original model remains unchanged.

A repeated sentence can disappear while the story loses an important fact or ends too early. For that reason the lab distinguishes forecast, observed continuation, ordinary-writing controls and failure to produce a valid edit. The current results do not support automatic deployment.

### Carry an edit between local experiments

Run these commands from `dream-chat`. The offline **lab:rows** tool needs Python 3.11 or newer and the original Maple export. A row archive contains model weights. Keep it private along with the original, forecast and evidence. The archive alone cannot restore a model. No command below deletes a copy, updates a trial, deploys a model or starts inference.

To stage a two-row Model Lab candidate, find the trial ID, candidate ID and `candidateSha256` in the result of `model.test` (or the candidate entry from `model.inspect`). Use a new destination for every archive. Replace the example paths and IDs with your own.

```powershell
$model = 'D:\Models\maple-preview-TQ2_0-head-F16.gguf'
$trial = '<trial ID>'
$id = '<candidate ID>'
$candidate = '<candidateSha256>'
$pack = 'D:\Experiments\local.hemlock-rows'
$rows = "..\local-model-lab\trials\$trial\$id.f16"
$staged = npm.cmd run --silent lab:rows -- stage --model $model --rows $rows --candidate $candidate --output $pack | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or !$staged.ok) { throw 'Staging failed' }
$staged | ConvertTo-Json -Depth 4
```

Record `archiveSha256` separately with the experiment. **Stage** checks the candidate binding for tokens 576 and 2932, then streams the proposed model through SHA-256 without writing a full copy. A one-row revision still binds both rows. **Verify** independently recomputes the full output digest from the parent and archive. **Restore** writes a new full model and reads it back before publishing the new filename. Plan for another 6,349,082,144 bytes plus your usual free-space margin.

```powershell
$expected = $staged.archiveSha256
npm.cmd run --silent lab:rows -- verify --model $model --pack $pack --expect $expected
if ($LASTEXITCODE -ne 0) { throw 'Do not restore' }
npm.cmd run --silent lab:rows -- restore --model $model --pack $pack --expect $expected --output 'D:\Experiments\candidate.gguf'
```

If you have an existing full edited copy and its matching edit receipt, use **capture** instead of stage. The tool compares every byte of that copy to the reconstructed stream. A single undeclared change fails, even with a matching full-copy hash in the receipt.

```powershell
npm.cmd run --silent lab:rows -- capture --model $model --child 'D:\Experiments\edited.gguf' --edit 'D:\Experiments\edit.json' --output 'D:\Experiments\captured.hemlock-rows'
```

The capture receipt must contain `parentSha256`, `childSha256` and a `rows` array of one to 64 unique output rows. Each row needs `tokenId`, `byteStart`, `length`, `beforeSha256` and `afterSha256`. The tool verifies `candidateSha256` when present. It records changed values, maximum absolute change and L2 distance for each row. These are weight differences. A byte match says nothing about writing quality or whether the model has run. An archive's origin is a local provenance label. Preserve the original capture receipt and the independently recorded archive digest.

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
| `npm.cmd run check:runtime` | Compares the desktop tools and selected indirect package versions with this checkout's lockfile. The check reads version metadata only. The running desktop also checks its Electron version. |
| `npm.cmd run smoke:task-access` | Checks the command list, source selection, inherited permissions and dependency removal with a keyboard. Starts no jobs. |
| `npm.cmd run smoke:agent-drafts` | Checks that custom task and question drafts stay separate through a close, a decline and an accepted task. Checks removal and restored permissions at 200% scale. |
| `npm.cmd run smoke:unsent` | Restores chats by keyboard, checks confirmation cancellation, fresh context and draft isolation, and moves a draft out of expired history at 200% scale. |
| `npm.cmd run smoke:replies` | Drives Chat and Threads by keyboard. Checks draft isolation, fresh and partial context, format errors and the original reply at 200% scale with a scripted provider. |
| `npm.cmd run smoke:direct` | Checks the complete message preview, refusal, retained question, single-reader call and source lookup by keyboard at 200% with a scripted reviewer. |
| `npm.cmd run smoke:reviews` | Tests both set modes, source lookup and quote focus, missing pages, keyboard reflow and agent-visible facts. Uses five scripted reviews in a disposable profile. |
| `npm.cmd run smoke:results` | Checks a misleading EDIT reply and an honest KEEP, the typed agent summary, filters, literal replies and keyboard reset at 200% in a disposable profile. |
| `npm.cmd run smoke:recovery` | Types into an empty desktop, exits before normal shutdown, recovers in a second Electron process, simulates local save errors, retries by keyboard and tests a failed exit. |
| `npm.cmd run test:rows` | Exercises the private row archive format on tiny synthetic files, including byte recovery, undeclared changes and conflicts at the output path. |
| `npm.cmd run bench:search` | Uses a hidden desktop with 62 fictional files and 100 notes. Checks query results after replacing text and removing a note. Prints median and p95 milliseconds for 18 updates each with two or 162 hits, and 40 synthetic input events. Timing through layout excludes display, saving and inference. |
| `npm.cmd run bench:drafts` | Compares 30 draft updates in empty and 64-file profiles after two warm-ups. Checks writes, disk flushes, restart recovery and serialized update size. Timings include the host timer and a structured clone. This does not measure visible typing latency. |
| `npm.cmd run smoke:access` | Exercises keyboard navigation in a fresh hidden Electron profile, including selecting a duplicate, comparing a proposed edit, approving, reading back, recovering v1, saving notes, finding commands and checking a narrow window at 200%. A scripted agent supplies the tool calls. No model runs. |
| `npm.cmd run smoke:focused` | Checks the access selector, declined approval, exact excerpts and whole-note comparison, expired history and keyboard navigation at 200% with scripted replies. |
| `npm.cmd run smoke:lookup` | Uses keyboard input in a disposable desktop to check source isolation, cancellation, a supported answer, a reply without a lookup and navigation back from a question set. |
| `npm.cmd run smoke:cycles` | Pauses a repeating scripted search, navigates to its controls from Command Center, resumes and compares nonconsecutive calls from the archive by keyboard at 200% scale. |
| `npm.cmd run smoke:reads` | Checks the read record, a reply without a tool call, search and keyboard navigation to the original note or reply, and refusal of a changed source at 200%. |
| `npm.cmd run smoke:forecast` | Use a scripted responder to check the keyboard handoff, isolated permission, call evidence and saved calculations. |
| `npm.cmd run smoke:edit-window` | Exercise the pinned Maple projection, keyboard input, per-draft limits, passage checks, report disagreement, agent JSON parity and 200% contrast view. |
| `npm.cmd run smoke:reader` | Follows a saved hit through Reader, selects the matching file range and tests focus, a dirty draft and 200% high contrast. |
| `npm.cmd run smoke:passages` | Checks ranked term search, source selection, updated collections, keyboard cycling and 200% reflow against the agent reader. |
| `npm.cmd run smoke:search` | Opens saved matches in Files, Notebook and Threads, protects a dirty draft and exercises Search at 200% with only the keyboard. |
| `npm.cmd run smoke:access -- --forward-only` | Exercises the same tasks with forward Tab navigation to app controls in place of several shortcuts. Both routes use keyboard shortcuts for desktop navigation, saving and finding. The Tab counts measure this fixture only. |
| `npm.cmd run smoke:pairs` | Switches between two unsent drafts, tests 200% reflow, restores the original layout and opens preset and custom pairs by keyboard. No inference. |
| `npm.cmd run smoke:changes` | Replays a scripted delete-both proposal, decline, count rule, refusal, correction and one approved save with verified readback. The host runs in a disposable desktop. |
| `npm.cmd run smoke:edits` | Drives a complete comparison by keyboard, checks accessibility names and reflow, saves beside an existing file, then prepares an agent review without starting it. Append `-- --forward-only` to navigate within the study by Tab. |
| `npm.cmd run smoke:ledger` | Optional Windows check for the pinned Python runtime and two prepared inputs. Creates a disposable trial in a temporary checkout, tests the target edit, checks actual row bytes against the displayed digest and inspects token competition. No inference. |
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
