# Reviewing a local Qwen and Maple experiment

Open **Model Lab → Review inbox**. Use **Pinned study** for the original eight-case experiment. The inbox accepts one completed workstation report at a time. It is available without starting the model services.

For a **diagnose-first** result use **Open Windows operator → Verify a result**. Paste only the final intake line. Qwen’s screen, any editor response, intervention, blocked reasons and control evidence are reviewed together. Opening an intake requires the original local receipts. See the [operator guide](EXPERIMENT-OPERATOR.md) for the two scopes and live prerequisites.

The steps below apply to an existing, standalone v2 editor report. It contains no proof of an earlier screen. Its digest and internal consistency are checked without trusting the report to choose any files or commands.

## When you already have a result

1. Ask the workstation operator for the original successful terminal result through a trusted local channel. The final line from the v2 runner includes the transaction identifier in `result`, the relative report name in `report` and the exact report SHA-256 in `sha`.
2. Use **Choose file** to select that report. Keep its original bytes. Resaving JSON in an editor can change the hash even if it looks identical.
3. Paste the final runner line or its 64-character SHA-256. Press Enter or **Check and open**. The report fingerprint is separate from the earlier request fingerprint.
4. Read the outcome, then choose **Compare passages** or **Inspect calls**. Check the requested writing brief, both endings, legitimate refrains, calibration and private preservation separately. A held result needs investigation. A result awaiting prose review still requires a reader.
5. **Open another** adds a report to the same view. The selector keeps the six most recent distinct digests. **Forget** removes the selected report and **Clear all** removes all of them. Returning to Model Lab or closing the study clears the inbox. No source file changes.

A report from v1 may have only a separate inspection line containing the digest. In this case enter just the hash. Do not supply the receipt file, request file, training data or the eight-case archive. A failed check leaves the reading area empty. Recheck the original transaction before using the file. Generating a new expected hash from the suspect file defeats the independent comparison.

## Independent check for an existing v2 report

Use this command in the separate, reviewed **hemlock-editor-v2** folder. Supply the transaction ID and SHA-256 from the original terminal result. This reads the linked transaction and source records only.

```powershell
& 'C:\Python314\python.exe' -B .\receipt_check.py TRANSACTION_ID REPORT_SHA256
```

Stop on a failed check. Use **Model Lab → Try Qwen on Maple** for a new trial through the diagnosis-first operator. A direct editor experiment skips that screen.

## How to read the evidence

- **No valid decision** means the transcript contains no successful final decision. Invalid and unparsed attempts are preserved. A null submitted command has no literal model-generated text in this report.
- **Rejected** or **abstained** describes an explicit action by the reviewer. No replay or preservation comparison follows.
- **First change matched** requires the first generated ID difference at the chosen zero-based position and both forecast IDs matching the original and replay. A different earlier history can invalidate a seemingly correct later forecast.
- **Exact sentence copies** are independently counted from complete English sentences segmented in the desktop runtime. Edge whitespace is trimmed. Capitalization, punctuation and internal spacing remain significant. A requested refrain is counted too. The view shows the most frequently repeated complete sentence in each passage. An unfinished fragment is excluded.
- **Largest flag group** presents the runner's longestRun counter. This counts related warnings and may differ from actual sentence occurrences. Similar groups, warning counts, words, source pins and preservation summaries come from the report. No word count target is assumed to prove a good answer.
- **Hold** retains the runner’s mechanical warnings. A report may meet the exact first-token forecast and fail to finish or stop repeating. The reader never promotes, edits or deploys a model.

## Trust boundary

The operator chooses a local JSON file of at most 512 KiB in the desktop. IPC takes only the bytes and independently entered digest. Pasting a v2 terminal line extracts the digest and checks the supplied status. No path is opened from that text. The host checks the digest before parsing, validates the one-case schema, rechecks the decision against the latest accepted proposal and compares the observed generated IDs and declared hold flags. It checks supplied control summaries, without reloading private prompts or model files.

A digest match establishes identity of the bytes against the supplied value. It does not authenticate the operator, runner, hardware or model. The desktop cannot tell an authentic report from a fabricated, internally consistent one accompanied by an equally fabricated digest. Use the independent workstation verification for provenance.

The local view renders data as text. It never invokes report commands, exposes the report to a task, adds it to Notebook, persists it in the workspace or starts a job. The OS file chooser and clipboard can retain their usual local history. Clearing the view is not a forensic erase.
