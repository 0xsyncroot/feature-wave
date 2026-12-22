"""Run with python3 -I evals/test_wave.py. Uses only disposable project folders."""

import ast
import json
import os
import re
import struct
import subprocess
import sys
import tempfile
import importlib.util
import unittest
import zlib
from pathlib import Path

# Test the shipped CLI: the built solo payload (run tools/build.py first), or FW_SKILL_DIR.
REPO = Path(__file__).resolve().parents[4]
SKILL = Path(os.environ.get("FW_SKILL_DIR") or REPO / "dist/solo/.claude/skills/feature-wave")
CLI = SKILL / "scripts/wave"
if not CLI.is_file():
    sys.exit(f"Build first: {CLI} is missing (python3 tools/build.py)")
SLUG = "check-wave"
BRIEF = """# Task brief
STATUS: APPROVED (2026-12-01T08:00:00Z, USER: "test fixture approval")
Route: feature-wave · Destructive: no
UI: no · Design: n/a
Origin: user · Run: real
## Goal
Keep the original order.
## Asks
| A1 | "Preserve item order" | Keep order | AC-1 |
## Current state
- Items are sorted in items.py:1
## Acceptance criteria
AC-1 | The items shall preserve order | verify: run order test | P0
## Quality bar
none
## Constraints
none
## Keep working
none
## Non-goals
none
## Open decisions
none
## Assumptions
none
## Decisions
none
## Left to the build
Implementation details
"""


def png():
    def chunk(tag, data):
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data))
        )

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", 390, 1, 8, 0, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(bytes(391)))
        + chunk(b"IEND", b"")
    )


