# Check a draft

1. In **Model Lab → Check a draft**, enter the original writing request. Paste the exact passage or choose its saved Files revision. A changed revision invalidates a pending review. The preview copies nothing into another workspace.
2. Choose **Inspect locally** to see sentence numbers, word count and recurrence evidence. Select a group to highlight its source sentences. Look at what happens between repetitions and whether the draft resumes. **Literal source and offsets** shows exact source text and zero-based UTF-16 ranges with the end excluded. A final fragment does not count as a complete recurrence.
3. **Prepare review → Use this task** prepares a single private reviewer. Starting it needs the separate local confirmation and normal guarded compute access. The actor receives only the writing request, numbered text and recurrence observations. It has one turn. It cannot browse Files, summon children, rewrite the passage, run a tool outside this judgment or alter weights.
4. Check the result back at **Model Lab → Check a draft**. A valid response cites sentence numbers and explains a decision. An incomplete reply or unconfirmed service release gives no usable decision. If a separate host returned a reply through the CLI, expand **Verify a local CLI reply** and paste the return packet. A matched packet gets the distinct label *External reply · identity unverified*.
5. **Private decision** lets you record *Leave unchanged* or *Hold for judgment*. *Investigate privately* is available only after the model proposes repair. You must confirm again. This is a local diagnostic handoff. It launches nothing and does not turn a review into editing authority.

The current request and opinion reside in the private incident view until cleared, replaced or the app closes. Saving a decision keeps hashes, source type, time, opinion category and disposition in this local profile. It excludes draft text, request, file name and explanation. **Decision history** shows the saved receipt details. Record keeping does not change a source file. Use **Clear & start over** when done. The original document remains in Files with its existing access rules.

### What the evidence means

The tool reuses the English Writing Inspector and its varying-frame detector. A group uses normalized word sequences, so case and punctuation changes can match. Its exact copies compare literal text to the first occurrence. Adjacent recurrences follow a match immediately. Later ones occur after another sentence. Frame matches cover the longest contiguous pattern with varying words and up to four sentences per cycle. Sentences longer than 64 normalized words stay in the text and are excluded from that frame test.

Neither the number of matches nor the absence of matches establishes the diagnosis. The same observation can describe a requested refrain, a stalling draft, an inventory, or a character repeating a line for effect. The reviewer can flag a possible accidental loop, identify a deliberate recurrence, find no material loop, acknowledge uncertainty or decline. Check the cited sentences yourself. The tool does not infer token counts or output termination from pasted text.

### Agent contract

One fresh root receives only `readWritingIncident`. The host supplies the same two messages as the local CLI. The only accepted decision command has exactly the following shape.

```json
{"command":"writing.assess","input":{"decision":"uncertain","sentences":[1,4],"reason":"The framing line returns after a change of scene. I need the author's intent."}}
```

This is an illustrative response. The actual model decides. Valid labels are `repair`, `intentional`, `clear`, `uncertain` and `decline`. Cite at most four distinct one-based sentence numbers. Repair and intentional each require at least one. A nonempty reason has at most 500 UTF-16 units. A complete natural response is required. One whole JSON object or a single optional JSON code fence is accepted. Duplicate keys, free prose, invented references, extra fields, numeric coercion and model-requested actions fail closed.

Plain requests allow up to 1,600 UTF-16 units and drafts up to 12,000 and 320 sentence segments. The interface rejects template and unsafe control markers. The actual local runtime context may be smaller. Keep prompts modest and never shorten or rewrite a failed reply to count it as an assessment. The reviewer offers a judgment. Any correction requires a separate process.
