"""Synthetic, self-contained entry point checks. No queue or working lab required."""
import copy
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = Path(__file__).resolve().parent
RUN = 'cedar_w4_dot80_v2_both_skills_multiseed_dec25'
WSP = 'cedar_wsp_ssn_integration_dec25'
PARENT = 'e0d1f364453519bb549f211413827dc167a3882017da74fb21d81761908a6fae'
ANCESTOR = 'e54b470799790724d876db37cc8c777d523c04bb574224121864d2a3faec4cea'
SEEDS = {'1': 20261225901, '2': 20261225999}
WORLDS = ((663601, 6), (663619, 7), (663637, 8))
FIRST = 'arm_w4_ei_dt_ssn_arss_s1'
BASE = 'arm_sameparent_fulltune_s1'
SKILLS = ('pick_place', 'bimanual_handoff', 'friction_push', 'dual_sort')
MARKER = 'PRIVATE_FIXTURE_MUST_NEVER_BE_ECHOED'


def write(path, x):
    path.parent.mkdir(parents=True, exist_ok=True)
    data = json.dumps(x).encode()
    path.write_bytes(data)
    return hashlib.sha256(data).hexdigest()


def fixture(directory):
    """Deliberately distinct from every recorded run, including the manifest."""
    manifest = directory.parent/'cedar_live_godot_bimanual_bank_dec25'/'bank_manifest.json'
    r = dict(schema='cedar.w4_dot80_both_skills_multiseed/v1', seeds=SEEDS.copy(),
             parent_518m_sha256=ANCESTOR, shared_starting_parent_sha256=PARENT,
             bank_manifest_sha256=write(manifest, dict(synthetic=True,
                 schema='cedar.live_godot_bimanual_train_bank/v1', train_only=True, oracle_coords_in_prompts=False,
                 train_seeds=[222], train_layouts=[1, 2], sealed_eval_layouts=[6, 7, 8],
                 sealed_eval_seed_prefix='663xxx', n_rows=208)), k_w4_ei=384,
             iso_param_to_dt_ssn_k512=True, seed1_gate_pass=False, arms={})
    for j, seed in SEEDS.items():
        for kind, prefix in (('ei', FIRST[:-1]), ('fulltune', BASE[:-1])):
            name = prefix + j
            ok = kind == 'ei'
            gd = dict(dual_total=3, dual_both_held_14cm=3 if ok else 0,
                      dual_both_held_14cm_2step=3 if ok else 0, dual_mean_valid_rate=1.0, episodes=[])
            for world, layout in WORLDS:
                tag = f'{name}_dual_lift_s{world}_L{layout}'
                ep = dict(tag=tag, seed=world, layout=layout, steps=22, valid_cmds=22,
                          clamped_cmds=0, both_held_14cm=ok, both_held_14cm_2step=ok,
                          max_lift_b1_cm=20.0, max_lift_b2_cm=20.0)
                gd['episodes'].append(ep)
                trace = [dict(t=i, valid=True, clamped=False, raw_cmd=MARKER, left_held=1,
                              right_held=2 if ok else 0, lift_b1_m=.2, lift_b2_m=.2) for i in range(22)]
                write(directory/'godot_runs'/tag/'summary.json',
                      dict(**ep, arm=name, valid_rate=1.0, task_mode='dual_lift', impulse_injected=False,
                           zero_tactile=False, rgb_blanked=False, both_max_consec_steps=22 if ok else 0, trace=trace))
            ret = dict(w1_mujoco_sub_n=8, w1_mujoco_sub_ok=0, w1_mujoco_full24=None,
                       w1_mujoco_sub_per_skill=dict.fromkeys(SKILLS, '0/2'), w2_cli_exact=.5,
                       w3_kin_sub_acc=.5, max_7dom_delta_bpt=.04,
                       delta_7dom_512ctx=dict.fromkeys(('wiki','python','stories','cpython','english_test',
                                                        'english_validation','gutenberg_held'), .04))
            arm = dict(arm=name, seed=seed, kind=kind, checkpoint_bytes=100, retention=ret, godot_live=gd,
                       checkpoint_sha256=hashlib.sha256(name.encode()).hexdigest(), checkpoint_path=MARKER)
            if not ok:
                arm['temp_ckpt_removed'] = True
            if name == FIRST:
                arm['seed1_gate_pass'] = False
            write(directory/'arms'/(name+'.json'), arm)
            r['arms'][name] = arm
    write(directory/'result.json', r)
    return r


