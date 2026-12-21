"""Run with python3 -I evals/test_wave.py. Uses only disposable project folders."""

import ast
import json
import os
import struct
import subprocess
import sys
import tempfile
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
Route: feature-wave · Tier: S · Destructive: no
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

    def cli(self, cmd, *args, ok=True, cwd=None, env=None):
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
        """Reviewers cite the build they reviewed (`Snapshot:`); rounds already stamped keep their build."""
        for f in [*(self.w / "review").glob(f"code-{sid}*.md"), *(self.w / "review").glob(f"security-{sid}*.md"),
                  *(self.w / "evidence").glob(f"perf-{sid}*")]:
            text = f.read_text(encoding="utf-8")
            if "Snapshot:" not in text:
                f.write_text(f"Snapshot: {sig}\n" + text, encoding="utf-8")

    def proof(self, ok=True):
        if not any((self.w / "tasks").glob("*.md")):
            self.build_notes()
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        self.stamp(sig)
        (self.w / "evidence/ci").write_text(f"Snapshot: {sig}\nResult: PASS\n")
        (self.w / "evidence/p0").write_text(f"Snapshot: {sig}\nLevel: E3\nData: order list 2,1 from the dev database\nOrder kept 2,1\nResult: PASS\n")
        (self.w / "audit/one").write_text(f"Snapshot: {sig}\nAC-1 | MET | fixture\n## Verdict: PASS\n")
        self.cli(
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
        self.cli("assign", "S1", "b-other", "x.py", ok=False)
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
        self.assertIn("running", self.cli("status"))
        self.proof(ok=False)  # the S fast lane starts at init; verify checks the spec written since
        self.spec_ac()
        self.proof()
        self.accept()
        self.cli("close")

    def test_team_and_budget(self):
        p = self.w / "task.md"
        p.write_text(BRIEF.replace("Tier: S", "Tier: M").replace("USER:", "LEAD:"))
        self.cli("init", ok=False)
        p.write_text(BRIEF.replace("Tier: S", "Tier: M"))
        self.init()
        self.cli("assign", "S1", "b-ui", "client.py")
        self.cli("assign", "S1", "b-extra", "extra.py", ok=False)
        self.cli("start", "S1")
        self.hook(0, owner="b-ui")

    def test_full(self):
        (self.w / "task.md").write_text(
            BRIEF.replace("Tier: S · Destructive: no", "Tier: L · Destructive: yes")
        )
        self.init()
        self.cli("start", "S1", ok=False)
        self.cli("consent", "--quote", "fixture consent")
        self.cli("start", "S1")
        self.proof()
        self.accept()
        self.assertIn("Need acceptance report", self.cli("close", ok=False))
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
            BRIEF.replace("feature-wave · Tier: S", "direct · Tier: direct")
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
        text = BRIEF.replace("Tier: S", "Tier: " + tier).replace(
            'USER: "test fixture approval"', "LEAD auto: " + tier
        )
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
            r = subprocess.run([sys.executable, "-I", cli, *args], cwd=self.root, capture_output=True, text=True, encoding="utf-8", timeout=10)
            self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
            return r.stdout + r.stderr

        self.assertIn("plan check", run("init", SLUG, ok=False))
        (self.w / "review").mkdir()
        (self.w / "review/plan-r1.md").write_text("# Plan review\n## Verdict: APPROVE\n")
        (self.w / "GATES.md").write_text("| Plan check | approved | wave-critic | review/plan-r1.md | 2026-12-19 |\n")
        (self.w / "spec.md").write_text("# Spec\n## Change log — time · change · why\n", encoding="utf-8")
        self.spec_ac()
        out = run("check-spec", SLUG)  # before init: the spec is checked before the plan check
        self.assertIn("Spec check: PASS", out)
        self.assertIn("Spec: <sha256>", run("init", SLUG, ok=False))  # the plan review must name the spec it approved
        sha = out.split("Spec: ")[1].split()[0]
        (self.w / "review/plan-r1.md").write_text(f"# Plan review\nSpec: {sha}\n## Verdict: APPROVE\n")
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("AC-1 note: edited after the plan review, before init\n")
        self.assertIn("changed after the plan check", run("init", SLUG, ok=False))
        (self.w / "spec.md").write_text((self.w / "spec.md").read_text(encoding="utf-8").replace("AC-1 note: edited after the plan review, before init\n", ""), encoding="utf-8")
        run("check-spec", SLUG)  # rewrites analyze.md; the approval anchor stays in the plan review
        run("init", SLUG)
        run("plan", SLUG, "S1", "--ac", "AC-1")
        run("assign", SLUG, "S1", "b-api", "items.py")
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
        self.assertIn("Project rules applied", self.cli("check-spec", ok=False))
        spec = (self.w / "spec.md").read_text(encoding="utf-8")
        (self.w / "spec.md").write_text(spec.replace("## Left to the builder", "keep order | CLAUDE.md:1 | AC-1 checks it\n## Left to the builder"), encoding="utf-8")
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

    def test_code_review_for_m(self):
        """Tier M/L: wave verify needs the code-reviewer's PASS, written by the agent team, not the author."""
        (self.w / "task.md").write_text(BRIEF.replace("Tier: S", "Tier: M"))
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
        (self.w / "task.md").write_text(BRIEF.replace("Tier: S", "Tier: M"))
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
        (self.w / "task.md").write_text(BRIEF.replace("Tier: S", "Tier: M"))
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
                    viewports=list(viewports))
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

    def test_close_recomputes_qa_for_any_tier(self):
        self.auto_brief("M")
        self.init()
        self.cli("start", "S1")
        self.proof()
        self.done()
        bid = self.cli("build-id")
        self.qa_case(SLUG, wave=SLUG, viewports=("desktop",))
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
        self.cli("close", "--qa", f".qa/{SLUG}/report.html", "--demo", "python3 items.py")
        self.assertEqual(self.state()["qa"]["run"], "003")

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
        (self.w / "task.md").write_text(BRIEF.replace("Tier: S", "Tier: M").replace("## Keep working\nnone",
                                        "## Keep working\nK-1 | Old orders keep their order | verify: old.py"))
        self.cli("init")
        self.spec_ac()
        with (self.w / "spec.md").open("a", encoding="utf-8") as f:
            f.write("K-1 |\n")
        self.cli("plan", "S1", "--ac", "AC-1")
        self.cli("assign", "S1", "b-api", "items.py")
        self.assertIn("K-1 row in spec.md needs a behaviour and a check", self.cli("check-spec", ok=False))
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
        self.cli("close", "--demo", "python3 items.py")
        self.assertIn("READY_FOR_UAT", self.cli("status"))  # same build, but the earlier acceptance was returned
        self.assertIn("UAT rounds 2", self.cli("report"))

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
        self.front("no", "LEAD auto: S")

        def run(*args, ok=True):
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

    def front(self, front, approval, brief=BRIEF):
        (self.w / "task.md").write_text(brief.replace("UI: no · Design: n/a", f"UI: no · Design: n/a\nFront: {front}")
                                        .replace('USER: "test fixture approval"', approval))

    def test_enterprise_spec_drift_after_start_and_fast(self):
        run = self.enterprise()
        run("init", "--fast", "items.py")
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

    def test_enterprise_po_link_and_destructive(self):
        run = self.enterprise()
        self.front("yes", "PO Lan merge https://example.org/acme/app/pull/7")
        run("init", "--manual")  # a PO merge given as a PR link (gates.md) is accepted
        import shutil
        shutil.rmtree(self.w)
        self.w.mkdir(parents=True)
        (self.w / "raw.md").write_text("Preserve item order")
        run = self.enterprise()
        self.front("no", "LEAD auto: L", BRIEF.replace("Tier: S · Destructive: no", "Tier: L · Destructive: yes"))
        run("init")  # destructive steps are authorized per step (wave consent), not by a verbatim brief quote
        run("plan", "S1", "--ac", "AC-1")
        run("assign", "S1", "b-api", "items.py")
        self.assertIn("destructive consent", run("start", "S1", ok=False))


