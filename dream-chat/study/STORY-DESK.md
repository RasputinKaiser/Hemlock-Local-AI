# Story desk · a text copy, no model change

Open **Model Lab → Draft review** and select **Mended · revised**. Complete a review or use **Stop & see history**. Stopping records no opinion. Opening a new set closes the previous authorization window.

## Keep an ending

1. Pick the story on the left and a comparison on the right. Swap with the arrow. Each pane contains the full text. **Intent, result & source** shows the forecast and text and token identities.
2. Click **Save … to Files**. The local confirmation shows the exact text and proposed filename. Cancel leaves the workspace untouched. An existing file or unsaved draft of that name blocks the copy.
3. Use **Open in Files**. Save revisions as later versions. **Compare to v1** highlights the region from the first change through the last, including the intervening text. Version history retains the original. If another draft is open and unsaved, you decide whether to switch.
4. Use **Export .txt copy** only to choose a destination yourself. This existing manual export contains prose alone. The workspace retains the provenance.

## Read the outcomes

| Draft | Words | IDs including EOS | Comparison result |
| --- | ---: | ---: | --- |
| 0 · Now | 149 | 173 | Full replay matched the pilot. Five of six comparisons matched. First difference at 159. |
| 1 · But | 174 | 200 | Full replay matched the pilot. The same comparison changed, this time at 101. |
| 2 · Then | 181 | 209 | Pilot only. Preservation unknown. |
| Parent sample | 156 | 187 | Unchanged model, one sampled generation. No edit to adopt. |

All four stories ended naturally within the requested 130–200 English words. The unchanged greedy original reached the token limit at 398 words. Sampling avoided making any new row. One draw cannot establish reliability or a speed advantage.

Qwen reconsidered after a 5/6 result. It expected minimal collateral change from But. Both edits failed exact preservation. The operator reports that the comparison was already looping at the cap. A mismatch establishes a changed output. It cannot show that the quality declined. These six comparisons are now development evidence. Neither edit was promoted.

## Ask one writer

Choose a revised pilot and press **Prepare writer task → Use this task**. This prepares a request. Starting it requires the normal workstation check and local model approval. A separate review in Agents shows the host-supplied file name and verbatim text before anything is saved. Decline, pause or cancel there. The parent sample is available only to the human in this workflow.

A fresh root receives exactly one grant, `keepMended0`, `keepMended1` or `keepMended2`, bound to the corresponding measured pilot and the fixed task. The host provides the assignment, story, intended span and index, forecast, measured first change, span IDs, word count, ID count and stop. The writer responds once with either of these exact JSON shapes.

```json
{"command":"story.keep","input":{}}
```

```json
{"command":"story.skip","input":{}}
```

A naturally finished keep request enters the serialized review queue. The host determines the exact text, file name and base revision zero. A rejection, cancellation, changed destination, stale approval, malformed reply or incomplete turn cannot save. There is no general file grant, delegation, path, previous choice, sampler, control text, activation command or repair action. Skip is a decision to do nothing. Neither command launches a job.

The application retains source hashes, original text SHA-256, a digest of the emitted IDs, intended effect, forecast, measured outcome and activation=false on the document. Reopening verifies v1 against the bundled source. Later changes are yours. The source identity confirms the archived text, without authenticating authorship or giving your revisions a performance score.
