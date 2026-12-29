"""Optional read-only checks on this Windows host. Uses previously observed JSON hashes."""
import json
from pathlib import Path
import subprocess
import sys
import unittest

DESK = Path(__file__).resolve().with_name('hemlock_train.py')
PINS = {
    'cedar_w4_dot80_v2_both_skills_multiseed_dec25': (
        '29121a28fb5409f5fe92f81180359b6e44b208aeffb1f76a2cc77d264fdb8d97',
        'f34b85e592d8922bd4652144b8ed515c3be4929b740d7a279df809670c7ec06f'),
    'cedar_wsp_ssn_integration_dec25': (
        '6b7c34aea7e62f4aba35fe1e8b75bdcfa7d6c4dafc6324d73dd734fe3bc2456d',
        'e80064fc07d0bd4fb4a139fb2eadfea0b37ca67e94b7b95e8ab6fdab0f8a3c74'),
    'run-2': (
        'e6706e3d3391df82eff3ff3f9b37c4206de613786086bc3ae9f724aacf02bbce',
        'e49fcb31f785e84e343accf8cfa2d4936639c974bb998468144c44aea3c1e37e'),
    'run-3': (
        '78aad56563f4d7963184b48feb62982320521039c60a065907f0c8af74610b84',
        '0a833330f173529cd1aa1a3d33d01f7c138cf79cba5b1602531a9c7071b7ac80'),
}
W4, WSP, OLD, NEW = PINS


class WindowsReceipts(unittest.TestCase):
    def cli(self, op, run, *more, code=0):
        args = [sys.executable, '-I', '-B', '-S', str(DESK), 'receipts', op, run, *more]
        if run in PINS:
            digest, bundle = PINS[run]
            args.extend(['--sha256', digest, '--bundle-sha256', bundle])
        p = subprocess.run(args, capture_output=True, timeout=20)
        self.assertEqual(p.stderr, b'')
        j = json.loads(p.stdout)
        self.assertEqual(p.returncode, code, j['issues'])
        self.assertEqual(j['ok'], code == 0)
        if code:
            self.assertNotIn('comparison', j)
        if run in PINS:
            e = j['evidence']
            self.assertTrue(e['result_pin_matched'] and e['bundle_pin_matched'])
            self.assertFalse(e['checkpoint_bytes_verified'])
            self.assertEqual(e['cold_reload'], 'unattested')
        return j

    def test_w4_seed_controls(self):
        x = self.cli('compare', W4)
        self.assertEqual(len(x['evidence']['files']), 18)
        self.assertTrue(x['evidence']['provenance']['bank_matches_known_producer'])
        a, b = x['comparison']
        self.assertEqual([a['training_seed'], b['training_seed']], [20261225901, 20261225999])
        for arm, retained in [(a, 3), (b, 2)]:
            self.assertEqual(arm['candidate']['scores']['godot_dual_2step_of_3'], 3)
            self.assertEqual(arm['baseline']['scores']['godot_dual_2step_of_3'], 3)
            self.assertEqual(arm['candidate']['scores']['mujoco_sub_of_8'], retained)
            self.assertEqual(arm['baseline']['scores']['mujoco_sub_of_8'], 0)
        self.assertTrue(a['producer_gate'])
        self.assertIsNone(b['producer_gate'])
        self.assertFalse(b['meets_seed1_thresholds'])

    def test_wsp_no_unpaired_credit(self):
        x = self.cli('compare', WSP)
        self.assertEqual(len(x['comparison']), 4)
        self.assertEqual(sum(k['n'] for k in x['comparison']), 192)
        self.assertIsNone(x['evidence']['provenance']['training_seed_recorded'])

    def test_failed_pilot_is_real_evidence(self):
        j = self.cli('compare', OLD)
        d = j['evidence']['provenance']
        self.assertFalse(d['gate'])
        self.assertIsNone(d['validation_seed_recorded'])
        self.assertEqual(d['replay_seed'], 849378)
        self.assertEqual(j['comparison']['candidate_minus_baseline']['old+']['selected'], -7)

    def test_succeeded_pilot(self):
        j = self.cli('verify', NEW)
        self.assertTrue(j['evidence']['provenance']['gate'])
        self.assertNotIn('comparison', j)

    def test_no_cross_seed_or_parent_ranking(self):
        x = self.cli('compare', OLD, NEW, code=3)
        self.assertEqual(x['other_evidence']['bundle_sha256'], PINS[NEW][1])
        self.assertTrue({'parent_sha256','replay_seed','validation_seed_inferred_from_pilot'}
                        <= {i['field'] for i in x['issues']})

    def test_cold_is_unattested(self):
        x = self.cli('compare', W4, '--require-cold', code=3)
        self.assertEqual(x['issues'][0]['code'], 'missing_cold_witness')

    def test_partial_w4_is_not_a_second_matched_run(self):
        x = self.cli('compare', 'cedar_w4_dot80_both_skills_multiseed_dec25', code=2)
        self.assertEqual(x['issues'][0]['code'], 'incomplete_seed_or_baseline')

    def test_unfinished_plan(self):
        x = self.cli('verify', 'run-1', code=2)
        self.assertEqual(x['issues'][0]['code'], 'missing_evidence')


if __name__ == '__main__':
    unittest.main()
