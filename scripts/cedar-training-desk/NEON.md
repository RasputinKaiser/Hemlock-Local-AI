# Neon receipt checks on Windows

Open PowerShell in this folder. Only the `receipts` subcommands are read-only. The original Desk has other commands that can change the queue and train models.

```powershell
$w4 = 'cedar_w4_dot80_v2_both_skills_multiseed_dec25'
python -I -B -S .\hemlock_train.py receipts list
python -I -B -S .\hemlock_train.py receipts verify $w4
$raw = python -I -B -S .\hemlock_train.py receipts compare $w4 --bundle-sha256 f34b85e592d8922bd4652144b8ed515c3be4929b740d7a279df809670c7ec06f
$code = $LASTEXITCODE
$report = $raw | ConvertFrom-Json
if ($code -eq 0) { $report.comparison | ConvertTo-Json -Depth 8 } else { $report.issues }
python -I -B -S .\hemlock_train.py receipts compare cedar_wsp_ssn_integration_dec25
python -I -B -S .\hemlock_train.py receipts compare run-2
```

The sibling copy works in place under Cedar-Lab. Use the system Python, tested with 3.14.0. No packages, server, admin, or virtual environment are needed. The reader accepts only the three registered experiment directory names and canonical `run-N` identifiers from the host's Desk. It ignores paths embedded in receipts. It has no generic directory sweep or custom root. It runs before the original Desk constructor and never opens SQLite.

## What Neon can rely on

The command writes one JSON object to stdout using schema `hemlock.neon.receipts/v1`. Inspect the native process exit code before consuming scores. Normal help is human-readable.

| Exit | Meaning | What to do |
|---|---|---|
| 0 | Inventory or successfully checked receipt | Check status and provenance. Only compare when a comparison is present. |
| 2 | Invalid input or absent, incomplete, malformed, inconsistent or changed evidence | Use issues[].code and issues[].field. Preserve the evidence. |
| 3 | The requested comparison or cold-process requirement lacks support | Leave scores unpaired. No comparison field is returned. |

`list` reports presence only, including the latest 100 numeric job IDs. A missing result may be a replay plan. `verify` checks consistency. A failed candidate can be a valid observation. `compare ID` uses only that run's designated baseline. The optional second ID diagnoses cross-run differences and always withholds deltas. The supported formats lack a sufficient cross-run evaluation attestation.

The optional `--sha256` checks the exact result file. Use `--bundle-sha256` to pin every participating JSON file. The bundle digest is SHA-256 over a UTF-8, sorted, compact JSON map from lab-relative forward-slash names to lowercase SHA-256 digests of original bytes. Trust depends on the reference source. A newly computed local digest alone cannot establish authenticity. A W4 manifest with a different producer digest is marked explicitly by `bank_matches_known_producer`. Use the pinned bundle above for this experiment. A matched digest cannot establish that the underlying claims were true.

All three formats lack independent process and load evidence. The producer code includes reload paths, but a fresh process, exact loaded weights and cache state are unverified. `--require-cold` consequently exits 3. The reader never opens a checkpoint, repeats physics or reruns inference. Do not use these checks to promote a checkpoint.

### W4 dual lift

Only the complete four-arm schema is accepted. Match two training seeds to their own same-parent full-tuning baselines and the same three evaluation seed/layout pairs. Check the reported lineage, training bank manifest and declared split separation, compare the four separate arm files to the root, and recount 12 summaries of 22 recorded ticks. Each simultaneous lift requires the specified left and right objects and both lifts above the threshold. Two-step credit requires consecutive ticks. Exactly 0.1400 m at the deciding boundary is ambiguous because the producer rounds traces after testing unrounded values. Reject that ambiguity. Validity and clamp flags are recorded observations. These checks do not establish controller ownership or engine authenticity.

MuJoCo retention comes from recorded aggregates. Check the per-skill sums and keep the conditional 24-case extension separate. Rates use fractions. Report the candidate minus its baseline within each seed. A lower maximum drift in bits per token is better. The producer's gate covers seed 1 only. The seed 2 threshold calculation is a diagnostic. Never infer a second producer gate from the first.

### WSP routed system

Compare only four buckets with an explicit routing-disabled control. The six others are excluded from deltas. Check exact-count fractions, routing recall, gate totals and specificity fields. No per-item identities, random seeds or process witnesses are attested by this aggregate. Routed results do not measure native Cedar acting alone.

### Desk motor pilot

Reproduce the sample from the pinned train partition and the queue's recorded replay seed. Check the selection, IDs, mode counts, parent and score bounds. Recompute the original gate for all four conditions. The validation seed comes from the current pilot formula and job number. It was never recorded in the receipt. The replay seed is not the training seed. Compare each candidate against its own before scores.

## Regression checks

```powershell
python -I -B -S .\test_neon_receipts.py
python -I -B -S .\check_neon_windows.py
```

The first suite runs the real CLI on temporary synthetic fixtures. The second is optional and read-only. It requires the four Windows snapshots pinned in that script plus the incomplete W4 release and the plan-only job. The pins describe this local observation. Investigate any difference before trusting new references. A future producer should independently record a process identity, load and evaluation times, checkpoint digest, cache initialization, training seed, evaluation panel digest, decoder settings and baseline identity.
