"""Save and restore sparse Maple output-head edits. No inference or in-place writes."""
import argparse
import base64
import contextlib
import hashlib
import json
import math
import os
from pathlib import Path
import re
import stat
import struct
import sys
import tempfile

# -I -S omits the script directory. Only use the trusted recipe next to this script.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from prepare_lab import PARENT, SIZE, FIRST, STRIDE, fingerprint, require

SCHEMA = "hemlock.maple.output-rows/v1"
COUNT = 151936
LAB_IDS = (576, 2932)
LIMIT = 64
BLOCK = 4 << 20


def sha(b):
    return hashlib.sha256(b).hexdigest()


def digest(s):
    require(type(s) is str and re.fullmatch("[0-9a-f]{64}", s), "Expected a SHA-256 digest in lowercase")
    return s


def canonical(obj):
    return (json.dumps(obj, separators=(",", ":"), sort_keys=True, allow_nan=False) + "\n").encode()


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), "Duplicate JSON field")
    return obj


def decode(b):
    obj = json.loads(b.decode("utf-8"), object_pairs_hook=unique)
    require(type(obj) is dict, "Expected a JSON object")
    canonical(obj)
    return obj


def location(p, directory=False):
    require(p.is_absolute() and p.resolve(strict=True) == p, "Redirected path")
    for item in (p, *p.parents):
        s = item.lstat()
        require(not stat.S_ISLNK(s.st_mode) and not getattr(s, "st_file_attributes", 0) & 1024,
                "Linked or reparse path")
    s = p.lstat()
    require(stat.S_ISDIR(s.st_mode) if directory else stat.S_ISREG(s.st_mode) and s.st_nlink == 1,
            "Expected a regular, unlinked file or directory")
    return fingerprint(s)


@contextlib.contextmanager
def source(p, maximum, exact=False):
    before = location(p)
    require(before[2] == maximum if exact else 0 < before[2] <= maximum, "Unexpected input size")
    with p.open("rb") as f:
        def same():
            st = os.fstat(f.fileno())
            require(st.st_nlink == 1 and fingerprint(st) == before == location(p), "Source changed")
        same()
        yield f
        same()


def read(p, n=1 << 20):
    with source(p, n) as f:
        b = f.read(n + 1)
        require(len(b) <= n, "Input grew")
        return b


def at(token):
    require(type(token) is int and 0 <= token < COUNT, "Invalid output token")
    return FIRST + token * STRIDE


def roster(rows):
    require(type(rows) is list and 1 <= len(rows) <= LIMIT and all(type(x) is dict for x in rows),
            "Expected 1 to 64 output rows")
    ids = [r["tokenId"] for r in rows]
    for token in ids:
        at(token)
    require(len(set(ids)) == len(ids), "Repeated output token")
    return ids


def candidate(patches):
    return sha(b"".join(struct.pack("<I", i) + b for i, b in sorted(patches.items())))


