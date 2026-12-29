# Local decoder review

In HemlockOS, open Model Lab, Review inbox, Open Windows operator and Verify a result. Paste the completed intake line, verify, and return to inbox. A separately opened editor report cannot substitute for this native chain. You can inspect the intent and the first observed change without any extra file.

Select **Compare recorded margins**, choose the trusted desktop export and paste the separate export line or its digest. Check both the early change and the planned position. A shift is defined only for the same earlier token IDs with both comparison tokens present in both recorded top 12 tables. Missing ranks stay unknown. The dots and arrows in a selection make invisible whitespace identifiable. The transcript in the original review remains unchanged.

An exported file is private. Token IDs can reveal the draft. Detach the recording or forget the intake when finished. No selected path or export bytes are sent to a model. A digest and arithmetic checks cannot establish the identity of the person who supplied the file.

## Host procedure

The local host works from the separate **hemlock-lab-qa-v4.1** directory. First use the sealed **hemlock-case-margins-v1** bridge, the operator’s independently verified ticket and any separately authorized recording links. A new recording is a separate compute decision. The desktop can only read completed files.

For the checked shop case, run this offline export from the QA directory. For another completed case, supply that request’s ticket and its own links in the same shape. A link consists of a sealed run name and a digest. Supply the original link and optionally a verified replay link. No wildcard or automatic case discovery is supported.

```powershell
$t=Get-Content -Raw -LiteralPath ..\hemlock-proofdesk-v1\ticket.json|ConvertFrom-Json
$links=Get-Content -Raw -LiteralPath checked-links.json|ConvertFrom-Json
$spec=@{ticket=$t;share='desktop-token-scores';recordings=$links}|ConvertTo-Json -Depth 8 -Compress
$line=$spec | & 'C:\Program Files\nodejs\node.exe' .\desktop_packet.cjs export
if($LASTEXITCODE -ne 0){throw $line}
$line
```

Choose the named file inside **exports** and paste the final line into the score panel. The command makes a fresh private copy without prompts, literal prose, model files, adapter bytes, control texts or executable instructions. It rechecks the v4.0 ticket chain and the held CPU recordings before creating the file. The desktop checks the digest, identity, tokens, coverage, ranks, stop type and text binding against the visible intake. Do not accept a digest supplied by a model.

## Forecast-only agent

Use **electron/forecast_reader.cjs** from a trusted host for the one supported precomputed row. The following is a binding example. Obtain these identifiers from the independently checked proposal. The row hash identifies the numerical proposal file, not a GGUF. Do not give the session host or filesystem to a worker. Its only input is the read query. Assign the owner using a trusted scheduler.

```js
const {bindSession}=require('./electron/forecast_reader.cjs')
const owner={id:'proposal-check',permissions:['readWeights']}
const reader=bindSession({
 share:'conditional-forecast',
 originalSha256:'053d13658af448bed2842226a96f1c1db5ddbd035fd3986313cef5d81dbf2954',
 rowSha256:'85f2cc412a5535c32b9b83ef2fba880653e83b96ba09ea9c15f2445b7db2e263',
 token:4710,index:298
},owner)
try {
 const result=reader.query({command:'model.crossings',input:{}},owner)
 if(result.ok) console.log(result.value)
} finally { reader.close() }
```

Read the earlier section and calibration section separately. A projected winner change is counted only where the unmodified head winner agrees with the original observed ID and neither margin is a near tie. The first index is zero-based within each draft. Later estimates assume that the original history stays fixed. A gap in coverage cannot clear a candidate. The calculation is a retrospective diagnostic, with no held-prompt preview or action authority.

For a child reader, the original owner must additionally have delegate. Supply only readWeights to a distinct direct child with root and parent equal to the owner’s ID. Closing the session invalidates all child reads.

The separate native bridge supports model.marginSummary, model.margins, model.marginPair and model.marginDelta for independently recorded outcomes. Keep it closed to an agent making a blind forecast. Prognosis and measured outcome are different phases.
