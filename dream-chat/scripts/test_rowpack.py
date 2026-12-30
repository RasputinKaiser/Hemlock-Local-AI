"""Tiny structural fixtures. No local models, downloads, or jobs."""
import copy
import json
import os
from pathlib import Path
import struct
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rowpack as rp


class RowPack(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.base, self.full, self.edit, self.output, self.rows, self.out = [
            self.root / n for n in ("base.gguf", "child.gguf", "edit.json",
                                    "trial.hemlock-rows", "rows.f16", "new.gguf")]
        self.src = b"start" + bytes(4 * 8) + b"tail"
        self.base.write_bytes(self.src)
        params = patch.multiple(rp, FIRST=5, STRIDE=8, COUNT=4, LAB_IDS=(0, 2),
                                PARENT=rp.sha(self.src), SIZE=len(self.src), BLOCK=3)
        params.start()
        self.addCleanup(params.stop)
        a, b = struct.pack("<4e", 1.25, 0, 0, 0), struct.pack("<4e", 0, -2.5, 0, 0)
        self.rows.write_bytes(a + b)
        self.dst = b"start" + a + bytes(8) + b + bytes(8) + b"tail"
        self.full.write_bytes(self.dst)
        self.sig = rp.sha(bytes(4) + a + bytes([2, 0, 0, 0]) + b)
        self.spec = dict(rows=[dict(tokenId=i, byteStart=5 + 8*i, length=8,
                                    beforeSha256=rp.sha(bytes(8)), afterSha256=rp.sha(v))
                               for i, v in ((2, b), (0, a))], parentSha256=rp.PARENT,
                         childSha256=rp.sha(self.dst), candidateSha256=self.sig)
        self.edit.write_bytes(rp.canonical(self.spec))

    def cli(self, operation, *args):
        return rp.run(rp.parse([operation, "--model", str(self.base), *map(str, args)]))

    def capture(self):
        return self.cli("capture", "--child", self.full, "--edit", self.edit, "--output", self.output)

    def rebuild(self, digest):
        return self.cli("restore", "--pack", self.output, "--expect", digest, "--output", self.out)

    def test_round_trip(self):
        r = self.capture()
        self.assertEqual([v["tokenId"] for v in r["rows"]], [0, 2])
        self.assertEqual([v["maxAbs"] for v in r["rows"]], [1.25, 2.5])
        self.assertTrue(r["fullCopyCompared"])
        self.assertEqual(r["archiveSha256"], rp.sha(self.output.read_bytes()))
        checked = self.cli("verify", "--pack", self.output, "--expect", r["archiveSha256"])
        self.assertFalse(checked["fullCopyCompared"] or checked["fullCopyWritten"])
        self.assertFalse(self.out.exists())
        self.assertTrue(self.rebuild(r["archiveSha256"])["fullCopyWritten"])
        self.assertEqual(self.base.read_bytes(), self.src)
        self.assertEqual(self.out.read_bytes(), self.full.read_bytes())
        self.assertEqual(self.out.read_bytes(), self.dst)

    def test_lab_projection(self):
        r = self.cli("stage", "--rows", self.rows, "--candidate", self.sig, "--output", self.output)
        self.assertEqual(r["origin"], "projected")
        self.assertFalse(r["inference"] or r["fullCopyCompared"] or r["promoted"] or r["fullCopyWritten"])
        self.assertEqual(r["childSha256"], rp.sha(self.dst))
        self.rebuild(r["archiveSha256"])
        self.assertEqual(self.out.read_bytes(), self.dst)

    def test_wrong_candidate_and_short_or_nonfinite_rows(self):
        b = self.rows.read_bytes()
        for data in (b[:-1], b[::-1], b+b):
            self.rows.write_bytes(data)
            with self.assertRaises(ValueError):
                rp.stage(self.base, self.rows, self.sig)
        for value in (float("inf"), float("nan")):
            data = struct.pack("<4e", 0, 0, 0, value)
            self.rows.write_bytes(data + b[8:])
            with self.assertRaises(ValueError):
                rp.stage(self.base, self.rows, rp.candidate({0: data, 2: b[8:]}))

    def test_one_row_revision_keeps_the_other_row_in_the_binding(self):
        b = self.rows.read_bytes()[:8] + bytes(8)
        self.rows.write_bytes(b)
        sig = rp.candidate({0: b[:8], 2: b[8:]})
        r = self.cli("stage", "--rows", self.rows, "--candidate", sig, "--output", self.output)
        self.assertEqual([v["changedValues"] for v in r["rows"]], [1, 0])
        self.rebuild(r["archiveSha256"])
        self.assertEqual(self.out.read_bytes(), b"start" + b[:8] + bytes(24) + b"tail")
        self.rows.write_bytes(bytes(16))
        with self.assertRaisesRegex(ValueError, "Unchanged"):
            rp.stage(self.base, self.rows, rp.candidate({0: bytes(8), 2: bytes(8)}))

    def test_undeclared_byte_even_if_receipt_changes(self):
        for i in (0, 14, len(self.dst)-1):
            b = bytearray(self.dst)
            b[i] ^= 1
            self.full.write_bytes(b)
            self.edit.write_bytes(rp.canonical({**self.spec, "childSha256": rp.sha(b)}))
            with self.assertRaisesRegex(ValueError, "Undeclared"):
                self.capture()
            self.assertFalse(self.output.exists())

    def test_false_identity_or_row(self):
        for k in ("candidateSha256", "childSha256", "parentSha256"):
            self.edit.write_bytes(rp.canonical({**self.spec, k: "0"*64}))
            with self.assertRaises(ValueError):
                self.capture()
        for k, v in (("tokenId", True), ("tokenId", 4), ("tokenId", 0), ("length", 8.0),
                     ("byteStart", 22), ("afterSha256", "0"*64), ("beforeSha256", "0"*64)):
            doc = copy.deepcopy(self.spec)
            doc["rows"][0][k] = v
            self.edit.write_bytes(rp.canonical(doc))
            with self.assertRaises(ValueError):
                self.capture()
        self.assertFalse(self.output.exists())

    def test_bad_replay_never_publishes(self):
        digest = self.capture()["archiveSha256"]
        d = json.loads(self.output.read_bytes())
        with self.assertRaises(ValueError):
            self.rebuild("0"*64)
        for v in ({"childSha256": "0"*64}, {"origin": "invalid"}, {"extra": 1},
                  {"rows": list(reversed(d["rows"]))}, {"candidateSha256": "0"*64}):
            raw = rp.canonical({**d, **v})
            self.output.write_bytes(raw)
            with self.assertRaises(ValueError):
                self.rebuild(rp.sha(raw))
            self.assertFalse(self.out.exists())
            self.assertFalse(list(self.root.glob("*.partial")))
        self.output.write_bytes(rp.canonical(d))
        self.base.write_bytes(self.src[:-1] + b"!")
        with self.assertRaisesRegex(ValueError, "parent"):
            self.rebuild(digest)
        self.assertFalse(self.out.exists())

    def test_duplicate_fields(self):
        for b in (b'{"a":1,"a":2}', b'{"b":{"a":0,"a":1}}', b'{"c":NaN}'):
            with self.assertRaises(ValueError):
                rp.decode(b)

    def test_exclusive_destinations(self):
        h = self.capture()["archiveSha256"]
        self.out.write_bytes(b"prior")
        with self.assertRaises(ValueError):
            self.capture()
        with self.assertRaises(ValueError):
            self.rebuild(h)
        self.assertEqual(self.out.read_bytes(), b"prior")
        with self.assertRaises(OSError):
            with rp.fresh(self.root / "race.gguf", ".gguf") as f:
                f.write(b"test")
                (self.root / "race.gguf").write_bytes(b"other")
        self.assertEqual((self.root / "race.gguf").read_bytes(), b"other")

    def test_link_or_source_change(self):
        with self.assertRaises(ValueError):
            with rp.source(self.edit, 10000):
                self.edit.write_bytes(b"changed")
        os.link(self.base, self.root / "alias.gguf")
        with self.assertRaises(ValueError):
            with rp.source(self.base, len(self.src), exact=True):
                self.fail()


if __name__ == "__main__":
    unittest.main()
