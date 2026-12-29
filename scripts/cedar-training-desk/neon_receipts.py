"""Read-only verification of completed Cedar JSON evidence. No trainer imports."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import random
import re
import stat
import sys

LAB = Path(__file__).resolve().parents[3]
LIQUID = 'liquid-continual-dec22-v1'
JOBS = ('hemlock-training-desk', 'jobs')
PARENT = 'e0d1f364453519bb549f211413827dc167a3882017da74fb21d81761908a6fae'
ANCESTOR = 'e54b470799790724d876db37cc8c777d523c04bb574224121864d2a3faec4cea'
W4 = 'cedar.w4_dot80_both_skills_multiseed/v1'
RUNS = ('cedar_w4_dot80_both_skills_multiseed_dec25',
        'cedar_w4_dot80_v2_both_skills_multiseed_dec25')
WORLDS = [(663601, 6), (663619, 7), (663637, 8)]
STAGES = ('old+', 'old-', 'new+', 'new-')
SKILLS = ('pick_place', 'bimanual_handoff', 'friction_push', 'dual_sort')
DOMAINS = {'wiki', 'python', 'stories', 'cpython', 'english_test',
           'english_validation', 'gutenberg_held'}
HEX = r'[a-f0-9]{64}'
DESK_ID = r'run-([1-9][0-9]{0,8})'
LIMIT = 2 * 1024**2


class Issue(Exception):
    def __init__(self, code, field):
        self.info = dict(code=code, field=field)


def check(ok, field, code='mismatch'):
    if not ok:
        raise Issue(code, field)


def obj(value, field):
    check(type(value) is dict, field, 'expected_object')
    return value


def get(row, key, field):
    check(key in obj(row, field), field + '.' + key, 'missing_field')
    return row[key]


def same(value, expected, field):
    # JSON booleans, integers and floats must not silently compare equal.
    check(canon(value) == canon(expected), field)


def expect(row, key, expected, field):
    same(get(row, key, field), expected, field + '.' + key)


def integer(row, key, lo, hi, field):
    n = get(row, key, field)
    check(type(n) is int and lo <= n <= hi, field + '.' + key, 'invalid_count')
    return n


def number(row, key, field, lo=-1e6, hi=1e6):
    n = get(row, key, field)
    check(type(n) in (int, float) and lo <= n <= hi and math.isfinite(n),
          field + '.' + key, 'invalid_number')
    return n


def digest(row, key, field):
    h = get(row, key, field)
    check(type(h) is str and re.fullmatch(HEX, h), field + '.' + key, 'invalid_sha256')
    return h


def canon(data):
    return json.dumps(data, sort_keys=True, allow_nan=False, separators=(',', ':')).encode()


def strict(data, field):
    def unique(items):
        out = {}
        for k, v in items:
            check(k not in out, field, 'duplicate_key')
            out[k] = v
        return out
    try:
        x = json.loads(data.decode('utf-8-sig'), object_pairs_hook=unique)
        canon(x)  # reject NaN, infinities, including exponent overflow
    except (ValueError, OverflowError, RecursionError):
        raise Issue('invalid_json', field)
    return obj(x, field)


def local(parts, directory=False):
    # Only the fixed producer paths below reach this function. No paths from JSON.
    path = LAB
    name = '/'.join(parts)
    for i, part in enumerate(parts):
        check(re.fullmatch(r'[a-zA-Z0-9_][a-zA-Z0-9_.+-]*', part), name, 'invalid_path')
        path = path / part
        try:
            s = path.lstat()
        except FileNotFoundError:
            raise Issue('missing_evidence', name)
        except OSError:
            raise Issue('unreadable', name)
        check(not stat.S_ISLNK(s.st_mode) and not getattr(s, 'st_file_attributes', 0) & 1024,
              name, 'link_or_junction')
        if directory or i < len(parts) - 1:
            check(stat.S_ISDIR(s.st_mode), name, 'not_directory')
        else:
            check(stat.S_ISREG(s.st_mode) and s.st_nlink == 1, name, 'not_single_regular_file')
    return path, s


def snapshot(s):
    return (s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns)


class Evidence:
    def __init__(self):
        self.hashes = {}
        self.stamps = {}

    def load(self, *parts):
        name = '/'.join(parts)
        path, first = local(parts)
        check(0 < first.st_size <= LIMIT, name, 'size_out_of_range')
        try:
            with path.open('rb') as file:
                # Windows exposes different ctime semantics on path and handle.
                opened = snapshot(os.fstat(file.fileno()))
                check(opened[:4] == snapshot(first)[:4], name, 'changed')
                data = file.read(LIMIT + 1)
                check(len(data) == first.st_size and
                      snapshot(os.fstat(file.fileno())) == opened, name, 'changed')
        except OSError:
            raise Issue('unreadable', name)
        h = hashlib.sha256(data).hexdigest()
        self.stamps[parts] = snapshot(first)
        self.hashes[name] = h
        return strict(data, name), h

    def finish(self):
        for parts, stamp in self.stamps.items():
            check(snapshot(local(parts)[1]) == stamp, '/'.join(parts), 'changed')
        return hashlib.sha256(canon(self.hashes)).hexdigest()


def plan_check(files, run, base):
    plan, h = files.load(*JOBS, run, 'plan.json')
    protocol, source = files.load(LIQUID, 'cedar_weight_cl_motor_dispatch_v2', 'dev', 'protocol.json')
    same(source, '650b1b38c70a51fea3dd2fe484ec91c886ceaeae3252b9232283de6da619bebc',
         'desk.protocol_sha256')
    expect(plan, 'source_sha', source, 'plan')
    expect(plan, 'checkpoint_sha', base, 'plan')
    serial = int(run[4:])
    expect(plan, 'seed', 849376 + serial, 'plan')
    check(plan.get('mode') in ('uniform', 'balanced'), 'plan.mode')
    rows = get(plan, 'rows', 'plan')
    check(type(rows) is list and 16 <= len(rows) <= 128 and len(rows) % 4 == 0, 'plan.rows')
    train = get(protocol, 'train', 'protocol')
    rng = random.Random(plan['seed'])
    if plan['mode'] == 'balanced':
        sample = [r for k in STAGES for r in rng.sample([x for x in train if x['name'] == k], len(rows)//4)]
    else:
        sample = rng.sample(train, len(rows))
    same(rows, sample, 'plan.replayed_training_sample')
    expect(plan, 'counts', {k: sum(r['name'] == k for r in sample) for k in STAGES}, 'plan')
    expect(plan, 'ids', [[x['r']['id'], x['name'], x['noise']] for x in sample], 'plan')
    return dict(plan_sha256=h, source_sha256=source, replay_seed=plan['seed'],
                replay_method=plan['mode'], replay_count=len(rows),
                validation_seed_inferred_from_pilot=782311501 + serial * 103,
                validation_seed_recorded=None, training_seed_recorded=None)


def desk(files, run, r):
    # The shipped pilot has no version field. Refuse an unrecognized version.
    check('schema' not in r, 'result.schema', 'unsupported_schema')
    base = digest(r, 'base_sha', 'result')
    child = digest(r, 'candidate_sha', 'result')
    check(base != child, 'result.candidate_sha', 'same_as_parent')
    expect(r, 'steps', 110, 'result')
    provenance = plan_check(files, run, base)
    scores = {}
    for key in ('before', 'scores'):
        data = obj(get(r, key, 'result'), key)
        check(set(data) == set(STAGES), key, 'missing_or_extra_condition')
        scores[key] = {}
        for k in STAGES:
            title = key + '.' + k
            expect(data[k], 'n', 24, title)
            scores[key][k] = {m: integer(data[k], m, 0, 24, title)
                              for m in ('selected', 'free_next_token')}
    delta = {k: {m: scores['scores'][k][m] - v for m, v in scores['before'][k].items()}
             for k in STAGES}
    gate = (all(scores['scores'][k]['selected'] >= .90*24 for k in STAGES)
            and all(delta[k]['selected'] >= -1 for k in STAGES[:2]))
    expect(r, 'gate', gate, 'result')
    details = dict(kind='desk_pilot', gate=gate, baseline='same_run_before',
                   parent_sha256=base, candidate_sha256=child, **provenance)
    paired = dict(unit='correct_count', n_per_condition=24, baseline=scores['before'],
                  candidate=scores['scores'], candidate_minus_baseline=delta)
    return details, paired


def episode(files, run, arm, entry, seed, layout):
    tag = f'{arm}_dual_lift_s{seed}_L{layout}'
    expect(entry, 'tag', tag, tag)
    x, _ = files.load(LIQUID, run, 'godot_runs', tag, 'summary.json')
    for key, expected in dict(tag=tag, arm=arm, seed=seed, layout=layout, steps=22,
                              task_mode='dual_lift', zero_tactile=False, rgb_blanked=False,
                              impulse_injected=False).items():
        expect(x, key, expected, tag)
    for key in ('seed', 'layout', 'steps', 'valid_cmds', 'clamped_cmds',
                'max_lift_b1_cm', 'max_lift_b2_cm', 'both_held_14cm', 'both_held_14cm_2step'):
        expect(entry, key, get(x, key, tag), tag + '.result')
    trace = get(x, 'trace', tag)
    check(type(trace) is list and len(trace) == 22, tag + '.trace', 'incomplete_trace')
    streak = longest = valid = clamped = 0
    peaks = [0, 0]
    for i, step in enumerate(trace):
        field = f'{tag}.trace[{i}]'
        expect(step, 't', i, field)
        check(type(get(step, 'raw_cmd', field)) is str, field + '.raw_cmd')
        for key in ('valid', 'clamped'):
            check(type(get(step, key, field)) is bool, field + '.' + key, 'expected_bool')
        valid += step['valid']
        clamped += step['clamped']
        held = [integer(step, k, 0, 2, field) for k in ('left_held', 'right_held')]
        lift = [number(step, k, field, -10, 10) for k in ('lift_b1_m', 'lift_b2_m')]
        peaks = list(map(max, peaks, lift))
        # Producer compares unrounded metres, then stores four decimals.
        if held == [1, 2] and min(lift) == .14:
            raise Issue('rounded_threshold_ambiguous', field)
        streak = streak + 1 if held == [1, 2] and min(lift) > .14 else 0
        longest = max(longest, streak)
    for j, peak in enumerate(peaks, 1):
        check(abs(number(x, f'max_lift_b{j}_cm', tag) - peak * 100) < .010001,
              tag + '.peak_lift')
    for key, expected in dict(valid_cmds=valid, clamped_cmds=clamped, valid_rate=round(valid / 22, 4),
                              both_max_consec_steps=longest, both_held_14cm=longest > 0,
                              both_held_14cm_2step=longest >= 2).items():
        expect(x, key, expected, tag)
    return longest, valid, clamped, x['valid_rate']


def mujoco(per_skill, count, total, field):
    check(set(obj(per_skill, field)) == set(SKILLS), field, 'skill_set')
    wins = 0
    for skill in SKILLS:
        val = per_skill[skill]
        n = total // 4
        check(type(val) is str and re.fullmatch(f'[0-{n}]/{n}', val), field + '.' + skill)
        wins += int(val[0])
    same(wins, count, field + '.sum')


def arm_review(files, run, r, name, kind, seed):
    a = get(r['arms'], name, 'arms')
    detail, _ = files.load(LIQUID, run, 'arms', name + '.json')
    same(a, detail, name + '.sidecar')
    for k, val in dict(arm=name, kind=kind, seed=seed).items():
        expect(a, k, val, name)
    checkpoint = digest(a, 'checkpoint_sha256', name)
    integer(a, 'checkpoint_bytes', 1, 10**11, name)
    if kind == 'fulltune':
        expect(a, 'temp_ckpt_removed', True, name)
    gd = obj(get(a, 'godot_live', name), name)
    expect(gd, 'dual_total', 3, name)
    eps = get(gd, 'episodes', name)
    check(type(eps) is list and len(eps) == 3, name + '.episodes', 'world_count')
    rows = [episode(files, run, name, e, *world) for e, world in zip(eps, WORLDS)]
    once = sum(t > 0 for t, *_ in rows)
    twice = sum(t > 1 for t, *_ in rows)
    expect(gd, 'dual_both_held_14cm', once, name)
    expect(gd, 'dual_both_held_14cm_2step', twice, name)
    expect(gd, 'dual_mean_valid_rate', round(sum(a[3] for a in rows)/3, 4), name)
    ret = obj(get(a, 'retention', name), name)
    expect(ret, 'w1_mujoco_sub_n', 8, name)
    mj = integer(ret, 'w1_mujoco_sub_ok', 0, 8, name)
    mujoco(get(ret, 'w1_mujoco_sub_per_skill', name), mj, 8, name + '.mujoco')
    extra = get(ret, 'w1_mujoco_full24', name)
    full = None
    if kind == 'ei' and mj >= 3:
        expect(extra, 'n', 24, name + '.full24')
        full = integer(extra, 'ok', 0, 24, name)
        mujoco(get(extra, 'per_skill', name), full, 24, name + '.full24')
    else:
        same(extra, None, name + '.full24')
    domains = obj(get(ret, 'delta_7dom_512ctx', name), name)
    check(set(domains) == DOMAINS, name + '.domains')
    drift = max(number(domains, k, name) for k in DOMAINS)
    expect(ret, 'max_7dom_delta_bpt', round(drift, 5), name)
    scores = dict(godot_dual_of_3=once, godot_dual_2step_of_3=twice,
                  godot_valid_of_66=sum(v[1] for v in rows), godot_clamped_of_66=sum(v[2] for v in rows),
                  mujoco_sub_of_8=mj, cli_exact_rate=number(ret, 'w2_cli_exact', name, 0, 1),
                  kin_subset_rate=number(ret, 'w3_kin_sub_acc', name, 0, 1),
                  max_7dom_delta_bpt=drift)
    return dict(arm=name, checkpoint_sha256=checkpoint, scores=scores,
                unpaired_mujoco_full24=full, producer_removed_checkpoint=kind == 'fulltune')

def w4(files, run, r):
    expect(r, 'schema', W4, 'result')
    expect(r, 'k_w4_ei', 384, 'result')
    expect(r, 'iso_param_to_dt_ssn_k512', True, 'result')
    base = digest(r, 'shared_starting_parent_sha256', 'result')
    parent = digest(r, 'parent_518m_sha256', 'result')
    check(base == PARENT,
          'result.shared_starting_parent_sha256')
    check(parent == ANCESTOR,
          'result.parent_518m_sha256')
    manifest, bank = files.load(LIQUID, 'cedar_live_godot_bimanual_bank_dec25', 'bank_manifest.json')
    expect(r, 'bank_manifest_sha256', bank, 'result')
    for k, value in dict(schema='cedar.live_godot_bimanual_train_bank/v1', train_only=True,
                         oracle_coords_in_prompts=False, sealed_eval_layouts=[6, 7, 8],
                         sealed_eval_seed_prefix='663xxx', n_rows=208).items():
        expect(manifest, k, value, 'bank')
    for key, forbidden in (('train_seeds', {s for s, _ in WORLDS}),
                           ('train_layouts', {w for _, w in WORLDS})):
        v = get(manifest, key, 'bank')
        check(type(v) is list and v and all(type(i) is int and i >= 0 for i in v)
              and len(set(v)) == len(v) and not forbidden.intersection(v), 'bank.' + key,
              'invalid_or_overlapping_train_split')
    seeds = {'1': 20261225901, '2': 20261225999}
    expect(r, 'seeds', seeds, 'result')
    arms = obj(get(r, 'arms', 'result'), 'result.arms')
    roster = [(s, 'arm_w4_ei_dt_ssn_arss_s' + s, 'arm_sameparent_fulltune_s' + s) for s in seeds]
    names = {k for _, a, b in roster for k in (a, b)}
    missing = sorted(names.difference(arms))
    check(not missing, 'arms.' + ','.join(missing), 'incomplete_seed_or_baseline')
    check(set(arms) == names, 'arms', 'unexpected_arm')
    rows = []
    identities = {base, parent}
    for index, model, reference in roster:
        seed = seeds[index]
        cand = arm_review(files, run, r, model, 'ei', seed)
        ref = arm_review(files, run, r, reference, 'fulltune', seed)
        for arm in (cand, ref):
            pin = arm['checkpoint_sha256']
            check(pin not in identities, arm['arm'] + '.checkpoint_sha256', 'reused_checkpoint')
            identities.add(pin)
        a, b = cand['scores'], ref['scores']
        gate = (a['godot_dual_of_3'] == 3 and a['mujoco_sub_of_8'] >= 3
                and a['cli_exact_rate'] >= .4792 and a['max_7dom_delta_bpt'] <= .03)
        if index == '1':
            expect(r, 'seed1_gate_pass', gate, 'result')
            expect(arms[model], 'seed1_gate_pass', gate, model)
        rows.append(dict(training_seed=seed, candidate=cand, baseline=ref,
                         candidate_minus_baseline={k: round(a[k]-b[k], 8) for k in a},
                         meets_seed1_thresholds=gate, producer_gate=gate if index == '1' else None))
    return dict(kind=W4, parent_sha256=base, ancestor_sha256=parent, bank_manifest_sha256=bank,
                bank_matches_known_producer=bank == '33e6b389af385503884ba2a358f31466d3aac939ee5a6ed47bb17226bb069259',
                seed1_thresholds=dict(godot_dual_min=3, mujoco_sub_min=3,
                                      cli_exact_min=.4792, max_7dom_delta_bpt_max=.03),
                godot_evidence='recounted_from_summary_traces',
                retention_evidence='reported_aggregates',
                baseline='same_parent_fulltune_per_training_seed', training_seeds=list(seeds.values()),
                evaluation_seed_layout=WORLDS, seed1_gate_pass=r['seed1_gate_pass'],
                excludes=['conditional_mujoco_full24', 'drop_w4_control', 'training_metrics']), rows


WSP_ID = 'cedar_wsp_ssn_integration_dec25'
WSP_BUCKETS = {
    'columnar_2d_table_reasoning_sealed64': 64, 'negation_and_scope_logic_sealed64': 64,
    'villager_grid_sealed_8x8': 32, 'villager_grid_sealed_16x16': 32,
    'villager_grid_ood_32x32': 16, 'villager_grid_ood_64x64': 16,
    'matter_dag_sealed_d4': 32, 'matter_dag_sealed_d8': 32,
    'matter_dag_ood_d16': 24, 'matter_dag_ood_d32': 24,
}
KNOCKOUT = {'columnar_2d_table_reasoning_sealed64', 'negation_and_scope_logic_sealed64',
            'villager_grid_sealed_8x8', 'matter_dag_sealed_d4'}


def fraction(row, key, n, field):
    s = get(row, key, field)
    check(type(s) is str and re.fullmatch(r'(0|[1-9][0-9]?)/' + str(n), s), field + '.' + key)
    wins = int(s.split('/')[0])
    check(wins <= n, field + '.' + key, 'invalid_count')
    return wins


def wsp(files, run, r):
    """The routed system and its knockout are distinct from native-only retention."""
    expect(r, 'schema', 'cedar.wsp_ssn_integration_result/v1', 'result')
    expect(r, 'parent_518m_sha', ANCESTOR, 'result')
    expect(r, 'dt_ssn_3w_sha', PARENT, 'result')
    ckpt = get(r, 'checkpoint', 'result')
    model = digest(ckpt, 'sha256', 'checkpoint')
    check(model not in (ANCESTOR, PARENT), 'checkpoint.sha256', 'reused_checkpoint')
    integer(ckpt, 'bytes', 1, 10**11, 'checkpoint')
    primary = obj(get(r, 'wsp_e2e_eval', 'result'), 'wsp_e2e_eval')
    knockout = obj(get(r, 'drop_wsp_knockout', 'result'), 'drop_wsp_knockout')
    check(set(primary) == set(WSP_BUCKETS), 'wsp_e2e_eval', 'bucket_set')
    check(set(knockout) == KNOCKOUT, 'drop_wsp_knockout', 'baseline_bucket_set')
    domains = ('columnar_2d_table_reasoning', 'negation_and_scope_logic', 'villager_grid', 'matter_dag')
    g = obj(get(r, 'gate_precision_recall', 'result'), 'gate_precision_recall')
    check(set(g) == set(domains), 'gate_precision_recall', 'domain_set')
    pairs = []
    tp = dict.fromkeys(domains, 0)
    counts = dict.fromkeys(domains, 0)
    for key, n in WSP_BUCKETS.items():
        row = primary[key]
        expect(row, 'n', n, key)
        wins = fraction(row, 'e2e_exact_str', n, key)
        routes = fraction(row, 'routing_str', n, key)
        expect(row, 'e2e_exact_acc', round(wins/n, 4), key)
        expect(row, 'routing_recall', round(routes/n, 4), key)
        d = next(domain for domain in domains if key.startswith(domain + '_'))
        tp[d] += routes
        counts[d] += n
        if key in knockout:
            other = knockout[key]
            title = 'knockout.' + key
            expect(other, 'n', n, title)
            expect(other, 'routed_count', 0, title)
            off = fraction(other, 'e2e_exact_str', n, title)
            expect(other, 'e2e_exact_ok', off, title)
            pairs.append(dict(bucket=key, n=n, routed_system_exact=wins,
                              disabled_exact=off, system_minus_disabled=wins-off))
    prior_sizes = dict(old_pt=16, old_wf=24, old_forest=32, old_vr=24, W1_phys=24, W2_copy=32, W3_craft=32)
    total = sum(counts.values()) + sum(prior_sizes.values())
    false_positives = 0
    for d in domains:
        expect(g[d], 'tp', tp[d], d)
        expect(g[d], 'fn', counts[d]-tp[d], d)
        fp = integer(g[d], 'fp', 0, total-counts[d], d)
        false_positives += fp
        expect(g[d], 'precision', round(tp[d]/max(1, tp[d]+fp), 4), d)
        expect(g[d], 'recall', round(tp[d]/counts[d], 4), d)
    prior = obj(get(r, 'prior_7dom_exact_zero_specificity', 'result'), 'prior')
    check(false_positives + sum(tp.values()) <= total, 'gate.false_positives')
    check(set(prior) == set(prior_sizes), 'prior', 'domain_set')
    for d, n in prior_sizes.items():
        expect(prior[d], 'n', n, d)
        good = integer(prior[d], 'exact_zero_count', 0, n, d)
        expect(prior[d], 'exact_zero_specificity', round(good/n, 4), d)
    retention = get(r, 'native_cedar_retention', 'result')
    expect(retention, 'w1_mujoco_sub_n', 8, 'retention')
    mj = integer(retention, 'w1_mujoco_sub_ok', 0, 8, 'retention')
    mujoco(get(retention, 'w1_mujoco_sub_per_skill', 'retention'), mj, 8, 'retention.mujoco')
    for stem, n in (('w2_cli', 48), ('w3_kin', 64)):
        expect(retention, stem + '_n', n, 'retention')
        integer(retention, stem + '_exact_ok', 0, n, 'retention')
    return dict(kind=r['schema'], parent_sha256=PARENT, ancestor_sha256=ANCESTOR,
                candidate_sha256=model, baseline='same_system_with_wsp_disabled',
                training_seed_recorded=None, evaluation_seeds_recorded=None,
                matched_items=sum(x['n'] for x in pairs), all_items=sum(counts.values()),
                excludes=sorted(set(primary)-KNOCKOUT), evidence_level='reported_bucket_counts',
                policy='routed_system_not_native_only'), pairs


def locate(run):
    if run == WSP_ID:
        return (LIQUID, run), wsp
    if run in RUNS:
        return (LIQUID, run), w4
    if re.fullmatch(DESK_ID, run):
        return (*JOBS, run), desk
    raise Issue('unsupported_id', 'run')


def inspect(run, pin=None, bundle=None):
    root, reader = locate(run)
    files = Evidence()
    result, h = files.load(*root, 'result.json')
    for value, name in ((pin, 'sha256'), (bundle, 'bundle_sha256')):
        if value is not None:
            check(re.fullmatch(HEX, value.lower()), name, 'invalid_sha256')
    if pin:
        same(h, pin.lower(), 'result.sha256')
    provenance, pairs = reader(files, run, result)
    tree = files.finish()
    if bundle:
        same(tree, bundle.lower(), 'bundle_sha256')
    record = dict(run=run, result_sha256=h, result_pin_matched=bool(pin),
                  bundle_sha256=tree, bundle_pin_matched=bool(bundle), files=files.hashes,
                  provenance=provenance, cold_reload='unattested', checkpoint_bytes_verified=False,
                  cold_evidence='no_independent_process_and_load_record',
                  integrity='bundle_pin_matched' if bundle else
                            'result_pin_only' if pin else 'local_consistency_only')
    return record, pairs


def inventory():
    runs = [*RUNS, WSP_ID]
    try:
        path, _ = local(JOBS, directory=True)
    except Issue as e:
        if e.info['code'] != 'missing_evidence':
            raise
    else:
        runs.extend(sorted((p.name for p in path.iterdir() if re.fullmatch(DESK_ID, p.name)),
                           key=lambda name: int(name[4:]), reverse=True)[:100])
    items = []
    for run in runs:
        root, _ = locate(run)
        try:
            local((*root, 'result.json'))
            state = 'present_unchecked'
        except Issue as e:
            state = e.info['code']
        items.append(dict(run=run, result=state))
    return items


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise Issue('usage', 'see receipts --help')


def cli(args, out):
    p = Parser(prog='hemlock-train receipts', description='Read-only checks of local test receipts')
    sub = p.add_subparsers(dest='op', required=True)
    sub.add_parser('list', help='Known W4 and WSP releases and up to 100 local pilot jobs')
    for action in ('verify', 'compare'):
        parser = sub.add_parser(action, help='Check evidence' if action == 'verify' else
                                'Pair against the recorded baseline within one completed run')
        parser.add_argument('run', help='Desk run-N or W4/WSP directory ID from list')
        parser.add_argument('--sha256', help='Expected result.json digest')
        parser.add_argument('--bundle-sha256', help='Expected digest of the evidence index')
        parser.add_argument('--require-cold', action='store_true',
                            help='Refuse results with no independently witnessed cold process')
        if action == 'compare':
            parser.add_argument('other', nargs='?', help='Diagnose cross-run incompatibilities only')
    a = p.parse_args(args)
    out['action'] = a.op
    if a.op == 'list':
        out['runs'] = inventory()
        return 0
    record, pairs = inspect(a.run, a.sha256, a.bundle_sha256)
    out.update(evidence=record, scope='JSON consistency only. No checkpoint, model or physics replay.')
    issues = []
    if getattr(a, 'other', None):
        other, _ = inspect(a.other)
        out['other_evidence'] = other
        left, right = record['provenance'], other['provenance']
        for key in ('kind', 'parent_sha256', 'bank_manifest_sha256', 'source_sha256',
                    'replay_seed', 'validation_seed_inferred_from_pilot', 'training_seeds',
                    'evaluation_seed_layout', 'baseline'):
            if left.get(key) != right.get(key):
                issues.append(dict(code='different_provenance', field=key))
        issues.append(dict(code='no_shared_evaluation_attestation', field='cross_run'))
    if a.require_cold:
        issues.append(dict(code='missing_cold_witness', field='cold_reload'))
    if issues:
        out.update(status='ineligible', issues=issues)
        return 3
    out['status'] = 'consistent'
    if a.op == 'compare':
        out.update(comparison_scope='within_receipt_only', comparison=pairs)
    return 0


def main(args):
    out = dict(schema='hemlock.neon.receipts/v1', status='unchecked', issues=[])
    try:
        code = cli(args, out)
    except Issue as e:
        code = 2
        out.update(status='invalid', issues=[e.info])
    except (OSError, ValueError, TypeError, KeyError, IndexError, RecursionError, OverflowError):
        code = 2
        out.update(status='invalid', issues=[dict(code='unreadable_or_malformed', field='receipt')])
    out['ok'] = code == 0
    print(json.dumps(out, sort_keys=True, ensure_ascii=True, allow_nan=False))
    return code


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