NODE = __import__("shutil").which("node")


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
        (self.I / "req.md").write_text("- R-1 · When the user opens the page, the system shall show it\n- R-2 · If the server fails, no-proto: server only\n", encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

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
             "places": [{"id": "start", "title": "Bắt đầu", "rules": ["R-1"], "frame": "app",
                         "html": "<button type=\"button\" data-go=\"done\">Tiếp</button>"},
                        {"id": "done", "title": "Xong", "rules": ["R-1"], "html": "<p>OK</p>"}]}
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
        self.assertIn('<body data-init="a=1">', html)
        self.assertNotIn('data-place="start" data-title="Điểm vào"', html)
        self.assertTrue((self.I / "assets/img/logo.svg").is_file())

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
        self.gen(self.story())
        self.assertIn("proto-check.json missing", self.concept(ok=False))
        (self.I / "review").mkdir()
        pc = self.I / "review/proto-check.json"
        pc.write_text(json.dumps({"pass": True, "problems": []}), encoding="utf-8")
        self.assertIn("run proto-check with --ux", self.concept(ok=False))
        pc.write_text(json.dumps({"pass": True, "problems": [], "ux": {"checked": [], "notExercised": ["UX-2"],
                                                                       "review": [{"id": "UX-1", "name": "a", "what": "x"}]}}), encoding="utf-8")
        self.assertIn("no review/concept-r<n>.md", self.concept(ok=False))
        (self.I / "review/concept-r1.md").write_text("UX-1 · ok\n", encoding="utf-8")
        self.assertIn("no line `UX-2", self.concept(ok=False))
        (self.I / "review/concept-r2.md").write_text("UX-1 · ok\nUX-2 · n/a: no dialog in this flow\n", encoding="utf-8")
        self.concept()
        # A later diff-based round re-answers only what changed: older answers still count, the newest one wins.
        (self.I / "review/concept-r3.md").write_text("UX-2 · ok\n", encoding="utf-8")
        self.concept()
        (self.I / "review/concept-r4.md").write_text("UX-1 · see the diff\n", encoding="utf-8")
        self.assertIn("no line `UX-1", self.concept(ok=False))
        (self.I / "review/concept-r4.md").unlink()
        html = (self.I / "prototype.html").read_text(encoding="utf-8")
        (self.I / "prototype.html").write_text(html.replace("Tiếp", "Tiếp tục"), encoding="utf-8")
        os.utime(pc)
        self.assertIn("differs from what proto-gen makes", self.concept(ok=False))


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
- U-1 · Which sheets? · 1 request: not said · 2 code: importer.py · 3 web: "import payroll" on help.example · 4 app: n/a: no login · 5 decisions/pack: none → open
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


if __name__ == "__main__":
    unittest.main()
