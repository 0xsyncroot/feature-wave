"""Run with python3 -I evals/test_discovery.py. Uses only disposable folders.

5.3 checks taken from Spec Kit: the coverage scan in discovery.md (lint discovery), and after Gate 2 the behaviour spec
spec/spec.md with its requirement checklist (lint spec). req.md and the prototype keep the Phase A form agreed before 5.3.
The new checks apply only to waves with a LAYOUT file holding 2; older waves get no new errors."""

import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

# Test the shipped CLI: the built solo payload (run tools/build.py first), or FW_SKILL_DIR.
REPO = Path(__file__).resolve().parents[4]
SKILL = Path(os.environ.get("FW_SKILL_DIR") or REPO / "dist/solo/.claude/skills/feature-wave")
PHASE_A = SKILL / "scripts/phase-a.py"
if not PHASE_A.is_file():
    sys.exit(f"Build first: {PHASE_A} is missing (python3 tools/build.py)")

RAW = "Help a first-time user import their payroll spreadsheet.\n"
CATEGORIES = ("Functional scope & behaviour", "Domain & data model", "Interaction & UX flow", "Non-functional",
              "Integration & external dependencies", "Edge cases & failure handling", "Constraints & tradeoffs",
              "Terminology & consistency", "Completion signals", "Misc / placeholders")


def coverage(overrides=None):
    rows = {i: f"| {i} | {c} | Clear | https://help.example/import | — |" for i, c in enumerate(CATEGORIES, 1)}
    rows.update(overrides or {})
    return ("## Coverage\n| # | Category | Rating | Evidence | Next |\n|---|---|---|---|---|\n"
            + "\n".join(rows[i] for i in sorted(rows) if rows[i]) + "\n")


QUESTIONS = """## Questions to the sources
| ID | Question, as asked | Source | Answer |
|---|---|---|---|
| Q-1 | To import a payroll sheet, from the file to the paid list, what has to be done and by whom? | wiki/ | answers/q-1.md |
| Q-2 | What did customers ask before about importing sheets, and what became of it? | wiki/ | n/a: no source keeps requests |
"""


def discovery(cov):
    return f"""# Discovery: x
Pack: none · Help sites searched: help.example

## Person and moment
- Who: a first-time user · Moment: first use · Source: raw.md:1

## Attach candidates
| ID | Where | System · owner | Fits | Already does | Source |
|---|---|---|---|---|---|
| C-1 | Welcome checklist | app · us | yes | lists setup steps | https://help.example/start |

Only candidate: the import lives only in the welcome checklist

{QUESTIONS}
{cov}
## Unknown log
- U-1 · Which sheets? · 1 request: not said · 2 code: importer.py · 3 web: "import payroll" → https://help.example/import · 4 app: n/a: no login · 5 decisions/pack: none → open
"""


SPEC = """# Concept & requirement: import
Status: draft
Built from: intent.md 000000000000

## Quy tắc (EARS) và kịch bản
- R-1 · When a sheet is dropped, the system shall list its rows. · nguồn: raw.md:1
  - Kịch bản: Cho một tệp 3 dòng, khi thả tệp, thì bảng hiện 3 dòng
"""

