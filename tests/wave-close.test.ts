/** wave.mjs: closing a wave, acceptance by a person, returned builds, the retro and older ledgers. */
import * as assert from "node:assert/strict";
import { test } from "node:test";
import { has, lacks, matches, run } from "./lib.js";
import { BRIEF_MD, DEMO, P0_FULL, Project, SLUG, sub } from "./wave-fixture.js";

test("full", () => {
  const p = new Project();
  p.w.write("task.md", sub(BRIEF_MD, "Destructive: no", "Destructive: yes"));
  p.init();
  p.refused("start", "S1");
  p.cli("consent", "--quote", "fixture consent");
  p.cli("start", "S1");
  p.proof();
  p.accept();
  p.finalQa = false; // 5.3: every wave closes on a passing test run of this build
  has(p.refused("close"), "is linked to this wave: its latest run must be registered for this build");
  p.root.write("report.html", `<meta name="wave-build" content="${p.cli("build-id")}"><p class="verdict ok">✓</p>`);
  has(p.refused("close", "--qa", "report.html"), ".qa/<slug>/report.html"); // never read from a loose HTML
});

test("auto chain, no fake acceptance", () => {
  const p = new Project();
  p.autoBrief();
  p.init();
  p.specAc("AC-2");
  p.cli("plan", "S2", "--after", "S1", "--because", "the riskiest path first", "--ac", "AC-2");
  p.cli("assign", "S2", "lead", "other.py");
  p.refused("start", "S2");
  p.cli("start", "S1");
  p.proof();
  p.mission(false);
  assert.deepEqual(p.state().running, []);
  assert.deepEqual(p.state().accepted, {});
  assert.deepEqual(JSON.parse(p.cli("next")), [{ stage: "S2", action: "start", strategy: "solo" }]);
  p.refused("assign", "S1", "lead", "other.py");
  p.cli("start", "S2");
  p.buildNotes("S2", ["AC-2"]);
  const sig = p.cli("snapshot", "S2", "--env", "v2");
  p.stamp(sig, "S2");
  p.w.write("audit/two", `Snapshot: ${sig}\nAC-2 | MET | fixture\n## Verdict: PASS\n`);
  for (const f of ["ci", "p0"]) p.w.write(`evidence/${f}-S2`, p.w.read(`evidence/${f}`).replace(/^.*/, `Snapshot: ${sig}`)); // S2's evidence names S2's build
  p.cli("verify", "S2", "--env", "v2", "--snapshot", sig, "--ci", "evidence/ci-S2", "--audit", "audit/two", "--p0", "evidence/p0-S2");
  p.refused("close");
  p.asksDone();
  p.cli("close");
  assert.deepEqual(p.state().accepted, {});
  assert.ok(!p.state().released);
  has(p.cli("report"), "human acceptances 0");
  p.cli("accept", "S1", "--quote", "actual feedback");
  assert.deepEqual(Object.keys(p.state().accepted), ["S1"]);
});

test("manual and old ledger", () => {
  const p = new Project();
  p.autoBrief();
  p.refused("init", "--manual");
  p.w.write("task.md", BRIEF_MD);
  p.init("--manual");
  p.cli("start", "S1");
  p.proof();
  p.asksDone();
  p.refused("close");
  has(p.cli("next"), "await-user");
  const old = p.state();
  assert.ok("review_mode" in old);
  delete old.review_mode;
  p.setState(old);
  p.refused("close");
  p.accept();
  p.cli("close");
});

test("rules1 ledger keeps 51 close: a 5.1 ledger closes as 5.1 did, linked QA was not part of it", () => {
  const p = new Project();
  p.autoBrief();
  p.init();
  p.cli("start", "S1");
  p.proof();
  p.asksDone();
  const st = p.state();
  assert.ok("rules" in st);
  delete st.rules;
  p.setState(st);
  p.qaCase(SLUG, SLUG, ["desktop"]);
  p.qaResults(SLUG, "001", [["desktop", "fail"]], p.cli("build-id"));
  p.qa("collect", SLUG, "--run", "001");
  p.cli("close");
});

test("changed files and uat lifecycle", () => {
  const p = new Project();
  p.root.write("shared.py", "def order(x): return x");
  p.git("init", "-q");
  p.git("add", ".");
  p.git("commit", "-qm", "base");
  p.init();
  p.cli("start", "S1");
  p.proof();
  p.asksDone();
  p.root.write("shared.py", "def order(x): return sorted(x)"); // a dependency nobody declared
  has(p.refused("close"), "shared.py");
  p.cli("scope", "shared.py", "--reason", "formatting only, items.py does not import it");
  p.cli("close", ...DEMO);
  has(p.cli("status"), "READY_FOR_UAT");
  has(p.awaitingUat(), SLUG);
  p.cli("accept", "all", "--quote", "đạt", "--build", "0".repeat(12)); // an older build: history only
  has(p.cli("status"), "READY_FOR_UAT");
  p.refused("accept", "all", "--quote", "đạt", "--build", "a");
  p.root.write("other.py", "x = 1"); // another wave's new file after close: not this delivery
  p.root.write("shared.py", "def order(x): return x[::-1]"); // the explained file moved
  has(p.refused("accept", "all", "--quote", "đạt"), "shared.py");
  p.root.write("shared.py", "def order(x): return sorted(x)");
  p.cli("accept", "all", "--quote", "đạt");
  has(p.cli("status"), "ACCEPTED");
  p.cli("miss", "regression", "--quote", "báo cáo cũ sai thứ tự", "--test", "old.py");
  p.cli("return", "S1", "--quote", "chưa đạt: đơn cũ đảo thứ tự");
  const st = p.state();
  assert.ok(!("closed" in st));
  assert.equal(st.handoffs.length, 1);
  assert.equal(st.acceptances.length, 2); // history kept
  p.cli("start", "S1");
  p.proof();
  p.root.write("shared.py", "def order(x): return list(x)"); // changed again: the old reason no longer covers it
  has(p.refused("close"), "shared.py");
  p.cli("scope", "shared.py", "other.py", "--reason", "still unrelated");
  has(p.refused("close", ...DEMO), "no lesson row"); // a return and a complaint: retro first
  has(p.cli("retro"), "2 event(s)");
  p.fillRetro("| L-1 | T-1, T-2 | NONE | one-off: the order was reversed by a test fixture | |");
  p.cli("close", ...DEMO);
  has(p.cli("status"), "READY_FOR_UAT"); // same build, but the earlier acceptance was returned
  has(p.cli("report"), "UAT rounds 2");
});

