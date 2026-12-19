"""Run with python3 -I evals/test_wave.py. Uses only disposable project folders."""

import json
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1]
CLI = SKILL / "scripts/wave"
HOOK = SKILL.parents[1] / "hooks/wave-spawn-guard.py"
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

    def cli(self, cmd, *args, ok=True):
        r = subprocess.run(
            [sys.executable, "-I", CLI, cmd, SLUG, *args],
            cwd=self.root,
            capture_output=True,
            text=True,
            timeout=10,
        )
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        if not ok:
            self.assertNotIn("Traceback", r.stderr)
        return (r.stdout + r.stderr).strip()

    def init(self, *extra):
        self.cli("init", *extra)
        self.cli("plan", "S1", "--ac", "AC-1")
        self.cli("assign", "S1", "b-api", "items.py")

    def proof(self, ok=True):
        sig = self.cli("snapshot", "S1", "--env", "runtime-v1")
        (self.w / "evidence/ci").write_text("Result: PASS\n")
        (self.w / "evidence/p0").write_text("Fixture order 2,1\nResult: PASS\n")
        (self.w / "audit/one").write_text("AC-1 | MET | fixture\n## Verdict: PASS\n")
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

    def hook(self, code, owner="b-api", size=1):
        self.check_call(
            code,
            dict(
                subagent_type="wave-builder",
                prompt=f".wave/{SLUG}/BRIEF.md stage S1\nOwner: {owner}\nAssigned files: {json.dumps(['client.py' if owner == 'b-ui' else 'items.py'])}\nSize: areas 1 · files {size} · est. turns 10",
            ),
        )

    def check_call(self, code, call):
        data = dict(cwd=str(self.root), tool_input=call)
        r = subprocess.run(
            [sys.executable, "-I", HOOK],
            cwd=self.root,
            text=True,
            input=json.dumps(data),
            capture_output=True,
        )
        self.assertEqual(r.returncode, code, r.stderr)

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
            call["prompt"] += "\nSize: areas 1 · files 1 · est. turns 25"
            self.check_call(0, call)
            self.check_call(2, dict(call, name="b-api"))
            self.check_call(2, dict(call, subagent_type="general-purpose"))
            self.check_call(2, dict(call, prompt=call["prompt"].split("\n", 1)[1]))
            self.check_call(
                2, dict(call, prompt=call["prompt"].replace("items.py", "other.py"))
            )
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
        call["prompt"] += "\nSize: areas 1 · files 1 · est. turns 25"
        self.check_call(0, call)
        self.check_call(0, dict(call, name="b-api-fix"))
        self.check_call(2, dict(call, name="other"))
        self.check_call(2, dict(call, subagent_type="frontend-engineer"))
        self.check_call(2, dict(call, name=""))
        self.check_call(
            0, dict(subagent_type="frontend-engineer", prompt="Standalone UI question")
        )
        self.check_call(0, dict(subagent_type="Explore", prompt="Read code"))

    def test_legacy_dispatch(self):
        self.init()
        self.cli("start", "S1")
        p = self.w / "wave.json"
        d = json.loads(p.read_text())
        del d["stages"]["S1"]["dispatch"]
        p.write_text(json.dumps(d))
        legacy = json.loads(self.cli("mission", "S1", "b-api"))
        self.assertEqual(legacy["name"], "b-api")
        legacy["prompt"] = (
            f"stage S1 .wave/{SLUG}/BRIEF.md\nSize: areas 1 · files 1 · est. turns 25"
        )
        self.check_call(0, legacy)
        self.check_call(2, dict(legacy, name="other"))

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
        self.hook(2, size=13)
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
        review = self.w / "reviews/design.md"
        review.write_text("Verdict: PASS\nVerdict: REVISE")
        self.cli(
            "approve",
            "S1",
            "--quote",
            "test",
            "--review",
            "reviews/design.md",
            ok=False,
        )
        review.write_text("Verdict: PASS")
        self.cli("approve", "S1", "--quote", "test", "--review", "reviews/design.md")
        self.cli("start", "S1")
        call = json.loads(self.cli("mission", "S1", "front"))
        call["prompt"] += "\nSize: areas 1 · files 1 · est. turns 5"
        self.check_call(0, call)
        review.write_text("Verdict: REVISE")
        self.check_call(2, call)

    def test_ui(self):
        (self.w / "task.md").write_text(
            BRIEF.replace("UI: no · Design: n/a", "UI: yes · Design: needed")
        )
        self.init()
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
        (self.w / "reviews/design").write_text("Verdict: PASS")
        self.cli("approve", "S1", "--review", "reviews/design", "--quote", "fixture")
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
        self.cli("close", ok=False)
        qa = self.root / "report.html"
        qa.write_text('<p class="verdict bad">✗</p>')
        self.cli("close", "--qa", "report.html", ok=False)
        qa.write_text('<p class="verdict ok">✓</p>')
        self.cli("close", "--qa", "report.html", ok=False)
        bid = self.cli("build-id")
        qa.write_text(
            f'<meta name="wave-build" content="{bid}"><p class="verdict ok">✓</p>'
        )
        self.cli("close", "--qa", "report.html")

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
        sig = self.cli("snapshot", "S2", "--env", "v2")
        (self.w / "audit/two").write_text("AC-2 | MET | fixture\n## Verdict: PASS\n")
        self.cli(
            "verify",
            "S2",
            "--env",
            "v2",
            "--snapshot",
            sig,
            "--ci",
            "evidence/ci",
            "--audit",
            "audit/two",
            "--p0",
            "evidence/p0",
        )
        self.cli("close", ok=False)
        self.done()
        self.cli("close")
        self.assertEqual(self.state()["accepted"], {})
        self.assertFalse(self.state().get("released"))
        self.assertIn("user accepted 0", self.cli("report"))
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
        review = self.w / "reviews/ux.md"
        review.write_text("Verdict: REVISE")
        self.cli("design-check", "S1", "--review", "reviews/ux.md", ok=False)
        review.write_text("Verdict: PASS")
        self.cli("design-check", "S1", "--review", "reviews/ux.md")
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
        (self.w / "reviews/ux.md").write_text("Verdict: PASS")
        self.assertIn(
            "requires user",
            self.cli("design-check", "S1", "--review", "reviews/ux.md", ok=False),
        )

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
        rd.mkdir()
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
        self.assertIn(
            "changed", run("collect", "--run", "001", "--build-id", "0" * 64, ok=False)
        )
        run("collect", "--run", "001", "--build-id", bid)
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


if __name__ == "__main__":
    unittest.main()
