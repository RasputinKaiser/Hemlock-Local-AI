# Letter workshop · 4.2

Open **Model Lab → Letter workshop**. Drafts compares any two recorded passages. The highlighted words are the literal suffix when the after-text starts with the before-text. Decisions separates Qwen’s assessment, initial order, free pilots and later choice. Rows puts the two investigator ablations next to the two workshop checks. Preflight tests a proposed span against an exact recorded position.

To review a proposal, open **Preflight**, choose **Cellar · original** and press **Check IDs**. The leading space in `" She"` is part of the evidence. It was already 2932 at position 182. Removing the space produces unknown tokenization. Switching to **Letter · active** checks a complete proposal against the recorded end at 74. This step never measures an edit or predicts its effect.

To hand a review to an agent, select exactly one evidence boundary and **Prepare task**. The Agents app displays the suggested task. Choose **Use this task** to stage it. No model starts until a separate start action, native approval and existing workstation admission. A parent may delegate to up to two children. Their access must match the parent’s read boundary. No other apps or editable surfaces are available in these tasks. Grant revocation and parent cancellation stop new reads. Use a fresh task per phase and do not include future answers in the assignment.

## Agent interface

Commands are ordinary `{"command":"model.bookBrief","input":{}}` envelopes. An actor receives only its authorized list. A host binds the live task object and a separately approved permission at admission. The general readWeights grant alone exposes none of these commands. A desktop operator can inspect the complete archive via the dedicated read-only UI. The renderer has no way to install a tokenizer, submit a digest, bind a reader to a live task, read control files, run an edit or change an active task's scope through this endpoint.

| Boundary | Permission | Last accessible evidence |
| --- | --- | --- |
| Plan only | readLetterPlan | Approved designs, conditional estimates, Qwen’s plan and quote lookup |
| Three pilots | readLetterPilots | Adds all three unassisted drafts, before the pick |
| Picker’s decision | readLetterPick | Adds the selection and reason |
| Verified replay | readLetterReplay | Adds the original qualification and its ablations |
| Investigator rows | readLetterRows | Adds the separate two-arm follow-up |
| Cellar | readCellarDraft | Only the original public token tape and the rejected proposed span |

| Command | Exact input | Output |
| --- | --- | --- |
| model.bookBrief | {} | Writer’s target, diagnosis, options and stage-specific outcomes |
| model.bookOption | {choice:0} | Desired target, forecast, candidate, projected earlier and calibration facts, available pilot outcome |
| model.bookSource | {quote:"four or more characters"} | Literal matches across visible drafts, UTF-16 offsets and active source check |
| model.bookCompare | {left:"active",right:"trial0"} | Counts, spans, common text prefix, excerpt and ID-stream equality |
| model.bookExcerpt | {source:"active",start:0} | At most 480 characters with next offset. Also request, diagnosis, planReason and pickReason when visible |
| model.bookCalls | {} | Qwen totals and status of each attempt through the permitted stage |
| model.bookProof | {} | Reproducible stage IDs, no private comparison material |
| model.bookContrast | {} | Original qualification, available from verified replay onward |
| model.bookInteraction | {} | Separate investigator comparison, only for investigator access |
| model.boundDraft | {start:179,count:8} | Up to 12 exact pieces, including whitespace and offered literal spans |
| model.spanPreflight | {targetIndex:182,text:" She"} | Complete proposed IDs, actual IDs through the available horizon, count of identical leading IDs and first difference |

The last two commands work on either the cellar or letter binding. For the letter, try start 69 with count 6, then index 74 with text `" I put it"`. Position counting starts at zero. The terminal marker 151645 appears in actual evidence only. On this recorded letter the actual comparison ends at EOS, so there is one actual ID against three proposed IDs.

**NO_NEW_CONTENT** blocks the whole proposal if all IDs are already present. An unchanged first token alone does not make the whole span a no-op. **UNBOUND_TEXT** means the exact supplied text and position lack verified tokenization. **INCOMPLETE_SUFFIX** indicates a clipped source without enough observed IDs. **DIFFERENT_IDS** establishes an ID difference only. The reply carries no authorization, model mutation, or claim of prose improvement.

The host-only helper `bindRecorded(bytes, independentlyVerifiedSha256)` in `electron/workshop/preflight.cjs` accepts separately pinned, trusted tokenization receipts. A binding identifies the model, tokenizer, full draft stream, exact index, proposed text, round-trip text and ID array. The host owns tokenizer provenance and exact context. This does not independently tokenize arbitrary input. The archive uses four real recorded pairs. The fresh-receipt helper has synthetic tests only, with no path, IPC or agent hook for supplying bytes.

## Evidence limits

The lookup is confined to one open letter and one rejected cellar incident. The opening decline in the cellar case is attributed to the operator’s account of the earlier raw reply. The stored measured proposal and NO_NEW_CONTENT are independently verified. Neither a live model trial nor improved agent performance is claimed for this desktop integration. All new commands are local read operations. The existing separately approved workstation operator remains unchanged in authority.