class Receipts(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.lab = Path(tmp.name)
        self.home = self.lab/'copy'/'scripts'/'cedar-training-desk'
        self.home.mkdir(parents=True)
        for name in ('hemlock_train.py', 'neon_receipts.py'):
            shutil.copyfile(HERE/name, self.home/name)
        self.dir = self.lab/'liquid-continual-dec22-v1'/RUN
        self.r = fixture(self.dir)
        self.a = self.r['arms'][FIRST]
        self.summary = self.dir/'godot_runs'/self.a['godot_live']['episodes'][0]['tag']/'summary.json'

    def cli(self, *args, rc=0):
        p = subprocess.run([sys.executable, '-I', '-B', '-S', str(self.home/'hemlock_train.py'),
                            'receipts', *args], cwd=self.lab, capture_output=True, timeout=12)
        self.assertEqual(p.stderr, b'')
        self.assertEqual(p.returncode, rc, p.stdout[:400])
        self.assertNotIn(MARKER.encode(), p.stdout)
        self.assertNotIn(str(self.lab).encode(), p.stdout)
        z = json.loads(p.stdout)
        self.assertEqual(z['schema'], 'hemlock.neon.receipts/v1')
        self.assertIs(z['ok'], rc == 0)
        if rc:
            self.assertTrue(z['issues'])
            self.assertNotIn('comparison', z)
        return z

    def bad(self, key, code=None):
        write(self.dir/'result.json', self.r)
        x = self.cli('compare', RUN, rc=2)['issues'][0]
        self.assertIn(key, x['field'])
        if code:
            self.assertEqual(code, x['code'])

    def sync(self):
        write(self.dir/'arms'/(FIRST+'.json'), self.a)

    def test_paired_both_seeds_failed_gate_is_valid_evidence(self):
        j = self.cli('compare', RUN)
        e = j['evidence']
        self.assertFalse(e['checkpoint_bytes_verified'])
        self.assertFalse(e['provenance']['bank_matches_known_producer'])
        self.assertEqual(e['integrity'], 'local_consistency_only')
        self.assertEqual(e['cold_reload'], 'unattested')
        self.assertEqual(len(e['files']), 18)
        self.assertFalse(e['provenance']['seed1_gate_pass'])
        self.assertEqual([v['training_seed'] for v in j['comparison']], list(SEEDS.values()))
        for v in j['comparison']:
            self.assertEqual(v['candidate_minus_baseline']['godot_dual_2step_of_3'], 3)
            self.assertNotIn('unpaired_mujoco_full24', v['candidate_minus_baseline'])
        self.assertIsNone(j['comparison'][1]['producer_gate'])

    def test_no_side_effects_and_no_queue(self):
        def snapshot():
            return sorted((p.relative_to(self.lab), p.stat().st_size, p.stat().st_mtime_ns)
                          for p in self.lab.rglob('*'))
        before = snapshot()
        self.cli('list')
        self.cli('verify', RUN)
        self.cli('verify', 'run-2', rc=2)
        self.assertEqual(snapshot(), before)

    def test_pin_and_cold(self):
        e = self.cli('verify', RUN)['evidence']
        self.cli('compare', RUN, '--sha256', e['result_sha256'].upper(), '--bundle-sha256', e['bundle_sha256'])
        self.cli('verify', RUN, '--sha256', 'a'*64, rc=2)
        self.cli('compare', RUN, '--sha256', 'bad', rc=2)
        self.assertEqual(self.cli('compare', RUN, '--require-cold', rc=3)['issues'][0]['code'],
                         'missing_cold_witness')

    def test_bundle_catches_changed_trace_beyond_result(self):
        pin = self.cli('verify', RUN)['evidence']['bundle_sha256']
        t = json.loads(self.summary.read_bytes())
        t['trace'][0]['raw_cmd'] = 'different'
        write(self.summary, t)
        self.cli('compare', RUN, '--bundle-sha256', pin, rc=2)

    def test_unknown_schema(self):
        self.r['schema'] = 'other'
        self.bad('schema')

    def test_missing_baseline(self):
        del self.r['arms'][BASE]
        self.bad(BASE, 'incomplete_seed_or_baseline')

    def test_substituted_parent(self):
        self.r['shared_starting_parent_sha256'] = '0'*64
        self.bad('shared_starting_parent_sha256')

    def test_mismatched_seed(self):
        self.a['seed'] = SEEDS['2']
        self.sync()
        self.bad('seed')

    def test_mismatched_bank(self):
        self.r['bank_manifest_sha256'] = '0'*64
        self.bad('bank_manifest_sha256')

    def test_overlap_with_eval_world_despite_matching_manifest_hash(self):
        path = self.dir.parent/'cedar_live_godot_bimanual_bank_dec25'/'bank_manifest.json'
        x = json.loads(path.read_bytes())
        x['train_seeds'].append(WORLDS[0][0])
        self.r['bank_manifest_sha256'] = write(path, x)
        self.bad('train_seeds', 'invalid_or_overlapping_train_split')

    def test_missing_sidecar(self):
        (self.dir/'arms'/(BASE+'.json')).unlink()
        self.bad(BASE, 'missing_evidence')

    def test_different_sidecar(self):
        self.a['checkpoint_bytes'] += 1
        self.bad('sidecar')

    def test_reused_identity(self):
        self.a['checkpoint_sha256'] = self.r['arms'][BASE]['checkpoint_sha256']
        self.sync()
        self.bad('checkpoint_sha256', 'reused_checkpoint')

    def test_wrong_gate(self):
        self.a['seed1_gate_pass'] = self.r['seed1_gate_pass'] = True
        self.sync()
        self.bad('seed1_gate_pass')

    def test_wrong_steps_or_held_id_or_ablation(self):
        for field, val in [('t', 2), ('left_held', 2), ('right_held', 1), ('valid', 1),
                           ('lift_b1_m', .14), ('lift_b2_m', .01), ('clamped', True)]:
            with self.subTest(field=field):
                t = json.loads(self.summary.read_bytes())
                edited = copy.deepcopy(t)
                edited['trace'][3][field] = val
                write(self.summary, edited)
                self.cli('compare', RUN, rc=2)
                write(self.summary, t)
        t['rgb_blanked'] = True
        write(self.summary, t)
        self.bad('rgb_blanked')

    def test_invalid_counts(self):
        self.a['retention']['w1_mujoco_sub_ok'] = True
        self.sync()
        self.bad('w1_mujoco_sub_ok', 'invalid_count')

    def test_inconsistent_scores(self):
        self.a['retention']['w1_mujoco_sub_ok'] = 1
        self.sync()
        self.bad('mujoco.sum')

    def test_unknown_or_unsafe_ids(self):
        for run in ('../run-1', 'run-001', 'X:\\run-2', RUN + '/result.json', 'run-2:stream'):
            self.assertEqual(self.cli('verify', run, rc=2)['issues'][0]['code'], 'unsupported_id')
        self.cli('verify', rc=2)

    def test_duplicate_or_broken_json(self):
        for payload in (b'{"gate":false,"gate":true}', b'{"x":NaN}', b'{"x":1e999}', b'{',
                        b'[]', b'\xff', b' '*2097153):
            (self.dir/'result.json').write_bytes(payload)
            self.cli('compare', RUN, rc=2)

    def test_link(self):
        os.link(self.summary, self.lab/'additional-name')
        self.bad('summary.json', 'not_single_regular_file')

    def test_desk_plan_must_be_present(self):
        write(self.lab/'hemlock-training-desk/jobs/run-2/result.json',
              dict(base_sha='a'*64, candidate_sha='b'*64, steps=110))
        z = self.cli('verify', 'run-2', rc=2)
        self.assertTrue(z['issues'][0]['field'].endswith('plan.json'))

    def test_desk_rejects_changed_source(self):
        write(self.lab/'hemlock-training-desk/jobs/run-2/result.json',
              dict(base_sha='a'*64, candidate_sha='b'*64, steps=110))
        write(self.lab/'hemlock-training-desk/jobs/run-2/plan.json', dict(seed=3))
        write(self.dir.parent/'cedar_weight_cl_motor_dispatch_v2/dev/protocol.json', dict(train=[]))
        z = self.cli('verify', 'run-2', rc=2)
        self.assertEqual(z['issues'][0]['field'], 'desk.protocol_sha256')

    def test_routed_knockout_uses_four_matching_buckets(self):
        d = dict(columnar_2d_table_reasoning=64, negation_and_scope_logic=64, villager_grid=96, matter_dag=112)
        sizes = dict(columnar_2d_table_reasoning_sealed64=64, negation_and_scope_logic_sealed64=64,
                     villager_grid_sealed_8x8=32, villager_grid_sealed_16x16=32, villager_grid_ood_32x32=16,
                     villager_grid_ood_64x64=16, matter_dag_sealed_d4=32, matter_dag_sealed_d8=32,
                     matter_dag_ood_d16=24, matter_dag_ood_d32=24)
        prior = dict(old_pt=16, old_wf=24, old_forest=32, old_vr=24, W1_phys=24, W2_copy=32, W3_craft=32)
        flow = {k: dict(n=n, e2e_exact_str=f'{n//2}/{n}', e2e_exact_acc=.5,
                        routing_str=f'{n}/{n}', routing_recall=1.0) for k,n in sizes.items()}
        knockout = {k: dict(n=n, e2e_exact_str=f'1/{n}', e2e_exact_ok=1, routed_count=0)
                    for k,n in sizes.items() if k.endswith(('sealed64', '_8x8', '_d4'))}
        r = dict(schema='cedar.wsp_ssn_integration_result/v1', parent_518m_sha=ANCESTOR,
                 dt_ssn_3w_sha=PARENT, checkpoint=dict(path=MARKER, bytes=33, sha256='c'*64),
                 wsp_e2e_eval=flow, drop_wsp_knockout=knockout,
                 gate_precision_recall={k:dict(tp=n, fp=0, fn=0, precision=1.0, recall=1.0) for k,n in d.items()},
                 prior_7dom_exact_zero_specificity={k:dict(n=n, exact_zero_count=n, exact_zero_specificity=1.0)
                                                    for k,n in prior.items()},
                 native_cedar_retention=dict(w1_mujoco_sub_n=8, w1_mujoco_sub_ok=0,
                     w1_mujoco_sub_per_skill=dict.fromkeys(SKILLS, '0/2'), w2_cli_n=48, w2_cli_exact_ok=1,
                     w3_kin_n=64, w3_kin_exact_ok=2))
        p = self.dir.parent/WSP/'result.json'
        write(p, r)
        z = self.cli('compare', WSP)
        self.assertEqual(sum(x['n']for x in z['comparison']), 192)
        self.assertEqual(sum(x['system_minus_disabled'] for x in z['comparison']), 92)
        self.assertIsNone(z['evidence']['provenance']['training_seed_recorded'])
        self.cli('compare', WSP, RUN, rc=3)
        first = next(iter(knockout))
        for key, value in [('routed_count', 1), ('n', 4), ('e2e_exact_ok', 3)]:
            updated = copy.deepcopy(r)
            updated['drop_wsp_knockout'][first][key] = value
            write(p, updated)
            self.cli('compare', WSP, rc=2)
        del knockout[first]
        write(p, r)
        self.cli('compare', WSP, rc=2)


if __name__ == '__main__':
    unittest.main()
