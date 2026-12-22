#!/usr/bin/env python3
"""Test-run CLI for the acceptance-testing skill. Works on <repo>/.qa/<slug>/.

  qa.py init    <slug> [--wave SLUG] [--base REV]    create .qa/<slug>/ (+ .qa/profile.yml, config, lib once per repo)
  qa.py lint    <slug> [--spec PATH] [--impl] [--ready]  validate testcases.yml + coverage gate (exit 1 on errors); writes testcases.md
                                                   a linked wave's plan ACs and behaviour-spec scenarios are checked automatically
  qa.py select  <slug> [--since REV] [--bug BUG-n] [--stage Sn]  TCs to re-run (confirmation + regression) + --grep
  qa.py start   <slug> --run RUN-ID [--build-id SHA256]  register a run BEFORE executing it (order, build, case versions)
  qa.py abort   <slug> --run RUN-ID --reason TEXT    a registered run that produced no results
  qa.py collect <slug> --run RUN-ID                  pw.json (+ manual.yml) -> runs/<id>/results.json
  qa.py status  <slug> [--json]                      cases, latest results per test point, open defects
  qa.py report  <slug> [--plan] [--embed] [--out F]  self-contained HTML test completion report

Options common to all: --root <repo root> (default: git toplevel, else cwd).
Requires PyYAML (python3 -c "import yaml").
"""
import argparse
import base64
import datetime as dt
import fnmatch
import hashlib
import html
import json
import os
import re
import shutil
import subprocess
import sys

if hasattr(sys.stdout, 'reconfigure'):  # Windows console = cp1252: Vietnamese / '·' → UnicodeEncodeError
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

try:
    import yaml
except ImportError:  # pragma: no cover
    # PyYAML may live in <skill>/.venv: Homebrew Python refuses system-wide pip
    # (PEP 668) and `python3 -I` ignores `pip --user`. Re-exec under that venv so every documented
    # `python3 -I …/qa.py` command keeps working unchanged.
    _venv = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), '.venv')
    _py = os.path.join(_venv, 'Scripts', 'python.exe') if os.name == 'nt' else os.path.join(_venv, 'bin', 'python')
    if os.path.exists(_py) and os.path.realpath(sys.prefix) != os.path.realpath(_venv):
        os.execv(_py, [_py, '-I', os.path.abspath(__file__), *sys.argv[1:]])
    sys.exit('PyYAML missing. Once: python3 -m venv ' + _venv + ' && ' + _py + ' -m pip install pyyaml '
             '(or install PyYAML for this Python). `npx feature-wave check` shows the same command.')

SKILL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TPL = os.path.join(SKILL, 'templates')


def _rel(p, start=os.curdir):
    """relpath with '/' — Windows gives backslashes, which break report links and path matching."""
    return os.path.relpath(p, start).replace(os.sep, '/')

KINDS = ('ac', 'ask', 'keep', 'impact', 'rule', 'risk', 'spec', 'quality', 'place')
# rule = a project rule (CLAUDE.md, pack) as PR-n; spec = a business rule R-n of the wave's spec/spec.md (5.3).
# Before 5.3 project rules were R-n: such ids still load, with a warning, so earlier results stay valid.
KIND_ID = {'ac': r'AC-\d+', 'ask': r'A-?\d+', 'keep': r'K-?\d+', 'impact': r'IMP-\d+', 'rule': r'PR-\d+', 'risk': r'RISK-\d+',
           'spec': r'R-\d+[a-z]?', 'quality': r'Q-\d+', 'place': r'P-[a-z0-9][a-z0-9-]*'}
TYPES = ('functional', 'business-rule', 'ui', 'negative', 'security', 'data', 'regression', 'a11y', 'compat', 'exploratory')
TECHNIQUES = ('EP', 'BVA', 'decision-table', 'state-transition', 'use-case', 'error-guessing', 'checklist', 'exploratory')
PRIORITIES = ('P0', 'P1', 'P2')
CASE_STATUS = ('draft', 'ready', 'obsolete')
EXPECT_KINDS = ('ui', 'url', 'net', 'db', 'audit', 'console', 'file', 'visual', 'exit', 'stdout', 'log')  # exit/stdout/log: job and CLI surfaces
BUG_OPEN = ('new', 'open', 'fixed', 'retest', 'reopened')
BUG_STATUS = BUG_OPEN + ('closed', 'deferred', 'rejected')
SEVERITIES = ('S1', 'S2', 'S3', 'S4')
TC_ID = re.compile(r'^TC-[A-Z0-9]+-\d{3}$')
TC_IN_TEXT = re.compile(r'TC-[A-Z0-9]+-\d{3}')
# Vague expected-result words; allowed only when the line also carries a quote or a number.
VAGUE = re.compile(r'\b(đúng|bình thường|ok|works?|correctly|properly|as expected|đầy đủ|hợp lệ|fine|thành công|successfully|phù hợp|appropriate|tốt|nhanh|fast|quickly)\b', re.I)
CHECK_STEP = re.compile(r'^\s*(check|verify|ensure|test|validate|confirm|kiểm tra|xác nhận|đảm bảo)\b', re.I)  # a step acts; the check goes in expected
PLACEHOLDER_TC = re.compile(r'\bTBD\b|\?\?\?|\bTODO\b|<[a-z][^<>]*>|\.\.\.$')
MAX_STEPS = 12  # a longer case has more than one objective — split it (test-design.md §6)
ANSI = re.compile(r'\x1b\[[0-9;]*m')


# ---------------------------------------------------------------- helpers

def git(root, *args):
    r = subprocess.run(['git', '-C', root, *args], capture_output=True, text=True)
    return r.stdout.strip() if r.returncode == 0 else ''


def repo_root(arg):
    if arg:
        return os.path.abspath(arg)
    return git(os.getcwd(), 'rev-parse', '--show-toplevel') or os.getcwd()


def now():
    return dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def stamp():
    return dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.%fZ')


def parse_time(s):
    try:
        return dt.datetime.fromisoformat(str(s).replace('Z', '+00:00')).timestamp()
    except ValueError:
        return None


