"""Restore the two optional, ignored Model Lab inputs from the owner's local Maple GGUF.

No inference, deserialization, network, or dependency installation. The model is opened
read-only. Only the original known export and the two exact feature digests qualify.
"""
import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import stat
import tempfile

HERE = Path(__file__).resolve().parents[1]
RECIPE = HERE / "lab-fixtures" / "contrast-features.json"
RECIPE_SHA = "14aea3caae5413c57812f999de91239925b2b6c43531ab7b3e1d3af440410193"
TARGET = HERE.parent / "local-model-lab" / "inputs"
PARENT = "2fad7b4903781aca6b1171881f2d273989fe1735b6b3ea704bc486b472d98039"
SIZE = 6349082144
FIRST = 5951008
STRIDE = 4096
PINS = {
    "activation-ledger.json": "6a2b6d9e16d89f2ed873a07de7483fffe199cb4f80b42f98bbd1e24ed1553322",
    "model_vocab.json": "64215b5a8c1201a873770bcb7ce6e486e295d0e1ee466e936578a5b4ad7e50cb",
}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def check_path(path, directory=False):
    require(path.resolve() == path and not path.is_symlink(), "Redirected path")
    info = path.lstat()
    require(stat.S_ISDIR(info.st_mode) if directory else
            stat.S_ISREG(info.st_mode) and info.st_nlink == 1, "Not a standalone file or directory")
    return info


def fingerprint(info):
    return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns


def read_model(path):
    """Read four known output rows. Verify bytes, file identity and size on the same handle."""
    info = check_path(path)
    require(info.st_size == SIZE, "Unexpected GGUF size")
    with path.open("rb") as stream:
        require(fingerprint(info) == fingerprint(os.fstat(stream.fileno())), "File changed before verification")
        require(hashlib.file_digest(stream, "sha256").hexdigest() == PARENT, "Wrong Maple checkpoint")
        rows = {}
        for token in (362, 576, 2932, 6252):
            stream.seek(FIRST + STRIDE * token)
            rows[token] = stream.read(STRIDE)
            require(len(rows[token]) == STRIDE, "Incomplete row")
        require(fingerprint(info) == fingerprint(os.fstat(stream.fileno()))
                == fingerprint(check_path(path)), "File changed during verification")
    return rows


def compute(rows):
    require(check_path(RECIPE).st_size <= 310000, "Feature recipe size")
    raw = RECIPE.read_bytes()
    require(hashlib.sha256(raw).hexdigest() == RECIPE_SHA, "Feature recipe changed")
    recipe = json.loads(raw)
    book, vocab = recipe["features"], recipe["vocabulary"]
    require(book["parentSha256"] == vocab["parent"] == PARENT and book["size"] == SIZE, "Wrong parent")
    require(set(rows) == {362, 576, 2932, 6252} and
            all(isinstance(r, bytes) and len(r) == STRIDE for r in rows.values()), "Wrong row set")
    for item in book["checks"]:
        item["alternative"] = base64.b64encode(rows[item["other"]]).decode("ascii")
    for item in book["rows"]:
        token = item["tokenId"]
        require(item["byteStart"] == FIRST + token * STRIDE, "Offset mismatch")
        item["parent"] = base64.b64encode(rows[token]).decode("ascii")
    vocab["original"] = {str(k): rows[k].hex() for k in vocab["editable"]}
    packet = {
        "activation-ledger.json": (json.dumps(book, sort_keys=True, indent=2) + "\n").encode(),
        "model_vocab.json": (json.dumps(vocab, sort_keys=True, separators=(",", ":")) + "\n").encode(),
    }
    require({k: hashlib.sha256(v).hexdigest() for k, v in packet.items()} == PINS,
            "Output mismatch, nothing written")
    return packet


def verify():
    check_path(TARGET, True)
    require({p.name for p in TARGET.iterdir()} == set(PINS), "Unexpected file in the input directory")
    for name, pin in PINS.items():
        path = TARGET / name
        require(check_path(path).st_size <= 400000 and
                hashlib.sha256(path.read_bytes()).hexdigest() == pin, "Local evidence changed")


def prepare(model):
    payload = compute(read_model(model))
    if os.path.lexists(TARGET):
        verify()
        return "already verified"
    base = TARGET.parent
    require(base.resolve() == base, "Redirected lab directory")
    base.mkdir(exist_ok=True, mode=0o700)
    check_path(base, True)
    temp = Path(tempfile.mkdtemp(prefix="prepare-", dir=base))
    try:
        for name, raw in payload.items():
            with (temp / name).open("xb") as f:
                f.write(raw)
                f.flush()
                os.fsync(f.fileno())
        require(not os.path.lexists(TARGET), "Another preparation finished first")
        temp.rename(TARGET)
    finally:
        if temp.exists():
            for name in PINS:
                (temp / name).unlink(missing_ok=True)
            temp.rmdir()
    verify()
    return "prepared"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--model", type=Path, help="Path to your own Maple Preview TQ2_0 with an FP16 head")
    action.add_argument("--verify", action="store_true", help="Check the two local inputs without opening the GGUF")
    args = parser.parse_args()
    try:
        if args.verify:
            verify()
            result = "verified"
        else:
            result = prepare(args.model.expanduser().absolute())
    except (ValueError, OSError, KeyError) as exc:
        parser.exit(2, f"Model Lab inputs unavailable. {exc}\n")
    print(json.dumps({"state": result, "inputs": PINS, "inference": False, "installed": False}))


if __name__ == "__main__":
    main()
