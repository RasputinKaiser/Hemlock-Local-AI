# Requirement checks in Model Lab

The Requirements and Repetition tabs share one operator-selected request and draft. Each reviewer gets a separate fresh task and returns only its own opinion. Neither receives the other review, earlier conversation, filenames, credentials or access to other apps. Repetition retains the existing private decision receipt. A requirement check does not create that receipt.

## Review a passage

1. Open **Model Lab → Check a draft**. Enter the writing request. Paste the draft or select its current version in Files. Choose **Inspect locally**.
2. Choose **Requirements**. Give one to four concrete obligations. Leave the ending unknown unless you know how generation stopped. You can specify an inclusive word interval and one exact sentence with its expected count. Choose **Bind to this draft**. This prepares the review locally.
3. **Review myself** lets you select a passage and attach it to a requirement. You can also paste an exact quote and enter a one-based occurrence for a repeated phrase. Cite up to three spans per requirement, mark a missing detail absent or choose unsure. Add a critique and select **Check my evidence**.
4. **Prepare agent review** instead opens the Agents composer. Select Maple, Liquid 3 or Qwen from the staged models and use the suggested task. Start and confirm the specific local request separately. This uses the existing guarded runtime and its own compute budget. A denial sends no prompt. The context limit is 4,096 tokens including the reply, whose current ceiling is 192 generated tokens. Long drafts and extensive quotations can exceed these limits.
5. Return to **Check a draft → Requirements**. Select any located quote to see it in context. Read surrounding qualifiers, words, endings and the critique independently. **Replace check** asks before discarding the active checklist. **Clear & start over** removes both reviews from the active workspace slot.

### How to interpret the result

A location binds the quoted text to half-open UTF-16 offsets in the exact selected draft. It cannot verify that the requirement was met. An absence claim comes from the reviewer. Unsure, no response and invalid evidence are distinct. Unclear, incomplete or clipped model replies cannot create an accepted review. A rejected answer can show valid neighboring evidence under a partial-result warning. Changing the source version invalidates the view. Session release must be verified before exposing a native answer.

English word counts use Intl.Segmenter. A visible word count is separate from generated tokens. Refrain matching preserves punctuation and case after trimming each sentence boundary. An observed count alone cannot identify an intentional refrain. No requested word range is inferred from arbitrary prose.

### Host contract

All operations use the existing active-window `writing-incident` request. The host chooses the selected snapshot from its private slot. The renderer does not pass a command line, path, model endpoint, approval bit, finish proof or authority to edit.

- Send `{op:"requirements",id,options:{must,words?,draftFinish?,refrain?}}` after the standard prepare or file operation. Here `id` is the incident ID. The returned `milestone.id` is an opaque per-check reference.
- For manual review send `{op:"manual",id,check,reply}`. The host fixes the source to manual and validates the literal reply against the already prepared snapshot. A rejected manual attempt can be corrected. Re-read status to see the issues.
- For a model use `suggest` with `{source:"milestones",id,check}`. An approved task is a fresh root with only `readWritingMilestones`. It receives exactly the beta system and user messages. A single naturally stopped `writing.milestones` reply is validated by the frozen checker. The command passed to the serialized host carries only the validated receipt digest, which is verified against the original turn again.
- Read `{op:"status",id}` or `{op:"current"}`. Source is manual, scripted-fixture or desktop-session. Only a separate explicit choice discards a closed check through `{op:"forget-check",id,check}`. No private evidence is attached to general agent history or generic actions.

The beta at `electron/incident/milestones.cjs` remains byte-identical to its independent stdin version. It records no semantic verdict, edit, repair, promotion, delegation or file write. The selected draft and evidence belong in this workspace session. Previously saved Files and independent workspace history are unaffected. Treat literal text as private. A digest allows a consistency check against a trusted source and does not authenticate its author.

### Scope

This source checkpoint was exercised with isolated JavaScript fixtures. Model quality, runtime fit, visual layout and native desktop interaction are not established by those checks.