CHECKLIST_OK = """# Requirement checklist: import
## Completeness
- [x] CHK-01 · Is the behaviour for a dropped sheet described? [Completeness] [spec.md:6] → yes: spec.md:6
- [x] CHK-02 · Is every vague word given a number? [Clarity] [spec.md:7] → yes
- [ ] CHK-03 · Are privacy expectations stated? [Non-functional] [Gap] → open: no source says what may be stored
- [x] CHK-04 · Do the rules use one term per thing? [Consistency] [spec.md:6] → yes
- [x] CHK-05 · Is the empty sheet covered by a scenario? [Edge case] → yes: added
"""


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.I = Path(tmp.name) / "wave"
        self.I.mkdir()

    def new_layout(self):
        (self.I / "LAYOUT").write_text("2\n", encoding="utf-8")
        for d in ("intent/answers", "spec/checklists", "evidence/review"):
            (self.I / d).mkdir(parents=True, exist_ok=True)
        (self.I / "intent/answers/q-1.md").write_text("1. Drop the sheet (wiki/import.md:4)\n", encoding="utf-8")
        (self.I / "intent/raw.md").write_text(RAW, encoding="utf-8")

    def run_(self, *args, ok=True):
        r = subprocess.run([sys.executable, "-I", str(PHASE_A), *args], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        return r.stdout


class Coverage(Base):
    def write(self, cov):
        self.new_layout()
        (self.I / "intent/discovery.md").write_text(discovery(cov), encoding="utf-8")

    def test_questions_to_the_sources(self):
        """Q-1 is asked whole, by an agent whose answer is on disk; a keyword, a missing answer or no section is refused."""
        self.write(coverage())
        self.run_("lint", "discovery", str(self.I))
        f = self.I / "intent/discovery.md"
        good = f.read_text(encoding="utf-8")
        q1 = [l for l in good.splitlines() if l.startswith("| Q-1")][0]
        for bad, want in ((good.replace(QUESTIONS, ""), "Questions to the sources: section missing"),
                          (good.replace(q1 + "\n", ""), "Q-1 (how the whole job is done today) is missing"),
                          (good.replace(q1, "| Q-1 | import payroll sheet | wiki/ | answers/q-1.md |"), "Q-1: write the whole question"),
                          (good.replace("answers/q-1.md", "answers/q-9.md"), "Q-1: no answer file in intent/answers/"),
                          (good.replace("n/a: no source keeps requests", "n/a: <reason>"), "Q-2: no answer file")):
            f.write_text(bad, encoding="utf-8")
            self.assertIn(want, self.run_("lint", "discovery", str(self.I), ok=False))

    def test_old_wave_needs_no_coverage_table(self):
        (self.I / "raw.md").write_text(RAW, encoding="utf-8")
        (self.I / "discovery.md").write_text(discovery(""), encoding="utf-8")
        out = self.run_("lint", "discovery", str(self.I))
        self.assertNotIn("Coverage", out)

    def test_new_wave_needs_the_table(self):
        self.write("")
        out = self.run_("lint", "discovery", str(self.I), ok=False)
        self.assertIn("Coverage: section missing", out)

    def test_full_table_passes(self):
        self.write(coverage({2: "| 2 | Domain & data model | Partial | importer.py:12 | question: U-1 |",
                             6: "| 6 | Edge cases & failure handling | Missing | searched help.example for errors | research: app, the error screen |"}))
        self.run_("lint", "discovery", str(self.I))

    def test_a_question_needs_proof_of_research(self):
        """Ask the person only after the search: the code rung names what was searched, the web rung the queries and what they found."""
        good = '3 web: "import payroll" → https://help.example/import ·'
        for bad, why in (('2 code: importer.py ·', None), ('2 code: looked around ·', "rung 2 (code)"),
                         ('3 web: searched the docs ·', "rung 3 (web)"), ('3 web: "import payroll" ·', "rung 3 (web)")):
            with self.subTest(bad=bad):
                cov = coverage({2: "| 2 | Domain & data model | Partial | importer.py:12 | question: U-1 |"})
                self.write(cov)
                f = self.I / "intent/discovery.md"
                t = f.read_text(encoding="utf-8")
                t = t.replace("2 code: importer.py ·", bad) if bad.startswith("2") else t.replace(good, bad)
                f.write_text(t, encoding="utf-8")
                if why:
                    self.assertIn(why, self.run_("lint", "discovery", str(self.I), ok=False))
                else:
                    self.run_("lint", "discovery", str(self.I))
        self.write(coverage({}))
        f = self.I / "intent/discovery.md"
        f.write_text(f.read_text(encoding="utf-8").replace(good, '3 web: "import payroll" → no result ·'), encoding="utf-8")
        self.run_("lint", "discovery", str(self.I))

    def test_rows_need_rating_evidence_and_next_step(self):
        self.write(coverage({
            1: "| 1 | Functional scope & behaviour | Clear, Partial or Missing | x | — |",
            3: "| 3 | Interaction & UX flow | Missing | searched the help center | — |",
            4: "| 4 | Non-functional | Partial | | LEAD assumption: U-7 |",
            5: "| 5 | Integration & external dependencies | Missing | nothing in importer.py | question: which systems? |",
            10: "",
        }))
        out = self.run_("lint", "discovery", str(self.I), ok=False)
        for want in ("Coverage: 1 Functional scope & behaviour: rate it Clear, Partial or Missing",
                     "Coverage: 3 Interaction & UX flow is Missing: name the next step",
                     "Coverage: 4 Non-functional: no evidence",
                     "Coverage: 4 Non-functional: U-7 is not in the Unknown log",
                     "Coverage: 5 Integration & external dependencies: a question or LEAD assumption cites the U-n",
                     "Coverage: no row for 10 Misc / placeholders"):
            self.assertIn(want, out)
        self.assertNotIn("Coverage: 2", out)

    def test_rows_found_by_name_without_numbers(self):
        cov = coverage().replace("| # | Category ", "| Category ")
        for i in range(10, 0, -1):
            cov = cov.replace(f"| {i} | ", "| ", 1)
        self.write(cov)
        self.run_("lint", "discovery", str(self.I))


class Checklist(Base):
    def setUp(self):
        super().setUp()
        self.new_layout()
        (self.I / "spec/spec.md").write_text(SPEC, encoding="utf-8")
        self.mod = None

    def problems(self, body):
        if body is not None:
            (self.I / "spec/checklists/requirements.md").write_text(body, encoding="utf-8")
        import importlib.util
        spec = importlib.util.spec_from_file_location("phase_a", PHASE_A)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        return mod.checklist_problems(self.I), mod.WARNINGS

    def test_good_checklist(self):
        probs, warns = self.problems(CHECKLIST_OK)
        self.assertEqual(probs, [])
        self.assertTrue(any("1 item(s) open" for w in warns), warns)

    def test_missing_or_empty(self):
        probs, _ = self.problems(None)
        self.assertIn("spec/checklists/requirements.md is missing", probs[0])
        probs, _ = self.problems("# Requirement checklist\nnothing yet\n")
        self.assertIn("no `- [ ] <question>` item", probs[0])

    def test_items_test_the_writing_not_the_product(self):
        bad = CHECKLIST_OK.replace("Is the behaviour for a dropped sheet described?", "Verify the sheet imports")
        bad = bad.replace("- [x] CHK-04 · Do the rules", "- [x] Test that the rules")
        bad = bad.replace("[Clarity] [spec.md:7] → yes", "[Clarity] [spec.md:99] → yes")
        bad = bad.replace("→ open: no source says what may be stored", "")
        probs, _ = self.problems(bad)
        text = "\n".join(probs)
        self.assertIn("CHK-01 starts with `Verify`", text)
        self.assertIn("item 4 starts with `Test`", text)
        self.assertIn("CHK-02: spec.md:99 is not a line with content", text)
        self.assertIn("CHK-03 is not answered", text)

    def test_most_items_cite_a_line_or_gap(self):
        body = "".join(f"- [x] CHK-{i} · Is part {i} clear? [Clarity] → yes\n" for i in range(5))
        body += "- [x] CHK-9 · Is the import described? [Completeness] [spec.md:6]\n"
        probs, _ = self.problems(body)
        self.assertIn("1 of 6 items cite", "\n".join(probs))

    def test_lint_spec_runs_it_and_lint_concept_does_not(self):
        out = self.run_("lint", "spec", str(self.I), ok=False)
        self.assertIn("req.md is missing", out)
        (self.I / "concept").mkdir()
        (self.I / "concept/req.md").write_text(REQ, encoding="utf-8")
        out = self.run_("lint", "spec", str(self.I), ok=False)
        self.assertIn("spec/checklists/requirements.md is missing", out)
        out = self.run_("lint", "concept", str(self.I), ok=False)
        self.assertNotIn("checklist", out)


REQ = """# Concept & requirement: import
Status: approved at Gate 2
Built from: intent.md 000000000000

## Quy tắc (EARS)
- R-1 · When a sheet is dropped, the system shall list its rows. · nguồn: raw.md:1
- R-2 · If a sheet has more than 500 rows, then the system shall refuse it. · nguồn: raw.md:1
"""


class BehaviourSpec(Base):
    """After Gate 2: spec/spec.md details every approved rule; req.md keeps its Phase A form."""

    def setUp(self):
        super().setUp()
        self.new_layout()
        (self.I / "concept").mkdir()
        (self.I / "concept/req.md").write_text(REQ, encoding="utf-8")
        (self.I / "concept/prototype.html").write_text("<html>import</html>\n", encoding="utf-8")
        (self.I / "spec/checklists/requirements.md").write_text(
            "- [x] CHK-1 · Is the row limit stated with its number? [Measurability] [spec.md:12] → yes\n", encoding="utf-8")
        import importlib.util
        spec = importlib.util.spec_from_file_location("phase_a_bs", PHASE_A)
        self.m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.m)

    def built(self):
        fp = self.m.fingerprint
        return f"Built from: req.md {fp(self.I / 'concept/req.md')} · prototype.html {fp(self.I / 'concept/prototype.html')}"

    def good(self):
        return f"""# Spec: import
{self.built()}
Domain: payroll · base: new

## Quy tắc

### R-1 · When a sheet is dropped, the system shall list its rows. · nguồn: req.md:6
- Kịch bản: Cho một tệp 3 dòng, khi thả tệp, thì bảng hiện 3 dòng
- Kiểm: AC-1 · e2e trên màn Nhập

### R-2 · If a sheet has more than 500 rows, then the system shall refuse it. · nguồn: req.md:7
- Kịch bản (biên): Cho tệp 500 dòng, khi thả tệp, thì bảng hiện 500 dòng
- Kịch bản (vượt): Cho tệp 501 dòng, khi thả tệp, thì thấy "Tệp quá 500 dòng"
- Thông báo: "Tệp quá 500 dòng" · nguồn: prototype.html#import-error
- Kiểm: AC-2 · unit và e2e
"""

    def lint(self, doc, ok):
        (self.I / "spec/spec.md").write_text(doc, encoding="utf-8")
        return self.run_("lint", "spec", str(self.I), ok=ok)

    def test_a_full_spec_passes_and_req_needs_no_scenarios(self):
        self.lint(self.good(), True)
        self.assertNotIn("scenario", "\n".join(self.m.lint_req(self.I)))

    def test_every_rule_has_a_section_and_no_new_rule(self):
        doc = self.good().split("### R-2")[0] + "### R-9 · The system shall export to PDF. · nguồn: req.md:6\n- Kịch bản: Cho a, khi b, thì c\n- Kiểm: x\n"
        out = self.lint(doc, False)
        self.assertIn("R-2 of concept/req.md has no `### R-2 · …` section", out)
        self.assertIn("R-9: not a rule of the approved concept/req.md", out)

    def test_scenarios_source_line_and_check(self):
        doc = self.good().replace("nguồn: req.md:7", "nguồn: req.md:6").replace("- Kịch bản (vượt): Cho tệp 501 dòng, khi thả tệp, thì thấy \"Tệp quá 500 dòng\"\n", "")
        doc = doc.replace("- Kịch bản: Cho một tệp 3 dòng, khi thả tệp, thì bảng hiện 3 dòng", "- Kịch bản: bảng hiện các dòng").replace("- Kiểm: AC-1 · e2e trên màn Nhập\n", "")
        out = self.lint(doc, False)
        self.assertIn("R-2: concept/req.md:6 is not the line of R-2", out)
        self.assertIn("R-2: the rule sets a number; add its boundary or failure scenario", out)
        self.assertIn("R-1: scenario `bảng hiện các dòng` needs `khi …`", out)
        self.assertIn("R-1: no `- Kiểm:", out)

    def test_a_changed_req_makes_the_spec_stale(self):
        doc = self.good()
        (self.I / "concept/req.md").write_text(REQ + "- R-3 · When a sheet is empty, the system shall say so. · nguồn: raw.md:1\n", encoding="utf-8")
        out = self.lint(doc, False)
        self.assertIn("changed after spec/spec.md was built", out)
        self.assertIn("R-3 of concept/req.md has no", out)


if __name__ == "__main__":
    unittest.main()
