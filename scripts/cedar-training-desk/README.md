# Hemlock Training Desk

The Windows companion for Cedar experiments, training, replay, and checkpoints. Uses the same local SQLite queue from the command line and desktop browser. Runs are private. Choosing a checkpoint sets the next run's parent only. It does not change Hemlock's chat model or Cedar's live checkpoint.

## Check completed receipts

For an offline check, run `python -I -B -S test_neon_receipts.py`. It uses synthetic fixtures. On a workstation with registered Cedar receipts, run `python -I -B -S hemlock_train.py receipts list`. These subcommands run before the queue opens. See [the verification guide](NEON.md) for supported runs and comparison rules.

## Open it

Double-click **Open Training Desk.cmd** in this folder, or run:

    python hemlock_train.py gui

Then open http://127.0.0.1:8775. The desk listens only on this computer; its layout also works at phone widths.

## Command line

    python hemlock_train.py status
    python hemlock_train.py runs
    python hemlock_train.py select parent_A
    python hemlock_train.py queue replay-plan --method balanced --budget 64
    python hemlock_train.py run-next
    python hemlock_train.py queue cpu-training --method balanced --budget 96
    python hemlock_train.py run-next

Balanced replay samples each of the four old/new handling conditions equally. Uniform replay is a comparator, not an automatic preference. The desk pins the train-only source and saves its sample manifest. The Windows CPU training preset really updates the last two blocks and final norm of the narrow 2.12M Cedar checkpoint, writes a private candidate, reloads it, and tests old/new behavior. A failed candidate stays visible in the run history but is not a selectable parent. Nothing auto-promotes.

Scope: this is a local companion in the Hemlock workspace, not a replacement for the existing read-only Training window. The default desk has no GPU button and no arbitrary shell-command option. Larger Cedar jobs can become named presets once their resource preflight and resume tests pass.

The isolated Electron capture test uses this desk's own localhost renderer. It exercises a real GUI-queued CPU run and checks desktop and phone viewport overflow.