def sha256_file(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def case_sig(c):  # steps, oracle, scope and what it claims to cover
    """The version of a test case a result was produced for. Changing steps, expected results, viewports, data,
    role or surface makes earlier results stale (no healing of expected results after the run)."""
    keys = ('steps', 'expected', 'viewports', 'data', 'role', 'surface', 'covers', 'type', 'priority')
    raw = json.dumps({k: c.get(k) for k in keys}, sort_keys=True, ensure_ascii=False, default=str)
    return hashlib.sha256(raw.encode('utf-8')).hexdigest()[:16]


def load_json(path):
    try:
        with open(path, encoding='utf-8-sig') as f:
            return json.load(f) or {}
    except (OSError, ValueError):
        return {}


def load_yaml(path, default=None):
    if not os.path.isfile(path):
        return default
    with open(path, encoding='utf-8-sig') as f:
        return yaml.safe_load(f) or default


class Run:
    """Paths of one test run (.qa/<slug>)."""

    def __init__(self, root, slug):
        if not re.match(r'^[a-z0-9][a-z0-9-]{1,48}$', slug):
            sys.exit(f'bad slug "{slug}": use kebab-case, 2-49 chars')
        self.root, self.slug = root, slug
        self.qa = os.path.join(root, '.qa')
        self.dir = os.path.join(self.qa, slug)
        self.cases_path = os.path.join(self.dir, 'testcases.yml')
        self.upto = None  # status --upto RUN: the verdict as of that run (later runs ignored)

    def need(self):
        if not os.path.isfile(self.cases_path):
            sys.exit(f'{self.cases_path} missing — run: qa.py init {self.slug}')
        return self

    def doc(self):
        d = load_yaml(self.cases_path, {}) or {}
        d.setdefault('basis', [])
        d.setdefault('cases', [])
        return d

    def profile(self):
        return load_yaml(os.path.join(self.qa, 'profile.yml'), {}) or {}

    def run_ids(self):
        rd = os.path.join(self.dir, 'runs')
        if not os.path.isdir(rd):
            return []
        runs = [r for r in os.listdir(rd) if os.path.isfile(os.path.join(rd, r, 'results.json'))]

        # Registration order (qa.py start, before the run executes), not collection order: collecting an
        # older run late must not hide a newer failure. Unregistered (pre-5.2) runs come first, by collection time.
        def key(r):
            seq = self.meta(r).get('seq', load_json(os.path.join(rd, r, 'results.json')).get('seq'))
            if isinstance(seq, int):
                return (1, seq, r)
            return (0, os.path.getmtime(os.path.join(rd, r, 'results.json')), r)
        runs = sorted(runs, key=key)
        if self.upto:
            if self.upto not in runs:
                sys.exit(f'--upto {self.upto}: no collected run with that id')
            runs = runs[:runs.index(self.upto) + 1]
        return runs

    def pending(self):
        """Registered runs never collected (and not aborted): a failing run cannot be dropped by not collecting it."""
        rd = os.path.join(self.dir, 'runs')
        if not os.path.isdir(rd):
            return []
        return sorted(r for r in os.listdir(rd) if os.path.isfile(os.path.join(rd, r, 'run.json'))
                      and not os.path.isfile(os.path.join(rd, r, 'results.json')) and not self.meta(r).get('aborted'))

    def meta(self, run_id):
        return load_json(os.path.join(self.dir, 'runs', run_id, 'run.json'))

    def results(self, run_id):
        with open(os.path.join(self.dir, 'runs', run_id, 'results.json'), encoding='utf-8') as f:
            return json.load(f)

    def bugs(self):
        out = []
        dd = os.path.join(self.dir, 'defects')
        if not os.path.isdir(dd):
            return out
        for name in sorted(os.listdir(dd)):
            if not re.match(r'^BUG-\d+\.md$', name):
                continue
            path = os.path.join(dd, name)
            text = open(path, encoding='utf-8-sig').read().replace('\r\n', '\n')
            m = re.match(r'^---\n(.*?)\n---\n?(.*)$', text, re.S)
            meta = (yaml.safe_load(m.group(1)) if m else {}) or {}
            if meta.get('severity') not in ('S1', 'S2', 'S3', 'S4') or not meta.get('status'):
                sys.exit(f'{name}: front matter needs severity S1-S4 and a status (templates/defect.md)')
            meta.setdefault('id', name[:-3])
            meta['_body'] = m.group(2) if m else text
            meta['_path'] = _rel(path, self.dir)
            out.append(meta)
        return out


def live_cases(doc):
    return [c for c in doc['cases'] if c.get('status') != 'obsolete']


def points(run, doc):
    """Latest rows per test point (TC × viewport) across runs in registration order. A row produced for an
    older version of the case (case_sig) is marked stale."""
    cur = {c.get('id'): case_sig(c) for c in doc['cases']}
    pts = {}
    for rid in run.run_ids():
        res = run.results(rid)
        sigs = res.get('cases') or {}
        seen = set()
        for r in res.get('results', []):
            r = dict(r, run=rid)
            if sigs and sigs.get(r['tc']) != cur.get(r['tc']):
                r['stale'] = True
            key = (r['tc'], r.get('viewport') or 'default')
            if key not in seen:
                pts[key] = []
                seen.add(key)
            pts[key].append(r)
    return pts


def combine_points(sts):
    s = set(sts)
    for k in ('fail', 'flaky', 'blocked', 'stale', 'none', 'skipped'):
        if k in s:
            return k
    return 'pass' if s else 'none'


def effective(run, doc=None):
    """Result per TC from its test points: {tc: {status, run, rows, missing}}. A TC that lists viewports passes
    only when every listed viewport passed in the latest run that covered it (Azure Test Plans: test points)."""
    doc = doc or run.doc()
    want = {c.get('id'): list(c.get('viewports') or []) for c in doc['cases']}
    by = {}
    for (tc, vp), rs in points(run, doc).items():
        by.setdefault(tc, {})[vp] = rs
    order = {r: i for i, r in enumerate(run.run_ids())}
    eff = {}
    for tc, vps in by.items():
        need = want.get(tc)
        if not need:  # no listed viewports: the points of the latest run that covered this TC (5.1 rule)
            latest = max((r['run'] for rs in vps.values() for r in rs), key=order.get)
            need = [vp for vp, rs in vps.items() if any(r['run'] == latest for r in rs)]
        sts, rows, missing = [], [], []
        for vp in need:
            rs = vps.get(vp)
            if not rs:
                sts.append('none')
                missing.append(vp)
                continue
            rows += rs
            st = combine([r['status'] for r in rs])
            sts.append('stale' if any(r.get('stale') for r in rs) and st == 'pass' else st)
        if not want.get(tc) and len(sts) > 1 and 'pass' in sts:
            sts = [x for x in sts if x != 'skipped']  # undeclared viewports: a project that skipped the TC is not a result
        latest = max((r['run'] for rs in vps.values() for r in rs), key=order.get)
        for vp, rs in vps.items():  # a failure seen in the latest run is a failure, listed viewport or not
            if vp not in need and any(r['run'] == latest and r['status'] in ('fail', 'flaky') for r in rs):
                sts.append('fail')
                rows += rs
        eff[tc] = {'status': combine_points(sts), 'run': max((r['run'] for r in rows), key=order.get, default=None),
                   'rows': rows, 'missing': missing}
    return eff


def combine(statuses):
    s = set(statuses)
    if 'fail' in s or 'flaky' in s:
        return 'flaky' if 'flaky' in s and 'fail' not in s else 'fail'
    if 'blocked' in s:
        return 'blocked'
    if 'pass' in s:
        return 'pass'
    return 'skipped'


def match_path(pattern, path):
    pattern = pattern.strip()
    if any(ch in pattern for ch in '*?['):
        return fnmatch.fnmatch(path, pattern)
    p = pattern.rstrip('/')
    return path == p or path.startswith(p + '/')


def grep_for(ids):
    if not ids:
        return ''
    # TC ids are [A-Z0-9-] only (TC_ID), so no regex escaping; the lookahead stops @TC-W-001 matching @TC-W-0010.
    return '(' + '|'.join('@' + i for i in sorted(ids)) + ')(?![\\w-])'


# ---------------------------------------------------------------- init

STATUS_TPL = """# Test status: {slug} — test-lead ledger (read first after compaction / new session)
Started: {now} · Mode: {mode} · Wave: {wave} · BASE: {base}
Surfaces: · Roles: · Viewports: · Profile: .qa/profile.yml

## Exit criteria (defaults from the skill; edit only with a reason)
1. Every basis item covered by >=1 ready TC (qa.py lint coverage 100%)
2. 100% of P0 TCs PASS on every listed viewport (test point) in the latest registered run of the final build; >=95% of P1 PASS
3. 0 open S1/S2 defects; S3/S4 open only as deferred with the user's verbatim OK
4. No unexplained console errors / HTTP 5xx in P0 flows
5. Every PASS has evidence from the reported run
6. Final run of all ready TCs after the last fix, on the hand-over build

## Workflow
- [ ] T0 Init  - [ ] T1 Design  - [ ] T2 Review  - [ ] T3 Implement  - [ ] T4 Execute  - [ ] T5 Fix loop  - [ ] T6 Complete

## Log (ISO · phase · event · evidence)
- {now} · T0 · test run dir created

## Roster (name · role · state · handoff)

## Open questions (to the lead / user)

## Deviations from plan
none

## Blocking factors
none

## Residual risks
none

## Lessons learned
none

## Fact / Assumption / Unknown
- Fact:
- Assumption:
- Unknown:
"""


def cmd_init(a):
    root = repo_root(a.root)
    run = Run(root, a.slug)
    os.makedirs(run.qa, exist_ok=True)
    made = []
    for src, dst in (('profile.yml', 'profile.yml'), ('playwright.config.ts', 'playwright.config.ts'),
                     ('evidence.ts', os.path.join('lib', 'evidence.ts'))):
        d = os.path.join(run.qa, dst)
        if not os.path.exists(d):
            os.makedirs(os.path.dirname(d), exist_ok=True)
            shutil.copy(os.path.join(TPL, src), d)
            made.append(_rel(d, root))
    for sub in ('tests', 'runs', 'defects', 'reviews', 'handoff', 'baseline'):
        os.makedirs(os.path.join(run.dir, sub), exist_ok=True)
    base = a.base or git(root, 'rev-parse', 'HEAD') or '(no git)'
    if not a.wave and os.path.isfile(os.path.join(root, '.wave', a.slug, 'task.md')):
        a.wave = a.slug  # the wave of the same name: without the link its spec and prototype would go untested in silence
    mode = 'wave' if a.wave else 'standalone'
    if not os.path.exists(run.cases_path):
        tpl = open(os.path.join(TPL, 'testcases.yml'), encoding='utf-8').read()
        tpl = tpl.replace('slug: <slug>', f'slug: {a.slug}').replace('base: <BASE sha>', f'base: {base}')
        tpl = tpl.replace('mode: wave            # wave | standalone',
                          f'mode: {mode}            # wave | standalone\nwave: {a.wave or "null"}')
        open(run.cases_path, 'w', encoding='utf-8').write(tpl)
        made.append(_rel(run.cases_path, root))
    st = os.path.join(run.dir, 'STATUS.md')
    if not os.path.exists(st):
        open(st, 'w', encoding='utf-8').write(STATUS_TPL.format(slug=a.slug, now=now(), mode=mode, wave=a.wave or '-', base=base))
        made.append(_rel(st, root))
    if git(root, 'rev-parse', '--git-dir'):
        ex = git(root, 'rev-parse', '--git-path', 'info/exclude')
        ex = ex if os.path.isabs(ex) else os.path.join(root, ex)
        os.makedirs(os.path.dirname(ex), exist_ok=True)
        lines = open(ex, encoding='utf-8').read().splitlines() if os.path.exists(ex) else []
        if '/.qa/' not in lines:
            with open(ex, 'a', encoding='utf-8', newline='\n') as f:
                f.write('/.qa/\n')
            made.append('.git/info/exclude += /.qa/')
    if not os.path.exists(os.path.join(run.dir, 'testcases.md')):
        write_map(run)
        made.append(_rel(os.path.join(run.dir, 'testcases.md'), root))
    print(f'test run: {run.dir}')
    print(f'BASE: {base} · mode: {mode}' + (f' · wave: .wave/{a.wave}' if a.wave else ''))
    for m in made:
        print(f'  created {m}')
    if not os.path.isdir(os.path.join(run.qa, 'node_modules', '@playwright')):
        print(f'next: fill .qa/profile.yml, then: bash {SKILL}/scripts/pw-setup.sh {root}')


# ---------------------------------------------------------------- lint

def lint(run, spec=None, impl=False, ready=False):
    doc = run.doc()
    errors, warns = [], []
    basis = doc['basis']
    cases = doc['cases']
    bids = {}
    for b in basis:
        bid = b.get('id')
        if not bid:
            errors.append(f'basis item without id: {b}')
            continue
        if bid in bids:
            errors.append(f'duplicate basis id {bid}')
        bids[bid] = b
        k = b.get('kind')
        if k not in KINDS:
            errors.append(f'{bid}: kind "{k}" not in {KINDS}')
        elif not re.fullmatch(KIND_ID[k], bid):
            warns.append(f'{bid}: id does not follow the {k} pattern {KIND_ID[k]}')
        if not b.get('text'):
            errors.append(f'{bid}: text missing')
        if b.get('priority') not in PRIORITIES:
            errors.append(f'{bid}: priority must be one of {PRIORITIES}')
        if k == 'impact':
            if not b.get('changed'):
                errors.append(f'{bid}: impact item needs changed: [paths] (qa.py select uses them)')
            ev = str(b.get('evidence') or '')
            if not ev:
                errors.append(f'{bid}: impact item needs evidence (codegraph/grep caller chain)')
            elif ev.upper().startswith('ASSUMPTION'):
                warns.append(f'{bid}: impact evidence is an ASSUMPTION — reviewer must confirm')

    profile_vps = set((run.profile().get('viewports') or {}).keys())
    cids, sigs = set(), {}
    for c in cases:
        cid = c.get('id', '?')
        if cid in cids:
            errors.append(f'duplicate case id {cid}')
        cids.add(cid)
        if not TC_ID.match(cid):
            errors.append(f'{cid}: id must look like TC-W-001 (TC-<SURFACE>-<3 digits>)')
        for field in ('title', 'covers', 'type', 'priority', 'surface', 'steps', 'expected', 'automation', 'status'):
            if not c.get(field):
                errors.append(f'{cid}: {field} missing')
        if c.get('status') and c['status'] not in CASE_STATUS:
            errors.append(f'{cid}: status "{c["status"]}" not in {CASE_STATUS}')
        if c.get('type') and c['type'] not in TYPES:
            errors.append(f'{cid}: type "{c["type"]}" not in {TYPES}')
        if c.get('priority') and c['priority'] not in PRIORITIES:
            errors.append(f'{cid}: priority "{c["priority"]}" not in {PRIORITIES}')
        if c.get('technique') and c['technique'] not in TECHNIQUES:
            warns.append(f'{cid}: technique "{c["technique"]}" not in {TECHNIQUES}')
        for ref in c.get('covers') or []:
            if ref not in bids:
                errors.append(f'{cid}: covers unknown basis id {ref}')
        if c.get('status') == 'obsolete':
            continue
        steps = c.get('steps') or []
        # clear and checkable (29119-3 / IEEE 829 test case fields; ISTQB: known input, expected result decided before the run)
        if VAGUE.search(str(c.get('title', ''))) and not re.search(r'["“”\'«»]|\d', str(c.get('title', ''))):
            errors.append(f'{cid}: vague title "{c.get("title")}" — name the one behaviour and its outcome')
        for x in steps:
            if CHECK_STEP.match(str(x)):
                errors.append(f'{cid}: step "{x}" is a check, not an action — act in steps, assert in expected')
        for field in ('title', 'steps', 'expected', 'preconditions'):
            for x in (c.get(field) if isinstance(c.get(field), list) else [c.get(field)]):
                if x and PLACEHOLDER_TC.search(str(x)):
                    errors.append(f'{cid}: placeholder in {field}: "{x}" — give the real value')
        if c.get('status') == 'ready' and c.get('priority') == 'P0' and not (c.get('preconditions') or c.get('data')):
            errors.append(f'{cid}: ready P0 case needs preconditions or data (who, which records, which state) so anyone gets the same result')
        if len(c.get('covers') or []) > 3:
            warns.append(f'{cid}: covers {len(c["covers"])} items — one objective per case; split it')
        if len(steps) > MAX_STEPS:
            warns.append(f'{cid}: {len(steps)} steps > {MAX_STEPS} — split into cases with one objective each')
        kinds = set()
        for e in c.get('expected') or []:
            m = re.match(r'^(\w+):\s*(\S.*)$', str(e))
            if not m or m.group(1) not in EXPECT_KINDS:
                errors.append(f'{cid}: expected "{e}" must start with one of {", ".join(k + ":" for k in EXPECT_KINDS)}')
                continue
            kinds.add(m.group(1))
            body = m.group(2)
            if VAGUE.search(body) and not re.search(r'["“”\'«»]|\d', body):
                errors.append(f'{cid}: vague expected "{e}" — quote the exact text or give a number/predicate')
        if c.get('priority') == 'P0' and not kinds & {'ui', 'db', 'net', 'audit', 'url', 'visual', 'exit', 'stdout', 'log'}:
            warns.append(f'{cid}: P0 case asserts only {sorted(kinds)} — add a ui/db/net (or exit/stdout/log for a job) check')
        for vp in c.get('viewports') or []:
            if profile_vps and vp not in profile_vps:
                errors.append(f'{cid}: viewport "{vp}" not in .qa/profile.yml viewports {sorted(profile_vps)}')
        sig = json.dumps([steps, c.get('expected'), c.get('role'), c.get('data')], sort_keys=True, ensure_ascii=False)
        if sig in sigs:
            warns.append(f'{cid}: same steps/expected/role/data as {sigs[sig]} — duplicate?')
        sigs[sig] = cid
        auto = str(c.get('automation') or '')
        if auto.startswith('manual') and not re.match(r'^manual:\s*\S', auto):
            errors.append(f'{cid}: manual automation needs a reason ("manual: <why>")')
        if impl and c.get('status') == 'ready' and auto and not auto.startswith('manual'):
            path = os.path.join(run.dir, auto.split('#')[0])
            if not os.path.isfile(path):
                errors.append(f'{cid}: automation file {auto} not found')
            elif not re.search('@' + re.escape(cid) + r'(?![\w-])', open(path, encoding='utf-8').read()):
                errors.append(f'{cid}: tag @{cid} not found in {auto}')

    # coverage gate
    live = live_cases(doc)
    rows = []
    for bid, b in bids.items():
        cov = [c for c in live if bid in (c.get('covers') or [])]
        rcov = [c for c in cov if c.get('status') == 'ready']
        rows.append((bid, b.get('kind'), b.get('priority'), len(rcov), len(cov), sorted({c.get('type') for c in cov})))
        if not cov:
            errors.append(f'{bid}: not covered by any case')
        elif ready and not rcov:
            errors.append(f'{bid}: no ready case covers it')
        if b.get('kind') in ('ac', 'ask') and b.get('priority') == 'P0' and not str(b.get('negative', '')).startswith('n/a'):
            if not any(c.get('type') in ('negative', 'security') for c in (rcov if ready else cov)):
                errors.append(f'{bid}: P0 {b["kind"]} has no {"ready " if ready else ""}negative/security case (or set negative: "n/a: <why>")')
        if b.get('kind') in ('impact', 'keep') and not any(c.get('type') == 'regression' for c in cov):
            errors.append(f'{bid}: {b["kind"]} item needs a regression case')
    for key, field in (('surfaces', 'surface'), ('roles', 'role')):
        used = {c.get(field) for c in live}
        for v in doc.get(key) or []:
            if v not in used:
                warns.append(f'{key[:-1]} "{v}" is listed but no case uses it')
    used_vp = {vp for c in live for vp in (c.get('viewports') or [])}
    for v in doc.get('viewports') or []:
        if v not in used_vp:
            warns.append(f'viewport "{v}" is listed but no case runs on it')

    if str(doc.get('wave') or 'null') == 'null' and os.path.isfile(os.path.join(run.root, '.wave', run.slug, 'concept', 'storyboard.json')):
        errors.append(f'wave: the wave {run.slug} has an approved prototype and this run is not linked to it: set `mode: wave` and `wave: {run.slug}`')
    e2, w2 = wave_docs(run, doc, bids, live, ready, spec)
    errors += e2
    warns += w2
    return errors, warns, rows, doc


SPEC_HEAD = re.compile(r'^#{2,4}\s*\**(R-\d+[a-z]?)\b')  # the same as phase-a.py (behaviour spec sections)
SCENARIO = re.compile(r'^\s*[-*]\s*\**(?:Kịch bản|Scenario)\b[^:]*:', re.I)
AC_ROW = re.compile(r'^\s*\|?\s*(AC-\d+)(?:\s*(?:←|<-)[^|\n]*)?\s*\|\s*([^|]+?)\s*\|')  # `AC-3 ← R-2 |` traces req.md


def wave_paths(run, doc):
    """The linked wave's plan (its AC table) and behaviour spec, from the wave's own layout (feature-wave layout.json)."""
    wave = doc.get('wave')
    if not wave or wave == 'null':
        return None, None
    W = os.path.join(run.root, '.wave', str(wave))
    if not os.path.isdir(W):
        return None, None
    lay = '1'
    if os.path.isfile(os.path.join(W, 'LAYOUT')):
        lay = open(os.path.join(W, 'LAYOUT'), encoding='utf-8').read().strip() or '1'
    if lay == '2':
        plan, spec = os.path.join(W, 'plan', 'plan.md'), os.path.join(W, 'spec', 'spec.md')
        return (plan if os.path.isfile(plan) else None), (spec if os.path.isfile(spec) else None)
    plan = os.path.join(W, 'spec.md')  # before 5.3 the plan was spec.md and there was no behaviour spec
    return (plan if os.path.isfile(plan) else None), None


def spec_rules(spec):
    """{R-n: (number of scenarios, line)} from the behaviour spec's `### R-n` sections."""
    out, cur = {}, None
    for n, line in enumerate(open(spec, encoding='utf-8'), 1):
        m = SPEC_HEAD.match(line)
        if m:
            cur = m.group(1)
            out[cur] = [0, n]
        elif re.match(r'^#{1,3}\s', line) and not SPEC_HEAD.match(line):
            cur = None
        elif cur and SCENARIO.match(line):
            out[cur][0] += 1
    return {k: tuple(v) for k, v in out.items()}


def wave_docs(run, doc, bids, live, ready, spec=None):
    """Test basis against the linked wave: every plan AC is a basis item with the same text, and every rule of the
    behaviour spec is a `spec` item covered by at least as many cases as it has scenarios. `--spec` = an explicit AC file."""
    errors, warns = [], []
    plan, behaviour = (spec, None) if spec else wave_paths(run, doc)
    if plan:
        acs = {}
        for line in open(plan, encoding='utf-8'):
            m = AC_ROW.match(line)
            if m:
                acs[m.group(1)] = m.group(2)
        task = os.path.join(run.root, '.wave', str(doc.get('wave')), 'task.md')
        if any(t.startswith('verify:') for t in acs.values()) and os.path.isfile(task):
            said = {}  # 5.3 plans cite AC IDs only: the sentence lives in task.md
            for line in open(task, encoding='utf-8'):
                m = AC_ROW.match(line)
                if m:
                    said[m.group(1)] = m.group(2)
            acs = {ac: (said.get(ac, '') if t.startswith('verify:') else t) for ac, t in acs.items()}
        norm = lambda x: re.sub(r'\W+', ' ', str(x)).strip().lower()
        for ac, text in acs.items():
            if ac not in bids:
                errors.append(f'{ac} is in the plan but not in basis (plan changed?)')
            elif text and norm(bids[ac].get('text')) != norm(text):
                warns.append(f'{ac}: text differs from task.md or the plan — reworded? update basis + affected cases')
        for bid, b in bids.items():
            if b.get('kind') == 'ac' and bid not in acs:
                warns.append(f'{bid}: not in the plan any more — mark its cases obsolete?')
    if behaviour:
        rel = _rel(behaviour, run.root)
        rules = spec_rules(behaviour)
        for rid, (k, line) in rules.items():
            if rid not in bids:
                errors.append(f'{rid} ({rel}:{line}) is a rule of the behaviour spec but not a basis item (kind: spec)')
                continue
            if bids[rid].get('kind') != 'spec':
                errors.append(f'{rid}: kind must be spec (a rule of {rel}); project rules are PR-n')
            cov = [c for c in live if rid in (c.get('covers') or []) and (c.get('status') == 'ready' or not ready)]
            if len(cov) < max(k, 1):
                errors.append(f'{rid}: {k} scenario(s) in {rel}:{line} but {len(cov)} {"ready " if ready else ""}case(s) cover it — '
                              'one case per scenario at least')
        for bid, b in bids.items():
            if b.get('kind') == 'spec' and bid not in rules:
                errors.append(f'{bid}: kind spec but {rel} has no `### {bid}` section')
        e, w = wave_places(run, doc, bids, live, ready)
        errors += e
        warns += w
    return errors, warns


def proto_map(run, doc):
    """Screens and states of the approved prototype, as proto-check found them."""
    try:
        return json.load(open(os.path.join(run.root, '.wave', str(doc.get('wave')), 'evidence', 'review', 'proto-check.json'), encoding='utf-8')).get('map') or []
    except (OSError, ValueError, AttributeError):
        return []


def wave_places(run, doc, bids, live, ready):
    """The approved prototype is a test reference: every place of its storyboard is a `place` item P-<id> with a case, and
    walks.json has a walk that compares it with the build (feature-wave scripts/proto-walk.mjs)."""
    errors, warns = [], []
    story = os.path.join(run.root, '.wave', str(doc.get('wave')), 'concept', 'storyboard.json')
    if not os.path.isfile(story):
        return errors, warns
    try:
        places = [p['id'] for p in json.load(open(story, encoding='utf-8'))['places']]
    except (ValueError, KeyError, TypeError) as e:
        return [f'{_rel(story, run.root)}: cannot read the places ({e})'], warns
    path, walked, walks = os.path.join(run.dir, 'walks.json'), set(), []
    if os.path.isfile(path):
        try:
            walks = json.load(open(path, encoding='utf-8')).get('walks') or []
            walked = {w.get("place") for w in walks if not w.get("state")}
        except (ValueError, AttributeError) as e:
            errors.append(f'walks.json: {e}')
    def field(w, k):
        return str(w.get(k) or '')
    if not proto_map(run, doc):
        warns.append('evidence/review/proto-check.json has no `map`, so the states of the prototype are not checked here: run proto-check.mjs again')
    states = [x for x in proto_map(run, doc) if x.get('state')]
    todo = [w.get('id') for w in walks if 'TODO' in field(w, 'open') and not w.get('skip')]
    if todo:  # known once the build runs; the exit criteria need it
        warns.append(f'walks.json: `open` is still TODO in {", ".join(map(str, todo[:6]))}: the address that shows this screen in the build')
    for x in states:  # each state the prototype draws, not only each screen
        if str((bids.get(f'P-{x["place"]}') or {}).get('walk', '')).startswith('n/a:'):
            continue
        hit = [w for w in walks if w.get('place') == x['place'] and field(w, 'state') == x['state']]
        if not hit:
            errors.append(f'{x["id"]}: this state of the approved prototype has no walk (proto-walk.mjs --init adds a draft; `skip: "<why>"` when the build cannot be brought there)')
        elif all(w.get('skip') for w in hit) and not any(len(field(w, 'skip')) > 8 for w in hit):
            errors.append(f'{x["id"]}: skip needs its reason')
    for p in places:
        item = bids.get(f'P-{p}')
        if not item:
            errors.append(f'P-{p}: place "{p}" of the approved prototype is not a basis item (kind: place)')
            continue
        if str(item.get('walk', '')).startswith('n/a:') and len(str(item['walk'])) > 8:
            continue  # a place the build cannot be opened at, with its reason
        if p not in walked:
            errors.append(f'P-{p}: no walk in walks.json compares this place with the build (or set walk: "n/a: <why>")')
        if not any(f'P-{p}' in (c.get('covers') or []) and (c.get('status') == 'ready' or not ready) for c in live):
            errors.append(f'P-{p}: no {"ready " if ready else ""}case covers it')
    for bid, b in bids.items():
        if b.get('kind') == 'place' and bid[2:] not in places:
            errors.append(f'{bid}: the approved prototype has no place "{bid[2:]}"')
    for w in sorted(x for x in walked if x not in places):
        errors.append(f'walks.json: the approved prototype has no place "{w}"')
    return errors, warns


MAP_HEAD = '<!-- TỰ SINH bởi qa.py từ testcases.yml. KHÔNG SỬA TAY: sửa testcases.yml rồi chạy qa.py lint. body:{} source:{} -->'


def write_map(run, doc=None, errors=None, warns=None):
    """testcases.md: the human map of testcases.yml (Vietnamese, like report.html). Written by init, lint, collect and report;
    never by status, which wave close calls and which must not write."""
    doc = doc or run.doc()
    out = os.path.join(run.dir, 'testcases.md')
    if os.path.isfile(out):
        old = open(out, encoding='utf-8').read()
        m = re.search(r'body:([0-9a-f]{12})', old.split('\n', 1)[0])
        body_old = old.split('\n', 1)[1] if '\n' in old else ''
        if m and hashlib.sha256(body_old.encode('utf-8')).hexdigest()[:12] != m.group(1):
            print('WARN testcases.md was edited by hand; the edit is discarded (change testcases.yml instead)')
    cases = [c for c in doc['cases'] if c.get('status') != 'obsolete']
    try:
        eff = effective(run, doc)
    except Exception:
        eff = {}
    kinds = {'ac': 'tiêu chí', 'ask': 'yêu cầu nguyên văn', 'keep': 'giữ nguyên', 'impact': 'vùng ảnh hưởng',
             'rule': 'quy tắc dự án', 'risk': 'rủi ro', 'spec': 'luật (spec.md)', 'quality': 'chất lượng', 'place': 'màn của prototype'}
    _, behaviour = wave_paths(run, doc)
    scen = spec_rules(behaviour) if behaviour else {}
    L = [f'# Ca test: {doc.get("feature") or run.slug}', '',
         f'Wave: {doc.get("wave") or "-"} · mục cần test: {len(doc["basis"])} · ca: {len(cases)} '
         f'(ready {sum(c.get("status") == "ready" for c in cases)}) · lint: {len(errors or [])} lỗi, {len(warns or [])} cảnh báo', '',
         '## Bao phủ theo mục', '']
    for b in doc['basis']:
        bid = b.get('id')
        cov = [c for c in cases if bid in (c.get('covers') or [])]
        extra = f' · kịch bản: {scen[bid][0]}' if bid in scen else ''
        L.append(f'### {bid} · {kinds.get(b.get("kind"), b.get("kind"))} · {b.get("priority", "")}{extra}')
        L.append(f'{b.get("text", "")}' + (f' (nguồn: {b["source"]})' if b.get('source') else ''))
        L.append('')
        if not cov:
            L += ['**Chưa có ca nào.**', '']
            continue
        L += ['| Ca | Tiêu đề | Loại | Ưu tiên | Bề mặt | Giai đoạn | Trạng thái | Kết quả mới nhất |', '|---|---|---|---|---|---|---|---|']
        for c in cov:
            e = eff.get(c.get('id'), {})
            res = f'{e.get("status")} ({e.get("run")})' if e.get('status') else 'chưa chạy'
            L.append(f'| {c.get("id")} | {c.get("title", "")} | {c.get("type", "")} | {c.get("priority", "")} | '
                     f'{c.get("surface", "")} | {c.get("stage", "-")} | {c.get("status", "")} | {res} |')
        L.append('')
    if errors or warns:
        L += ['## Lỗi và cảnh báo của lint', ''] + [f'- lỗi: {x}' for x in errors or []] + [f'- cảnh báo: {x}' for x in warns or []] + ['']
    L += ['## Chi tiết ca', '']
    def items(v):
        return v if isinstance(v, list) else [v] if v not in (None, '', {}) else []
    for c in cases:
        L.append(f'### {c.get("id")} — {c.get("title", "")}')
        L.append(f'Kiểm: {", ".join(c.get("covers") or [])} · {c.get("type", "")} · {c.get("priority", "")} · '
                 f'giai đoạn {c.get("stage", "-")} · {c.get("surface", "")} · {c.get("status", "")}')
        L.append('')
        pre = items(c.get('preconditions'))
        if pre:
            L += ['**Trước khi chạy**', ''] + [f'- {x}' for x in pre] + ['']
        data = c.get('data')
        if data:
            L += ['**Dữ liệu**', '']
            rows = data if isinstance(data, list) else [data]
            if all(isinstance(r, dict) for r in rows):
                keys = list(dict.fromkeys(k for r in rows for k in r))
                L += ['| ' + ' | '.join(keys) + ' |', '|' + '---|' * len(keys)]
                L += ['| ' + ' | '.join(str(r.get(k, '')) for k in keys) + ' |' for r in rows]
            else:
                L += [f'- {x}' for x in rows]
            L.append('')
        L += ['**Các bước**', ''] + [f'{i}. {st}' for i, st in enumerate(c.get('steps') or [], 1)] + ['']
        L += ['**Kết quả phải thấy**', ''] + [f'- {x}' for x in c.get('expected') or []] + ['']
        L.append(f'Tự động: {c.get("automation", "-")}')
        L.append('')
    body = '\n'.join(L) + '\n'
    open(out, 'w', encoding='utf-8').write(MAP_HEAD.format(hashlib.sha256(body.encode('utf-8')).hexdigest()[:12], design_fp(doc)[:12]) + '\n' + body)


def cmd_lint(a):
    run = Run(repo_root(a.root), a.slug).need()
    errors, warns, rows, doc = lint(run, a.spec, a.impl, a.ready)
    live = live_cases(doc)
    print(f'testcases: {len(live)} live ({sum(c.get("status") == "ready" for c in live)} ready) · basis: {len(rows)}')
    print(f'{"basis":9} {"kind":7} {"prio":4} {"ready/all":>9}  types')
    for bid, kind, prio, r, n, types in rows:
        print(f'{bid:9} {kind or "?":7} {prio or "?":4} {f"{r}/{n}":>9}  {", ".join(t for t in types if t)}')
    for w in warns:
        print(f'WARN  {w}')
    for e in errors:
        print(f'ERROR {e}')
    covered = sum(1 for r in rows if r[4] > 0)
    print(f'coverage: {covered}/{len(rows)} basis items · errors: {len(errors)} · warnings: {len(warns)}')
    write_map(run, doc, errors, warns)
    print(f'map: {_rel(os.path.join(run.dir, "testcases.md"), run.root)} (generated; read it, edit testcases.yml)')
    print(f'Cases: {design_fp(doc)[:12]}  (the test-reviewer cites this line; any later change to a case needs a new review round)')
    sys.exit(1 if errors else 0)


# ---------------------------------------------------------------- select

def changed_files(root, since):
    files = set(filter(None, git(root, 'diff', '--name-only', since).splitlines()))
    files |= set(filter(None, git(root, 'ls-files', '--others', '--exclude-standard').splitlines()))
    return sorted(f for f in files if not f.startswith('.qa/') and not f.startswith('.wave/'))


def cmd_select(a):
    run = Run(repo_root(a.root), a.slug).need()
    doc = run.doc()
    cases = [c for c in doc['cases'] if c.get('status') == 'ready']
    by_id = {c['id']: c for c in cases}
    bids = {b['id']: b for b in doc['basis'] if b.get('id')}
    pick = {}

    def add(cid, why):
        if cid in by_id:
            pick.setdefault(cid, []).append(why)

    bugs = run.bugs()
    if a.bug:
        bugs = [b for b in bugs if b.get('id') == a.bug]
        if not bugs:
            sys.exit(f'{a.bug} not found in defects/')
    elif not a.stage:
        bugs = [b for b in bugs if b.get('status') in ('fixed', 'retest', 'reopened')]
    else:
        bugs = []
    conf_basis = set()
    for b in bugs:
        for cid in b.get('tcs') or []:
            add(cid, f'confirmation {b["id"]}')
            conf_basis |= set((by_id.get(cid) or {}).get('covers') or [])
        conf_basis |= set(b.get('covers') or [])
    for c in cases:
        shared = conf_basis & set(c.get('covers') or [])
        if shared and c['id'] not in pick:
            add(c['id'], 'regression: same basis ' + ','.join(sorted(shared)))

    if a.stage:
        for c in cases:
            if c.get('stage') == a.stage and c.get('priority') == 'P0':
                add(c['id'], f'stage {a.stage} smoke (P0)')

    if a.since and not a.bug:
        files = changed_files(run.root, a.since)
        hit_any = set()
        for b in bids.values():
            if b.get('kind') != 'impact':
                continue
            hits = [f for f in files if any(match_path(p, f) for p in b.get('changed') or [])]
            if hits:
                hit_any |= set(hits)
                for c in cases:
                    if b['id'] in (c.get('covers') or []):
                        add(c['id'], f'regression: {b["id"]} ← {hits[0]}' + (f' (+{len(hits) - 1})' if len(hits) > 1 else ''))
        uncovered = [f for f in files if f not in hit_any]
        print(f'changed since {a.since}: {len(files)} files, {len(uncovered)} not covered by any IMP item')
        for f in uncovered[:30]:
            print(f'  WARN no IMP covers {f}')
        if len(uncovered) > 30:
            print(f'  … {len(uncovered) - 30} more')

    if not a.bug and not a.stage:
        for c in cases:
            if c.get('priority') == 'P0':
                add(c['id'], 'P0 smoke')
        for cid, e in effective(run, doc).items():
            if e['status'] in ('fail', 'flaky', 'blocked'):
                add(cid, f'{e["status"]} in {e["run"]}')

    auto = sorted(c for c in pick if not str(by_id[c].get('automation', '')).startswith('manual'))
    manual = sorted(c for c in pick if c not in auto)
    print(f'selected: {len(pick)} TCs ({len(auto)} automated, {len(manual)} manual) of {len(cases)} ready')
    for cid in sorted(pick):
        print(f'  {cid}  {by_id[cid].get("priority")}  ' + '; '.join(dict.fromkeys(pick[cid])))
    if auto:
        print(f'--grep "{grep_for(auto)}"')
        print(f'run: cd {run.qa} && QA_SLUG={run.slug} QA_RUN=<run-id> npx playwright test --grep "{grep_for(auto)}"')
    if manual:
        print('manual (record in runs/<run-id>/manual.yml): ' + ' '.join(manual))


# ---------------------------------------------------------------- collect

def walk_specs(suite, out):
    for s in suite.get('specs') or []:
        out.append(s)
    for child in suite.get('suites') or []:
        walk_specs(child, out)


def wave_build(run, bid):
    """The linked wave's current build ID must equal bid (the build the run is for)."""
    wave = run.doc().get('wave')
    if not wave or wave == 'null' or not re.fullmatch(r'[a-f0-9]{64}', bid or ''):
        sys.exit('--build-id requires a linked wave (qa.py init --wave) and a SHA-256 build ID')
    cli = os.path.join(os.path.dirname(os.path.realpath(__file__)), '..', '..', 'feature-wave', 'scripts', 'wave')
    res = subprocess.run([sys.executable, '-I', cli, 'build-id', str(wave)], cwd=run.root,
                         capture_output=True, text=True, timeout=90)
    if res.returncode or res.stdout.strip() != bid:
        sys.exit('Wave build changed or unverified. Recheck the build, then register a new run (qa.py start).')


def build_moved(run, meta):
    """True only when the wave the run was registered for now has a different, valid build ID."""
    wave, bid = meta.get('wave') or run.doc().get('wave'), meta.get('wave_build')
    if not wave or wave == 'null' or not bid:
        return False
    cli = os.path.join(os.path.dirname(os.path.realpath(__file__)), '..', '..', 'feature-wave', 'scripts', 'wave')
    res = subprocess.run([sys.executable, '-I', cli, 'build-id', str(wave)], cwd=run.root, capture_output=True, text=True, timeout=90)
    cur = res.stdout.strip()
    return res.returncode == 0 and bool(re.fullmatch(r'[a-f0-9]{64}', cur)) and cur != bid


def cmd_start(a):
    """Register a run before it executes: its order, the build it tests and the case versions it runs."""
    run = Run(repo_root(a.root), a.slug).need()
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]{0,40}', a.run):
        sys.exit('run id: letters, digits, . _ - (max 41 chars)')
    rdir = os.path.join(run.dir, 'runs', a.run)
    if os.path.exists(os.path.join(rdir, 'run.json')):
        sys.exit(f'{a.run} is already registered: a new execution needs a new run id')
    if os.path.isdir(rdir) and {'pw.json', 'manual.yml', 'results.json'} & set(os.listdir(rdir)):
        sys.exit(f'{rdir} already holds results from before registration: use a new run id')
    if a.build_id:
        wave_build(run, a.build_id)
    seqs = [run.meta(r).get('seq') for r in (os.listdir(os.path.join(run.dir, 'runs')) if os.path.isdir(os.path.join(run.dir, 'runs')) else [])]
    seq = max([x for x in seqs if isinstance(x, int)], default=0) + 1
    os.makedirs(rdir, exist_ok=True)
    doc = run.doc()
    meta = {'run': a.run, 'seq': seq, 'started': stamp(), 'wave': doc.get('wave') if doc.get('wave') != 'null' else None,
            'cases': {c['id']: case_sig(c) for c in live_cases(doc) if c.get('id')}}
    if a.build_id:
        meta['wave_build'] = a.build_id
    with open(os.path.join(rdir, 'run.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, indent=1)
    print(f'{a.run}: registered as run #{seq}' + (f' for build {a.build_id[:12]}' if a.build_id else ''))
    print(f'next: run the tests with QA_RUN={a.run} (manual results in runs/{a.run}/manual.yml), then qa.py collect {a.slug} --run {a.run}')


def cmd_abort(a):
    """A registered run that never produced results (setup broke, run cancelled): say why instead of leaving it."""
    run = Run(repo_root(a.root), a.slug).need()
    meta = run.meta(a.run)
    if not meta:
        sys.exit(f'{a.run} is not registered')
    files = {'results.json', 'pw.json', 'manual.yml'} & set(os.listdir(os.path.join(run.dir, 'runs', a.run)))
    if 'results.json' in files or (files and not build_moved(run, meta)):
        sys.exit(f'{a.run} produced results: collect it (a failing run stays in the history); run again under a new id. '
                 'Only a run of a build that is no longer current, or one with no result files, can be aborted')
    if not a.reason.strip():
        sys.exit('--reason: why the run produced no results')
    meta['aborted'] = {'time': stamp(), 'reason': a.reason.strip()}
    with open(os.path.join(run.dir, 'runs', a.run, 'run.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, indent=1)
    print(f'{a.run}: aborted ({a.reason.strip()})')


def cmd_collect(a):
    run = Run(repo_root(a.root), a.slug).need()
    rdir = os.path.join(run.dir, 'runs', a.run)
    if not os.path.isdir(rdir):
        sys.exit(f'{rdir} missing — qa.py start {a.slug} --run {a.run}, then run playwright with QA_RUN={a.run}')
    meta = run.meta(a.run)
    began = parse_time(meta.get('started')) if meta else None
    if meta.get('aborted'):
        sys.exit(f'{a.run} was aborted ({meta["aborted"]["reason"]}): results go to a new run')
    wave = run.doc().get('wave')
    if not meta and wave and wave != 'null':
        sys.exit(f'{a.slug} is linked to wave {wave}: register the run before executing it (qa.py start {a.slug} --run <new id>)')
    if a.build_id and not meta:
        sys.exit(f'Register the run before executing it: qa.py start {a.slug} --run <new id> --build-id {a.build_id[:12]}…')
    if a.build_id and meta.get('wave_build') != a.build_id:
        sys.exit('--build-id differs from the build this run was registered for')
    sources = {n: sha256_file(os.path.join(rdir, n)) for n in ('pw.json', 'manual.yml') if os.path.isfile(os.path.join(rdir, n))}
    before = load_json(os.path.join(rdir, 'results.json')).get('sources')
    if before is not None and before != sources:
        sys.exit(f'run {a.run} was already collected from other result files: a run is not re-written. '
                 f'Register a new run (qa.py start {a.slug} --run <new id>) and run it again')
    for name in ('pw.json', 'manual.yml'):
        f = os.path.join(rdir, name)
        if began and os.path.isfile(f):
            t = parse_time((load_json(f).get('stats') or {}).get('startTime')) if name == 'pw.json' else None
            t = t if t is not None else os.path.getmtime(f)
            if t < began - 2:
                sys.exit(f'{name} was produced before run {a.run} was registered: results belong to the run that produced them')
    rows, unknown = [], []
    pw = os.path.join(rdir, 'pw.json')
    if os.path.isfile(pw):
        try:
            data = json.load(open(pw, encoding='utf-8-sig'))
        except ValueError as e:
            sys.exit(f'{pw}: not valid JSON ({e})')
        specs = []
        for s in data.get('suites') or []:
            walk_specs(s, specs)
        acc = {}
        for sp in specs:
            tags = [t.lstrip('@') for t in sp.get('tags') or []]
            tc = next((t for t in tags if TC_ID.match(t)), None)
            if not tc:
                m = TC_IN_TEXT.search(sp.get('title', ''))
                tc = m.group(0) if m else None
            if not tc:
                unknown.append(sp.get('title', '?'))
                continue
            for t in sp.get('tests') or []:
                key = (tc, t.get('projectName') or 'default')
                row = acc.setdefault(key, {'tc': tc, 'title': sp.get('title'), 'viewport': key[1], 'statuses': [],
                                           'duration_ms': 0, 'error': '', 'evidence': [], 'source': 'playwright'})
                for res in t.get('results') or []:
                    st = res.get('status')
                    row['statuses'].append('pass' if st == 'passed' else 'skipped' if st == 'skipped' else 'fail')
                    row['duration_ms'] += res.get('duration') or 0
                    errs = [e.get('message', '') for e in (res.get('errors') or [])] or \
                           ([res['error'].get('message', '')] if res.get('error') else [])
                    if errs and not row['error']:
                        row['error'] = ANSI.sub('', '\n'.join(errs))[:1500]
                    for att in res.get('attachments') or []:
                        p = att.get('path')
                        if p and os.path.isfile(p) and (att.get('contentType', '').startswith('image/') or p.endswith('.zip')):
                            row['evidence'].append(_rel(p, run.dir))
                        elif att.get('body') and att.get('name'):
                            body = base64.b64decode(att['body']).decode('utf-8', 'replace')[:800]
                            row.setdefault('notes', []).append(f'{att["name"]}: {body}')
        for row in acc.values():
            sts = row.pop('statuses')
            fails = sts.count('fail')
            if not sts:
                row['status'] = 'skipped'
            elif fails and fails < len(sts):
                row['status'], row['flaky'] = 'flaky', f'{fails}/{len(sts)} failed'
            else:
                row['status'] = combine(sts)
            rows.append(row)
    # A TC limited to some viewports skips itself on the others; those rows are not results.
    vps = {c.get('id'): set(c.get('viewports') or []) for c in run.doc()['cases']}
    rows = [r for r in rows if not (r['status'] == 'skipped' and vps.get(r['tc']) and r['viewport'] not in vps[r['tc']])]
    man = load_yaml(os.path.join(rdir, 'manual.yml'), []) or []
    for m in man:
        if m.get('status') not in ('pass', 'fail', 'blocked', 'skipped'):
            sys.exit(f'manual.yml: {m.get("tc")} status must be pass|fail|blocked|skipped')
        if vps.get(m.get('tc')) and m.get('viewport') not in vps[m['tc']]:
            sys.exit(f'manual.yml: {m.get("tc")} lists viewports {sorted(vps[m["tc"]])}: give each row one of them as viewport:')
        rows.append({'tc': m['tc'], 'title': m.get('title', ''), 'viewport': m.get('viewport', 'manual'),
                     'status': m['status'], 'duration_ms': 0, 'error': m.get('error', ''), 'actual': m.get('actual', ''),
                     'evidence': [e if not os.path.isabs(e) else _rel(e, run.dir) for e in m.get('evidence') or []],
                     'source': 'manual'})
    if not rows:
        sys.exit(f'no results in {rdir} (pw.json / manual.yml)')
    ready = {c['id'] for c in run.doc()['cases'] if c.get('status') == 'ready'}
    out = {'run': a.run, 'collected': now(), 'build': git(run.root, 'rev-parse', '--short', 'HEAD'),
           'dirty_files': len(git(run.root, 'status', '--porcelain').splitlines()), 'results': rows,
           'registered': bool(meta), 'seq': meta.get('seq'), 'started': meta.get('started'),
           'cases': meta.get('cases') or {c['id']: case_sig(c) for c in live_cases(run.doc()) if c.get('id')}}
    if meta.get('wave_build'):
        wave_build(run, meta['wave_build'])  # the build must still be the one the run was registered for
        out['wave_build'] = meta['wave_build']
    out['sources'] = sources
    json.dump(out, open(os.path.join(rdir, 'results.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    counts = {}
    for r in rows:
        counts[r['status']] = counts.get(r['status'], 0) + 1
    print(f'{a.run}: {len(rows)} results · ' + ' · '.join(f'{k} {v}' for k, v in sorted(counts.items())))
    for r in rows:
        if r['status'] != 'pass':
            print(f'  {r["status"].upper():7} {r["tc"]} [{r["viewport"]}] {(r.get("error") or r.get("actual") or "").splitlines()[0][:120] if (r.get("error") or r.get("actual")) else ""}')
    for r in rows:
        if r['status'] == 'pass' and not r['evidence'] and not r.get('notes'):
            print(f'  WARN pass without evidence: {r["tc"]} [{r["viewport"]}]')
    stray = sorted({r['tc'] for r in rows} - ready)
    if stray:
        print('  WARN results for TCs not ready in testcases.yml: ' + ' '.join(stray))
    for t in unknown:
        print(f'  WARN test without a TC id tag: {t}')
    if not meta:
        print(f'  WARN unregistered run: ordered by collection time. Register runs with qa.py start before executing them;'
              ' wave close accepts only a registered final run.')
    write_map(run)


# ---------------------------------------------------------------- status / exit criteria

def evaluate(run, doc):
    errors, _, rows, _ = lint(run, ready=True)
    live = [c for c in doc['cases'] if c.get('status') == 'ready']
    eff = effective(run, doc)
    bugs = run.bugs()
    runs = run.run_ids()

    def rate(prio):
        cs = [c for c in live if c.get('priority') == prio]
        ok = sum(1 for c in cs if eff.get(c['id'], {}).get('status') == 'pass')
        return ok, len(cs)

    p0, p0n = rate('P0')
    p1, p1n = rate('P1')
    covered = sum(1 for r in rows if r[3] > 0)
    blocking = [b for b in bugs if b.get('severity') in ('S1', 'S2') and b.get('status') not in ('closed', 'rejected')]
    loose = [b for b in bugs if b.get('severity') in ('S3', 'S4') and (b.get('status') in BUG_OPEN or (
        b.get('status') == 'deferred' and not (isinstance(b.get('user_ok'), str) and b['user_ok'].strip())))]  # deferral needs the user's verbatim OK
    console = [c['id'] for c in live if c.get('priority') == 'P0' and any(
        'console errors / 5xx' in (r.get('error') or '') for r in eff.get(c['id'], {}).get('rows', []))]
    passes = [(c['id'], r) for c in live for r in eff.get(c['id'], {}).get('rows', []) if r['status'] == 'pass']
    no_ev = sorted({cid for cid, r in passes if not r.get('evidence') and not r.get('notes')})
    gone = sorted({f'{cid}:{e}' for cid, r in passes for e in r.get('evidence') or []
                   if not os.path.isfile(e if os.path.isabs(e) else os.path.join(run.dir, e))})
    stale = sorted(c['id'] for c in live if eff.get(c['id'], {}).get('status') == 'stale')
    neg_open = []  # the negative/security case a P0 criterion requires must pass, whatever its own priority
    for b in doc.get('basis', []):
        if b.get('kind') in ('ac', 'ask') and b.get('priority') == 'P0' and not str(b.get('negative', '')).startswith('n/a'):
            negs = [c['id'] for c in live if b.get('id') in (c.get('covers') or []) and c.get('type') in ('negative', 'security')]
            if negs and not any(eff.get(n, {}).get('status') == 'pass' for n in negs):
                neg_open.append(f'{b["id"]}: {", ".join(negs)}')
    last = runs[-1] if runs else None
    pending = run.pending()
    last_rows = run.results(last)['results'] if last else []
    have, have_tc = {(r['tc'], r.get('viewport')) for r in last_rows}, {r['tc'] for r in last_rows}
    missing_last = sorted(f'{c["id"]}[{vp}]' if vp else c['id'] for c in live for vp in (c.get('viewports') or [None])
                          if ((c['id'], vp) not in have if vp else c['id'] not in have_tc))
    crit = [
        ('Bao phủ test basis (mọi mục có TC ready)', covered == len(rows) and not errors, f'{covered}/{len(rows)} mục; lint lỗi {len(errors)}'),
        ('P0 PASS 100%', p0n > 0 and p0 == p0n, f'{p0}/{p0n}'),
        ('P1 PASS ≥ 95%', p1n == 0 or p1 / p1n >= 0.95, f'{p1}/{p1n}'),
        ('0 lỗi S1/S2 còn mở; S3/S4 mở phải được hoãn có đồng ý', not blocking and not loose,
         f'S1/S2 mở {len(blocking)} · S3/S4 chưa xử lý {len(loose)}'),
        ('Không lỗi console / 5xx trong luồng P0', not console, ', '.join(console) or '0'),
        ('Mọi PASS có bằng chứng', not no_ev and not gone,
         ', '.join(no_ev + [f'không thấy tệp {x}' for x in gone[:5]]) or 'đủ'),
        ('Kết quả khớp phiên bản test case hiện tại', not stale, ', '.join(stale) or 'khớp'),
        ('Ca âm/bảo mật bắt buộc của AC P0 đạt', not neg_open, '; '.join(neg_open) or 'đạt'),
        ('Mọi run đã đăng ký đều đã collect (hoặc abort có lý do)', not pending, ', '.join(pending) or 'đủ'),
        ('Lần chạy cuối chứa toàn bộ test point ready (TC × viewport)', bool(last) and not missing_last,
         f'{last or "chưa chạy"}' + (f' thiếu {len(missing_last)}: ' + ', '.join(missing_last[:6]) if missing_last else '')),
    ]
    kept = walk_state(run, doc)
    if kept:
        crit.append(('Bản build giữ điều đã duyệt trên prototype', *kept))
    return crit, eff, bugs, runs


def walk_state(run, doc):
    """Does the build keep what was approved on the prototype? (ok, what is left); None without walks.
    A must difference is a defect; every other one needs a judgement (`accept` with its reason) before hand-over."""
    try:
        cfg = json.load(open(os.path.join(run.dir, 'walks.json'), encoding='utf-8'))
    except (OSError, ValueError):
        return None
    try:
        res = {r.get('id'): r for r in json.load(open(os.path.join(run.dir, 'evidence', 'walks', 'walks.json'), encoding='utf-8')).get('results') or []}
    except (OSError, ValueError):
        res = {}
    want = [w for w in cfg.get('walks') or [] if not w.get('skip')]
    never = [w.get('id') for w in want if w.get('id') not in res]
    off = [w.get('id') for w in want if not res.get(w.get('id'), {'same': True}).get('same')]
    judge = {w.get('id'): len(res.get(w.get('id'), {}).get('review') or []) for w in want}
    left = [f'chưa so {len(never)}: ' + ', '.join(map(str, never[:6]))] if never else []
    left += [f'khác điều đã duyệt: ' + ', '.join(map(str, off[:6]))] if off else []
    left += [f'{sum(judge.values())} chỗ khác chưa xét: ' + ', '.join(str(k) for k, n in judge.items() if n)] if any(judge.values()) else []
    return not left, '; '.join(left) or f'{len(want)} màn/trạng thái'


def design_fp(doc):
    """What the cases test (basis + each case's content and status), not how they are automated or what the last run said:
    the review cites it, testcases.md carries it, feature-wave's trace chain compares it."""
    keep = ('id', 'title', 'covers', 'type', 'priority', 'surface', 'role', 'preconditions', 'data', 'steps', 'expected', 'stage', 'viewports')
    design = dict(basis=doc.get('basis') or [], cases=[{**{k: c.get(k) for k in keep}, 'obsolete': c.get('status') == 'obsolete'}
                                                        for c in doc['cases']])  # draft → ready after an APPROVE is not a change
    return hashlib.sha256(json.dumps(design, sort_keys=True, ensure_ascii=False, default=str).encode()).hexdigest()


def map_state(run, fp):
    """testcases.md is the map of this testcases.yml (its `source:` stamp) and nobody edited it by hand."""
    out = os.path.join(run.dir, 'testcases.md')
    if not os.path.isfile(out):
        return 'missing'
    text = open(out, encoding='utf-8').read()
    head, body = (text.split('\n', 1) + [''])[:2]
    m, src = re.search(r'body:([0-9a-f]{12})', head), re.search(r'source:([0-9a-f]{12})', head)
    if not m or hashlib.sha256(body.encode('utf-8')).hexdigest()[:12] != m.group(1):
        return 'edited by hand'
    return 'current' if src and src.group(1) == fp[:12] else 'older than testcases.yml'


def design_state(run, doc):
    """Test design is done (feature-wave `wave start` reads it): ready cases, lint clean with --ready, an independent review
    in reviews/review-r<n>.md whose last verdict is APPROVE."""
    errors = lint(run, ready=True)[0]
    rdir = os.path.join(run.dir, 'reviews')
    revs = sorted((f for f in os.listdir(rdir) if re.fullmatch(r'review-r\d+\.md', f)), key=lambda f: int(re.findall(r'\d+', f)[0])) \
        if os.path.isdir(rdir) else []
    last = open(os.path.join(rdir, revs[-1]), encoding='utf-8').read() if revs else ''
    verdict = (re.findall(r'^\W*Verdict:\W*(\w+)', last, re.M) or ['none'])[-1]
    fp = design_fp(doc)
    cited = re.findall(r'^\W*Cases:\W*([0-9a-f]{12})', last, re.M)
    return {'ready_cases': sum(1 for c in doc['cases'] if c.get('status') == 'ready'), 'lint_errors': len(errors),
            'approved': verdict == 'APPROVE', 'review_current': bool(cited) and cited[-1] == fp[:12],
            'reviewed': verdict == 'APPROVE' and bool(cited) and cited[-1] == fp[:12], 'review': revs[-1] if revs else None,
            'map': map_state(run, fp), 'fingerprint': fp}


def stage_state(doc, eff):
    """Per wave stage: its ready P0 cases and those whose latest result passed (the stage smoke)."""
    out = {}
    for c in doc['cases']:
        if c.get('status') == 'ready' and c.get('priority') == 'P0' and c.get('stage'):
            st = out.setdefault(str(c['stage']), {'p0': [], 'pass': []})
            st['p0'].append(c['id'])
            if eff.get(c['id'], {}).get('status') == 'pass':
                st['pass'].append(c['id'])
    return out


def cmd_status(a):
    run = Run(repo_root(a.root), a.slug).need()
    run.upto = getattr(a, 'upto', None)
    doc = run.doc()
    cs = doc['cases']
    by = {}
    for c in cs:
        by[c.get('status')] = by.get(c.get('status'), 0) + 1
    crit, eff, bugs, runs = evaluate(run, doc)
    if not a.json:
        print(f'cases: {len(cs)} · ' + ' · '.join(f'{k} {v}' for k, v in by.items()))
    if a.json:
        last = run.results(runs[-1]) if runs else {}
        print(json.dumps({'ready': all(c[1] for c in crit), 'wave': doc.get('wave'), 'runs': runs,
                          'last_run': runs[-1] if runs else None, 'last_build': last.get('wave_build'),
                          'last_registered': bool(last.get('registered')),
                          'builds': sorted({b for b in (run.results(r).get('wave_build') for r in runs) if b}),
                          'pending': run.pending(),
                          'linked_waves': sorted({w for w in [doc.get('wave')] + [run.meta(r).get('wave') for r in
                                                  (os.listdir(os.path.join(run.dir, 'runs')) if os.path.isdir(os.path.join(run.dir, 'runs')) else [])]
                                                  if w and w != 'null'}),
                          'run_info': [{'run': r, 'build': run.results(r).get('wave_build'), 'registered': bool(run.results(r).get('registered')),
                                        'fail': sum(1 for x in run.results(r)['results'] if x['status'] in ('fail', 'flaky', 'blocked'))} for r in runs],
                          'registered_builds': sorted({m.get('wave_build') for m in (run.meta(r) for r in os.listdir(os.path.join(run.dir, 'runs')))
                                                       if m.get('wave_build')} if os.path.isdir(os.path.join(run.dir, 'runs')) else []),
                          'design': design_state(run, doc),
                          'stages': stage_state(doc, eff),
                          'criteria': [{'name': n, 'ok': ok, 'value': v} for n, ok, v in crit]}, ensure_ascii=False))
        return
    print(f'runs: {", ".join(runs) or "none"}')
    st = {}
    for e in eff.values():
        st[e['status']] = st.get(e['status'], 0) + 1
    print('latest result per TC: ' + (' · '.join(f'{k} {v}' for k, v in sorted(st.items())) or 'none'))
    openb = [b for b in bugs if b.get('status') in BUG_OPEN]
    print(f'defects: {len(bugs)} · open {len(openb)}')
    for b in openb:
        print(f'  {b["id"]} {b.get("severity")} {b.get("status")} owner={b.get("owner")} {b.get("title")}')
    print('exit criteria:')
    for name, ok, val in crit:
        print(f'  [{"x" if ok else " "}] {name} — {val}')
    print('VERDICT: ' + ('READY TO HAND OVER' if all(c[1] for c in crit) else 'NOT READY'))


# ---------------------------------------------------------------- report

CSS = """
:root{--bg:#f7f7f5;--card:#fff;--ink:#1d1d1b;--mute:#62625d;--line:#deded8;--pass:#1f7a3a;--fail:#b3261e;--warn:#8a5a00;--info:#2457a6;--chip:#efefea}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#141413;--card:#1f1f1d;--ink:#ececE8;--mute:#a3a39c;--line:#363633;--pass:#5cc27a;--fail:#ff8a80;--warn:#e0b252;--info:#8fb4ff;--chip:#2a2a27}}
:root[data-theme=dark]{--bg:#141413;--card:#1f1f1d;--ink:#ececE8;--mute:#a3a39c;--line:#363633;--pass:#5cc27a;--fail:#ff8a80;--warn:#e0b252;--info:#8fb4ff;--chip:#2a2a27}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:1100px;margin:0 auto;padding:16px}h1{font-size:24px;margin:8px 0}h2{font-size:18px;margin:28px 0 8px;border-bottom:1px solid var(--line);padding-bottom:4px}
h3{font-size:15px;margin:0 0 6px}.mute{color:var(--mute)}.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px;margin:8px 0}
.verdict{font-size:18px;font-weight:700;padding:10px 14px;border-radius:10px;border:2px solid}.ok{color:var(--pass);border-color:var(--pass)}.bad{color:var(--fail);border-color:var(--fail)}
.b{display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid currentColor;white-space:nowrap}
.pass{color:var(--pass)}.fail,.flaky{color:var(--fail)}.blocked,.skipped,.none,.stale{color:var(--warn)}.chip{background:var(--chip);border-radius:6px;padding:0 6px;font-size:12px;margin-right:4px;display:inline-block}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{border-bottom:1px solid var(--line);padding:6px;text-align:left;vertical-align:top}th{color:var(--mute);font-weight:600}
.scroll{overflow-x:auto}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}.stat{font-size:22px;font-weight:700}
.shots{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}.shots a{display:block;width:180px}.shots img{width:100%;border:1px solid var(--line);border-radius:6px;background:#fff}
.shots figcaption{font-size:12px;color:var(--mute);word-break:break-all}pre{white-space:pre-wrap;word-break:break-word;background:var(--chip);padding:8px;border-radius:6px;font-size:12px;max-height:260px;overflow:auto}
.filters{display:flex;flex-wrap:wrap;gap:8px;align-items:center;position:sticky;top:0;background:var(--bg);padding:8px 0;z-index:2}
select,input{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:6px;padding:4px 8px}
button{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:6px;padding:4px 10px;cursor:pointer}
details>summary{cursor:pointer}svg text{fill:var(--ink);font-size:12px}svg .box{fill:var(--card);stroke:var(--line)}svg .arr{stroke:var(--mute);fill:none;marker-end:url(#ah)}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:8px}@media (max-width:640px){.pair{grid-template-columns:1fr}.shots a{width:46%}}
"""

SYM = {'pass': '✓ PASS', 'fail': '✗ FAIL', 'flaky': '≈ FLAKY', 'blocked': '⦸ BLOCKED', 'skipped': '– SKIPPED',
       'stale': '↻ TEST CASE ĐÃ ĐỔI', 'none': '· CHƯA CHẠY'}

JS = """
const q=s=>document.querySelector(s);function f(){const st=q('#fs').value,pr=q('#fp').value,ty=q('#ft').value,su=q('#fu').value,tx=q('#fx').value.toLowerCase();let n=0;
document.querySelectorAll('.tc').forEach(e=>{const ok=(!st||e.dataset.st===st)&&(!pr||e.dataset.pr===pr)&&(!ty||e.dataset.ty===ty)&&(!su||e.dataset.su===su)&&(!tx||e.textContent.toLowerCase().includes(tx));e.style.display=ok?'':'none';n+=ok});q('#fn').textContent=n+' TC';}
document.querySelectorAll('.filters select,.filters input').forEach(e=>e.addEventListener('input',f));
q('#theme').onclick=()=>{const r=document.documentElement;r.dataset.theme=r.dataset.theme==='dark'?'light':'dark'};
"""


def esc(s):
    return html.escape(str(s if s is not None else ''))


def badge(st):
    return f'<span class="b {esc(st)}">{SYM.get(st, esc(st))}</span>'


def md_sections(path, names):
    """Return {heading: text} for '## heading' sections of a markdown file."""
    if not path or not os.path.isfile(path):
        return {}
    text = open(path, encoding='utf-8').read()
    out = {}
    for m in re.finditer(r'^## (.+?)\n(.*?)(?=^## |\Z)', text, re.S | re.M):
        head = m.group(1).strip()
        for n in names:
            if head.lower().startswith(n.lower()):
                out[n] = m.group(2).strip()
    return out


def img(run, rel, embed):
    path = os.path.join(run.dir, rel)
    if embed and os.path.isfile(path) and rel.lower().endswith('.png'):
        src = 'data:image/png;base64,' + base64.b64encode(open(path, 'rb').read()).decode()
    else:
        src = esc(rel)
    if rel.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')):
        return f'<a href="{esc(rel)}" target="_blank"><img loading="lazy" src="{src}" alt="{esc(os.path.basename(rel))}"><figcaption>{esc(os.path.basename(rel))}</figcaption></a>'
    return f'<a href="{esc(rel)}">{esc(os.path.basename(rel))}</a>'


def flow_svg(n_basis, n_cases, n_ready, n_runs, n_bugs, n_open, verdict):
    boxes = [('Test basis', f'{n_basis} mục'), ('Test case', f'{n_ready}/{n_cases} ready'), ('Lần chạy', f'{n_runs}'),
             ('Lỗi', f'{n_bugs} · mở {n_open}'), ('Kết luận', verdict)]
    labels = ['thiết kế + review', 'tự động hoá', 'FAIL → BUG', 'đóng hết S1/S2']
    w, gap = 150, 40
    parts = ['<svg viewBox="0 0 {} 110" width="100%" role="img" aria-label="Quy trình kiểm thử">'.format(len(boxes) * (w + gap)),
             '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>']
    for i, (t, v) in enumerate(boxes):
        x = i * (w + gap)
        parts.append(f'<rect class="box" x="{x}" y="30" width="{w}" height="56" rx="8"/><text x="{x + 10}" y="52" font-weight="600">{esc(t)}</text><text x="{x + 10}" y="72">{esc(v)}</text>')
        if i < len(labels):
            x2 = x + w
            parts.append(f'<path class="arr" d="M{x2 + 2} 58 L{x2 + gap - 4} 58"/><text x="{x2 - 10}" y="20">{esc(labels[i])}</text>')
    parts.append('<path class="arr" d="M{0} 88 Q{0} 104 {1} 104 L{2} 104 Q{3} 104 {3} 88" stroke-dasharray="4 3"/>'.format(
        3 * (w + gap) + w / 2, 3 * (w + gap), 2 * (w + gap) + w, 2 * (w + gap) + w / 2))
    parts.append(f'<text x="{2 * (w + gap) + w + 6}" y="100">sửa → test lại</text></svg>')
    return ''.join(parts)


def cmd_report(a):
    run = Run(repo_root(a.root), a.slug).need()
    doc = run.doc()
    crit, eff, bugs, runs = evaluate(run, doc)
    _, warns, rows, _ = lint(run)
    live = live_cases(doc)
    ready = [c for c in live if c.get('status') == 'ready']
    plan = a.plan
    verdict_ok = all(c[1] for c in crit) and not plan
    verdict = 'KẾ HOẠCH — CHƯA CHẠY' if plan else ('SẴN SÀNG BÀN GIAO' if verdict_ok else 'CHƯA ĐẠT')
    openb = [b for b in bugs if b.get('status') in BUG_OPEN]
    status_md = os.path.join(run.dir, 'STATUS.md')
    notes = md_sections(status_md, ['Deviations', 'Blocking factors', 'Residual risks', 'Lessons learned', 'Fact / Assumption / Unknown'])
    wave = doc.get('wave')
    wave_status = os.path.join(run.root, '.wave', str(wave), 'STATUS.md') if wave and wave != 'null' else None
    build = md_sections(wave_status, ['Stage log', 'AC board']) if wave_status else {}
    base = doc.get('base') or ''
    diffstat = git(run.root, 'diff', '--shortstat', base) if base and not base.startswith('<') else ''
    o = ['<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
         f'<title>Kiểm thử {esc(doc.get("feature") or run.slug)}</title><style>{CSS}</style></head><body><main>',
         f'<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span class="mute">Báo cáo hoàn thành kiểm thử · {esc(run.slug)} · {now()}</span><button id="theme" type="button">Sáng/Tối</button></div>',
         f'<h1>{esc(doc.get("feature") or run.slug)}</h1>']
    if runs and not plan:
        bound = run.results(runs[-1]).get('wave_build', '')
        if re.fullmatch(r'[a-f0-9]{64}', bound):
            o.insert(1, f'<meta name="wave-build" content="{bound}">')
        o.insert(1, f'<meta name="qa-run" content="{esc(runs[-1])}">')
        o.insert(1, f'<meta name="qa-slug" content="{esc(run.slug)}">')
    p0 = next(c for c in crit if c[0].startswith('P0'))[2]
    o.append(f'<p class="verdict {"ok" if verdict_ok else "bad"}">{"✓" if verdict_ok else "✗"} {verdict}</p>')
    summary = (f'{len(ready)} test case ready / {len(rows)} mục test basis. ' +
               ('Chưa có lần chạy.' if not runs else f'P0 PASS {p0}; lỗi mở {len(openb)} ({sum(1 for b in openb if b.get("severity") in ("S1", "S2"))} nghiêm trọng S1/S2). Lần chạy cuối: {runs[-1]}.'))
    o.append(f'<p>{esc(summary)} Chế độ: {esc(doc.get("mode"))}{(" · wave " + esc(wave)) if wave and wave != "null" else ""} · BASE {esc(str(base)[:10])}.</p>')
    o.append('<h2>Quy trình</h2><div class="card scroll"><div style="min-width:760px">' + flow_svg(len(rows), len(live), len(ready), len(runs), len(bugs), len(openb), verdict) + '</div></div>')
    if not plan:
        o.append('<h2>Tiêu chí kết thúc</h2><div class="card scroll"><table><tr><th>Tiêu chí</th><th>Đạt?</th><th>Giá trị đo</th></tr>')
        for name, ok, val in crit:
            o.append(f'<tr><td>{esc(name)}</td><td>{badge("pass" if ok else "fail")}</td><td>{esc(val)}</td></tr>')
        o.append('</table></div>')
    # measures
    cnt = {}
    for c in ready:
        st = eff.get(c['id'], {}).get('status', 'none')
        cnt[st] = cnt.get(st, 0) + 1
    o.append('<h2>Số liệu</h2><div class="grid">')
    for st in ('pass', 'fail', 'flaky', 'blocked', 'stale', 'skipped', 'none'):
        if cnt.get(st) or st in ('pass', 'fail'):
            o.append(f'<div class="card"><div class="stat {st}">{cnt.get(st, 0)}</div>{SYM[st]}</div>')
    o.append('</div>')
    for key, label in (('priority', 'Theo mức ưu tiên'), ('type', 'Theo loại test'), ('surface', 'Theo bề mặt')):
        vals = sorted({str(c.get(key)) for c in ready})
        o.append(f'<details class="card"><summary>{label}</summary><div class="scroll"><table><tr><th>{key}</th><th>TC</th><th>PASS</th><th>FAIL/FLAKY</th><th>Chưa chạy/khác</th></tr>')
        for v in vals:
            cs = [c for c in ready if str(c.get(key)) == v]
            s = [eff.get(c['id'], {}).get('status', 'none') for c in cs]
            o.append(f'<tr><td>{esc(v)}</td><td>{len(cs)}</td><td>{s.count("pass")}</td><td>{s.count("fail") + s.count("flaky")}</td><td>{len(s) - s.count("pass") - s.count("fail") - s.count("flaky")}</td></tr>')
        o.append('</table></div></details>')
    # coverage matrix
    bmap = {b['id']: b for b in doc['basis'] if b.get('id')}
    o.append('<h2>Ma trận bao phủ (test basis → test case)</h2><div class="card scroll"><table><tr><th>Mục</th><th>Loại</th><th>Ưu tiên</th><th>Nội dung</th><th>Test case (kết quả mới nhất)</th></tr>')
    for bid, b in bmap.items():
        cs = [c for c in live if bid in (c.get('covers') or [])]
        cells = ' '.join(f'<span class="chip">{esc(c["id"])} {SYM.get(eff.get(c["id"], {}).get("status", "none"), "")[:1]}</span>' for c in cs) or '<span class="b fail">✗ chưa có</span>'
        extra = ''
        if b.get('kind') == 'impact':
            extra = f'<div class="mute">đổi: {esc(", ".join(b.get("changed") or []))} → {esc(", ".join(b.get("reaches") or []))}<br>căn cứ: {esc(b.get("evidence"))}</div>'
        o.append(f'<tr><td>{esc(bid)}</td><td>{esc(b.get("kind"))}</td><td>{esc(b.get("priority"))}</td><td>{esc(b.get("text"))}{extra}</td><td>{cells}</td></tr>')
    o.append('</table></div>')
    if warns:
        o.append('<details class="card"><summary>Cảnh báo lint (' + str(len(warns)) + ')</summary><pre>' + esc('\n'.join(warns)) + '</pre></details>')
    # defects
    if not plan:
        o.append(f'<h2>Lỗi ({len(bugs)} · đang mở {len(openb)})</h2>')
        if openb:
            o.append('<div class="card"><h3>Gửi team thi công — lỗi đang mở</h3><div class="scroll"><table><tr><th>ID</th><th>Mức</th><th>Trạng thái</th><th>Owner</th><th>TC</th><th>Mô tả</th></tr>')
            for b in openb:
                o.append(f'<tr><td><a href="{esc(b["_path"])}">{esc(b["id"])}</a></td><td>{esc(b.get("severity"))}/{esc(b.get("priority"))}</td><td>{esc(b.get("status"))}</td><td>{esc(b.get("owner"))}</td><td>{esc(", ".join(b.get("tcs") or []))}</td><td>{esc(b.get("title"))}</td></tr>')
            o.append('</table></div></div>')
        for b in bugs:
            hist = '\n'.join(str(h) for h in b.get('history') or [])
            o.append(f'<details class="card"><summary><b>{esc(b["id"])}</b> {esc(b.get("severity"))} · {esc(b.get("status"))} · mở lại {esc(b.get("reopen_count", 0))} lần — {esc(b.get("title"))}</summary>'
                     f'<p class="mute">owner {esc(b.get("owner"))} · TC {esc(", ".join(b.get("tcs") or []))} · basis {esc(", ".join(b.get("covers") or []))} · build {esc(b.get("build"))} · fix {esc(b.get("fix_commit") or "-")}</p>'
                     f'<pre>{esc(hist)}</pre><pre>{esc(b["_body"].strip())}</pre></details>')
    # run history + before/after
    if runs:
        o.append('<h2>Lịch sử chạy</h2><div class="card scroll"><table><tr><th>Lần chạy</th><th>Build</th><th>Kết quả</th><th>PASS</th><th>FAIL</th><th>Khác</th></tr>')
        hist = {}
        for rid in runs:
            res = run.results(rid)
            by = {}
            for r in res['results']:
                by.setdefault(r['tc'], []).append(r)
            agg = {tc: combine([r['status'] for r in rs]) for tc, rs in by.items()}
            hist[rid] = (agg, by)
            v = list(agg.values())
            dirty = f' (+{res.get("dirty_files")} file chưa commit)' if res.get('dirty_files') else ''
            o.append(f'<tr><td>{esc(rid)}</td><td>{esc(res.get("build"))}{esc(dirty)}</td><td>{len(v)} TC</td><td>{v.count("pass")}</td><td>{v.count("fail") + v.count("flaky")}</td><td>{len(v) - v.count("pass") - v.count("fail") - v.count("flaky")}</td></tr>')
        o.append('</table></div>')
        pairs = []
        for c in ready:
            seq = [(rid, hist[rid]) for rid in runs if c['id'] in hist[rid][0]]
            fails = [(rid, h) for rid, h in seq if h[0][c['id']] in ('fail', 'flaky')]
            if fails and seq[-1][1][0][c['id']] == 'pass':
                pairs.append((c, fails[-1], seq[-1]))
        if pairs:
            o.append(f'<h2>Trước / sau khi sửa ({len(pairs)} TC)</h2>')
            for c, (rf, hf), (rp, hp) in pairs:
                def shots(h):
                    ev = [e for r in h[1][c['id']] for e in r.get('evidence') or []]
                    return ''.join(img(run, e, a.embed) for e in ev[:3]) or '<span class="mute">không có ảnh</span>'
                o.append(f'<div class="card"><h3>{esc(c["id"])} {esc(c.get("title"))}</h3><div class="pair"><div>{badge("fail")} {esc(rf)}<div class="shots">{shots(hf)}</div></div>'
                         f'<div>{badge("pass")} {esc(rp)}<div class="shots">{shots(hp)}</div></div></div></div>')
    # build section
    if build or diffstat:
        o.append('<h2>Thi công</h2><div class="card">')
        if diffstat:
            o.append(f'<p>Thay đổi so với BASE: {esc(diffstat)}</p>')
        for k, v in build.items():
            o.append(f'<details><summary>{esc(k)}</summary><pre>{esc(v)}</pre></details>')
        o.append('</div>')
    # cases
    o.append('<h2>Chi tiết test case</h2><div class="filters">'
             '<select id="fs" aria-label="Trạng thái"><option value="">Mọi trạng thái</option>' + ''.join(f'<option value="{k}">{v}</option>' for k, v in SYM.items()) + '</select>'
             '<select id="fp" aria-label="Ưu tiên"><option value="">Mọi ưu tiên</option>' + ''.join(f'<option>{p}</option>' for p in PRIORITIES) + '</select>'
             '<select id="ft" aria-label="Loại"><option value="">Mọi loại</option>' + ''.join(f'<option>{esc(t)}</option>' for t in sorted({str(c.get("type")) for c in live})) + '</select>'
             '<select id="fu" aria-label="Bề mặt"><option value="">Mọi bề mặt</option>' + ''.join(f'<option>{esc(t)}</option>' for t in sorted({str(c.get("surface")) for c in live})) + '</select>'
             f'<input id="fx" type="search" placeholder="Tìm…" aria-label="Tìm"><span id="fn" class="mute">{len(live)} TC</span></div>')
    for c in live:
        e = eff.get(c['id'], {})
        st = 'none' if plan else e.get('status', 'none')
        o.append(f'<div class="card tc" data-st="{esc(st)}" data-pr="{esc(c.get("priority"))}" data-ty="{esc(c.get("type"))}" data-su="{esc(c.get("surface"))}">'
                 f'<h3>{badge(st)} {esc(c["id"])} · {esc(c.get("title"))}</h3>'
                 f'<div><span class="chip">{esc(c.get("priority"))}</span><span class="chip">{esc(c.get("type"))}</span><span class="chip">{esc(c.get("technique") or "-")}</span>'
                 f'<span class="chip">{esc(c.get("surface"))}</span><span class="chip">vai trò {esc(c.get("role") or "-")}</span><span class="chip">{esc(", ".join(c.get("viewports") or []))}</span>'
                 f'<span class="chip">covers {esc(", ".join(c.get("covers") or []))}</span>{"<span class=chip>" + esc(c["stage"]) + "</span>" if c.get("stage") else ""}<span class="chip">{esc(c.get("status"))}</span></div>')
        o.append('<details><summary>Bước & kết quả mong đợi</summary>')
        if c.get('preconditions'):
            o.append('<p class="mute">Tiền điều kiện:</p><ul>' + ''.join(f'<li>{esc(p)}</li>' for p in c['preconditions']) + '</ul>')
        o.append('<ol>' + ''.join(f'<li>{esc(s)}</li>' for s in c.get('steps') or []) + '</ol><p class="mute">Mong đợi:</p><ul>' +
                 ''.join(f'<li>{esc(x)}</li>' for x in c.get('expected') or []) + f'</ul><p class="mute">Tự động hoá: {esc(c.get("automation"))}</p></details>')
        if not plan:
            for r in e.get('rows', []):
                o.append(f'<div style="margin-top:6px">{badge(r["status"])} <b>{esc(r["viewport"])}</b> <span class="mute">{esc(e.get("run"))} · {r.get("duration_ms", 0) // 1000}s {esc(r.get("flaky", ""))}</span>')
                if r.get('actual'):
                    o.append(f'<div>Thực tế: {esc(r["actual"])}</div>')
                if r.get('error'):
                    o.append(f'<pre>{esc(r["error"])}</pre>')
                if r.get('notes'):
                    o.append(f'<pre>{esc(chr(10).join(r["notes"]))}</pre>')
                ev = r.get('evidence') or []
                if ev:
                    o.append('<div class="shots">' + ''.join(img(run, x, a.embed) for x in ev) + '</div>')
                o.append('</div>')
            bl = [b['id'] for b in bugs if c['id'] in (b.get('tcs') or [])]
            if bl:
                o.append(f'<p class="mute">Lỗi liên quan: {esc(", ".join(bl))}</p>')
        o.append('</div>')
    # completion notes
    o.append('<h2>Sai lệch · Cản trở · Rủi ro còn lại · Bài học</h2><div class="card">')
    for k, label in (('Deviations', 'Sai lệch so với kế hoạch'), ('Blocking factors', 'Yếu tố cản trở'),
                     ('Residual risks', 'Rủi ro còn lại'), ('Lessons learned', 'Bài học')):
        o.append(f'<h3>{label}</h3><pre>{esc(notes.get(k, "chưa ghi"))}</pre>')
    o.append('</div><h2>Fact / Assumption / Unknown</h2><div class="card"><pre>' + esc(notes.get('Fact / Assumption / Unknown', 'chưa ghi')) + '</pre></div>')
    srcs = ['.qa/' + run.slug + '/testcases.yml', '.qa/' + run.slug + '/STATUS.md'] + [f'.qa/{run.slug}/runs/{r}/results.json' for r in runs] + \
           [f'.qa/{run.slug}/{b["_path"]}' for b in bugs] + ([_rel(wave_status, run.root)] if wave_status and os.path.isfile(wave_status) else [])
    o.append('<h2>Nguồn</h2><div class="card"><ul>' + ''.join(f'<li><code>{esc(s)}</code></li>' for s in srcs) + '</ul>'
             '<p class="mute">Số liệu tính bởi qa.py từ các file trên; trạng thái từng TC = kết quả của lần chạy gần nhất có TC đó.</p></div>')
    o.append(f'</main><script>{JS}</script></body></html>')
    out = a.out or os.path.join(run.dir, 'plan.html' if plan else 'report.html')
    open(out, 'w', encoding='utf-8').write('\n'.join(o))
    write_map(run, doc, None, warns)
    print(f'{out} · {verdict} · {len(live)} TC · {len(runs)} runs · {len(bugs)} defects ({len(openb)} open)')


# ---------------------------------------------------------------- main

def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--root', help='repo root (default: git toplevel or cwd)')
    sub = p.add_subparsers(dest='cmd', required=True)
    s = sub.add_parser('init', help='create .qa/<slug>/')
    s.add_argument('slug'); s.add_argument('--wave'); s.add_argument('--base')
    s = sub.add_parser('lint', help='validate testcases.yml + coverage gate')
    s.add_argument('slug'); s.add_argument('--spec', help='an AC table file to compare with basis instead of the linked wave plan (legacy)')
    s.add_argument('--impl', action='store_true', help='ready TCs must have their @tag in the automation file')
    s.add_argument('--ready', action='store_true', help='coverage counts ready cases only')
    s = sub.add_parser('select', help='TCs to re-run after a fix')
    s.add_argument('slug'); s.add_argument('--since', help='git rev; files changed since it drive impact regression')
    s.add_argument('--bug', help='only this defect: confirmation + same-basis regression (builder self-check)')
    s.add_argument('--stage', help='P0 TCs of this stage (per-stage smoke)')
    s = sub.add_parser('start', help='register a run before executing it')
    s.add_argument('slug'); s.add_argument('--run', required=True)
    s.add_argument('--build-id', help='wave build-id of the build this run tests (wave-linked final QA)')
    s = sub.add_parser('abort', help='close a registered run that produced no results, with the reason')
    s.add_argument('slug'); s.add_argument('--run', required=True); s.add_argument('--reason', required=True)
    s = sub.add_parser('collect', help='normalize a run into results.json')
    s.add_argument('slug'); s.add_argument('--run', required=True)
    s.add_argument('--build-id', help='optional: must equal the build the run was registered for')
    s = sub.add_parser('status', help='summary + exit criteria')
    s.add_argument('slug'); s.add_argument('--json', action='store_true', help='machine-readable verdict (wave close)')
    s.add_argument('--upto', help='verdict as of this collected run (wave close: the build\'s own run)')
    s = sub.add_parser('report', help='HTML test completion report')
    s.add_argument('slug'); s.add_argument('--plan', action='store_true', help='design only, before execution')
    s.add_argument('--embed', action='store_true', help='inline PNG evidence (bigger file, shareable alone)')
    s.add_argument('--out')
    for sp in sub.choices.values():
        sp.add_argument('--root', default=argparse.SUPPRESS, help=argparse.SUPPRESS)
    a = p.parse_args()
    a.root = getattr(a, 'root', None)
    {'init': cmd_init, 'lint': cmd_lint, 'select': cmd_select, 'start': cmd_start, 'abort': cmd_abort, 'collect': cmd_collect,
     'status': cmd_status, 'report': cmd_report}[a.cmd](a)


if __name__ == '__main__':
    main()
