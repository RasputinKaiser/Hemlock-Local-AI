# Draft review · Windows 4.4

In **Model Lab → Draft review**, choose Mended revised, Mended earlier or Letter. **Compare** shows the whole-draft English word count, natural stop, observed first change index, remaining generated IDs and five cycle checks. The shaded interval marks the requested 130–200 words. A zero-based index labels a location in the generated sequence. A token ID identifies a vocabulary item. The span and row disclosure gives both.

**Read drafts** shows the shared opening once. Each highlighted continuation follows that exact text. The opening plus one continuation is a complete candidate. Expand Original for the prior continuation. Review the author's intended effect against the actual prose. A clean detector panel gives limited evidence about loops. Read for meaning.

Select a candidate by its zero-based number or explicitly abstain and supply a short reason. **Record & compare** closes this operator review. **Stop & see history** ends it with no recommendation. A stopped review earns no abstention credit. The operator comparison is temporary and local. Reopening or switching sets starts a new review. No operator note or choice goes into an agent request.

**Prepare agent task** opens the existing Agents draft. The model receives this one record only when the user starts the task and approves the normal local compute request. The three fresh grants are readMendedTrials, readMendedEarlier and readLetterTrials. They cannot be combined with other grants, delegation, history, branch changes or a study-profile switch. The operator may inspect a completed task from the same set while it remains in the recent task list. Its task output and first raw response remain in the ordinary local activity record.

## Host contract

The host automatically supplies the data projection of model.compareDrafts with an empty input. The bound task can inspect the requirements, exact proposed spans and IDs, projected effects, complete candidate text and measured totals immediately. The prior continuation excerpt is capped at 420 characters with explicit truncation. Retrieval was supplied by the host.

Submit exactly one complete JSON object with command model.chooseDraft and an input with exactly choice and reason. Choice must be an integer literal 0 through 2, or JSON null to abstain. Reason must be nonblank with at most 500 UTF-16 units. The host never extracts a command from prose, accepts a fence, converts a string index or equates missing output with abstention. One invalid naturally ended packet gets one explicit format correction. The first packet is retained. Only a fresh valid terminal answer records an opinion. Clipping ends the episode.

The reviewer cannot request the later picker, a control story, a model edit, a replay or a deployment. A dedicated desktop route discloses the archived choice only after the relevant reviewer stops. An active reviewer blocks comparison on the same set. A historical replay need not match your selection. For untested alternatives, preservation stays unknown.

Task archives are open diagnostic material. Different word counts describe measured free generations on repeated prompts. A comparison mismatch blocks exact retention. It cannot establish a change in writing quality on its own. The decision itself writes no files and changes no weights. After that decision or a stop, [Story desk](STORY-DESK.md) can create a separately approved copy of the measured prose in Files. The original Mended selection and the later fallback were replayed separately. Only candidate 2 has no comparison replay in this revised set.