test("no git means limited, not ready", (t) => {
  const p = new Project();
  if (run("git", ["-C", p.root.dir, "rev-parse"]).code === 0) return t.skip("the temp folder is inside a git repository");
  p.init();
  p.cli("start", "S1");
  p.proof();
  p.asksDone();
  p.cli("close", ...DEMO);
  has(p.cli("status"), "changed-file check unavailable");
});

/** A row cut short by hand is an open event to fill in, not a crash. */
test("retro reads a row with one cell", () => {
  const p = new Project();
  p.init();
  p.w.write("retro.md", "# Retro\n\nPack: none\n\n| ID | Event | Expected | Actual | Cause | Source |\n|---|---|---|---|---|---|\n| T-1 |\n");
  has(p.cli("retro"), "T-1: fill expected");
});

/** Repairs become events by rule; a lesson must be one line, free of this wave's IDs, sourced and applied to the pack. */
test("retro draws lessons from ledger events", () => {
  const p = new Project();
  p.explain = false;
  p.init();
  p.cli("start", "S1");
  p.w.mkdir("review");
  p.w.write("review/code-S1.md", "M1: sort is not stable\n");
  p.cli("retry", "S1", "--failure", "code-S1-M1-sort", "--class", "impl");
  p.cli("retry", "S1", "--failure", "503", "--class", "infra"); // one environment hiccup is not an event
  has(p.cli("retro"), "1 event(s)");
  const doc = p.w.read("retro.md");
  has(doc, "| T-1 | repair S1 · impl · code-S1-M1-sort · 1 round(s) | | | | review/code-S1.md |");
  lacks(doc, "503");
  has(p.p0(false, P0_FULL), "retro.md T-1"); // the stage does not pass before its event is explained
  p.fillRetro();
  p.proof();
  p.asksDone();
  p.fillRetro("| L-1 | T-1 | ADD Sorting | Sort fails S1 | review/code-S1.md |");
  const out = p.cli("retro");
  for (const want of ["situation → what to do", "cites IDs of this wave (S1)", "Pack: name the product's knowledge folder", "lessons not applied"]) has(out, want);
  p.w.edit("retro.md", "| L-1 | T-1 | ADD Sorting | Sort fails S1 | review/code-S1.md |",
    "| L-1 | T-1 | ADD Sorting | Orders listed by date → use a stable sort, equal dates keep entry order | review/code-S1.md |");
  p.w.write("retro.md", p.w.read("retro.md").replace(/^Pack: .*$/gm, () => `Pack: ${p.root.at("pack")}`));
  has(p.phaseA("lessons", "apply", p.w.dir).stdout, "group 'Sorting' is new"); // a new group needs its one-line summary
  p.w.edit("retro.md", "ADD Sorting |", "ADD Sorting: order of lists and reports |");
  const applied = p.phaseA("lessons", "apply", p.w.dir);
  assert.equal(applied.code, 0, applied.stdout);
  const lessons = p.root.read("pack/lessons.md");
  has(lessons, "Summary: order of lists and reports");
  has(lessons, "use a stable sort, equal dates keep entry order");
  has(lessons, lessons.includes("`") ? "`.wave/check-wave/review/code-S1.md`" : ".wave/check-wave/review/code-S1.md");
  matches(p.w.read("retro.md"), /^Applied: \d{4}-/m);
  assert.equal(p.cli("retro").split("\n").at(-1), "Retro: done");
  p.cli("close");
  has(p.cli("report"), "ADD 1");
  // the same lesson again in a later wave is refused as a duplicate: sharpen the existing row instead
  p.w.edit("retro.md", "use a stable sort, equal dates keep entry order", "use a stable sort so equal dates keep their entry order");
  has(p.phaseA("lessons", "apply", p.w.dir).stdout, "use `EDIT lessons.md:");
});

test("legacy tier keeps old rules: a ledger of tier S needs no test cases, code review or final run", () => {
  const p = new Project();
  p.autoQa = false;
  p.init();
  p.setState({ ...p.state(), tier: "S", rules: 2 });
  p.cli("start", "S1"); // no test cases, no plan check
  p.buildNotes();
  p.w.rm("review/code-S1.md"); // tier S: no code review
  p.proof();
  p.accept();
  p.cli("close"); // no linked test run
});