def features(token, a, b):
    fmt = "<%de" % (STRIDE // 2)
    old, new = struct.unpack(fmt, a), struct.unpack(fmt, b)
    require(all(map(math.isfinite, old + new)), "Non-finite output weight")
    shift = [y - x for x, y in zip(old, new)]
    return dict(tokenId=token, changedValues=sum(d != 0 for d in shift),
                maxAbs=max(map(abs, shift)), l2=math.sqrt(math.fsum(d*d for d in shift)))


def replay(parent, patches, child=None, sink=None):
    """Hash the entire base and stream the reconstruction, comparing any full copy byte for byte."""
    source_hash = hashlib.sha256()
    result_hash = hashlib.sha256()
    rows, metrics = [], []

    def emit(b):
        if child is not None:
            require(child.read(len(b)) == b, "Undeclared change in the full copy")
        if sink is not None:
            require(sink.write(b) == len(b), "Incomplete write")
        result_hash.update(b)

    def take(n):
        b = parent.read(n)
        require(len(b) == n, "Short parent")
        source_hash.update(b)
        return b

    def copy_to(end):
        remaining = end - parent.tell()
        require(remaining >= 0, "Out of order")
        while remaining:
            b = take(min(remaining, BLOCK))
            emit(b)
            remaining -= len(b)

    parent.seek(0)
    if child is not None:
        child.seek(0)
    for i, new in sorted(patches.items()):
        copy_to(at(i))
        old = take(STRIDE)
        require(len(new) == STRIDE, "Incomplete row")
        metrics.append(features(i, old, new))
        rows.append(dict(tokenId=i, beforeSha256=sha(old), afterSha256=sha(new),
                         fp16=base64.b64encode(new).decode("ascii")))
        emit(new)
    require(any(r["changedValues"] for r in metrics), "Unchanged output head")
    copy_to(SIZE)
    require(not parent.read(1) and source_hash.hexdigest() == PARENT, "Wrong Maple parent")
    require(child is None or not child.read(1), "Extra child bytes")
    return rows, metrics, result_hash.hexdigest()


@contextlib.contextmanager
def fresh(out, suffix):
    """Publish only a complete new file. Never replace an existing destination."""
    require(out.suffix == suffix and not os.path.lexists(out), "Choose an unused " + suffix + " file")
    directory = location(out.parent, True)[:2]
    fd, name = tempfile.mkstemp(dir=out.parent, suffix=".partial")
    tmp = Path(name)
    original = fingerprint(os.fstat(fd))[:2]
    try:
        with os.fdopen(fd, "w+b") as f:
            yield f
            f.flush()
            os.fsync(f.fileno())
        require(location(out.parent, True)[:2] == directory and location(tmp)[:2] == original,
                "Destination changed")
        if os.name == "nt":
            os.rename(tmp, out)  # On Windows rename refuses existing paths.
        else:
            os.link(tmp, out)
    finally:
        if os.path.lexists(tmp) and fingerprint(tmp.lstat())[:2] == original:
            tmp.unlink()


def capture(parent, child, edit):
    receipt = read(edit)
    spec = decode(receipt)
    require(spec["parentSha256"] == PARENT, "Wrong declared parent")
    ids = roster(spec["rows"])
    patches = {}
    with source(parent, SIZE, True) as f, source(child, SIZE, True) as g:
        for i, row in zip(ids, spec["rows"]):
            off = at(i)
            require(type(row["length"]) is type(row["byteStart"]) is int and
                    row["length"] == STRIDE and row["byteStart"] == off, "Row boundary mismatch")
            g.seek(off)
            patches[i] = g.read(STRIDE)
        rows, metrics, result = replay(f, patches, child=g)
    expect = {r["tokenId"]: r for r in spec["rows"]}
    for r in rows:
        prev = expect[r["tokenId"]]
        require(all(prev[k] == r[k] for k in ("beforeSha256", "afterSha256")), "Row digest mismatch")
    require(spec["childSha256"] == result, "Wrong full-copy digest")
    if "candidateSha256" in spec:
        require(spec["candidateSha256"] == candidate(patches), "Wrong candidate binding")
    return make_pack("captured", sha(receipt), rows, patches, result), metrics


def stage(parent, raw, expected):
    b = read(raw, len(LAB_IDS) * STRIDE)
    require(len(b) == len(LAB_IDS) * STRIDE, "Expected Model Lab's two complete rows")
    patches = {token: b[j*STRIDE:(j+1)*STRIDE] for j, token in enumerate(LAB_IDS)}
    require(candidate(patches) == digest(expected), "Candidate rows do not match the reviewed trial")
    with source(parent, SIZE, True) as f:
        rows, metrics, result = replay(f, patches)
    return make_pack("projected", sha(b), rows, patches, result), metrics


def make_pack(kind, provenance, rows, patches, result):
    return dict(schema=SCHEMA, origin=kind, inputSha256=provenance, parentSha256=PARENT,
                childSha256=result, candidateSha256=candidate(patches), rows=rows)


def check(parent, archive, expected, output=None):
    raw = read(archive)
    require(sha(raw) == digest(expected), "Archive digest mismatch")
    packet = decode(raw)
    require(packet["schema"] == SCHEMA and packet["parentSha256"] == PARENT and
            packet["origin"] in ("projected", "captured"), "Unknown archive or parent")
    ids = roster(packet["rows"])
    patches = {i: base64.b64decode(row["fp16"], validate=True) for i, row in zip(ids, packet["rows"])}
    require(all(len(b) == STRIDE for b in patches.values()), "Wrong row length")
    require(candidate(patches) == packet["candidateSha256"], "Candidate binding mismatch")
    digest(packet["childSha256"])
    if packet["origin"] == "projected":
        require(tuple(ids) == LAB_IDS and packet["inputSha256"] == sha(b"".join(patches.values())),
                "Projected candidate mismatch")
    destination = fresh(output, ".gguf") if output is not None else contextlib.nullcontext()
    with destination as sink:
        with source(parent, SIZE, True) as f:
            rows, metrics, result = replay(f, patches, sink=sink)
        expected_doc = make_pack(packet["origin"], digest(packet["inputSha256"]), rows, patches, result)
        require(raw == canonical(expected_doc), "Inconsistent or noncanonical archive")
        if sink is not None:
            sink.flush()
            os.fsync(sink.fileno())
            sink.seek(0)
            require(hashlib.file_digest(sink, "sha256").hexdigest() == result, "Readback failed")
    return packet, metrics

def point(s):
    p = Path(os.path.abspath(s))
    require(os.name != "nt" or (not p.drive.startswith("\\") and ":" not in str(p)[2:]),
            "Use a local file on a drive")
    return p


def parse(argv):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    commands = parser.add_subparsers(required=True, dest="op")
    for op in ("capture", "stage", "verify", "restore"):
        p = commands.add_parser(op, allow_abbrev=False)
        p.add_argument("--model", required=True, type=point, help="Original Maple TQ2_0 with FP16 output")
        if op in ("capture", "stage"):
            p.add_argument("--output", required=True, type=point, help="New local .hemlock-rows file")
        if op == "capture":
            p.add_argument("--child", required=True, type=point)
            p.add_argument("--edit", required=True, type=point, help="Matching local edit.json")
        elif op == "stage":
            p.add_argument("--rows", required=True, type=point, help="Model Lab trial candidate .f16")
            p.add_argument("--candidate", required=True, help="Reviewed candidateSha256")
        else:
            p.add_argument("--pack", required=True, type=point)
            p.add_argument("--expect", required=True, help="Saved archiveSha256 from capture or stage")
            if op == "restore":
                p.add_argument("--output", required=True, type=point, help="New local .gguf file")
    return parser.parse_args(argv)


def run(args):
    saved = args.op in ("capture", "stage")
    if args.op == "capture":
        packet, metrics = capture(args.model, args.child, args.edit)
    elif args.op == "stage":
        packet, metrics = stage(args.model, args.rows, args.candidate)
    else:
        packet, metrics = check(args.model, args.pack, args.expect, getattr(args, "output", None))
    b = canonical(packet)
    if saved:
        with fresh(args.output, ".hemlock-rows") as sink:
            require(sink.write(b) == len(b), "Short write")
            sink.flush()
            sink.seek(0)
            require(sink.read() == b, "Archive readback failed")
    return dict(ok=True, operation=args.op, **{k: v for k, v in packet.items() if k != "rows"},
                rows=metrics, archiveBytes=len(b), archiveSha256=sha(b), modelBytes=SIZE,
                fullCopyCompared=args.op == "capture", fullCopyWritten=args.op == "restore",
                inference=False, promoted=False)


if __name__ == "__main__":
    try:
        print(json.dumps(run(parse(sys.argv[1:])), allow_nan=False))
    except (ValueError, KeyError, TypeError, OverflowError, RecursionError, OSError) as exc:
        message = str(exc) if type(exc) is ValueError else "Missing or invalid input, output or storage"
        print(json.dumps(dict(ok=False, error=message)))
        sys.exit(1)