class Wave(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.w = self.root / ".wave" / SLUG
        self.w.mkdir(parents=True)
        (self.w / "task.md").write_text(BRIEF)
        (self.w / "raw.md").write_text("Preserve item order")
        (self.root / "items.py").write_text("items=[2,1]")

    final_qa = True  # the harness registers a passing final run before close
    auto_qa = True  # 5.3 fixture: designed + reviewed test cases before start, a stage smoke before verify, a final run before close

    def _ledger(self):
        try:
            return json.loads((self.w / "wave.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None

    def _qa_sh(self, cmd, *args):
        return subprocess.run([sys.executable, "-I", SKILL.parent / "acceptance-testing/scripts/qa.py", cmd, *args],
                              cwd=self.root, capture_output=True, text=True, encoding="utf-8", timeout=60)

    def _qa_fixture(self):
        """Test cases for every AC of the plan, each P0 and tied to the stage that owns the AC, reviewed by a fixture reviewer."""
        d = self._ledger()
        if not self.auto_qa or not d or d.get("tier") or d.get("rules", 1) < 3:
            return None
        q = self.root / ".qa" / SLUG
        if (q / "testcases.yml").is_file() and json.loads((q / "testcases.yml").read_text(encoding="utf-8")).get("feature") != "fixture":
            return None  # a test that wrote its own cases
        if not (q / "testcases.yml").is_file():
            self._qa_sh("init", SLUG, "--wave", SLUG)
        plan = next((x for x in (self.w / "plan/plan.md", self.w / "spec.md") if x.is_file()), None)
        acs = {}
        for line in (plan.read_text(encoding="utf-8").splitlines() if plan else []):
            m = re.match(r"^\s*\|?\s*(AC-\d+)(?:\s*(?:←|<-)[^|\n]*)?\s*\|\s*([^|]+?)\s*\|", line)
            if m:
                acs[m.group(1)] = m.group(2)
        acs = acs or {"AC-1": "The items shall preserve order"}
        owner = {ac: sid for sid, st in d.get("stages", {}).items() for ac in st.get("ac", [])}
        spec = self.w / "spec/spec.md"
        rules = {}
        if spec.is_file():
            cur = None
            for line in spec.read_text(encoding="utf-8").splitlines():
                m = re.match(r"^#{2,4}\s*\**(R-\d+[a-z]?)\b", line)
                if m:
                    cur = m.group(1); rules[cur] = 0
                elif cur and re.match(r"^\s*[-*]\s*\**(?:Kịch bản|Scenario)\b[^:]*:", line, re.I):
                    rules[cur] += 1
        basis = [dict(id=ac, kind="ac", text=t, priority="P0", negative="n/a: fixture") for ac, t in acs.items()]
        basis += [dict(id=r, kind="spec", text=f"rule {r}", priority="P1") for r in rules]
        cases = []
        for i, ac in enumerate(acs, 1):
            cases.append(dict(id=f"TC-W-{i:03d}", title=f"{ac} holds", covers=[ac] + [r for r in rules if i == 1],
                              type="functional", priority="P0", surface="web", steps=["Open the order"], preconditions=["Order list 2,1 saved"],
                              expected=[f"ui: order 2,1 for {ac}"], automation="manual: fixture", status="ready",
                              viewports=["desktop"], stage=owner.get(ac, "S1")))
        n = len(cases)
        for r, k in rules.items():
            for j in range(max(k, 1) - 1):
                n += 1
                cases.append(dict(id=f"TC-W-{n:03d}", title=f"{r} scenario {j + 2}", covers=[r], type="business-rule",
                                  priority="P1", surface="web", steps=[f"Try scenario {j + 2}"], expected=[f"ui: scenario {j + 2} of {r}"],
                                  automation="manual: fixture", status="ready", viewports=["desktop"]))
        doc = dict(slug=SLUG, wave=SLUG, feature="fixture", basis=basis, cases=cases, surfaces=["web"], viewports=["desktop"])
        (q / "testcases.yml").write_text(json.dumps(doc), encoding="utf-8")
        (q / "reviews").mkdir(parents=True, exist_ok=True)
        self._qa_review(SLUG)
        (q / "shot.png").write_bytes(png())
        return q, cases

    def _qa_review(self, slug, verdict="APPROVE"):
        """An independent review cites the set of cases it read (`Cases:` from qa.py lint)."""
        out = self._qa_sh("lint", slug).stdout
        fp = re.search(r"^Cases: ([0-9a-f]{12})", out, re.M)
        (self.root / ".qa" / slug / "reviews").mkdir(parents=True, exist_ok=True)
        (self.root / ".qa" / slug / "reviews/review-r1.md").write_text(
            f"Fixture review of the cases.\nCases: {fp.group(1) if fp else 'none'}\n## Verdict: {verdict}\n", encoding="utf-8")

    def _qa_pass(self, rid, cases, build=None):
        q = self.root / ".qa" / SLUG
        r = self._qa_sh("start", SLUG, "--run", rid, *(["--build-id", build] if build else []))
        if r.returncode:
            return
        rd = q / "runs" / rid
        rd.mkdir(parents=True, exist_ok=True)
        (rd / "manual.yml").write_text(json.dumps([dict(tc=c["id"], viewport="desktop", status="pass", evidence=["shot.png"]) for c in cases]))
        self._qa_sh("collect", SLUG, "--run", rid)

    def _qa_before(self, cmd, args, plan=True):
        if cmd not in ("start", "verify", "close") or not self.auto_qa:
            return
        d = self._ledger()
        if plan and cmd == "start" and d and not d.get("tier") and d.get("rules", 1) >= 3:
            reviews = self.w / ("evidence/review" if (self.w / "LAYOUT").is_file() and (self.w / "LAYOUT").read_text().strip() == "2" else "review")
            if not list(reviews.glob("plan-r*.md")) and not list(reviews.glob("critic-*-r*.md")):
                reviews.mkdir(parents=True, exist_ok=True)  # fixture plan check (solo: needed for >1 owner, destructive, data model, contracts)
                (reviews / "plan-r1.md").write_text("# Plan review\n## Verdict: APPROVE\n", encoding="utf-8")
        got = self._qa_fixture()
        if not got:
            return
        q, cases = got
        runs = sorted(x.name for x in (q / "runs").glob("*")) if (q / "runs").is_dir() else []
        if cmd == "verify" and args:
            stage = [c for c in cases if c.get("stage") == args[0]]
            if stage:
                self._qa_pass(f"smoke-{len(runs) + 1:03d}", stage)
        if cmd == "close" and self.final_qa:
            b = subprocess.run([sys.executable, "-I", CLI, "build-id", SLUG], cwd=self.root, capture_output=True, text=True, encoding="utf-8", timeout=10)
            bid = b.stdout.strip()
            if not b.returncode and re.fullmatch(r"[0-9a-f]{64}", bid):
                st = json.loads(self._qa_sh("status", SLUG, "--json").stdout or "{}")
                if st.get("last_build") != bid or st.get("pending"):
                    self._qa_pass(f"final-{len(runs) + 1:03d}", cases, build=bid)

    def cli(self, cmd, *args, ok=True, cwd=None, env=None):
        self._qa_before(cmd, args)
        r = subprocess.run(
            [sys.executable, "-I", CLI, cmd, SLUG, *args],
            cwd=cwd or self.root,
            env=env,
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=10,
        )
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        if not ok:
            self.assertNotIn("Traceback", r.stderr)
        return (r.stdout + r.stderr).strip()

    def spec_ac(self, *ids):
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            for ac in ids or ("AC-1",):
                f.write(f"{ac} | The items shall preserve order | verify: python3 -I check_order.py | S1 | P0\n")

    def init(self, *extra):
        self.cli("init", *extra)
        self.spec_ac()
        self.cli("plan", "S1", "--ac", "AC-1")
        self.cli("assign", "S1", "b-api", "items.py")

    def build_notes(self, sid="S1", acs=("AC-1",)):
        (self.w / "tasks").mkdir(exist_ok=True)
        (self.w / "tasks" / f"{sid}-b-api.md").write_text(
            "".join(f"- [x] T{i} [{ac}] items.py — keep order\n" for i, ac in enumerate(acs, 1)), encoding="utf-8")
        (self.w / "handoff").mkdir(exist_ok=True)
        with (self.w / "handoff" / "b-api.md").open("a", encoding="utf-8") as f:
            for ac in acs:
                f.write(f"RED: {ac} python3 -I check_order.py → exit 1\n")
        (self.w / "review").mkdir(exist_ok=True)
        (self.w / "review" / f"code-{sid}.md").write_text("No defects found.\nVerdict: PASS\n", encoding="utf-8")

    def stamp(self, sig, sid="S1"):
        """Reviewers cite the build they reviewed (`Snapshot:`); rounds already stamped keep their build.
        5.3: every stage has a code review, so a rebuilt stage gets a new passing round on the new build."""
        for f in [*(self.w / "review").glob(f"code-{sid}*.md"), *(self.w / "review").glob(f"security-{sid}*.md"),
                  *(self.w / "evidence").glob(f"perf-{sid}*")]:
            text = f.read_text(encoding="utf-8")
            if "Snapshot:" not in text:
                f.write_text(f"Snapshot: {sig}\n" + text, encoding="utf-8")
        codes = sorted((self.w / "review").glob(f"code-{sid}*.md"))
        if self.auto_qa and not any(f"Snapshot: {sig}" in f.read_text(encoding="utf-8") for f in codes):
            (self.w / "review").mkdir(exist_ok=True)
            (self.w / "review" / f"code-{sid}-r{len(codes) + 1}.md").write_text(f"Snapshot: {sig}\nNo defects found.\nVerdict: PASS\n", encoding="utf-8")

    def proof(self, ok=True):
        if not any((self.w / "tasks").glob("*.md")):
            self.build_notes()
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        self.stamp(sig)
        (self.w / "evidence/ci").write_text(f"Snapshot: {sig}\nResult: PASS\n")
        (self.w / "evidence/p0").write_text(f"Snapshot: {sig}\nLevel: E3\nData: order list 2,1 from the dev database\nOrder kept 2,1\nResult: PASS\n")
        (self.w / "audit/one").write_text(f"Snapshot: {sig}\nAC-1 | MET | fixture\n## Verdict: PASS\n")
        return self.cli(
            "verify",
            "S1",
            "--env",
            "runtime-v1",
            "--snapshot",
            sig,
            "--ci",
            "evidence/ci",
            "--p0",
            "evidence/p0",
            "--audit",
            "audit/one",
            ok=ok,
        )

    def accept(self):
        self.cli("accept", "S1", "--quote", "fixture accepted")
        p = self.w / "ASKS.md"
        p.write_text(
            p.read_text().replace("· open · brief: AC-1", "· done · audit/one")
        )

    def hook(self, code, owner="b-api"):
        """5.x has no spawn hook: the dispatch contract is the `wave mission` output."""
        self.cli("mission", "S1", owner, ok=code == 0)

    def test_specialist_routing(self):
        self.init()
        for role, info in json.loads((SKILL / "roles.json").read_text()).items():
            if info["kind"] != "builder":
                self.cli("assign", "S1", "b-api", "items.py", "--role", role, ok=False)
                continue
            self.cli("assign", "S1", "b-api", "items.py", "--role", role)
            self.assertIn(info["title"], (self.w / "BRIEF.md").read_text())
            self.cli("start", "S1")
            call = json.loads(self.cli("mission", "S1", "b-api"))
            self.assertEqual(call["subagent_type"], role)
            self.assertNotIn("name", call)
            self.cli("reopen", "S1", "--reason", "test next role")
        self.assertEqual(
            (self.w / "BRIEF.md").read_text().count("<!-- wave:owners -->"), 1
        )

    def test_named_team(self):
        self.init()
        self.cli(
            "assign", "S1", "b-api", "items.py", "--role", "backend-engineer", "--team"
        )
        self.cli("start", "S1")
        call = json.loads(self.cli("mission", "S1", "b-api"))
        self.assertEqual(call["name"], "b-api")

    def test_legacy_dispatch(self):
        self.init()
        self.cli("start", "S1")
        p = self.w / "wave.json"
        d = json.loads(p.read_text())
        del d["stages"]["S1"]["dispatch"]
        p.write_text(json.dumps(d))
        legacy = json.loads(self.cli("mission", "S1", "b-api"))
        self.assertEqual(legacy["name"], "b-api")

    def test_specialist_cost(self):
        self.init()
        data = json.dumps(
            dict(
                type="assistant",
                message=dict(id="1", model="sonnet", usage=dict(output_tokens=10000)),
            )
        )
        (self.root / "trace.jsonl").write_text(data)
        agents = self.root / "trace/subagents"
        agents.mkdir(parents=True)
        for i, role in enumerate(
            ("frontend-engineer", "backend-engineer", "ui-ux-designer")
        ):
            (agents / f"{i}.meta.json").write_text(json.dumps({"agentType": role}))
            (agents / f"{i}.jsonl").write_text(data)
        self.cli("cost", "trace.jsonl")
        report = self.cli("report")
        for title in ("Frontend Engineer", "Backend Engineer", "UI/UX Designer"):
            self.assertIn(title + " · Agents 1 · Turns 1 · API USD 0.100", report)

    def test_stale(self):
        self.init()
        self.cli("start", "S1")
        self.cli("accept", "S1", "--quote", "fixture", ok=False)
        self.proof()
        (self.w / "evidence/p0").write_text("changed")
        self.cli("accept", "S1", "--quote", "fixture", ok=False)
        self.proof()
        self.accept()
        (self.root / "items.py").write_text("items=[]")
        self.assertIn("stale", self.cli("resume"))
        self.cli("close", ok=False)
        self.cli("reopen", "S1", "--reason", "changed")
        self.cli("start", "S1")
        self.proof()
        self.accept()
        self.cli("close")
        self.assertTrue((self.w / "report.md").is_file())

    def test_ownership(self):
        self.init()
        self.cli("init", ok=False)
        self.cli("assign", "S1", "lead", "./items.py", ok=False)
        self.cli("assign", "S1", "lead", "../outside", ok=False)
        self.hook(2)
        self.cli("start", "S1")
        self.hook(0)
        self.hook(2, "b-unassigned")
        self.cli("plan", "S2", "--ac", "AC-2")
        self.cli("assign", "S2", "lead", "items.py")
        self.cli("start", "S2", ok=False)

    def test_review_verdict(self):
        self.init()
        self.cli(
            "plan", "S1", "--ac", "AC-1", "--screens", "orders-390", "--design-review"
        )
        self.cli("assign", "S1", "front", "orders.ts", "--role", "frontend-engineer")
        for key in ("ref", "screens"):
            (self.root / "design" / key).mkdir(parents=True)
        (self.root / "design/ref/orders-390.png").write_bytes(png())
        (self.root / "design/screens/orders.md").write_text("fixture")
        self.cli("approve", "S1", "--quote", "test", ok=False)
        review = self.w / "review/design.md"
        review.write_text("Verdict: PASS\nVerdict: REVISE")
        self.cli(
            "approve",
            "S1",
            "--quote",
            "test",
            "--review",
            "review/design.md",
            ok=False,
        )
        review.write_text("Verdict: PASS")
        self.cli("approve", "S1", "--quote", "test", "--review", "review/design.md")
        self.cli("start", "S1")
        call = json.loads(self.cli("mission", "S1", "front"))
        self.assertEqual(call["subagent_type"], "frontend-engineer")
        review.write_text("Verdict: REVISE")
        self.cli("mission", "S1", "front", ok=False)

    def test_ui(self):
        (self.w / "task.md").write_text(
            BRIEF.replace("UI: no · Design: n/a", "UI: yes · Design: needed")
        )
        self.init()
        self.spec_ac("AC-2")
        self.cli("plan", "S1", "--ac", "AC-1", "--screens", "list-390", "--pilot")
        self.cli("assign", "S1", "lead", "items.py")
        self.cli("plan", "S2", "--ac", "AC-2", "--screens", "detail-390")
        self.cli("assign", "S2", "lead", "detail.py")
        self.cli("start", "S1", ok=False)
        for name in ("list", "detail"):
            for folder in ("ref", "screens"):
                (self.root / "design" / folder).mkdir(parents=True, exist_ok=True)
            (self.root / f"design/ref/{name}-390.png").write_bytes(png())
            (self.root / f"design/screens/{name}.md").write_text("Fixture")
        self.cli("approve", "S1", "--quote", "fixture", ok=False)
        (self.w / "review/design").write_text("Verdict: PASS")
        self.cli("approve", "S1", "--review", "review/design", "--quote", "fixture")
        self.cli("approve", "S2", "--quote", "fixture")
        self.cli("start", "S1")
        self.cli("start", "S2", ok=False)
        self.proof(False)
        (self.w / "compare/S1").mkdir()
        (self.w / "compare/S1/list-390.png").write_bytes(png())
        self.proof()
        self.cli("return", "S1", "--quote", "fixture code issue")
        self.cli("start", "S1")
        self.proof()
        self.accept()
        self.cli("start", "S2")
        self.cli("reopen", "S1", "--reason", "new design")
        (self.root / "design/screens/list.md").write_text("new state")
        self.cli("start", "S1", ok=False)
        self.cli("start", "S2", ok=False)

    def test_solo_and_sample(self):
        p = self.w / "task.md"
        p.write_text(BRIEF.replace("## Goal", "Sample gate: yes\n## Goal"))
        self.cli("init", "--solo", "items.py", ok=False)
        p.write_text(BRIEF)
        self.cli("init", "--solo", "items.py")
        self.assertEqual(self.state()["running"], [])  # 5.3: the fast lane registers S1; it starts after the test cases
        self.spec_ac()
        self.cli("start", "S1")
        self.proof()
        self.accept()
        self.cli("close")

    def test_builders_follow_the_plan(self):
        """5.3: the skill sets no builder count; a stage takes as many owners as its plan has independent groups."""
        self.init()
        for i in range(2, 10):  # nine builders: the plan decides, Claude Code's own limits apply
            self.cli("assign", "S1", f"b-{i}", f"part{i}.py")

    def test_team_and_budget(self):
        p = self.w / "task.md"
        p.write_text(BRIEF.replace("USER:", "LEAD:"))
        self.cli("init", ok=False)
        p.write_text(BRIEF)
        self.init()
        self.cli("assign", "S1", "b-ui", "client.py")
        self.cli("start", "S1")
        self.hook(0, owner="b-ui")

    def test_full(self):
        (self.w / "task.md").write_text(
            BRIEF.replace("Destructive: no", "Destructive: yes")
        )
        self.init()
        self.cli("start", "S1", ok=False)
        self.cli("consent", "--quote", "fixture consent")
        self.cli("start", "S1")
        self.proof()
        self.accept()
        self.final_qa = False  # 5.3: every wave closes on a passing test run of this build
        self.assertIn("is linked to this wave: its latest run must be registered for this build", self.cli("close", ok=False))
        qa = self.root / "report.html"
        qa.write_text(f'<meta name="wave-build" content="{self.cli("build-id")}"><p class="verdict ok">✓</p>')
        self.assertIn(".qa/<slug>/report.html", self.cli("close", "--qa", "report.html", ok=False))  # never read from a loose HTML

    def test_cost(self):
        self.init("--budget", "1")
        data = dict(
            type="assistant",
            message=dict(id="test", model="opus", usage=dict(output_tokens=50000)),
        )
        (self.root / "demo.jsonl").write_text((json.dumps(data) + "\n") * 2)
        out = self.cli("cost", "demo.jsonl", "demo.jsonl")
        self.assertIn("WARNING", out)
        self.assertIn("$1.000", out)
        self.cli("cost", "demo.jsonl", "missing.jsonl", ok=False)
        self.cli(
            "miss", "order", "--quote", "fixture complaint", "--test", "order test"
        )
        self.assertIn("order test", self.cli("report"))

    def test_legacy_and_quick(self):
        (self.w / "STATUS.md").write_text("Tier M — active")
        self.assertIn("Legacy", self.cli("resume"))
        self.cli("init", ok=False)
        (self.w / "task.md").write_text(
            BRIEF.replace("Route: feature-wave", "Route: direct")
        )
        self.cli("init", ok=False)
        self.assertFalse((self.w / "wave.json").exists())

    def state(self):
        return json.loads((self.w / "wave.json").read_text())

    def done(self):
        p = self.w / "ASKS.md"
        p.write_text(
            p.read_text().replace("· open · brief: AC-1", "· done · audit/one")
        )

    def auto_brief(self, tier="M", design=None):
        text = BRIEF.replace('USER: "test fixture approval"', "LEAD auto: feature-wave")  # 5.3: no tiers; `tier` kept for old call sites
        if design:
            text = text.replace("UI: no · Design: n/a", "UI: yes · Design: " + design)
        (self.w / "task.md").write_text(text)

    def test_auto_chain_no_fake_acceptance(self):
        self.auto_brief()
        self.init()
        self.spec_ac("AC-2")
        self.cli("plan", "S2", "--after", "S1", "--ac", "AC-2")
        self.cli("assign", "S2", "lead", "other.py")
        self.cli("start", "S2", ok=False)
        self.cli("start", "S1")
        self.proof()
        self.hook(2)
        self.assertEqual(self.state()["running"], [])
        self.assertEqual(self.state()["accepted"], {})
        self.assertEqual(
            json.loads(self.cli("next")),
            [dict(stage="S2", action="start", strategy="solo")],
        )
        self.cli("assign", "S1", "lead", "other.py", ok=False)
        self.cli("start", "S2")
        self.build_notes("S2", ("AC-2",))
        sig = self.cli("snapshot", "S2", "--env", "v2")
        self.stamp(sig, "S2")
        (self.w / "audit/two").write_text(f"Snapshot: {sig}\nAC-2 | MET | fixture\n## Verdict: PASS\n")
        for f in ("ci", "p0"):  # S2's CI and P0 evidence name S2's build
            (self.w / f"evidence/{f}-S2").write_text(f"Snapshot: {sig}\n" + (self.w / f"evidence/{f}").read_text().split("\n", 1)[1])
        self.cli("verify", "S2", "--env", "v2", "--snapshot", sig, "--ci", "evidence/ci-S2", "--audit", "audit/two",
                 "--p0", "evidence/p0-S2")
        self.cli("close", ok=False)
        self.done()
        self.cli("close")
        self.assertEqual(self.state()["accepted"], {})
        self.assertFalse(self.state().get("released"))
        self.assertIn("human acceptances 0", self.cli("report"))
        self.cli("accept", "S1", "--quote", "actual feedback")
        self.assertEqual(list(self.state()["accepted"]), ["S1"])

    def test_manual_and_old_ledger(self):
        self.auto_brief()
        self.cli("init", "--manual", ok=False)
        (self.w / "task.md").write_text(BRIEF)
        self.init("--manual")
        self.cli("start", "S1")
        self.proof()
        self.done()
        self.cli("close", ok=False)
        self.assertIn("await-user", self.cli("next"))
        old = self.state()
        del old["review_mode"]
        (self.w / "wave.json").write_text(json.dumps(old))
        self.cli("close", ok=False)
        self.accept()
        self.cli("close")

    def test_auto_ui_pass_and_drift(self):
        self.auto_brief("M", "system tokens.css")
        (self.root / "tokens.css").write_text("body {}")
        self.init()
        self.cli(
            "plan",
            "S1",
            "--ac",
            "AC-1",
            "--screens",
            "list-390",
            "--pilot",
            "--inputs",
            "tokens.css",
        )
        self.cli("assign", "S1", "front", "items.py")
        for folder in ("ref", "screens"):
            (self.root / "design" / folder).mkdir(parents=True)
        (self.root / "design/ref/list-390.png").write_bytes(png())
        (self.root / "design/screens/list.md").write_text("fixture")
        review = self.w / "review/ux.md"
        review.write_text("Verdict: REVISE")
        self.cli("design-check", "S1", "--review", "review/ux.md", ok=False)
        review.write_text("Verdict: PASS")
        self.cli("design-check", "S1", "--review", "review/ux.md")
        self.assertIsNone(self.state()["approved"]["S1"]["quote"])
        self.cli("start", "S1")
        (self.w / "compare/S1").mkdir()
        (self.w / "compare/S1/list-390.png").write_bytes(png())
        self.proof()
        (self.root / "tokens.css").write_text("a {}")
        self.cli("build-id", ok=False)
        self.assertIn("stale", self.cli("next"))

    def test_new_direction_requires_user(self):
        self.auto_brief("M", "needed")
        self.init()
        self.cli("plan", "S1", "--ac", "AC-1", "--screens", "list-390", "--pilot")
        (self.w / "review/ux.md").write_text("Verdict: PASS")
        self.assertIn(
            "requires user",
            self.cli("design-check", "S1", "--review", "review/ux.md", ok=False),
        )

    def test_evidence_levels(self):
        self.auto_brief()
        self.init()
        self.cli("start", "S1")
        self.assertIn("Level", self.p0_fail("Order kept\nResult: PASS\n"))
        self.assertIn("needs E3", self.p0_fail("Level: E2\nData: dev db\nResult: PASS\n"))
        self.assertIn("Data", self.p0_fail("Level: E3\nOrder kept\nResult: PASS\n"))
        self.assertIn("mock", self.p0_fail("Level: E3\nData: mocked order service\nResult: PASS\n"))
        self.cli("reopen", "S1", "--reason", "lower level")
        self.cli("plan", "S1", "--ac", "AC-1", "--p0-level", "2", ok=False)
        self.cli("plan", "S1", "--ac", "AC-1", "--p0-level", "2", "--limit", "vendor sandbox is down")
        self.cli("assign", "S1", "b-api", "items.py")
        self.cli("start", "S1")
        (self.w / "review/code-S1-r2.md").write_text("Re-reviewed after the re-plan.\nVerdict: PASS\n", encoding="utf-8")
        self.p0_ok("Level: E2\nData: recorded vendor replies\nOrder kept\nResult: PASS\n")
        self.assertEqual(self.state()["verified"]["S1"]["level"], 2)
        report = self.cli("report")
        for part in ("## Delivery", "## Quality", "P0 E2 · limit: vendor sandbox is down", "## Cost", "Unknown", "## Autonomy"):
            self.assertIn(part, report)

    def p0_fail(self, text):
        return self.p0_try(text, False)

    def p0_ok(self, text):
        return self.p0_try(text, True)

    def p0_try(self, text, ok):
        if not any((self.w / "tasks").glob("*.md")):
            self.build_notes()
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        self.stamp(sig)
        (self.w / "evidence/p0").write_text(f"Snapshot: {sig}\n" + text)
        (self.w / "evidence/ci").write_text(f"Snapshot: {sig}\nResult: PASS\n")
        self.stamp(sig)
        (self.w / "audit/one").write_text(f"Snapshot: {sig}\nAC-1 | MET | run\n## Verdict: PASS\n")
        return self.cli(
            "verify", "S1", "--env", "runtime-v1", "--snapshot", sig, "--ci", "evidence/ci",
            "--p0", "evidence/p0", "--audit", "audit/one", ok=ok,
        )

    def test_failure_classes(self):
        self.init()
        self.cli("start", "S1")
        for i in range(3):
            self.assertIn("infra:", self.cli("retry", "S1", "--failure", f"429-{i}", "--class", "infra"))
        self.assertIn("Environment", self.cli("retry", "S1", "--failure", "429", "--class", "infra", ok=False))
        self.cli("unblock", "S1", "--quote", "quota restored")
        self.assertIn("harness:", self.cli("retry", "S1", "--failure", "T-1", "--class", "harness"))
        self.cli("retry", "S1", "--failure", "BUG-2")
        self.cli("retry", "S1", "--failure", "BUG-3", ok=False)
        kinds = [r.get("kind") for r in self.state()["past_retries"]]
        self.assertEqual(kinds, ["infra"] * 4)

    def test_multi_repo(self):
        for name in ("be", "fe"):
            repo = self.root / name
            repo.mkdir()
            subprocess.run(["git", "init", "-q", str(repo)], check=True)
            (repo / "app.py").write_text("x=1")
            subprocess.run(["git", "-C", str(repo), "-c", "user.email=t@t", "-c", "user.name=t", "add", "."], check=True)
            subprocess.run(["git", "-C", str(repo), "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "a"], check=True)
        (self.root / "be/app.py").write_text("x=2")
        self.cli("init")
        repos = self.state()["repos"]
        self.assertEqual(sorted(repos), ["be", "fe"])
        self.assertEqual(repos["be"]["dirty"], 1)
        self.assertEqual(len(repos["fe"]["base"]), 40)
        out = self.cli("status", cwd=self.root / "be")
        self.assertIn("git -C be diff " + repos["be"]["base"], out)
        self.cli("plan", "S1", "--ac", "AC-1", cwd=self.root / "fe")
        self.cli("assign", "S1", "b-api", "be/app.py", "fe/app.py", cwd=self.root / "fe")

    def test_scripts_use_utf8(self):
        """Windows defaults to cp1252: every text read or write in a shipped script names its encoding."""
        scripts = [SKILL / "scripts/wave", SKILL / "scripts/wave-cost.py",
                   SKILL.parent / "task-brief/scripts/brief.py", SKILL / "scripts/phase-a.py", SKILL.parent / "acceptance-testing/scripts/qa.py"]
        bad = []
        for f in scripts:
            for n in ast.walk(ast.parse(f.read_text(encoding="utf-8"))):
                if not isinstance(n, ast.Call):
                    continue
                name = n.func.attr if isinstance(n.func, ast.Attribute) else getattr(n.func, "id", "")
                kws = {k.arg for k in n.keywords}
                if name in ("read_text", "write_text") and "encoding" not in kws:
                    bad.append(f"{f.name}:{n.lineno} {name}")
                elif name == "open" and "encoding" not in kws:
                    mode = n.args[1] if isinstance(n.func, ast.Name) and len(n.args) > 1 else (n.args[0] if isinstance(n.func, ast.Attribute) and n.args else None)
                    mode = next((k.value for k in n.keywords if k.arg == "mode"), mode)
                    if not (isinstance(mode, ast.Constant) and "b" in str(mode.value)):
                        bad.append(f"{f.name}:{n.lineno} open")
        self.assertEqual(bad, [])

    def test_maintenance_notice(self):
        import os
        fake = self.root / "bin"
        fake.mkdir()
        tool = fake / "claude"
        env = dict(os.environ, PATH=str(fake) + os.pathsep + os.environ.get("PATH", ""))
        self.init()
        tool.write_text("#!/bin/sh\necho '9.0.0 (Claude Code)'\n")
        tool.chmod(0o755)
        if sys.platform != "win32":
            self.assertIn("NOTE: Feature Wave was checked", self.cli("resume", env=env))
            tool.write_text("#!/bin/sh\necho '1.0.0 (Claude Code)'\n")
            self.assertNotIn("NOTE", self.cli("resume", env=env))

    def test_enterprise_gate3(self):
        import shutil
        skills = self.root.parent / (self.root.name + "-skills")
        shutil.copytree(SKILL.parent, skills)
        self.addCleanup(shutil.rmtree, skills, True)
        cli = skills / "feature-wave/scripts/wave"
        cli.write_text(cli.read_text().replace('EDITION = "solo"', 'EDITION = "enterprise"', 1))

        def run(*args, ok=True):
            self._qa_before(args[0], args[2:], plan=False)
            r = subprocess.run([sys.executable, "-I", cli, *args], cwd=self.root, capture_output=True, text=True, encoding="utf-8", timeout=10)
            self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
            return r.stdout + r.stderr

        (self.w / "spec.md").write_text("# Spec\n## Change log — time · change · why\n", encoding="utf-8")
        self.spec_ac()
        run("init", SLUG)  # the plan check comes after init: it reviews the registered stage plan
        self.assertIn("no stage plan registered", run("check-spec", SLUG, ok=False))
        run("plan", SLUG, "S1", "--ac", "AC-1")
        run("assign", SLUG, "S1", "b-api", "items.py")
        self.assertIn("plan check", run("start", SLUG, "S1", ok=False))
        (self.w / "review").mkdir(exist_ok=True)
        (self.w / "review/plan-r1.md").write_text("# Plan review\n## Verdict: APPROVE\n")
        (self.w / "GATES.md").write_text("| Plan check | approved | wave-critic | review/plan-r1.md | 2026-12-19 |\n")
        out = run("check-spec", SLUG)
        self.assertIn("Spec check: PASS", out)
        self.assertIn("Spec: <sha256>", run("start", SLUG, "S1", ok=False))  # the plan review must name the spec it approved
        sha = out.split("Spec: ")[1].split()[0]
        (self.w / "review/plan-r1.md").write_text(f"# Plan review\nSpec: {sha}\n## Verdict: APPROVE\n")
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("AC-1 note: changed after the plan review\n")
        self.assertIn("changed after the plan check", run("start", SLUG, "S1", ok=False))
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("2026-12-19 · note on AC-1 · clarified wording · AC-1\n")
        run("start", SLUG, "S1")
        self.assertEqual(json.loads((self.w / "wave.json").read_text())["gates"]["evidence"], "review/plan-r1.md")

    def test_blocked_repair_and_recovery(self):
        self.init()
        self.cli("start", "S1")
        self.cli("retry", "S1", "--failure", "BUG-1")
        self.cli("retry", "S1", "--failure", "BUG-1", ok=False)
        self.hook(2)
        self.assertIn("blocked", self.cli("next"))
        self.cli("unblock", "S1", "--quote", "fixture decision")
        self.hook(0)
        for i in range(4):
            self.cli("retry", "S1", "--failure", str(i), "--progress")
        self.cli("retry", "S1", "--failure", "x", "--progress", ok=False)

    def test_budget_and_destructive(self):
        self.auto_brief("L")
        p = self.w / "task.md"
        p.write_text(p.read_text().replace("Destructive: no", "Destructive: yes"))
        self.cli("init", ok=False)
        self.auto_brief()
        self.init("--estimate", "6", "--budget", "5")
        self.assertIn("Budget", self.cli("start", "S1", ok=False))

    def test_routes(self):
        for args, expected in [
            ("", "solo"),
            ("--specialist", "subagent"),
            ("--items 5 --coupled", "solo"),
            ("--items 2 --dialogue --teams-available", "parallel-subagents"),
            ("--items 2 --dialogue --teams-available --interactive", "agent-teams"),
            ("--items 20 --repeated", "parallel-subagents"),
            ("--items 20 --repeated --workflows-available", "dynamic-workflow"),
        ]:
            out = subprocess.check_output(
                [sys.executable, "-I", CLI, "route", *args.split()], cwd=self.root
            )
            self.assertEqual(json.loads(out)["strategy"], expected)

    def test_spec_check(self):
        """Spec Kit's analyze as a script: task.md, spec.md and the plan must agree before a stage starts."""
        self.cli("init")
        self.cli("plan", "S1", "--ac", "AC-1")
        self.cli("assign", "S1", "b-api", "items.py")
        out = self.cli("start", "S1", ok=False)
        self.assertIn("AC-1 of task.md is missing from spec.md", out)
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("AC-1 | The items shall preserve order | verify: manual — look | S1\nOpen point: TBD\n")
        out = self.cli("check-spec", ok=False)
        for want in ("no priority", "only manual checks", "placeholders"):
            self.assertIn(want, out)
        self.assertIn("Problems: 3", (self.w / "review/analyze.md").read_text(encoding="utf-8"))
        spec = (self.w / "spec.md").read_text(encoding="utf-8")
        (self.w / "spec.md").write_text(spec.replace("verify: manual — look | S1", "verify: python3 -I t.py | S1 | P0").replace("Open point: TBD\n", ""), encoding="utf-8")
        self.assertIn("Spec check: PASS", self.cli("check-spec"))
        self.cli("start", "S1")
        self.assertIn("Phases: Spec (task.md) ✓ · Plan (spec.md) 1 stage(s) · Analyze ✓", self.cli("status"))
        # M/L with a project CLAUDE.md: the spec must say which project rules it honors
        (self.root / "CLAUDE.md").write_text("- Rule: keep order\n", encoding="utf-8")
        data = json.loads((self.w / "wave.json").read_text(encoding="utf-8"))
        data["tier"] = "M"
        (self.w / "wave.json").write_text(json.dumps(data), encoding="utf-8")
        self.assertIn("Project rules check", self.cli("check-spec", ok=False))
        spec = (self.w / "spec.md").read_text(encoding="utf-8")
        (self.w / "spec.md").write_text(spec.replace("## Stages", "keep order | CLAUDE.md:1 | AC-1 checks it\n## Stages", 1), encoding="utf-8")
        self.assertIn("Spec check: PASS", self.cli("check-spec"))

    def test_build_check(self):
        """Tasks and test-first are read from files at verify, not left to prompt text."""
        self.init()
        self.cli("start", "S1")
        (self.w / "tasks").mkdir(exist_ok=True)
        (self.w / "tasks/S1-b-api.md").write_text("- [ ] T1 [AC-1] items.py — keep order\n", encoding="utf-8")
        out = self.p0_fail("Level: E3\nData: order list\nResult: PASS\n")
        self.assertIn("not done and not `skipped", out)
        self.assertIn("no `RED: AC-1", out)
        (self.w / "tasks/S1-b-api.md").write_text("- [ ] T1 [AC-1] items.py — keep order skipped: done by T2\n- [x] T2 [AC-1] items.py\n", encoding="utf-8")
        (self.w / "handoff").mkdir(exist_ok=True)
        (self.w / "handoff/b-api.md").write_text("RED: AC-1 n/a: the check needs the real list, see p0\n", encoding="utf-8")
        self.p0_ok("Level: E3\nData: order list 2,1 from the dev database\nOrder kept 2,1\nResult: PASS\n")

    def test_code_review_every_stage(self):
        """Every stage: wave verify needs the code-reviewer's PASS, written by the agent team, not the author."""
        (self.w / "task.md").write_text(BRIEF)
        self.init()
        self.cli("start", "S1")
        self.build_notes()
        (self.w / "review/code-S1.md").write_text("Off-by-one in items.py:3\nVerdict: REVISE\n", encoding="utf-8")
        self.assertIn("code-S1.md cites this build and says REVISE", self.p0_fail("Level: E3\nData: order list\nResult: PASS\n"))
        (self.w / "review/code-S1-r2.md").write_text("Fixed.\nVerdict: PASS\n", encoding="utf-8")
        # a REVISE round on this build still blocks: the fix is a new build, reviewed again
        self.assertIn("says REVISE", self.p0_fail("Level: E3\nData: order list\nResult: PASS\n"))
        (self.w / "review/code-S1-r2.md").write_text("Fixed.\nVerdict: PASS\n", encoding="utf-8")
        (self.root / "items.py").write_text("items=[2,1]  # fixed")
        # the REVISE round on the old build is a repair round: it must be logged, or a relabelled build hides it
        self.assertIn("Log the repair first", self.cli("snapshot", "S1", "--env", "runtime-v1", ok=False))
        self.cli("retry", "S1", "--failure", "REV-1")
        self.p0_ok("Level: E3\nData: order list 2,1 from the dev database\nOrder kept 2,1\nResult: PASS\n")

    def test_risk_gates(self):
        """Security-sensitive or heavy files need a ## Risks line; a named risk needs its own evidence at verify."""
        (self.w / "task.md").write_text(BRIEF)
        self.cli("init")
        self.spec_ac()
        self.cli("plan", "S1", "--ac", "AC-1")
        self.cli("assign", "S1", "b-api", "auth/session_query.py")
        out = self.cli("check-spec", ok=False)
        self.assertIn("security: S1", out)
        self.assertIn("performance: S1", out)
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("## Risks & rollback\n- security: S1 — session tokens change\n- performance: none — one row per login\n")
        self.cli("check-spec")
        self.cli("start", "S1")
        self.build_notes()
        out = self.p0_fail("Level: E3\nData: order list\nResult: PASS\n")
        self.assertIn("security-engineer `Verdict: PASS`", out)
        (self.w / "review/security-S1.md").write_text("Tokens rotate on login.\nVerdict: PASS\n", encoding="utf-8")
        self.p0_ok("Level: E3\nData: order list 2,1 from the dev database\nOrder kept 2,1\nResult: PASS\n")

    def test_every_perf_round_on_the_build_must_pass(self):
        (self.w / "task.md").write_text(BRIEF)
        self.cli("init")
        self.spec_ac()
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("## Risks & rollback\n- security: none — no auth\n- performance: S1 — list of 10k items under 200 ms\n")
        self.cli("plan", "S1", "--ac", "AC-1")
        self.cli("assign", "S1", "b-api", "items.py")
        self.cli("check-spec")
        self.cli("start", "S1")
        self.build_notes()
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        (self.w / "evidence").mkdir(exist_ok=True)
        (self.w / "evidence/perf-S1.md").write_text(f"Snapshot: {sig}\nBudget: 200 ms\nMeasured: 120 ms\nResult: PASS\n")
        (self.w / "evidence/perf-S1-r2.md").write_text(f"Snapshot: {sig}\nBudget: 200 ms\nMeasured: 340 ms\nResult: FAIL\n")
        self.assertIn("performance risk", self.p0_fail("Level: E3\nData: order list\nResult: PASS\n"))

    def test_mismatch_and_convergence(self):
        self.init()
        self.cli("start", "S1")
        self.proof()
        self.done()
        with (self.w / "spec.md").open("a") as f:
            f.write("AC-8 | Additional criterion | verify: check | P1\n")
        self.cli("build-id", ok=False)
        self.cli("reopen", "S1", "--reason", "spec changed")
        self.cli("start", "S1")
        self.proof()
        self.assertIn("Uncovered spec", self.cli("close", ok=False))

    def test_qa_integration(self):
        qa = SKILL.parent / "acceptance-testing/scripts/qa.py"
        try:
            import yaml  # noqa: F401  (qa.py needs PyYAML; `npx feature-wave check` prints the setup command)
        except ImportError:
            self.skipTest("PyYAML is not installed for this Python")

        def run(cmd, *args, ok=True):
            r = subprocess.run(
                [sys.executable, "-I", qa, cmd, SLUG, *args],
                cwd=self.root,
                capture_output=True,
                text=True,
            )
            self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
            return r.stdout + r.stderr

        self.auto_brief("L")
        self.init()
        self.cli("start", "S1")
        self.proof()
        self.done()
        bid = self.cli("build-id")
        run("init", "--wave", SLUG)
        q = self.root / ".qa" / SLUG
        doc = dict(
            slug=SLUG,
            wave=SLUG,
            feature="Order",
            basis=[
                dict(
                    id="AC-1",
                    kind="ac",
                    text="Order",
                    priority="P0",
                    negative="n/a: fixture",
                )
            ],
            cases=[
                dict(
                    id="TC-W-001",
                    title="Order test",
                    covers=["AC-1"],
                    type="functional",
                    priority="P0",
                    surface="web",
                    steps=["Read data"],
                    expected=["ui: order 2,1"],
                    automation="manual: fixture",
                    status="ready",
                    preconditions=["The order list holds 2,1"],
                )
            ],
        )
        (q / "testcases.yml").write_text(json.dumps(doc))
        rd = q / "runs/001"
        self.assertIn("register the run", run("collect", "--run", "001", "--build-id", bid, ok=False) if rd.mkdir() is None else "")
        self.assertIn("changed", run("start", "--run", "001", "--build-id", "0" * 64, ok=False))
        run("start", "--run", "001", "--build-id", bid)
        self.assertIn("already registered", run("start", "--run", "001", ok=False))
        (rd / "manual.yml").write_text(
            json.dumps(
                [
                    dict(
                        tc="TC-W-001",
                        status="pass",
                        actual="2,1",
                        evidence=["audit.log"],
                    )
                ]
            )
        )
        (q / "audit.log").write_text("fixture order 2,1")
        run("collect", "--run", "001")
        run("report")
        self.assertIn(bid, (q / "report.html").read_text())
        self.cli("close", "--qa", f".qa/{SLUG}/report.html")
        self.assertNotIn("released", self.state())
        dep = self.w / "evidence/deploy.md"
        args = [
            "--quote",
            "fixture grant",
            "--target",
            "mock",
            "--evidence",
            "evidence/deploy.md",
        ]
        dep.write_text("Result: PASS")
        self.cli("released", *args, ok=False)
        dep.write_text(f"Result: PASS\nTarget: mock\n{bid}")
        self.cli("released", *args)
        self.assertIn("RELEASED", self.cli("report"))

    # ---- 5.2: evidence bound to the run, the build and the reviewed code (Codex review cases, both editions' logic)

    def qa(self, cmd, *args, ok=True):
        r = subprocess.run([sys.executable, "-I", SKILL.parent / "acceptance-testing/scripts/qa.py", cmd, *args],
                           cwd=self.root, capture_output=True, text=True, encoding="utf-8", timeout=60)
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        return r.stdout + r.stderr

    def qa_case(self, slug, wave=None, viewports=("desktop", "mobile"), **extra):
        try:
            import yaml  # noqa: F401
        except ImportError:
            self.skipTest("PyYAML is not installed for this Python")
        self.qa("init", slug, *(["--wave", wave] if wave else []))
        q = self.root / ".qa" / slug
        case = dict(id="TC-W-001", title="Order", covers=["AC-1"], type="functional", priority="P0", surface="web",
                    steps=["Open the order"], expected=["ui: order 2,1"], automation="manual: fixture", status="ready",
                    viewports=list(viewports), stage="S1", preconditions=["Order list 2,1 saved"])
        doc = dict(slug=slug, wave=wave, basis=[dict(id="AC-1", kind="ac", text="Order", priority="P0", negative="n/a: fixture")],
                   cases=[case], **extra)
        (q / "testcases.yml").write_text(json.dumps(doc), encoding="utf-8")
        (q / "shot.png").write_bytes(png())
        return q

    def qa_run(self, slug, rid, rows, start=True, build=None):
        if start:
            self.qa("start", slug, "--run", rid, *(["--build-id", build] if build else []))
        rd = self.root / ".qa" / slug / "runs" / rid
        rd.mkdir(parents=True, exist_ok=True)
        (rd / "manual.yml").write_text(json.dumps([dict(tc="TC-W-001", viewport=vp, status=st, evidence=["shot.png"]) for vp, st in rows]))

    def qa_ready(self, slug):
        return json.loads(self.qa("status", slug, "--json"))

    def test_qa_run_order_and_test_points(self):
        q = self.qa_case("orders")
        self.qa_run("orders", "001", [("desktop", "pass"), ("mobile", "pass")])
        self.qa_run("orders", "002", [("desktop", "pass"), ("mobile", "fail")])
        self.qa("collect", "orders", "--run", "002")  # collected first …
        self.qa("collect", "orders", "--run", "001")  # … the older run collected late must not hide the newer failure
        st = self.qa_ready("orders")
        self.assertFalse(st["ready"])
        self.assertEqual(st["last_run"], "002")
        self.qa_run("orders", "003", [("desktop", "pass")])  # desktop only: the mobile test point did not run
        self.qa("collect", "orders", "--run", "003")
        bad = {c["name"]: c["value"] for c in self.qa_ready("orders")["criteria"] if not c["ok"]}
        self.assertTrue(any("TC-W-001[mobile]" in v for v in bad.values()), bad)
        self.qa_run("orders", "004", [("desktop", "pass"), ("mobile", "pass")])
        self.qa("collect", "orders", "--run", "004")
        self.assertTrue(self.qa_ready("orders")["ready"])
        # results produced before the run was registered belong to another run
        self.qa("start", "orders", "--run", "005")
        rd = self.root / ".qa/orders/runs/005"
        (rd / "pw.json").write_text(json.dumps({"stats": {"startTime": "2020-01-01T00:00:00.000Z"}, "suites": []}))
        self.assertIn("before run 005 was registered", self.qa("collect", "orders", "--run", "005", ok=False))
        (rd / "pw.json").unlink()
        (rd / "manual.yml").write_text(json.dumps([dict(tc="TC-W-001", status="pass", evidence=["shot.png"])]))
        self.assertIn("give each row one of them", self.qa("collect", "orders", "--run", "005", ok=False))
        self.assertIn("produced results", self.qa("abort", "orders", "--run", "005", "--reason", "bad rows", ok=False))
        (rd / "manual.yml").write_text(json.dumps([dict(tc="TC-W-001", viewport=vp, status="pass", evidence=["shot.png"])
                                                   for vp in ("desktop", "mobile")]))
        self.qa("collect", "orders", "--run", "005")
        (rd / "manual.yml").write_text(json.dumps([dict(tc="TC-W-001", viewport="desktop", status="fail")]))
        self.assertIn("not re-written", self.qa("collect", "orders", "--run", "005", ok=False))
        self.qa("start", "orders", "--run", "006")  # registered, never collected: cannot be dropped silently
        st = self.qa_ready("orders")
        self.assertEqual((st["ready"], st["pending"]), (False, ["006"]))
        self.qa("abort", "orders", "--run", "006", "--reason", "browser setup failed")
        self.assertTrue(self.qa_ready("orders")["ready"])
        (q / "shot.png").unlink()  # evidence that no longer exists
        self.assertFalse(self.qa_ready("orders")["ready"])

    def test_qa_undeclared_viewports_follow_latest_run(self):
        self.qa_case("orders", viewports=())
        self.qa_run("orders", "001", [("mobile", "fail"), ("desktop", "pass")])
        self.qa("collect", "orders", "--run", "001")
        self.assertFalse(self.qa_ready("orders")["ready"])
        self.qa_run("orders", "002", [("chromium", "pass")])  # the mobile project was removed
        self.qa("collect", "orders", "--run", "002")
        self.assertTrue(self.qa_ready("orders")["ready"])

    def test_qa_case_version_negative_and_deferral(self):
        q = self.qa_case("orders", viewports=("desktop",))
        self.qa_run("orders", "001", [("desktop", "pass")])
        self.qa("collect", "orders", "--run", "001")
        self.assertTrue(self.qa_ready("orders")["ready"])
        doc = json.loads((q / "testcases.yml").read_text(encoding="utf-8"))
        doc["cases"][0]["expected"] = ["ui: order 1,2"]  # expected result changed after the run
        (q / "testcases.yml").write_text(json.dumps(doc), encoding="utf-8")
        self.assertIn("TC-W-001", next(c["value"] for c in self.qa_ready("orders")["criteria"] if "phiên bản" in c["name"]))
        self.qa_run("orders", "002", [("desktop", "pass")])
        self.qa("collect", "orders", "--run", "002")
        self.assertTrue(self.qa_ready("orders")["ready"])
        (q / "defects").mkdir(exist_ok=True)
        bug = q / "defects/BUG-001.md"
        bug.write_text("---\nid: BUG-001\nseverity: S3\nstatus: deferred\n---\nminor\n", encoding="utf-8")
        self.assertFalse(self.qa_ready("orders")["ready"])  # deferred without the user's OK counts as open
        bug.write_text('---\nid: BUG-001\nseverity: S3\nstatus: deferred\nuser_ok: "để sau cũng được"\n---\nminor\n', encoding="utf-8")
        self.assertTrue(self.qa_ready("orders")["ready"])
        doc["basis"][0].pop("negative")
        doc["cases"].append(dict(doc["cases"][0], id="TC-W-002", type="negative", status="draft"))
        (q / "testcases.yml").write_text(json.dumps(doc), encoding="utf-8")
        self.assertIn("ready negative", self.qa("lint", "orders", "--ready", ok=False))

    def test_close_recomputes_qa_for_every_wave(self):
        self.auto_brief("M")
        self.init()
        self.cli("start", "S1")
        self.proof()
        self.done()
        bid = self.cli("build-id")
        self.qa_case(SLUG, wave=SLUG, viewports=("desktop",))
        self._qa_review(SLUG)  # the stage smoke of the repaired build needs reviewed cases
        self.qa_run(SLUG, "001", [("desktop", "fail")], build=bid)
        self.qa("collect", SLUG, "--run", "001")
        self.qa("report", SLUG)
        self.assertIn("not passing", self.cli("close", "--qa", f".qa/{SLUG}/report.html", ok=False))
        self.assertIn("is linked to this wave", self.cli("close", ok=False))  # linked QA for this build fails: no quiet close
        self.qa_run(SLUG, "002", [("desktop", "pass")])  # passing run registered for no build
        self.qa("collect", SLUG, "--run", "002")
        self.assertIn("is linked to this wave", self.cli("close", ok=False))
        self.qa_run(SLUG, "003", [("desktop", "pass")], build=bid)
        self.qa("collect", SLUG, "--run", "003")
        self.assertIn("older than run 003", self.cli("close", "--qa", f".qa/{SLUG}/report.html", ok=False))
        self.qa("report", SLUG)
        self.assertIn("QA defects repaired outside the repair limits: check-wave 001",
                      self.cli("close", "--qa", f".qa/{SLUG}/report.html", "--demo", "python3 items.py", ok=False))
        self.cli("reopen", "S1", "--reason", "QA run 001 failed")  # the defect goes through the repair limits
        self.cli("start", "S1")
        self.cli("retry", "S1", "--failure", f"{SLUG} 001 TC-W-001", "--class", "impl")
        self.proof()
        self.done()
        bid = self.cli("build-id")
        self.qa_run(SLUG, "004", [("desktop", "pass")], build=bid)
        self.qa("collect", SLUG, "--run", "004")
        self.qa("report", SLUG)
        self.cli("retro")
        self.assertIn("QA check-wave run 001 failed", (self.w / "retro.md").read_text(encoding="utf-8"))
        self.fill_retro("| L-1 | T-1, T-2 | NONE | one-off: the test fixture fails on purpose | |")
        self.cli("close", "--qa", f".qa/{SLUG}/report.html", "--demo", "python3 items.py")
        self.assertEqual(self.state()["qa"]["run"], "004")

    def test_smoke_cannot_fill_the_build_run(self):
        """Codex round 2 (N7, N10, N3): the build's own run decides; a later smoke can break it, never complete it."""
        self.auto_brief("M")
        self.init()
        self.cli("start", "S1")
        self.proof()
        self.done()
        bid = self.cli("build-id")
        self.qa_case(SLUG, wave=SLUG)
        self.qa_run(SLUG, "001", [("desktop", "pass")], build=bid)  # mobile never ran on the build
        self.qa("collect", SLUG, "--run", "001")
        self.qa_run(SLUG, "002", [("desktop", "pass"), ("mobile", "pass")])  # smoke for no build
        self.qa("collect", SLUG, "--run", "002")
        self.assertIn("is linked to this wave", self.cli("close", "--demo", "python3 items.py", ok=False))
        self.qa_run(SLUG, "003", [("desktop", "pass"), ("mobile", "pass")], build=bid)
        self.qa("collect", SLUG, "--run", "003")
        self.qa_run(SLUG, "004", [("desktop", "pass")])  # a partial smoke after a full build run is fine
        self.qa("collect", SLUG, "--run", "004")
        self.assertIn("004", self.qa("status", SLUG, "--json", "--upto", "004"))
        self.cli("close", "--demo", "python3 items.py")
        self.qa("abort", SLUG, "--run", "004", "--reason", "x", ok=False)  # collected runs are never aborted
        self.qa_run(SLUG, "005", [("desktop", "fail")])  # a smoke after close finds a failure
        self.qa("collect", SLUG, "--run", "005")
        self.assertIn("QA failed after close", self.cli("status"))
        bid = self.state()["build_id"]
        self.assertIn("QA failed after close", self.cli("accept", "all", "--build", bid[:12], "--quote", "ok", ok=False))

    def test_evidence_lines_rows_and_late_rounds(self):
        """Codex round 2: Snapshot never spans lines; extra audits need one Snapshot; empty K evidence; failed perf/audit
        rounds need wave retry; a negated mock phrase is real data; a changed explained file makes UAT stale."""
        (self.w / "task.md").write_text(BRIEF.replace("## Keep working\nnone",
                                        "## Keep working\nK-1 | Old orders keep their order | verify: old.py"))
        self.cli("init")
        self.spec_ac()
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("K-1 |\n")
        self.cli("plan", "S1", "--ac", "AC-1")
        self.cli("assign", "S1", "b-api", "items.py")
        self.assertIn("K-1 row in spec.md needs a check", self.cli("check-spec", ok=False))
        spec = (self.w / "spec.md").read_text(encoding="utf-8")
        (self.w / "spec.md").write_text(spec.replace("K-1 |\n", "K-1 | Old orders keep their order | verify: old.py | P0\n"), encoding="utf-8")
        self.cli("check-spec")
        self.cli("start", "S1")
        self.build_notes()
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        (self.w / "audit/S1-r1.md").write_text(f"Snapshot: {sig}\nAC-1 | PARTIAL | flips\n## Verdict: GAPS\n")
        (self.root / "items.py").write_text("items=[2,1]  # kept, round 2")
        self.assertIn("Log the repair first", self.cli("snapshot", "S1", "--env", "runtime-v1", ok=False))
        self.cli("retry", "S1", "--failure", "GAP-1", "--class", "impl")
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        self.stamp(sig)
        (self.w / "evidence/ci").write_text(f"Snapshot:\n{sig}\nResult: PASS\n")
        (self.w / "evidence/p0").write_text(f"Snapshot: {sig}\nLevel: E3\nData: order list 2,1 from the dev database, no mocks or stubs\nResult: PASS\n")
        (self.w / "audit/S1-r2.md").write_text(f"Snapshot: {sig}\nAC-1 | MET | run\n| K-1 | MET | |\n## Verdict: PASS\n")
        (self.w / "audit/other.md").write_text(f"Snapshot: {sig}\nSnapshot: {'0' * 64}\n## Verdict: PASS\n")
        args = ("verify", "S1", "--env", "runtime-v1", "--snapshot", sig, "--ci", "evidence/ci", "--p0", "evidence/p0", "--audit", "audit/S1-r2.md")
        out = self.cli(*args, ok=False)
        self.assertIn("--ci evidence/ci must cite the build", out)
        self.assertIn("other.md needs exactly one `Snapshot: <sig>` line", out)
        self.assertNotIn("names mock", out)
        (self.w / "evidence/ci").write_text(f"Snapshot: {sig}\nResult: PASS\n")
        (self.w / "audit/other.md").unlink()
        self.cli(*args)
        self.done()
        self.assertIn("K-1 | MET | evidence` rows only", self.cli("close", "--demo", "python3 items.py", ok=False))

    def test_rules1_ledger_keeps_51_close(self):
        self.auto_brief("M")
        self.init()
        self.cli("start", "S1")
        self.proof()
        self.done()
        st = json.loads((self.w / "wave.json").read_text())
        st.pop("rules")
        (self.w / "wave.json").write_text(json.dumps(st))
        self.qa_case(SLUG, wave=SLUG, viewports=("desktop",))
        self.qa_run(SLUG, "001", [("desktop", "fail")], build=self.cli("build-id"))
        self.qa("collect", SLUG, "--run", "001")
        self.cli("close")  # a 5.1 ledger closes as 5.1 did: linked QA was not part of it

    def test_review_bound_to_reviewed_code(self):
        self.auto_brief("M")
        self.init()
        self.cli("start", "S1")
        self.proof()  # code A reviewed PASS (Snapshot A)
        self.cli("reopen", "S1", "--reason", "fix")
        (self.root / "items.py").write_text("items=[2,1]  # code B")
        self.cli("start", "S1")
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        (self.w / "audit/one").write_text(f"Snapshot: {sig}\nAC-1 | MET | fixture\n## Verdict: PASS\n")
        (self.w / "review/code-S1-r2.md").write_text("**Verdict:** REVISE\n", encoding="utf-8")  # forgot Snapshot
        out = self.cli("verify", "S1", "--env", "runtime-v1", "--snapshot", sig, "--ci", "evidence/ci",
                       "--p0", "evidence/p0", "--audit", "audit/one", ok=False)
        self.assertIn("citing `Snapshot:", out)  # the PASS of code A does not count for code B
        self.assertIn("code-S1-r2.md needs exactly one `Snapshot: <sig>` line", out)
        (self.w / "review/code-S1-r2.md").write_text("Verdict: PASS\n", encoding="utf-8")
        self.proof()
        (self.w / "review/code-S1-r3.md").write_text(f"Snapshot: {sig}\nVerdict: REVISE\n", encoding="utf-8")
        self.assertIn("review or audit files changed", self.cli("build-id", ok=False))  # a new round after verify

    def test_k_items_and_synthetic_data(self):
        p = self.w / "task.md"
        p.write_text(BRIEF.replace("## Keep working\nnone", "## Keep working\nK-1 | Old orders keep their order | verify: python3 -I old.py"))
        self.cli("init")
        self.spec_ac()
        self.cli("plan", "S1", "--ac", "AC-1")
        self.cli("assign", "S1", "b-api", "items.py")
        self.assertIn("K-1 (keep working)", self.cli("check-spec", ok=False))
        spec = (self.w / "spec.md").read_text(encoding="utf-8")
        (self.w / "spec.md").write_text(spec + "\n## Change log\n- 2026-01-01 · dropped K-1 · not needed\n", encoding="utf-8")
        self.assertIn("K-1 (keep working)", self.cli("check-spec", ok=False))  # a Change log line cannot drop a K-n
        (self.w / "spec.md").write_text(spec, encoding="utf-8")
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("K-1 | Old orders keep their order | verify: python3 -I old.py | P0\n")
        self.cli("check-spec")
        self.cli("start", "S1")
        self.assertIn("mock", self.p0_fail("Level: E3\nData: dữ liệu giả lập\nResult: PASS\n"))
        self.p0_ok("Level: E3\nData: synthetic legacy orders through the real API and test DB\nOrder kept\nResult: PASS\n")
        self.done()
        self.assertIn("K-1 | MET", self.cli("close", ok=False))
        a = self.w / "audit/one"
        a.write_text(a.read_text().replace("AC-1 | MET | run", "AC-1 | MET | run\nK-1 | MET | old orders 2,1"))
        self.cli("reopen", "S1", "--reason", "audit K-1")
        self.cli("start", "S1")
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        self.cli("verify", "S1", "--env", "runtime-v1", "--snapshot", sig, "--ci", "evidence/ci", "--p0", "evidence/p0", "--audit", "audit/one")
        self.cli("close")

    def git(self, *args):
        subprocess.run(["git", "-C", str(self.root), "-c", "user.email=t@t", "-c", "user.name=t", *args], check=True, capture_output=True)

    def test_changed_files_and_uat_lifecycle(self):
        (self.root / "shared.py").write_text("def order(x): return x")
        self.git("init", "-q")
        self.git("add", ".")
        self.git("commit", "-qm", "base")
        self.init()
        self.cli("start", "S1")
        self.proof()
        self.done()
        (self.root / "shared.py").write_text("def order(x): return sorted(x)")  # a dependency nobody declared
        out = self.cli("close", ok=False)
        self.assertIn("shared.py", out)
        self.cli("scope", "shared.py", "--reason", "formatting only, items.py does not import it")
        self.cli("close", "--demo", "python3 items.py")
        self.assertIn("READY_FOR_UAT", self.cli("status"))
        self.assertIn(SLUG, subprocess.run([sys.executable, "-I", CLI, "list", "--awaiting-uat"], cwd=self.root,
                                           capture_output=True, text=True, encoding="utf-8").stdout)
        self.cli("accept", "all", "--quote", "đạt", "--build", "0" * 12)  # an older build: history only
        self.assertIn("READY_FOR_UAT", self.cli("status"))
        self.cli("accept", "all", "--quote", "đạt", "--build", "a", ok=False)
        (self.root / "other.py").write_text("x = 1")  # another wave's new file after close: not this delivery
        (self.root / "shared.py").write_text("def order(x): return x[::-1]")  # the explained file moved
        self.assertIn("shared.py", self.cli("accept", "all", "--quote", "đạt", ok=False))
        (self.root / "shared.py").write_text("def order(x): return sorted(x)")
        self.cli("accept", "all", "--quote", "đạt")
        self.assertIn("ACCEPTED", self.cli("status"))
        self.cli("miss", "regression", "--quote", "báo cáo cũ sai thứ tự", "--test", "old.py")
        self.cli("return", "S1", "--quote", "chưa đạt: đơn cũ đảo thứ tự")
        st = self.state()
        self.assertNotIn("closed", st)
        self.assertEqual(len(st["handoffs"]), 1)
        self.assertEqual(len(st["acceptances"]), 2)  # history kept
        self.cli("start", "S1")
        self.proof()
        (self.root / "shared.py").write_text("def order(x): return list(x)")  # changed again: the old reason no longer covers it
        self.assertIn("shared.py", self.cli("close", ok=False))
        self.cli("scope", "shared.py", "other.py", "--reason", "still unrelated")
        self.assertIn("wave retro check-wave", self.cli("close", "--demo", "python3 items.py", ok=False))  # a return and a complaint: retro first
        self.assertIn("2 event(s)", self.cli("retro"))
        self.fill_retro("| L-1 | T-1, T-2 | NONE | one-off: the order was reversed by a test fixture | |")
        self.cli("close", "--demo", "python3 items.py")
        self.assertIn("READY_FOR_UAT", self.cli("status"))  # same build, but the earlier acceptance was returned
        self.assertIn("UAT rounds 2", self.cli("report"))

    def fill_retro(self, *lessons, pack=None):
        r = self.w / "retro.md"
        doc = r.read_text(encoding="utf-8")
        doc = re.sub(r"^(\| T-\d+ \| [^|]+)\| *\| *\| *\| *[^|]*\|$",
                     lambda m: m.group(1) + "| order kept | order reversed | the fixture reversed it | items.py |", doc, flags=re.M)
        if pack:
            doc = re.sub(r"^Pack: .*$", f"Pack: {pack}", doc, flags=re.M)
        r.write_text(doc.rstrip("\n") + "\n" + "\n".join(lessons) + "\n", encoding="utf-8")

    def test_retro_draws_lessons_from_ledger_events(self):
        """Repairs become events by rule; a lesson must be one line, free of this wave's IDs, sourced and applied to the pack."""
        self.init()
        self.cli("start", "S1")
        self.cli("retry", "S1", "--failure", "code-S1-M1-sort", "--class", "impl")
        self.cli("retry", "S1", "--failure", "503", "--class", "infra")  # one environment hiccup is not an event
        (self.w / "review").mkdir(exist_ok=True)
        (self.w / "review" / "code-S1.md").write_text("M1: sort is not stable\n", encoding="utf-8")
        self.proof()
        self.done()
        out = self.cli("retro")
        self.assertIn("1 event(s)", out)
        doc = (self.w / "retro.md").read_text(encoding="utf-8")
        self.assertIn("| T-1 | repair S1 · impl · code-S1-M1-sort · 1 round(s) | | | | review/code-S1.md |", doc)
        self.assertNotIn("503", doc)
        self.fill_retro("| L-1 | T-1 | ADD Sorting | Sort fails S1 | review/code-S1.md |")
        out = self.cli("retro")
        for want in ("situation → what to do", "cites IDs of this wave (S1)", "Pack: name the product's knowledge folder", "lessons not applied"):
            self.assertIn(want, out)
        pack = self.root / "pack"
        doc = (self.w / "retro.md").read_text(encoding="utf-8").replace(
            "| L-1 | T-1 | ADD Sorting | Sort fails S1 | review/code-S1.md |",
            "| L-1 | T-1 | ADD Sorting | Orders listed by date → use a stable sort, equal dates keep entry order | review/code-S1.md |")
        (self.w / "retro.md").write_text(re.sub(r"^Pack: .*$", f"Pack: {pack}", doc, flags=re.M), encoding="utf-8")
        r = subprocess.run([sys.executable, "-I", str(PHASE_A), "lessons", "apply", str(self.w)], cwd=self.root,
                           capture_output=True, text=True, encoding="utf-8")
        self.assertIn("group 'Sorting' is new", r.stdout)  # a new group needs its one-line summary
        (self.w / "retro.md").write_text((self.w / "retro.md").read_text(encoding="utf-8").replace(
            "ADD Sorting |", "ADD Sorting: order of lists and reports |"), encoding="utf-8")
        r = subprocess.run([sys.executable, "-I", str(PHASE_A), "lessons", "apply", str(self.w)], cwd=self.root,
                           capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode, 0, r.stdout)
        les = (pack / "lessons.md").read_text(encoding="utf-8")
        self.assertIn("Summary: order of lists and reports", les)
        self.assertIn("use a stable sort, equal dates keep entry order", les)
        self.assertIn("`.wave/check-wave/review/code-S1.md`" if "`" in les else ".wave/check-wave/review/code-S1.md", les)
        self.assertRegex((self.w / "retro.md").read_text(encoding="utf-8"), r"(?m)^Applied: \d{4}-")
        self.assertEqual(self.cli("retro").strip().splitlines()[-1], "Retro: done")
        self.cli("close")
        self.assertIn("ADD 1", self.cli("report"))
        # the same lesson again in a later wave is refused as a duplicate: sharpen the existing row instead
        (self.w / "retro.md").write_text((self.w / "retro.md").read_text(encoding="utf-8").replace(
            "use a stable sort, equal dates keep entry order", "use a stable sort so equal dates keep their entry order"), encoding="utf-8")
        r = subprocess.run([sys.executable, "-I", str(PHASE_A), "lessons", "apply", str(self.w)], cwd=self.root,
                           capture_output=True, text=True, encoding="utf-8")
        self.assertIn("use `EDIT lessons.md:", r.stdout)

    def test_every_round_on_the_build_counts(self):
        """Trial findings: rounds and audits on the build all count, whatever --audit or ## Risks name."""
        self.init()
        self.cli("start", "S1")
        self.assertIn("Running stages remain: S1", self.cli("close", ok=False))
        self.build_notes()
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        (self.w / "review/security-S1.md").write_text(f"Snapshot: {sig}\nToken leak in logs\nVerdict: REVISE\n")
        self.assertIn("security-S1.md cites this build and says REVISE", self.p0_fail("Level: E3\nData: order list\nResult: PASS\n"))
        (self.w / "review/security-S1.md").unlink()
        (self.w / "audit/second.md").write_text(f"Snapshot: {sig}\nAC-1 | PARTIAL | order flips\n## Verdict: GAPS\n")
        self.assertIn("audit/second.md audits this build and does not say PASS", self.p0_fail("Level: E3\nData: order list\nResult: PASS\n"))
        (self.w / "audit/second.md").unlink()
        (self.w / "evidence/ci").write_text("Snapshot: " + "0" * 64 + "\nResult: PASS\n")
        out = self.cli("verify", "S1", "--env", "runtime-v1", "--snapshot", sig, "--ci", "evidence/ci", "--p0", "evidence/p0",
                       "--audit", "audit/one", ok=False)
        self.assertIn("--ci evidence/ci must cite the build", out)
        self.proof()
        (self.w / "audit/late.md").write_text(f"Snapshot: {sig}\nAC-1 | MISSING | none\n## Verdict: GAPS\n")
        self.assertIn("review or audit files changed", self.cli("build-id", ok=False))

    def test_stage_audit_files_and_repair_before_snapshot(self):
        """Trial 2: audit/S1-r1.md is a valid --audit; an audit of the stage with no build is refused; a failed
        round needs its wave retry before the next snapshot; a blocked stage says so."""
        self.init()
        self.cli("start", "S1")
        self.build_notes()
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        (self.w / "review/code-S1.md").write_text(f"Snapshot: {sig}\nDoc not updated\nVerdict: REVISE\n")
        (self.root / "items.py").write_text("items=[2,1]  # kept, round 2")
        out = self.cli("snapshot", "S1", "--env", "runtime-v1", ok=False)
        self.assertIn("Log the repair first", out)
        self.cli("retry", "S1", "--failure", "REV-DOC", "--class", "solution")
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        self.stamp(sig)
        (self.w / "evidence/ci").write_text(f"Snapshot: {sig}\nResult: PASS\n")
        (self.w / "evidence/p0").write_text(f"Snapshot: {sig}\nLevel: E3\nData: order list 2,1 from the dev database\nResult: PASS\n")
        (self.w / "audit/S1-r2.md").write_text(f"Snapshot: {sig}\nAC-1 | MET | run\n## Verdict: PASS\n")
        (self.w / "audit/S1-r3.md").write_text("Snapshot: NONE\nAC-1 | PARTIAL | blocked\n## Verdict: GAPS\n")
        args = ("verify", "S1", "--env", "runtime-v1", "--snapshot", sig, "--ci", "evidence/ci", "--p0", "evidence/p0", "--audit", "audit/S1-r2.md")
        self.assertIn("S1-r3.md needs exactly one `Snapshot: <sig>` line", self.cli(*args, ok=False))
        (self.w / "audit/S1-r3.md").unlink()
        self.cli(*args)
        (self.w / "audit/S1-r4.md").write_text("Snapshot: NONE\n## Verdict: GAPS\n")
        self.assertIn("review or audit files changed", self.cli("build-id", ok=False))
        self.assertIn("OPEN · not closed", self.cli("report"))

    def test_limit_stale_and_diff(self):
        (self.root / "shared.py").write_text("x = 1")
        self.git("init", "-q")
        self.git("add", ".")
        self.git("commit", "-qm", "base")
        (self.w / "task.md").write_text(BRIEF.replace("## Keep working\nnone", "## Keep working\nK-1 | Old orders keep their order | verify: old.py"))
        self.cli("init")
        self.spec_ac()
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("K-1 | Old orders keep their order | verify: old.py | P0\n")
        self.cli("plan", "S1", "--ac", "AC-1", "--p0-level", "2", "--limit", "needs the production database")
        self.cli("assign", "S1", "b-api", "items.py")
        self.cli("check-spec")
        self.cli("start", "S1")
        (self.root / "items.py").write_text("items=[2,1]  # kept")
        self.assertIn("+items=[2,1]  # kept", self.cli("diff"))
        self.build_notes()
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        self.stamp(sig)
        (self.w / "evidence/ci").write_text(f"Snapshot: {sig}\nResult: PASS\n")
        (self.w / "evidence/p0").write_text(f"Snapshot: {sig}\nLevel: E3\nData: order list 2,1 from the dev database\nResult: PASS\n")
        (self.w / "audit/one").write_text(f"Snapshot: {sig}\nAC-1 | MET | run\nK-1 | MET\n## Verdict: PASS\n")
        self.cli("verify", "S1", "--env", "runtime-v1", "--snapshot", sig, "--ci", "evidence/ci", "--p0", "evidence/p0", "--audit", "audit/one")
        self.done()
        self.assertIn("K-1 | MET | evidence` rows only", self.cli("close", ok=False))  # a bare MET is no evidence
        (self.w / "audit/one").write_text(f"Snapshot: {sig}\nAC-1 | MET | run\nK-1 | MET | old orders 2,1\n## Verdict: PASS\n")
        self.cli("reopen", "S1", "--reason", "audit rows")
        self.cli("start", "S1")
        self.cli("verify", "S1", "--env", "runtime-v1", "--snapshot", sig, "--ci", "evidence/ci", "--p0", "evidence/p0", "--audit", "audit/one")
        self.cli("close", "--demo", "python3 items.py")
        self.assertIn("READY_FOR_UAT", self.cli("status"))  # the planning limit fell away: verified at E3
        (self.root / "items.py").write_text("items=[1,2]  # changed after close")
        self.assertIn("STALE", self.cli("status"))
        out = subprocess.run([sys.executable, "-I", CLI, "list", "--awaiting-uat"], cwd=self.root, capture_output=True,
                             text=True, encoding="utf-8").stdout
        self.assertNotIn(SLUG, out)

    def test_no_git_means_limited_not_ready(self):
        if subprocess.run(["git", "-C", str(self.root), "rev-parse"], capture_output=True).returncode == 0:
            self.skipTest("the temp folder is inside a git repository")
        self.init()
        self.cli("start", "S1")
        self.proof()
        self.done()
        self.cli("close", "--demo", "python3 items.py")
        self.assertIn("changed-file check unavailable", self.cli("status"))

    def enterprise(self):
        import shutil
        skills = self.root.parent / (self.root.name + "-skills")
        if not skills.exists():
            shutil.copytree(SKILL.parent, skills)
            self.addCleanup(shutil.rmtree, skills, True)
        cli = skills / "feature-wave/scripts/wave"
        for f in (cli, skills / "task-brief/scripts/brief.py"):
            f.write_text(f.read_text(encoding="utf-8").replace('EDITION = "solo"', 'EDITION = "enterprise"', 1), encoding="utf-8")
        self.front("no", "LEAD auto: feature-wave")

        def run(*args, ok=True):
            self._qa_before(args[0], args[1:], plan=False)
            r = subprocess.run([sys.executable, "-I", cli, args[0], SLUG, *args[1:]], cwd=self.root, capture_output=True,
                               text=True, encoding="utf-8", timeout=20)
            self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr + repr(args))
            return (r.stdout + r.stderr).strip()
        (self.w / "review").mkdir(exist_ok=True)
        (self.w / "spec.md").write_text("# Spec\n## Change log — time · change · why\n", encoding="utf-8")
        self.spec_ac()
        sha = run("check-spec").split("Spec: ")[1].split()[0]
        (self.w / "review/plan-r1.md").write_text(f"# Plan review\nSpec: {sha}\n## Verdict: APPROVE\n")
        (self.w / "GATES.md").write_text("| Plan check | approved | wave-critic | review/plan-r1.md | 2026-12-19 |\n")
        return run

    def concept(self, rules=("R-1",), wording="keep the order"):
        """The req.md and prototype.html approved at Gate 2, and the `Concept:` line task.md carries (phase-a.py stamp)."""
        (self.w / "req.md").write_text("# Concept & requirement\nStatus: approved\n## Quy tắc (EARS)\n"
                                       + "".join(f"- {r} · When a list is shown, the system shall {wording}. · nguồn: raw.md:1\n" for r in rules),
                                       encoding="utf-8")
        (self.w / "prototype.html").write_text("<!doctype html><p>list</p>", encoding="utf-8")
        out = subprocess.run([sys.executable, "-I", SKILL / "scripts/phase-a.py", "stamp", self.w], cwd=self.root,
                             capture_output=True, text=True, encoding="utf-8")
        return next(l for l in out.stdout.splitlines() if l.startswith("Concept:"))

    def front(self, front, approval, brief=BRIEF, concept=None):
        text = brief.replace("UI: no · Design: n/a", f"UI: no · Design: n/a\nFront: {front}").replace('USER: "test fixture approval"', approval)
        if front == "yes":
            text = text.replace("UI: no · Design: n/a", "UI: no · Design: n/a\n" + (concept or self.concept())).replace("AC-1 |", "AC-1 ← R-1 |")
        (self.w / "task.md").write_text(text, encoding="utf-8")

    def test_requirement_repair_during_build(self):
        """A rule found wrong while building: req.md changes through a new Gate 2, task.md is compiled again, then rebrief."""
        self.front("yes", "LEAD self-check: decisions.md G-2", concept=self.concept(("R-1", "R-2")))
        self.assertIn("R-2 of req.md has no acceptance criterion", self.cli("init", ok=False))
        self.front("yes", "LEAD self-check: decisions.md G-2")
        (self.w / "prototype.html").rename(self.w / "proto.bak")  # skipped prototype: the empty-file fingerprint is no proof
        self.assertIn("prototype.html not found", self.cli("init", ok=False))
        (self.w / "proto.bak").rename(self.w / "prototype.html")
        self.init()
        self.cli("start", "S1")
        req = self.w / "req.md"
        req.write_text(req.read_text(encoding="utf-8").replace("keep the order", "keep the order by date"), encoding="utf-8")
        self.assertIn("req.md changed after Gate 2", self.cli("start", "S1", ok=False))
        self.front("yes", "LEAD self-check: decisions.md G-2", concept=self.concept(wording="keep the order by date"))
        self.assertIn("wave rebrief", self.cli("start", "S1", ok=False))
        self.assertIn("STATUS is the old approval", self.cli("rebrief", "--reason", "order is by date", ok=False))
        self.front("yes", "LEAD self-check: decisions.md G-2b", concept=self.concept(wording="keep the order by date"),
                   brief=BRIEF.replace("The items shall preserve order", "The items shall preserve order by date"))
        self.assertIn("a new Gate 2 record", self.cli("rebrief", "--reason", "order is by date", ok=False))  # G-2b not in decisions.md
        (self.w / "decisions.md").write_text("G-2 · t1 · LEAD self-check · r1\nG-2b · t2 · LEAD self-check · order by date\n", encoding="utf-8")
        good = (self.w / "task.md").read_text(encoding="utf-8")
        (self.w / "task.md").write_text(good.replace("UI: no · Design: n/a", "UI: yes · Design: provided design/list.png"), encoding="utf-8")
        self.assertIn("that is a new wave", self.cli("rebrief", "--reason", "order is by date", ok=False))
        (self.w / "task.md").write_text(good, encoding="utf-8")
        out = self.cli("rebrief", "--reason", "order is by date")
        self.assertIn("Criteria changed: AC-1", out)
        self.assertNotIn("S1", self.state()["running"])
        self.assertIn("AC-1 changed at the rebrief but its spec.md row did not", self.cli("start", "S1", ok=False))
        spec = self.w / "spec.md"
        spec.write_text(spec.read_text(encoding="utf-8").replace("preserve order |", "preserve order by date |"), encoding="utf-8")
        self.cli("start", "S1")
        self.assertIn("requirement changed during the build", self.cli("retro") + (self.w / "retro.md").read_text(encoding="utf-8"))

    def test_rebrief_without_phase_a_needs_the_persons_words(self):
        self.init()
        self.cli("start", "S1")
        task = self.w / "task.md"
        task.write_text(task.read_text(encoding="utf-8").replace("The items shall preserve order", "The items shall exist")
                        .replace('USER: "test fixture approval"', 'USER: "chỉ cần có là được"'), encoding="utf-8")
        self.cli("rebrief", "--reason", "weaker")  # the user's words are in STATUS
        task.write_text(task.read_text(encoding="utf-8").replace("The items shall exist", "The items shall be listed")
                        .replace('USER: "chỉ cần có là được"', "LEAD auto: feature-wave"), encoding="utf-8")
        self.assertIn("--quote", self.cli("rebrief", "--reason", "lead alone", ok=False))

    def test_solo_destructive_phase_a_needs_the_users_words(self):
        self.front("yes", "LEAD self-check: decisions.md G-2", BRIEF.replace("Destructive: no", "Destructive: yes"))
        r = subprocess.run([sys.executable, "-I", SKILL.parent / "task-brief/scripts/brief.py", "lint", self.w / "task.md", "--final"],
                           cwd=self.root, capture_output=True, text=True, encoding="utf-8")
        self.assertIn("destructive work needs the user's own words", r.stdout)

    def test_enterprise_spec_drift_after_start_and_fast(self):
        run = self.enterprise()
        run("init", "--fast", "items.py")
        run("start", "S1")  # 5.3: the fast lane registers S1; the lead starts it after the test cases
        self.cli = lambda cmd, *a, ok=True, **k: run(cmd, *a, ok=ok)
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("AC-1 note: changed after the plan review\n")
        self.build_notes()
        self.assertIn("changed after the plan check", self.p0_fail("Level: E3\nData: order list\nResult: PASS\n"))
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("2026-12-20 · note on AC-1 · clarified · AC-1\n")
        self.p0_ok("Level: E3\nData: order list 2,1 from the dev database\nOrder kept\nResult: PASS\n")
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("AC-1 second note, no log line\n")
        self.assertIn("no new Change log line", run("close", ok=False))

    def test_enterprise_po_in_session_without_intents_repo(self):
        run = self.enterprise()
        self.front("yes", "LEAD auto: feature-wave")
        self.assertIn("PO <name> in session", run("init", "--manual", ok=False))  # the agent never approves Phase A itself
        self.front("yes", 'PO Hiep in session: "duyệt, làm tiếp"')
        run("init", "--manual")  # no intents repo: the PO's own reply in the session, recorded verbatim, is accepted

    def test_enterprise_po_link_and_destructive(self):
        run = self.enterprise()
        self.front("yes", "PO Lan merge https://example.org/acme/app/pull/7")
        run("init", "--manual")  # a PO merge given as a PR link (gates.md) is accepted
        import shutil
        shutil.rmtree(self.w)
        self.w.mkdir(parents=True)
        (self.w / "raw.md").write_text("Preserve item order")
        run = self.enterprise()
        self.front("no", "LEAD auto: feature-wave", BRIEF.replace("Destructive: no", "Destructive: yes"))
        run("init")  # destructive steps are authorized per step (wave consent), not by a verbatim brief quote
        run("plan", "S1", "--ac", "AC-1")
        run("assign", "S1", "b-api", "items.py")
        self.assertIn("destructive consent", run("start", "S1", ok=False))


    # ---- 5.3: two routes, no tiers; test cases in every wave

    def test_legacy_tier_keeps_old_rules(self):
        """A ledger started before 5.3 records its tier and keeps that tier's rules: S needs no test cases, code review or final run."""
        self.auto_qa = False
        self.init()
        data = json.loads((self.w / "wave.json").read_text(encoding="utf-8"))
        data["tier"], data["rules"] = "S", 2
        (self.w / "wave.json").write_text(json.dumps(data), encoding="utf-8")
        self.cli("start", "S1")  # no test cases, no plan check
        self.build_notes()
        (self.w / "review/code-S1.md").unlink()  # tier S: no code review
        self.proof()
        self.accept()
        self.cli("close")  # no linked test run

    def test_new_wave_needs_cases_review_and_smoke(self):
        """The test cases are designed while the build runs: start needs none; verify needs them lint clean, reviewed on this
        set of cases, mapped in testcases.md, and the stage's P0 cases passing (the smoke)."""
        self.auto_qa = False
        self.init()
        self.cli("start", "S1")  # no test cases yet: the build and the test design run side by side
        self.assertIn("test cases not ready for the stage smoke: no test cases", self.proof(ok=False))
        q, cases = self._qa_fixture() if (self.__dict__.update(auto_qa=True) or True) else (None, None)
        self.auto_qa = False
        doc = json.loads((q / "testcases.yml").read_text(encoding="utf-8"))
        doc["cases"][0]["expected"] = ["ui: the list shows 2,1 after a reload"]  # changed after the review
        (q / "testcases.yml").write_text(json.dumps(doc), encoding="utf-8")
        self.qa("lint", SLUG)
        self.assertIn("of an older set of cases", self.proof(ok=False))
        self._qa_review(SLUG)  # a new round on this set of cases
        (q / "testcases.md").write_text("hand edit\n", encoding="utf-8")
        self.assertIn("testcases.md edited by hand", self.proof(ok=False))
        self.qa("lint", SLUG)
        self.assertIn("stage smoke: P0 test case(s) of S1 not passing", self.proof(ok=False))
        self._qa_pass("smoke-1", cases)
        self.proof()

    def test_lint_refuses_unclear_cases(self):
        """A case anyone can run and judge the same way: one objective, actions in steps, a checkable result, known data."""
        q = self.qa_case("clarity")
        doc = json.loads((q / "testcases.yml").read_text(encoding="utf-8"))
        c = doc["cases"][0]
        c.update(title="Order page works correctly", steps=["Open the order", "Check the list"], expected=["ui: the list is shown properly"],
                 preconditions=[], covers=["AC-1"])
        c.pop("data", None)
        doc["cases"].append(dict(c, id="TC-W-002", title="Save the list", steps=["Save <list name>"], expected=["ui: TBD"],
                                 preconditions=["Owner logged in"]))
        (q / "testcases.yml").write_text(json.dumps(doc), encoding="utf-8")
        out = self.qa("lint", "clarity", ok=False)
        for want in ('vague title "Order page works correctly"', 'step "Check the list" is a check, not an action',
                     'vague expected "ui: the list is shown properly"', "ready P0 case needs preconditions or data",
                     'placeholder in steps: "Save <list name>"', 'placeholder in expected: "ui: TBD"'):
            self.assertIn(want, out)
        self.assertRegex(out, r"(?m)^Cases: [0-9a-f]{12}")

    def test_brief_routes(self):
        """task-brief 5.3: `Route: … · Destructive: …`; an old `Tier:` field is still read; `LEAD auto: <route>`."""
        def lint(text):
            (self.w / "task.md").write_text(text, encoding="utf-8")
            r = subprocess.run([sys.executable, "-I", SKILL.parent / "task-brief/scripts/brief.py", "lint", self.w / "task.md", "--final"],
                               cwd=self.root, capture_output=True, text=True, encoding="utf-8", timeout=20)
            return r.returncode, r.stdout + r.stderr
        auto = BRIEF.replace('USER: "test fixture approval"', "LEAD auto: feature-wave")
        self.assertEqual(lint(BRIEF)[0], 0, lint(BRIEF)[1])
        self.assertEqual(lint(auto)[0], 0, lint(auto)[1])
        old = BRIEF.replace("feature-wave · Destructive", "feature-wave · Tier: M · Destructive").replace('USER: "test fixture approval"', "LEAD auto: M")
        self.assertEqual(lint(old)[0], 0, lint(old)[1])  # a brief written before 5.3
        code, out = lint(BRIEF.replace("feature-wave · Destructive", "feature-wave · Tier: XL · Destructive"))
        self.assertNotEqual(code, 0); self.assertIn("drop the Tier field", out)
        code, out = lint(BRIEF.replace('USER: "test fixture approval"', "LEAD auto: M"))
        self.assertNotEqual(code, 0); self.assertIn("LEAD auto: feature-wave", out)
        code, out = lint(BRIEF.replace("Route: feature-wave · Destructive: no", "Route: feature-wave"))
        self.assertNotEqual(code, 0); self.assertIn("missing 'Route: … · Destructive: …' line", out)

    def test_testcases_from_spec_scenarios_and_map(self):
        """qa.py lint: every `### R-n` of spec/spec.md is a basis item (kind spec) with a case per scenario; testcases.md is generated."""
        try:
            import yaml  # noqa: F401
        except ImportError:
            self.skipTest("PyYAML is not installed for this Python")
        (self.w / "LAYOUT").write_text("2\n")
        (self.w / "plan").mkdir(); (self.w / "spec").mkdir()
        (self.w / "plan/plan.md").write_text("# Plan\nAC-1 | The items shall preserve order | verify: python3 -I t.py | S1 | P0\n", encoding="utf-8")
        (self.w / "spec/spec.md").write_text("# Spec\n## Quy tắc\n\n### R-1 · Saving keeps the order. · nguồn: req.md:4\n"
                                            "- Kịch bản: Cho 2,1, khi lưu, thì thấy 2,1\n- Kịch bản: Cho danh sách rỗng, khi lưu, thì thấy rỗng\n"
                                            "- Kiểm: AC-1 · e2e\n", encoding="utf-8")
        self.qa("init", SLUG, "--wave", SLUG)
        q = self.root / ".qa" / SLUG
        case = lambda i, covers: dict(id=f"TC-W-00{i}", title=f"case {i}", covers=covers, type="functional", priority="P0",
                                      surface="web", steps=["Save"], expected=[f"ui: result {i}"], automation="manual: fixture",
                                      status="ready", viewports=["desktop"], stage="S1",
                                      preconditions=["The list holds 2,1"])
        basis = [dict(id="AC-1", kind="ac", text="The items shall preserve order", priority="P0", negative="n/a: fixture"),
                 dict(id="R-1", kind="spec", text="Saving keeps the order", priority="P1")]
        write = lambda cases, b=basis: (q / "testcases.yml").write_text(json.dumps(
            dict(slug=SLUG, wave=SLUG, feature="order", basis=b, cases=cases, surfaces=["web"], viewports=["desktop"])), encoding="utf-8")
        write([case(1, ["AC-1", "R-1"])])
        self.assertIn("R-1: 2 scenario(s)", self.qa("lint", SLUG, ok=False))
        write([case(1, ["AC-1", "R-1"])], basis[:1])
        self.assertIn("R-1 (", self.qa("lint", SLUG, ok=False))  # a rule of the behaviour spec must be a basis item
        write([case(1, ["AC-1", "R-1"]), case(2, ["R-1"])])
        self.qa("lint", SLUG)
        m = (q / "testcases.md").read_text(encoding="utf-8")
        for part in ("**Trước khi chạy**", "- The list holds 2,1", "**Các bước**", "**Kết quả phải thấy**"):
            self.assertIn(part, m)  # a person reads the whole case, not a list repr
        self.assertIn("TỰ SINH", m); self.assertIn("R-1", m); self.assertIn("TC-W-002", m)
        (q / "testcases.md").write_text(m + "\nghi tay\n", encoding="utf-8")
        self.assertIn("edited by hand", self.qa("lint", SLUG))
        self.assertNotIn("ghi tay", (q / "testcases.md").read_text(encoding="utf-8"))


NODE = __import__("shutil").which("node")


ENTRY = {"candidate": "C-1", "place": "start"}
REQ_OK = """# Concept & requirement: x
Status: draft, from intent v1
Built from: intent.md {fp}

## Phương án
| # | Cách làm | Ưu | Nhược | Nguồn |
|---|---|---|---|---|
| P1 | Show it on the page | simple | none | discovery.md:2 |

## Breadboard
| Place | Affordance | Dẫn tới | Rule |
|---|---|---|---|
| start · Bắt đầu | Tiếp | done | R-1 |
| done · Xong | OK | | R-1 |

## Quy tắc (EARS)
- R-1 · When the user opens the page, the system shall show it. · nguồn: discovery.md:2
- R-2 · If the server fails, no-proto: server only · nguồn: app/list.py:12

## Trạng thái và ca biên
| Place | Rỗng | Đang tải | Lỗi | Không có quyền | Nhiều / dài | Nguồn |
|---|---|---|---|---|---|---|
| start | empty text | spinner | retry | n/a: one role | scroll | app/list.py:12 |
"""


@unittest.skipUnless(NODE, "node not installed")
class ProtoGen(unittest.TestCase):
    """proto-gen.mjs: same storyboard -> same bytes; fails early on what it can check without a browser."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        ui = self.root / "pack/ui"
        (ui / "assets/img").mkdir(parents=True)
        (ui / "assets/img/logo.svg").write_text("<svg xmlns='http://www.w3.org/2000/svg'/>", encoding="utf-8")
        (ui / "tokens.css").write_text(":root{--c:#123}\n.top{background:url(assets/img/logo.svg)}\n", encoding="utf-8")
        (ui / "widget.css").write_text("button{color:red}\n", encoding="utf-8")
        (ui / "components.md").write_text("# Catalog\n\n### Top bar (`.top`) — template\n```html\n<div class=\"top\">Lương ✓</div>\n```\n", encoding="utf-8")
        self.I = self.root / "I"
        self.I.mkdir()
        (self.I / "intent.md").write_text("# Intent: x\nStatus: approved at Gate 1\n\n## Hành trình\n| Bước | Nội dung | Nguồn |\n|---|---|---|\n| Điểm vào | Màn bắt đầu (C-1) | discovery.md |\n", encoding="utf-8")
        (self.I / "req.md").write_text(REQ_OK.replace("{fp}", self.stamp()[0].split()[-1]), encoding="utf-8")
        (self.I / "discovery.md").write_text("# Discovery\nThe page lists items today: app/list.py:12\n", encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def stamp(self):
        r = subprocess.run([sys.executable, "-I", str(PHASE_A), "stamp", str(self.I)], capture_output=True, text=True, encoding="utf-8")
        return r.stdout.splitlines()

    def review(self, name, body):
        (self.I / "review").mkdir(exist_ok=True)
        (self.I / "review" / name).write_text(body + "\n" + self.stamp()[1] + "\n", encoding="utf-8")

    def lint_req(self, ok=True):
        r = subprocess.run([sys.executable, "-I", str(PHASE_A), "lint", "req", str(self.I)], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        return r.stdout

    def test_lint_req_needs_a_source_for_every_part(self):
        self.lint_req()
        req = self.I / "req.md"
        req.write_text(REQ_OK.replace(" · nguồn: discovery.md:2", "", 1)
                       .replace("· nguồn: app/list.py:12\n", "· nguồn: app/list.py:12\n- R-3 · While the list is open, the system shall show 50 rows. · LEAD: one page is simpler\n"
                                "- R-4 · While the list is open, the system shall keep one list. · LEAD: one place is simpler\n")
                       .replace("| none | discovery.md:2 |", "| none | discovery.md:9 |")
                       .replace("| app/list.py:12 |", "| |"), encoding="utf-8")
        out = self.lint_req(ok=False)
        for want in ("R-1: no source", "R-3: sets a number on `LEAD:` only", "Options P1: discovery.md:9 is not a line with content", "States: start has no source"):
            self.assertIn(want, out)
        self.assertNotIn("R-4", out)  # a reversible design choice may rest on the lead's reason
        req.write_text("Status: approved at Gate 2 (2026-01-02, PO: \"ok\")\n" + req.read_text(encoding="utf-8"), encoding="utf-8")
        r = subprocess.run([sys.executable, "-I", str(PHASE_A), "lint", "concept", str(self.I)], capture_output=True, text=True, encoding="utf-8")
        self.assertIn("- req.md: R-1: no source", r.stdout)  # a Status line saying approved does not hide errors

    def gen(self, story, ok=True):
        (self.I / "storyboard.json").write_text(json.dumps(story, ensure_ascii=False), encoding="utf-8")
        r = subprocess.run([NODE, str(SKILL / "scripts/proto-gen.mjs"), "--story", str(self.I / "storyboard.json"),
                            "--out", str(self.I / "prototype.html"), "--req", str(self.I / "req.md")],
                           capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        return r.stdout + r.stderr

    def story(self, **kw):
        s = {"title": "Thử", "pack": "../pack", "css": ["tokens.css", {"file": "widget.css", "scope": ".w"}],
             "init": "a=1", "frames": {"app": "{{snippet:Top bar}}<main>{{content}}</main>"}, "main": ["start", "done"],
             "places": [{"id": "start", "title": "Bắt đầu", "rules": ["R-1"], "frame": "app", "source": "discovery.md:2",
                         "html": "<button type=\"button\" data-go=\"done\">Tiếp</button>"},
                        {"id": "done", "title": "Xong", "rules": ["R-1"], "source": "req.md:14", "html": "<p>OK</p>"}]}
        s.update(kw)
        return s

    def test_deterministic_and_complete(self):
        self.gen(self.story())
        first = (self.I / "prototype.html").read_bytes()
        self.gen(self.story())
        self.assertEqual(first, (self.I / "prototype.html").read_bytes())
        html = first.decode("utf-8")
        self.assertIn(":root{--c:#123}", html)
        self.assertIn("@scope (.w) {\nbutton{color:red}", html)
        self.assertIn('<div class="top">Lương ✓</div><main><button', html)
        self.assertIn('<div class="fw-note">Rules: R-1</div>', html)
        self.assertIn('<body data-init="a=1"', html)
        self.assertNotIn('data-place="start" data-title="Điểm vào"', html)
        self.assertTrue((self.I / "assets/img/logo.svg").is_file())
        self.assertNotIn("proto-logic", html)  # no logic: the same bytes as before logic existed

    def test_logic_computes_from_state_only(self):
        logic = "function fwCompute(s) { s.total = String(Number(s.qty || 0) * 150000); }"
        st = self.story(logic=logic, init="qty=2")
        st["places"][1]["html"] = "<p data-bind=\"total\"></p>"
        self.gen(st)
        html = (self.I / "prototype.html").read_text(encoding="utf-8")
        self.assertIn('<script id="proto-logic">\n' + logic, html)
        self.assertIn("function apply() {\n    fwCompute(state);", html)
        if NODE:  # run the shell's apply() path: the computed key is drawn by data-bind
            self.assertIn("300000", subprocess.run([NODE, "-e", "const s={qty:'2'};" + logic + "fwCompute(s);console.log(s.total)"],
                                                   capture_output=True, text=True).stdout)
        for bad in ("document.title = 1;", "fetch('/x');", "Math.random();", "new Date(5);", "localStorage.x = 1;",
                    "setTimeout(f, 1);", "performance.now();", "crypto.getRandomValues(a);", "window['x'] = 1;",
                    "Function('return 1')();", "s.constructor.constructor('x')();", "s.d = Date();", "open('x');",
                    "const u = 'http://a'; window.fetch(u);"):
            out = self.gen(self.story(logic="function fwCompute(s) { " + bad + " }"), ok=False)
            self.assertIn("is not allowed: logic reads and sets state only", out)
        self.assertIn("must define function fwCompute", self.gen(self.story(logic="var x = 1;"), ok=False))
        self.gen(self.story(logic="function fwCompute(s) { /* window, document */ s.location = s.city || ''; s.top = s.top || 1; }"))  # names, not access

    def test_rejects_what_it_can_check(self):
        bad = self.story()
        bad["places"][0]["html"] = '<button data-go="nowhere">x</button>'
        self.assertIn('data-go="nowhere"', self.gen(bad, ok=False))
        self.assertIn("unknown snippet", self.gen(self.story(frames={"app": "{{snippet:Nope}}{{content}}"}), ok=False))
        self.assertIn('unknown key "colour"', self.gen(self.story(colour="red"), ok=False))
        bad = self.story()
        bad["places"][1]["html"] = "<script>alert(1)</script>"
        self.assertIn("no <script>", self.gen(bad, ok=False))
        bad = self.story()
        for p in bad["places"]:
            p["rules"] = []
        self.assertIn("R-1 of req.md is on no place", self.gen(bad, ok=False))
        self.assertFalse((self.I / "prototype.html").exists())

    def test_entry_matches_intent(self):
        (self.I / "intent.md").write_text("# Intent: x\nStatus: draft v1\n\n## Hành trình\n| Bước | Nội dung | Nguồn |\n|---|---|---|\n| Điểm vào | Màn bắt đầu (C-1) | discovery.md |\n", encoding="utf-8")
        args = ["--intent", str(self.I / "intent.md")]
        def gen(story, ok=True):
            (self.I / "storyboard.json").write_text(json.dumps(story, ensure_ascii=False), encoding="utf-8")
            r = subprocess.run([NODE, str(SKILL / "scripts/proto-gen.mjs"), "--story", str(self.I / "storyboard.json"),
                                "--out", str(self.I / "prototype.html"), *args], capture_output=True, text=True, encoding="utf-8")
            self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
            return r.stdout + r.stderr
        self.assertIn("entry: required", gen(self.story(), ok=False))
        gen(self.story(entry={"candidate": "C-1", "place": "start"}))
        self.assertIn("does not cite C-2", gen(self.story(entry={"candidate": "C-2", "place": "start"}), ok=False))
        self.assertIn("must be the first place", gen(self.story(entry={"candidate": "C-1", "place": "done"}), ok=False))

    def concept(self, ok=True):
        r = subprocess.run([sys.executable, "-I", str(SKILL / "scripts/phase-a.py"), "lint", "concept", str(self.I)],
                           capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        return r.stdout

    def test_lint_concept(self):
        """Gate 2 by script: generator output only, proto-check passed with UX, every UX pattern left to a person answered."""
        (self.root / "pack/ux.md").write_text("| ID | Pattern | Rule | Check | Source |\n|---|---|---|---|---|\n| UX-1 | a | b | review: x | unverified |\n", encoding="utf-8")
        self.gen(self.story(entry=ENTRY))
        self.assertIn("proto-check.json missing", self.concept(ok=False))
        (self.I / "review").mkdir()
        pc = self.I / "review/proto-check.json"
        pc.write_text(json.dumps({"pass": True, "problems": []}), encoding="utf-8")
        self.assertIn("run proto-check with --ux", self.concept(ok=False))
        pc.write_text(json.dumps({"pass": True, "problems": [], "ux": {"checked": [], "notExercised": ["UX-2"],
                                                                       "review": [{"id": "UX-1", "name": "a", "what": "x"}]}}), encoding="utf-8")
        self.assertIn("no review/concept-r<n>.md", self.concept(ok=False))
        self.review("design-r1.md", "PASS")
        self.review("concept-r1.md", "UX-1 · ok")
        self.assertIn("no line `UX-2", self.concept(ok=False))
        self.review("concept-r2.md", "UX-1 · ok\nUX-2 · n/a: no dialog in this flow")
        self.concept()
        # A later diff-based round re-answers only what changed: older answers still count, the newest one wins.
        self.review("concept-r3.md", "UX-2 · ok")
        self.concept()
        self.review("concept-r4.md", "UX-1 · see the diff")
        self.assertIn("no line `UX-1", self.concept(ok=False))
        (self.I / "review/concept-r4.md").unlink()
        html = (self.I / "prototype.html").read_text(encoding="utf-8")
        (self.I / "prototype.html").write_text(html.replace("Tiếp", "Tiếp tục"), encoding="utf-8")
        os.utime(pc)
        self.assertIn("differs from what proto-gen makes", self.concept(ok=False))

    def test_gate2_feedback_changes_the_whole_chain(self):
        """A change at Gate 2 goes req.md -> storyboard -> prototype -> review; a change made in one file only fails."""
        self.gen(self.story(entry=ENTRY))
        (self.I / "review").mkdir()
        (self.I / "review/proto-check.json").write_text(json.dumps({"pass": True, "problems": []}), encoding="utf-8")
        self.assertIn("no review/design-r<n>.md", self.concept(ok=False))
        self.review("design-r1.md", "PASS")
        self.review("concept-r1.md", "PASS")
        self.concept()
        # Feedback: "Xong should lead back to the start". Changed in req.md only:
        req = self.I / "req.md"
        req.write_text(req.read_text(encoding="utf-8").replace("| done · Xong | OK | |", "| done · Xong | OK | start |"), encoding="utf-8")
        out = self.concept(ok=False)
        self.assertIn("done: the breadboard leads to start, the storyboard has no data-go to it", out)
        self.assertIn("design-r1.md reviewed another version of req.md", out)
        # Storyboard and prototype follow, but nobody reviewed the change yet:
        st = self.story(entry=ENTRY)
        st["places"][1]["html"] = "<p>OK</p><button type=\"button\" data-go=\"start\">Lại</button>"
        self.gen(st)
        os.utime(self.I / "review/proto-check.json")  # proto-check ran again on the new prototype
        out = self.concept(ok=False)
        self.assertNotIn("data-go to it", out)
        self.assertIn("concept-r1.md reviewed another version of prototype.html", out)
        self.review("design-r2.md", "PASS: done → start")
        self.review("concept-r2.md", "PASS: done → start")
        self.concept()
        # A place only the storyboard has, a rule moved in the storyboard only:
        st["places"].append({"id": "extra", "title": "Thêm", "rules": ["R-1"], "html": "<p>x</p>"})
        st["places"][0]["rules"] = []
        self.gen(st)  # the generator alone cannot see it: every rule is still on some place
        os.utime(self.I / "review/proto-check.json")
        out = self.concept(ok=False)
        self.assertIn("place extra is in the storyboard but not in the req.md breadboard", out)
        self.assertIn("start: rule R-1 is on this place in the breadboard, not in the storyboard", out)
        # Every place says where it comes from; the first place cites the screen as it is today.
        st["places"].pop()
        st["places"][0]["rules"] = ["R-1"]
        st["places"][0]["source"] = "req.md:13"
        st["places"][1].pop("source")
        self.gen(st)
        os.utime(self.I / "review/proto-check.json")
        out = self.concept(ok=False)
        self.assertIn("start: the first place is the attach point as it is today", out)
        self.assertIn("done: no `source`", out)
        st["places"][0]["source"] = "ref/start.png, req.md:13"
        st["places"][1]["source"] = "req.md:99"
        self.gen(st)
        os.utime(self.I / "review/proto-check.json")
        out = self.concept(ok=False)
        self.assertIn("start source: ref/start.png does not exist", out)
        self.assertIn("done source: req.md:99 is not a line with content", out)
        # The approved intent is frozen; an approval that edits only Status is not a change.
        intent = self.I / "intent.md"
        intent.write_text(intent.read_text(encoding="utf-8").replace("Status: approved at Gate 1", "Status: approved at Gate 1 (PO)"), encoding="utf-8")
        self.assertNotIn("intent.md changed", self.concept(ok=False))
        intent.write_text(intent.read_text(encoding="utf-8") + "A new goal.\n", encoding="utf-8")
        self.assertIn("intent.md changed after Gate 1", self.concept(ok=False))

    def test_review_stamp_covers_place_files_and_last_round(self):
        """A place kept in @places/*.html is covered by the stamp; after the last round a logged fix counts."""
        (self.I / "places").mkdir()
        (self.I / "places/done.html").write_text("<p>OK</p>", encoding="utf-8")
        st = self.story(entry=ENTRY)
        st["places"][1]["html"] = "@places/done.html"
        self.gen(st)
        (self.I / "review").mkdir()
        (self.I / "review/proto-check.json").write_text(json.dumps({"pass": True, "problems": []}), encoding="utf-8")
        self.review("design-r1.md", "PASS")
        self.review("concept-r1.md", "PASS")
        self.concept()
        (self.I / "places/done.html").write_text("<p>Xong rồi</p>", encoding="utf-8")  # layout feedback in a place file
        self.gen(st)
        os.utime(self.I / "review/proto-check.json")
        self.assertIn("concept-r1.md reviewed another version of prototype.html", self.concept(ok=False))
        dec = self.I / "decisions.md"
        dec.write_text("| D-5 | 2026-12-21 | After last review: wording on done · " + self.stamp()[1].split(":", 1)[1].strip() + " |\n", encoding="utf-8")
        self.assertIn("reviewed another version", self.concept(ok=False))  # round 1 is not the last round
        for k in ("design", "concept"):
            for n in (2, 3):
                (self.I / f"review/{k}-r{n}.md").write_text("PASS\nReviewed: req.md 000000000000 · prototype.html 000000000000\n", encoding="utf-8")
        out = self.concept()
        self.assertIn("changed after the last review round, logged in decisions.md", out)

    def test_old_waves_warn_only_after_gate2(self):
        """A wave approved at Gate 2 before req.md had `Built from:` gets warnings; a new wave without it fails."""
        req = self.I / "req.md"
        req.write_text("\n".join(l for l in req.read_text(encoding="utf-8").splitlines() if not l.startswith("Built from")) + "\n", encoding="utf-8")
        self.gen(self.story(entry=ENTRY))
        (self.I / "review").mkdir()
        (self.I / "review/proto-check.json").write_text(json.dumps({"pass": True, "problems": []}), encoding="utf-8")
        self.review("design-r1.md", "PASS")
        self.review("concept-r1.md", "PASS")
        req.write_text(req.read_text(encoding="utf-8").replace("Status: draft, from intent v1", "Status: draft, not approved yet"), encoding="utf-8")
        self.assertIn("no `Built from:", self.concept(ok=False))
        (self.I / "decisions.md").write_text("G-2 · 2026-12-01 · LEAD self-check · review/concept-r1.md PASS\n", encoding="utf-8")
        self.assertIn("- warning: req.md: Header: no `Built from:", self.concept())

    def test_sources_and_breadboard_edge_cases(self):
        req = self.I / "req.md"
        base = req.read_text(encoding="utf-8")
        req.write_text(base.replace("· nguồn: app/list.py:12", "· nguồn: List.tsx:12")
                       .replace("| P1 |", "| **P1** |").replace("| none | discovery.md:2 |", "| none | |")
                       + "- R-3 · While the list is open, the system shall keep it as R-2a and P1 do (vd: 3 rows → 3). · LEAD: simpler\n"
                       + "- R-4 · When asked, the system shall cite req.md:0. · nguồn: req.md:0\n", encoding="utf-8")
        out = self.lint_req(ok=False)
        self.assertNotIn("R-2:", out)  # a file at a repo root is a source
        self.assertIn("Options: P1 has no source", out)  # **P1** is still an option row
        self.assertNotIn("R-3", out)  # identifiers and examples are not numbers the rule sets
        self.assertIn("R-4: req.md:0 is not a line with content", out)
        req.write_text(base.replace("| done · Xong | OK | | R-1 |", "| done · Xong | OK | done (stays) | R-1 |\n| | Lại | start | |"), encoding="utf-8")
        st = self.story(entry=ENTRY)
        st["places"][1]["html"] = "<p>OK</p><button type='button' data-go='start'>Lại</button>"
        self.gen(st)
        (self.I / "storyboard.json").write_text(json.dumps(st, ensure_ascii=False), encoding="utf-8")
        r = subprocess.run([sys.executable, "-I", str(PHASE_A), "lint", "concept", str(self.I)], capture_output=True, text=True, encoding="utf-8")
        self.assertNotIn("leads to", r.stdout)  # continuation row, single quotes, a link to itself
        (self.I / "review").mkdir(exist_ok=True)
        (self.I / "review/proto-check.json").write_text("\ufeff" + json.dumps({"pass": True, "problems": []}), encoding="utf-8")
        (self.I / "storyboard.json").write_text("[]", encoding="utf-8")
        r = subprocess.run([sys.executable, "-I", str(PHASE_A), "lint", "concept", str(self.I)], capture_output=True, text=True, encoding="utf-8")
        self.assertIn("an object with `places`", r.stdout, r.stderr)
        self.assertNotIn("Traceback", r.stderr)
        (self.I / "storyboard.json").write_text("\ufeff" + json.dumps(st, ensure_ascii=False), encoding="utf-8")  # a BOM is read, not a crash
        r = subprocess.run([sys.executable, "-I", str(PHASE_A), "lint", "concept", str(self.I)], capture_output=True, text=True, encoding="utf-8")
        self.assertNotIn("Traceback", r.stderr)


def find_playwright():
    for p in [os.environ.get("PW_PATH"), *(str(d / ".qa/node_modules/playwright") for d in [ROOT_DIR, *ROOT_DIR.parents])]:
        if p and Path(p).is_dir():
            return p
    return None


ROOT_DIR = Path(__file__).resolve().parent
PW = find_playwright() if NODE else None


@unittest.skipUnless(PW, "playwright not found (set PW_PATH)")
class ProtoCheckUX(ProtoGen):
    """proto-check --ux runs the pack's UX rules in every reachable state and reports what it could not decide."""
    test_deterministic_and_complete = test_rejects_what_it_can_check = test_entry_matches_intent = test_lint_concept = None

    def test_ux_rules(self):
        story = self.story()
        story["places"][0]["html"] = ('<div role="dialog"><footer><button type="button" data-go="done">Đồng ý</button>'
                                      '<button type="button" data-static>Hủy</button></footer></div>')
        story["places"][1]["html"] = '<p>Exception: stack trace</p>'
        self.gen(story)
        (self.root / "ux.md").write_text("""| ID | Pattern | Rule | Check | Source |
|---|---|---|---|---|
| UX-1 | Cancel first | x | when `[role=dialog]`: order `button` /Hủy/ < `button` /Đồng ý/ in `[role=dialog] footer` | https://a «x y z» |
| UX-2 | No tech errors | x | none `p` /Exception\\|stack trace/ | unverified |
| UX-3 | Confirm after delete | x | after `button` /^Xóa/: has `[role=dialog]` | https://a «x y z» |
| UX-4 | Icons | x | review: icon set | https://a «x y z» |
| UX-5 | Has a title | x | when `[role=dialog]`: has `.top` | https://a «x y z» |
""", encoding="utf-8")
        r = subprocess.run([NODE, str(SKILL / "scripts/proto-check.mjs"), "--file", str(self.I / "prototype.html"),
                            "--out", str(self.I / "review"), "--ux", str(self.root / "ux.md"), "--no-shots"],
                           capture_output=True, text=True, encoding="utf-8", env={**os.environ, "PW_PATH": PW})
        out = r.stdout + r.stderr
        self.assertEqual(r.returncode, 1, out)
        res = json.loads((self.I / "review/proto-check.json").read_text(encoding="utf-8"))["ux"]
        state = {c["id"]: c["pass"] for c in res["checked"]}
        self.assertFalse(state["UX-1"])           # sourced pattern broken: a problem
        self.assertIn("UX-1 Cancel first", out)
        self.assertIn("~ UX-2", out)               # unverified pattern broken: a warning only
        self.assertEqual(res["notExercised"], ["UX-3"])
        self.assertEqual([x["id"] for x in res["review"]], ["UX-4"])
        self.assertTrue(state["UX-5"])

    def test_logic_runs_in_the_browser(self):
        """A rule with a formula computes from what the reviewer types; proto-check clicks it without console errors."""
        story = self.story(logic="function fwCompute(s) { s.total = (Number(s.qty || 0) * 150000).toLocaleString('vi-VN'); }")
        story["places"][0]["html"] = '<input data-capture="qty" value="1"><button type="button" data-go="done">Tiếp</button>'
        story["places"][1]["html"] = '<p>Tổng: <b data-bind="total"></b></p>'
        self.gen(story)
        js = ("const {chromium}=require(process.env.PW_PATH);(async()=>{const b=await chromium.launch();const p=await b.newPage();"
              f"await p.goto('file://{(self.I / 'prototype.html').as_posix()}');await p.fill('input','3');await p.click('text=Tiếp');"
              "console.log(await p.textContent('b[data-bind=total]'));await b.close();})()")
        r = subprocess.run([NODE, "-e", js], capture_output=True, text=True, encoding="utf-8", env={**os.environ, "PW_PATH": PW})
        self.assertIn("450.000", r.stdout, r.stderr)
        r = subprocess.run([NODE, str(SKILL / "scripts/proto-check.mjs"), "--file", str(self.I / "prototype.html"),
                            "--out", str(self.I / "review")],
                           capture_output=True, text=True, encoding="utf-8", env={**os.environ, "PW_PATH": PW})
        self.assertNotIn("console", (r.stdout + r.stderr).lower())

    def test_blank_render_fails(self):
        """A place whose content is hidden at 390 px (e.g. a fixed layer with no height) fails; visible places pass."""
        story = self.story()
        story["places"][1]["html"] = ('<style>@media (max-width:600px){.hide-sm{visibility:hidden}}</style>'
                                      '<div class="hide-sm"><p>Kết quả đối chiếu bảng lương của đơn vị</p></div>')
        self.gen(story)
        r = subprocess.run([NODE, str(SKILL / "scripts/proto-check.mjs"), "--file", str(self.I / "prototype.html"),
                            "--out", str(self.I / "review")],
                           capture_output=True, text=True, encoding="utf-8", env={**os.environ, "PW_PATH": PW})
        out = r.stdout + r.stderr
        self.assertEqual(r.returncode, 1, out)
        first, second = story["places"][0]["id"], story["places"][1]["id"]
        self.assertIn(f"{second}: renders blank at 390 px", out)
        self.assertNotIn(f"{second}: renders blank at 1440 px", out)
        self.assertNotIn(f"{first}: renders blank", out)
        # --no-shots skips the files, not the layout checks.
        r = subprocess.run([NODE, str(SKILL / "scripts/proto-check.mjs"), "--file", str(self.I / "prototype.html"),
                            "--out", str(self.I / "review"), "--no-shots"],
                           capture_output=True, text=True, encoding="utf-8", env={**os.environ, "PW_PATH": PW})
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        self.assertIn(f"{second}: renders blank at 390 px", r.stdout + r.stderr)


PHASE_A = SKILL / "scripts/phase-a.py"
RAW = "Help a first-time user import their payroll spreadsheet.\n"
LESSONS = """| Date | Lesson | Source |
|---|---|---|
| 2026-01-01 | A first-time user starts at the welcome checklist, not the payroll screen. | https://help.example/start |
| 2026-01-01 | Exports go through the report menu. | https://help.example/report |
"""
DISCOVERY_OK = """# Discovery: x
Pack: {pack} · Help sites searched: help.example

## Person and moment
- Who: a first-time user · Moment: first use · Source: raw.md:1

## Attach candidates
| ID | Where | System · owner | Fits | Already does | Source |
|---|---|---|---|---|---|
| C-1 | Welcome checklist | app · us | yes | lists setup steps | https://help.example/start |
| C-2 | Payroll screen | app · us | no: routine use | edits a sheet | https://help.example/payroll |

## Pack lessons
| Lesson | Verdict |
|---|---|
| lessons.md:3 | applies: start at the checklist |

## Unknown log
- U-1 · Which sheets? · 1 request: not said · 2 code: importer.py · 3 web: "import payroll" → https://help.example/import · 4 app: n/a: no login · 5 decisions/pack: none → open
"""
INTENT_OK = """# Intent: Import payroll
Status: draft v1

## Vấn đề
A first-time user rebuilds the sheet by hand.

## Hành trình
| Bước | Nội dung | Nguồn |
|---|---|---|
| Điểm vào | Welcome checklist (C-1) | discovery.md |

## Câu hỏi mở
- Q-1 · Which sheets first? · căn cứ: the request names none · U-1
  - (Đề xuất) Three real files → closest to need · needs files
  - One common sheet → faster · may miss others
  - Trạng thái: open · owner PO
"""


class PhaseA(unittest.TestCase):
    """phase-a.py: Phase A1-A4 and the pack checked by script; generic fixtures, no product data."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.pack = self.root / "pack"
        self.pack.mkdir()
        (self.pack / "README.md").write_text("# Example\n- Help sites: https://help.example/\n", encoding="utf-8")
        (self.pack / "lessons.md").write_text(LESSONS, encoding="utf-8")
        self.I = self.root / "I"
        self.I.mkdir()
        (self.I / "raw.md").write_text(RAW, encoding="utf-8")
        (self.I / "discovery.md").write_text(DISCOVERY_OK.format(pack=self.pack), encoding="utf-8")
        (self.I / "intent.md").write_text(INTENT_OK, encoding="utf-8")

    def run_(self, *args, ok=True):
        r = subprocess.run([sys.executable, "-I", str(PHASE_A), *args], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        return r.stdout

    def edit(self, name, old, new):
        p = self.I / name
        p.write_text(p.read_text(encoding="utf-8").replace(old, new), encoding="utf-8")

    def test_good_files_pass(self):
        self.run_("lint", "discovery", str(self.I))
        self.run_("lint", "intent", str(self.I))
        self.run_("lint", "pack", str(self.pack))

    def test_discovery_failures(self):
        self.edit("discovery.md", "| lessons.md:3 | applies: start at the checklist |\n", "")
        self.edit("discovery.md", "4 app: n/a: no login", "4 app: n/a")
        self.edit("discovery.md", "- Who: a first-time user · Moment: first use", "- Who: someone")
        out = self.run_("lint", "discovery", str(self.I), ok=False)
        for want in ("lessons.md:3 shares terms", "U-1: rung 4", "Person and moment"):
            self.assertIn(want, out)

    def test_intent_entry_and_questions(self):
        self.edit("intent.md", "Welcome checklist (C-1)", "Payroll screen (C-2)")
        self.edit("intent.md", "  - (Đề xuất) Three real files", "  - Three real files")
        self.edit("intent.md", "Status: draft v1", "Status: draft v1\nVersion: 1 · Wave: x · Request: raw.md")
        out = self.run_("lint", "intent", str(self.I), ok=False)
        for want in ("entry is not C-1", "exactly one option", "Header"):
            self.assertIn(want, out)
        self.edit("intent.md", "Payroll screen (C-2)", "Payroll screen (C-2, not C-1: the checklist cannot open files)")
        self.assertNotIn("entry is not C-1", self.run_("lint", "intent", str(self.I), ok=False))

    def test_pack_sources(self):
        (self.pack / "lessons.md").write_text(LESSONS + "| 2026-01-02 | Agent note | `CX:notes.md` |\n", encoding="utf-8")
        self.assertIn("lessons.md:5: no primary source", self.run_("lint", "pack", str(self.pack), ok=False))

    GROUPED = """# Example lessons

## Start
Summary: where a first-time user begins.
| Date | Lesson | Source |
|---|---|---|
| 2026-06-01 | A first-time user opens the app → start at the welcome checklist, not the payroll screen | `docs/start.md` |
| 2026-01-01 | Old export path → exports go through the report menu | `docs/gone.md` |

## Reports
| Date | Lesson | Source |
|---|---|---|
| 2026-06-01 | Totals match but lines may not, because one raise and one cut of the same person cancel out in the total, so compare every line too | https://help.example/report |
| 2026-06-01 | A first-time user opens the app → start at the welcome checklist first | https://help.example/start |
"""

    def grouped(self):
        (self.pack / "lessons.md").write_text(self.GROUPED, encoding="utf-8")
        repo = self.root / "repo"
        (repo / "docs").mkdir(parents=True)
        (repo / "docs/start.md").write_text("start\n", encoding="utf-8")
        return repo

    def test_lessons_lint_keeps_them_short_and_current(self):
        repo = self.grouped()
        out = self.run_("lint", "pack", str(self.pack), "--repo", str(repo), "--today", "2026-07-15")  # warnings never fail the lint
        for want in ("group 'Reports' has no `Summary:`", "lessons.md:13: write it as",
                     "lessons.md:8: not confirmed for 195 days", "lessons.md:7 and :14 say much the same",
                     "lessons.md:8: source docs/gone.md is gone", "PASS ("):
            self.assertIn(want, out)
        self.assertNotIn("lessons.md:7: not confirmed", out)
        self.assertNotIn("docs/start.md is gone", out)
        (self.pack / "lessons.md").write_text(self.GROUPED.replace("so compare every line too", "so compare every line too" + " x" * 40), encoding="utf-8")
        self.assertRegex(self.run_("lint", "pack", str(self.pack), "--today", "2026-07-15"), r"lessons\.md:13: 2\d\d characters, cap 200")

    def test_lessons_show_reads_summaries_and_matches_only(self):
        self.grouped()
        out = self.run_("lessons", str(self.pack), "--request", str(self.I / "raw.md"))
        self.assertIn("## Start (2) · where a first-time user begins.", out)
        self.assertNotIn("lessons.md:8 ·", out.split("Lessons sharing")[0])  # a summarised group is not listed row by row
        self.assertIn("lessons.md:13 · Totals match", out.split("Lessons sharing")[0])  # a group without summary is
        self.assertIn("- lessons.md:7 · A first-time user opens the app", out.split("Lessons sharing")[1])

    def test_lessons_apply_confirms_and_archives(self):
        self.grouped()
        disc = DISCOVERY_OK.format(pack=self.pack).replace(
            "| lessons.md:3 | applies: start at the checklist |",
            "| lessons.md:7 | applies: start at the checklist |\n| lessons.md:14 | outdated: the checklist was removed, https://help.example/new |")
        (self.I / "discovery.md").write_text(disc, encoding="utf-8")
        out = self.run_("lessons", "apply", str(self.I), "--wave", "w1", "--today", "2026-07-15")
        for want in ("confirmed: lessons.md:7", "archived: lessons.md:14", "archived: lessons.md:8 (2026-07-15 w1 · not confirmed since 2026-01-01)"):
            self.assertIn(want, out)
        les = (self.pack / "lessons.md").read_text(encoding="utf-8")
        self.assertIn("| Date | Lesson | Confirmed | Source |", les)
        self.assertIn("| 2026-07-15 w1 | `docs/start.md` |", les)
        self.assertNotIn("Old export path", les)
        self.assertNotIn("welcome checklist first", les)
        arc = (self.pack / "lessons-archive.md").read_text(encoding="utf-8")
        self.assertIn("Reports · 2026-07-15 w1 · outdated: the checklist was removed, https://help.example/new", arc)
        # a later lint reads the stamped date: no stale warning for the confirmed lesson
        self.assertNotIn("not confirmed", self.run_("lint", "pack", str(self.pack), "--today", "2026-08-01"))
        # discovery refers to the old line numbers now: close refuses instead of stamping the wrong row
        self.assertIn("not a lesson row now", self.run_("lessons", "apply", str(self.I), "--today", "2026-07-15", ok=False))

    def test_outdated_needs_a_source(self):
        self.edit("discovery.md", "| lessons.md:3 | applies: start at the checklist |", "| lessons.md:3 | outdated: I think it changed |")
        self.assertIn("`outdated` without a source", self.run_("lint", "discovery", str(self.I), ok=False))

    def test_pack_quotes_are_checked(self):
        """A made-up quote, a quote at the wrong lines and a ux.md row without quote or check all fail."""
        repo = self.root / "repo"
        (repo / "app").mkdir(parents=True)
        (repo / "app/dialog.ts").write_text("// one\n// two\nconst cancelFirst = 'Cancel comes before OK in every dialog';\n", encoding="utf-8")
        (self.pack / "ux.md").write_text("""| ID | Pattern | Rule | Where | Check | Source |
|---|---|---|---|---|---|
| UX-1 | Cancel first | x | dialogs | review: order | `app/dialog.ts:3` «Cancel comes before OK» |
| UX-2 | Made up | x | dialogs | review: x | `app/dialog.ts:3` «OK comes before Cancel» |
| UX-3 | Wrong lines | x | dialogs | review: x | `app/dialog.ts:40-41` «Cancel comes before OK» |
| UX-4 | No quote | x | dialogs | review: x | `app/dialog.ts:3` |
| X-5 | No ID | x | dialogs | maybe | unverified |
""", encoding="utf-8")
        out = self.run_("lint", "pack", str(self.pack), "--verify", "--repo", str(repo), "--offline", ok=False)
        self.assertIn("1 quote(s) found", out)
        self.assertIn("ux.md:4: quote «OK comes before Cancel» not found", out)
        self.assertIn("at line 3, not at 40-41", out)
        self.assertIn("ux.md:6: primary source without a «verbatim quote»", out)
        self.assertIn("ux.md:7: first cell must be the pattern ID", out)
        self.assertIn("ux.md:7: Check cell needs", out)
        self.assertNotIn("ux.md:3", out)

    def test_card_has_options_and_no_ids(self):
        out = self.run_("card", str(self.I))
        self.assertIn("Three real files (Recommended) →", out)
        self.assertIn("One common sheet →", out)
        for internal in ("Q-1", "U-1", "C-1"):
            self.assertNotIn(internal, out)


class Layout(unittest.TestCase):
    """5.3: a new wave gets the folder layout (layout.json); a wave started before keeps its flat files."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        subprocess.run(["git", "init", "-q", str(self.root)], check=True)

    def run_(self, *cmd, ok=True):
        r = subprocess.run([*cmd], cwd=self.root, capture_output=True, text=True, encoding="utf-8", timeout=20)
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        return r.stdout + r.stderr

    def test_new_wave_folders_paths_and_stray_files(self):
        brief = SKILL.parent / "task-brief" / "scripts" / "brief.py"
        self.run_(sys.executable, "-I", str(brief), "init", "demo", "--root", str(self.root))
        w = self.root / ".wave" / "demo"
        self.assertEqual((w / "LAYOUT").read_text().strip(), "2")
        self.assertTrue((w / "intent" / "raw.md").is_file())
        self.run_("bash", str(SKILL / "scripts" / "wave-init.sh"), "demo", str(self.root))
        for d in ("plan/plan.md", "build/inbox/lead.md", "work/scratch", "evidence/review", "build/design/ref"):
            self.assertTrue((w / d).exists(), d)
        self.assertFalse((w / "spec.md").exists())
        self.assertFalse((self.root / "design").exists())
        out = self.run_(sys.executable, "-I", str(CLI), "paths", "demo")
        self.assertIn("W/plan/plan.md", out)
        self.assertNotIn("stray", out)
        (w / "diag2.mjs").write_text("x")
        (w / "evidence" / "notes.txt").write_text("x")
        out = self.run_(sys.executable, "-I", str(CLI), "paths", "demo")
        self.assertIn("W/diag2.mjs", out)
        self.assertIn("W/evidence/notes.txt", out)

    def test_index_reads_the_formats_reviewers_write(self):
        """Why a round was refused, from each report format; a pass and a minor item give no reason."""
        import importlib.machinery, importlib.util
        path = str(CLI)
        loader = importlib.machinery.SourceFileLoader("wave_cli", path)
        mod = importlib.util.module_from_spec(importlib.util.spec_from_loader("wave_cli", loader))
        loader.exec_module(mod)
        for text, want in (
            ("| A1 | same | s:1 | - |\n| R-2 | narrowed | spec.md:9 | the limit case is gone |\n", ["R-2 narrowed: the limit case is gone"]),
            ("| + | invented | plan.md:4 | a retry button |\n", ["+ invented: a retry button"]),
            ("| 1 | minor | a.md:1 | typo | x |\n| 2 | blocker | a.md:2 | no owner | x |\n", ["no owner"]),
            ("| 1 | major | a.md:2 | weak rule | x |\n", ["weak rule"]),
            ("1. blocker · intent.md:7 — contradicts the brief\n2. minor · x — y\n", ["intent.md:7 — contradicts the brief"]),
            ("## Blockers (≤5)\n### B1 · **No rollback**\n- Problem: x\n### B2 · No backup\n## Notes\n- n\n", ["B1 · No rollback", "B2 · No backup"]),
            ("## Criteria\nAC-1 | MET | ok\nAC-2 | MISSING | fee not shown\n## Gaps\n- none\n", ["AC-2 MISSING: fee not shown"]),
            ("## Gaps (priority order)\n1. P1 · b-api · old invoice changed\n2. P2 · b-ui · spacing\n", ["P1 · b-api · old invoice changed"]),
            ("## Findings\n### Major\n- sort is not stable\n### Minor\n", ["sort is not stable"]),
            ("## Blockers\n- none\n", []),
        ):
            self.assertEqual(mod.round_reasons(text), want, text)
        for text, want in (("**Verdict:** PASS", "PASS"), ("Verdict: REVISE\n\nVerdict: PASS\n", "PASS"), ("## Verdict: GAPS", "GAPS"), ("notes", "")):
            self.assertEqual(mod.round_verdict(text), want)

    def test_old_wave_keeps_flat_files(self):
        w = self.root / ".wave" / "old"
        w.mkdir(parents=True)
        (w / "task.md").write_text("# Task\n")
        (w / "raw.md").write_text("x")
        self.run_("bash", str(SKILL / "scripts" / "wave-init.sh"), "old", str(self.root))
        self.assertFalse((w / "LAYOUT").exists())
        self.assertTrue((w / "spec.md").is_file() and (w / "review").is_dir())
        out = self.run_(sys.executable, "-I", str(CLI), "paths", "old")
        self.assertIn("Layout 1", out)
        self.assertIn("W/spec.md", out)

    def test_end_to_end_both_layouts(self):
        """One wave through every step, in both layouts (5.3 audit: verify and close broke in layout 2):
        brief → init → plan → tasks → behaviour spec → check-spec → plan check (when needed) → test cases designed,
        linted and reviewed → start → build → code review → stage smoke → verify → final test run → close."""
        try:
            import yaml  # noqa: F401
        except ImportError:
            self.skipTest("PyYAML is not installed for this Python")
        for lay in ("1", "2"):
            with self.subTest(layout=lay):
                root = self.root / f"e2e{lay}"
                root.mkdir()
                git = lambda *a: subprocess.run(["git", "-c", "user.email=a@b", "-c", "user.name=t", *a], cwd=root, check=True, capture_output=True)
                git("init", "-q", ".")
                (root / "items.py").write_text("items=[2,1]\n")
                git("add", "-A"); git("commit", "-qm", "init")

                def sh(*cmd, ok=True):
                    r = subprocess.run([str(c) for c in cmd], cwd=root, capture_output=True, text=True, encoding="utf-8", timeout=60)
                    self.assertEqual(r.returncode == 0, ok, f"{cmd[2:4]}: " + r.stdout + r.stderr)
                    return r.stdout.strip() if ok else (r.stdout + r.stderr).strip()
                wave = lambda *a, ok=True: sh(sys.executable, "-I", CLI, a[0], "demo", *a[1:], ok=ok)
                qa = lambda *a, ok=True: sh(sys.executable, "-I", SKILL.parent / "acceptance-testing/scripts/qa.py", a[0], "demo", *a[1:], ok=ok)
                W = root / ".wave" / "demo"
                Q = root / ".qa" / "demo"

                def qa_pass(rid, *build):
                    qa("start", "--run", rid, *build)
                    (Q / "runs" / rid).mkdir(parents=True, exist_ok=True)
                    (Q / "runs" / rid / "manual.yml").write_text(json.dumps(
                        [dict(tc=c["id"], viewport="desktop", status="pass", evidence=["shot.png"]) for c in cases]))
                    qa("collect", "--run", rid)
                if lay == "2":
                    sh(sys.executable, "-I", SKILL.parent / "task-brief/scripts/brief.py", "init", "demo", "--root", root)
                else:
                    W.mkdir(parents=True); (W / "task.md").write_text("# placeholder\n"); (W / "raw.md").write_text("x\n")
                sh("bash", SKILL / "scripts/wave-init.sh", "demo", root)
                lay_ = json.loads((SKILL / "layout.json").read_text())[lay]
                p = lambda k: W / lay_[k]
                (W / "task.md").write_text(BRIEF)
                p("raw").write_text("Preserve item order\n")
                with p("plan").open("a") as f:
                    f.write("\nAC-1 | The items shall preserve order | verify: python3 -I check_order.py | S1 | P0\n")
                wave("init"); wave("plan", "S1", "--ac", "AC-1"); wave("assign", "S1", "b-api", "items.py")
                if lay == "2":
                    self.assertIn("no task list", wave("check-spec", ok=False))
                    p("tasks").write_text("# Tasks\n- [ ] T001 [S1] Keep the order in `items.py`\n")
                    # Phase A ran: the approved req.md needs its behaviour spec before the build (spec-phase.md)
                    p("req").parent.mkdir(parents=True, exist_ok=True)
                    p("req").write_text("# Concept & requirement: order\n\n## Quy tắc (EARS)\n"
                                        "- R-1 · When the list is saved, the system shall keep the order. · nguồn: raw.md:1\n")
                    p("prototype").write_text("<html>order</html>\n")
                    out = wave("check-spec", ok=False)
                    self.assertIn("spec.md is missing", out)
                    pa = importlib.util.spec_from_file_location("pa_e2e", PHASE_A)
                    m = importlib.util.module_from_spec(pa)
                    pa.loader.exec_module(m)
                    p("spec").parent.mkdir(parents=True, exist_ok=True)
                    p("spec").write_text(f"# Spec: order\nBuilt from: req.md {m.fingerprint(p('req'))} · prototype.html {m.fingerprint(p('prototype'))}\n"
                                         "Domain: items · base: new\n\n## Quy tắc\n\n"
                                         "### R-1 · When the list is saved, the system shall keep the order. · nguồn: req.md:4\n"
                                         "- Kịch bản: Cho danh sách 2,1, khi lưu, thì vẫn thấy 2,1\n- Kiểm: AC-1 · unit\n")
                    (p("checklists")).mkdir(parents=True, exist_ok=True)
                    (p("checklists") / "requirements.md").write_text("- [x] CHK-1 · Is the saved order stated? [Clarity] [spec.md:8] → yes\n")
                if lay == "2":  # a shared contract in the plan: solo needs the plan check before the build
                    with p("plan").open("a") as f:
                        f.write("\n## Contracts\n- items.py `items` keeps the saved order (read by the report)\n")
                chain = wave("check-spec")
                if lay == "2":
                    # the intent check: spec and plan say what task.md and the approved req.md say, nothing more
                    self.assertIn("no W/evidence/review/fidelity-r<n>.md", wave("start", "S1", ok=False))
                    line = re.search(r"^(Chain: .*?)  \(the intent check", chain, re.M).group(1)
                    fid = p("review") / "fidelity-r1.md"
                    fid.write_text(f"| A1 | same | spec.md:5 | - |\n| R-1 | widened | plan.md:9 | adds a sort option |\n{line}\nVerdict: PASS\n")
                    self.assertIn("PASS with R-1 widened", wave("start", "S1", ok=False))
                    fid.write_text(f"| A1 | same | spec.md:5 | - |\n{line}\nVerdict: PASS\n")
                    self.assertIn("no row for R-1", wave("start", "S1", ok=False))
                    rows = "| A1 | same | spec.md:5 | - |\n| R-1 | same | spec.md:9 | - |\n"
                    gap = "| G1 | R-1 | plan.md:12 | Wrong build: the order resets on reload and the check still passes | reload, then check |\n"
                    def refused(text):
                        fid.write_text(f"{rows}{text}")
                        return wave("start", "S1", ok=False)
                    self.assertIn("is major, which this check does not use", refused(f"| 1 | major | plan.md:12 | weak | x |\n{line}\nVerdict: PASS\n"))
                    self.assertIn("PASS with finding #1 blocker", refused(f"| 1 | blocker | plan.md:12 | no check | x |\n{line}\nVerdict: PASS\n"))
                    self.assertIn("the rule gives PASS", refused(f"{gap}{line}\nVerdict: REVISE\n"))
                    # a gap and a minor finding do not hold the build: the gap is a hint for the test cases
                    # the review index: written even when start is refused, it names the open finding
                    index = W / lay_["index"]
                    self.assertIn("open in r1", refused(f"| 1 | blocker | plan.md:12 | no check \\| refusal | x |\n{line}\nVerdict: REVISE\n") and index.read_text(encoding="utf-8"))
                    (p("review") / "fidelity-r2.md").write_text(f"{rows}{line}\nVerdict: PASS\n")
                    out = wave("retro")  # a refused round followed by another one is an event of the wave
                    self.assertIn("Intent check: spec and plan round 2 after a refusal | | | | evidence/review/fidelity-r1.md", (W / "retro.md").read_text(encoding="utf-8"))
                    (W / "retro.md").unlink(); (p("review") / "fidelity-r2.md").unlink()
                    fid.write_text(f"{rows}| 1 | minor | plan.md:3 | summary misses A2 | add it |\n{gap}{line}\nVerdict: PASS\n")
                    self.assertIn("Plan check needed (shared contracts in the plan)", wave("start", "S1", ok=False))
                    (p("review") / "plan-r1.md").write_text("# Plan review\n## Verdict: APPROVE\n")
                wave("start", "S1"); wave("mission", "S1", "b-api")
                # the test cases are designed from the plan while the build runs
                # test cases: from task.md, the plan's ACs and (layout 2) every scenario of spec/spec.md
                qa("init", "--wave", "demo")
                basis = [dict(id="AC-1", kind="ac", text="The items shall preserve order", priority="P0", negative="n/a: fixture")]
                cases = [dict(id="TC-W-001", title="Saved order is kept", covers=["AC-1"], type="functional", priority="P0",
                              surface="web", steps=["Save the list 2,1"], expected=["ui: the list shows 2,1"],
                              automation="manual: fixture", status="ready", viewports=["desktop"], stage="S1",
                              preconditions=["Logged in as the list owner", "The list holds 2,1"])]
                if lay == "2":
                    basis.append(dict(id="R-1", kind="spec", text="When the list is saved, the system shall keep the order", priority="P1"))
                    cases[0]["covers"].append("R-1")
                doc = dict(slug="demo", wave="demo", feature="order", basis=basis, cases=cases, surfaces=["web"], viewports=["desktop"])
                (Q / "testcases.yml").write_text(json.dumps(doc), encoding="utf-8")
                (Q / "shot.png").write_bytes(png())
                qa("lint")
                self.assertIn("TỰ SINH", (Q / "testcases.md").read_text(encoding="utf-8"))  # the map a person reads
                cases_line = re.search(r"^Cases: (\w{12})", qa("lint"), re.M).group(1)
                (Q / "reviews").mkdir(exist_ok=True)
                (Q / "reviews/review-r1.md").write_text(f"Cases cover AC-1 and every scenario.\nCases: {'0' * 12}\n## Verdict: APPROVE\n")
                g = json.loads(qa("status", "--json"))["design"]
                self.assertEqual((g["approved"], g["reviewed"]), (True, False))  # an APPROVE of another set of cases does not count
                if lay == "2":  # a draft is not in the chain yet: the designer edits it freely
                    self.assertIn("once reviewed", wave("trace"))
                (Q / "reviews/review-r1.md").write_text(f"Cases cover AC-1 and every scenario.\nCases: {cases_line}\n## Verdict: APPROVE\n")
                (root / "items.py").write_text("items=[2,1]  # kept\n")
                for k in ("progress", "handoff", "review", "checks", "audit"):
                    p(k).mkdir(parents=True, exist_ok=True)
                (p("progress") / "S1-b-api.md").write_text("- [x] T001 [AC-1] items.py — keep order\n")
                (p("handoff") / "b-api.md").write_text("RED: AC-1 python3 -I check_order.py → exit 1\n")
                if lay == "2":  # the trace chain: a change during the build reaches every file below it, with its reason
                    log = W / lay_["trace"]
                    self.assertIn("baseline at the first wave start", log.read_text(encoding="utf-8"))
                    with p("plan").open("a") as f:
                        f.write("- 2026-12-21 · AC-1 checks the saved order, not the shown one · review note · AC-1\n")
                    self.assertIn("W/plan/plan.md changed with no logged reason", wave("close", ok=False))
                    self.assertIn("Stamp the files above first", wave("trace", "tasks", "--reason", "tasks follow the new plan", ok=False))
                    self.assertIn("--reason", wave("trace", "plan", "--reason", "short", ok=False))
                    wave("trace", "plan", "--reason", "Clarified what AC-1 checks after the code review", "--ids", "AC-1")
                    out = wave("trace")
                    self.assertIn("W/plan/plan.md changed after W/plan/tasks.md was built from it", out)
                    self.assertIn("did not: update it", wave("trace", "tasks", "--reason", "tasks follow the new plan", ok=False))
                    wave("trace", "tasks", "--reason", "No task depends on the clarified wording", "--no-change")
                    self.assertIn("changed after .qa/demo/testcases.yml", wave("close", ok=False))
                    wave("trace", "testcases", "--reason", "TC-W-001 already checks the saved order", "--no-change", "--ids", "TC-W-001")
                    self.assertIn("reviewed another version of plan.md", wave("close", ok=False))  # the change gets an intent check too
                    line = re.search(r"^(Chain: .*?)  \(the intent check", wave("check-spec"), re.M).group(1)
                    (p("review") / "fidelity-r2.md").write_text(f"| A1 | same | plan.md:20 | - |\n| R-1 | same | spec.md:9 | - |\n{line}\nVerdict: PASS\n")
                    text = log.read_text(encoding="utf-8")
                    self.assertEqual(text.count("· why: "), 3)
                    self.assertIn("W/plan/plan.md · updated · after: its own edit · why: Clarified what AC-1 checks", text)
                    self.assertIn(".qa/demo/testcases.yml · no change needed · after: W/plan/plan.md", text)
                    self.assertTrue(any(e[1].startswith("trace plan") for e in json.loads((W / "wave.json").read_text())["events"]))
                sig = wave("snapshot", "S1", "--env", "runtime-v1").splitlines()[-1].strip()
                (p("review") / "code-S1.md").write_text(f"Snapshot: {sig}\nNo defects found.\nVerdict: PASS\n")
                (p("checks") / "ci").write_text(f"Snapshot: {sig}\nResult: PASS\n")
                (p("checks") / "p0").write_text(f"Snapshot: {sig}\nLevel: E3\nData: order list 2,1 from the dev database\nOrder kept 2,1\nResult: PASS\n")
                (p("audit") / "one").write_text(f"Snapshot: {sig}\nAC-1 | MET | fixture\n## Verdict: PASS\n")
                verify = ("verify", "S1", "--env", "runtime-v1", "--snapshot", sig, "--ci", f"{lay_['checks']}/ci",
                          "--p0", f"{lay_['checks']}/p0", "--audit", f"{lay_['audit']}/one")
                self.assertIn("stage smoke", wave(*verify, ok=False))
                qa_pass("smoke-S1")  # the stage's P0 cases, run by the auditor
                wave(*verify)
                wave("accept", "S1", "--quote", "fixture accepted")
                a = W / "ASKS.md"; a.write_text(a.read_text().replace("· open · brief: AC-1", f"· done · {lay_['audit']}/one"))
                self.assertIn("registered for this build", wave("close", ok=False))  # the stage smoke is not the final run
                qa_pass("final", "--build-id", wave("build-id"))  # every ready case on the delivered build
                qa("report")
                if lay == "2":
                    (p("scratch") / "notes.md").write_text("x")
                    (W / "diag.mjs").write_text("x")
                    (p("scratch") / "probe.mjs").write_text("x")
                    (p("audit") / "node_modules").mkdir()
                    (p("storyboard")).write_text('{"logic": "@logic.js", "places": []}')
                    (p("storyboard").parent / "logic.js").write_text("function fwCompute(s) {}")
                    out = wave("close", ok=False)
                    for bad in ("diag.mjs", "work/scratch/probe.mjs", "evidence/audit/node_modules/"):
                        self.assertIn(bad, out)
                    self.assertNotIn("concept/logic.js", out)  # an input of the prototype generator
                    self.assertIn(".qa/demo/probes/<owner>/", out)
                    (W / "diag.mjs").unlink(); (p("scratch") / "probe.mjs").unlink(); (p("audit") / "node_modules").rmdir()
                    probes = root / ".qa" / "demo" / "probes" / "verify-S1"
                    probes.mkdir(parents=True)
                    (probes / "check.spec.ts").write_text("x")
                    (root / ".qa" / "loose.mjs").write_text("x")
                    self.assertIn("Loose scripts at the .qa root: loose.mjs", wave("close", ok=False))
                    (root / ".qa" / "loose.mjs").unlink()
                    (root / ".qa" / "playwright.config.ts").write_text("x")
                if lay == "2":
                    index.write_text("edited by hand")
                out = wave("close")
                if lay == "2":  # a later agent finds the round that counts without opening every report
                    text = index.read_text(encoding="utf-8")
                    row = next(x for x in text.splitlines() if x.startswith("| Intent check"))
                    self.assertIn("| 2 | [fidelity-r2.md](review/fidelity-r2.md) | PASS | yes | r1 passed; checked again later |", row)
                    self.assertIn("| Code review S1 | 1 | [code-S1.md](review/code-S1.md) | PASS | yes: the verified build | - |", text)
                    self.assertIn("| Test cases | 1 |", text)
                    self.assertIn("W/evidence/INDEX.md names the round that counts", (W / "report.md").read_text(encoding="utf-8"))
                    self.assertNotIn("edited by hand", text)  # generated: a hand edit does not survive
                else:
                    self.assertFalse((W / "evidence" / "INDEX.md").exists())
                self.assertEqual(lay == "2", not p("scratch").exists())
                if lay == "2":
                    self.assertFalse((root / ".qa" / "demo" / "probes").exists())
                    self.assertIn("Removed .qa/demo/probes/ (1 throwaway file(s))", out)
                if lay == "2":  # the approved rule and its scenario joined the living spec
                    living = (root / "docs/specs/items/spec.md").read_text(encoding="utf-8")
                    self.assertIn("items-1 · When the list is saved, the system shall keep the order.", living)
                    self.assertIn("Kịch bản: Cho danh sách 2,1", living)
                    self.assertNotIn("Kiểm:", living)


if __name__ == "__main__":
    unittest.main()
