/** wave.mjs: what a stage must show before `verify` accepts it, and what makes that evidence stale. */
import * as assert from "node:assert/strict";
import { test } from "node:test";
import { has, lacks } from "./lib.js";
import { BRIEF_MD, briefKeeping, DEMO, P0_FULL, P0_SHORT, Project, SLUG } from "./wave-fixture.js";

const ORDER_KEPT = "K-1 | Old orders keep their order | verify: old.py";

test("stale", () => {
  const p = new Project();
  p.init();
  p.cli("start", "S1");
  p.refused("accept", "S1", "--quote", "fixture");
  p.proof();
  p.w.write("evidence/p0", "changed");
  p.refused("accept", "S1", "--quote", "fixture");
  p.proof();
  p.accept();
  p.root.write("items.py", "items=[]");
  has(p.cli("resume"), "stale");
  p.refused("close");
  p.cli("reopen", "S1", "--reason", "changed");
  p.cli("start", "S1");
  p.proof();
  p.accept();
  p.cli("close");
  assert.ok(p.w.has("report.md"));
});

test("evidence levels", () => {
  const p = new Project();
  p.autoBrief();
  p.init();
  p.cli("start", "S1");
  has(p.p0(false, "Order kept\nResult: PASS\n"), "Level");
  has(p.p0(false, "Level: E2\nData: dev db\nResult: PASS\n"), "needs E3");
  has(p.p0(false, "Level: E3\nOrder kept\nResult: PASS\n"), "Data");
  has(p.p0(false, "Level: E3\nData: mocked order service\nResult: PASS\n"), "mock");
  p.cli("reopen", "S1", "--reason", "lower level");
  p.refused("plan", "S1", "--ac", "AC-1", "--p0-level", "2");
  p.cli("plan", "S1", "--ac", "AC-1", "--p0-level", "2", "--limit", "vendor sandbox is down");
  p.cli("assign", "S1", "b-api", "items.py");
  p.cli("start", "S1");
  p.w.write("review/code-S1-r2.md", "Re-reviewed after the re-plan.\nVerdict: PASS\n");
  p.p0(true, "Level: E2\nData: recorded vendor replies\nOrder kept\nResult: PASS\n");
  assert.equal(p.state().verified.S1.level, 2);
  const report = p.cli("report");
  for (const part of ["## Delivery", "## Quality", "P0 E2 · limit: vendor sandbox is down", "## Cost", "Unknown", "## Autonomy"]) has(report, part);
});

test("spec check: task.md, spec.md and the plan must agree before a stage starts", () => {
  const p = new Project();
  p.cli("init");
  p.cli("plan", "S1", "--ac", "AC-1");
  p.cli("assign", "S1", "b-api", "items.py");
  has(p.refused("start", "S1"), "AC-1 of task.md is missing from spec.md");
  p.w.append("spec.md", "AC-1 | The items shall preserve order | verify: manual — look | S1\nOpen point: TBD\n");
  const out = p.refused("check-spec");
  for (const want of ["no priority", "only manual checks", "placeholders"]) has(out, want);
  has(p.w.read("review/analyze.md"), "Problems: 3");
  p.w.edit("spec.md", "verify: manual — look | S1", "verify: python3 -I t.py | S1 | P0");
  p.w.edit("spec.md", "Open point: TBD\n", "");
  has(p.cli("check-spec"), "Spec check: PASS");
  p.cli("start", "S1");
  has(p.cli("status"), "Phases: Spec (task.md) ✓ · Plan (spec.md) 1 stage(s) · Analyze ✓");
  // M/L with a project CLAUDE.md: the spec must say which project rules it honors
  p.root.write("CLAUDE.md", "- Rule: keep order\n");
  p.setState({ ...p.state(), tier: "M" });
  has(p.refused("check-spec"), "Project rules check");
  p.w.write("spec.md", p.w.read("spec.md").replace("## Stages", "keep order | CLAUDE.md:1 | AC-1 checks it\n## Stages"));
  has(p.cli("check-spec"), "Spec check: PASS");
});

test("build check: tasks and test-first are read from files at verify, not left to prompt text", () => {
  const p = new Project();
  p.init();
  p.cli("start", "S1");
  p.w.mkdir("tasks");
  p.w.write("tasks/S1-b-api.md", "- [ ] T1 [AC-1] items.py — keep order\n");
  const out = p.p0(false, P0_SHORT);
  has(out, "not done and not `skipped");
  has(out, "no `RED: AC-1");
  p.w.write("tasks/S1-b-api.md", "- [ ] T1 [AC-1] items.py — keep order skipped: done by T2\n- [x] T2 [AC-1] items.py\n");
  p.w.mkdir("handoff");
  p.w.write("handoff/b-api.md", "RED: AC-1 n/a: the check needs the real list, see p0\n");
  const kept = p.w.read("tasks/S1-b-api.md"), t3 = "- [ ] T3 [AC-1] tests/test_items.py — order test skipped: ";
  p.w.write("tasks/S1-b-api.md", kept + t3 + "the script needs a newer Python\n");
  has(p.p0(false, P0_FULL), "S1-b-api.md:3 leaves a test out");
  p.w.write("tasks/S1-b-api.md", kept + t3 + 'USER "leave this one out"\n');
  p.p0(true, P0_FULL);
});

test("code review every stage: verify needs the code-reviewer's PASS, written by the agent team, not the author", () => {
  const p = new Project();
  p.w.write("task.md", BRIEF_MD);
  p.init();
  p.cli("start", "S1");
  p.buildNotes();
  p.w.write("review/code-S1.md", "Off-by-one in items.py:3\nVerdict: REVISE\n");
  has(p.p0(false, P0_SHORT), "code-S1.md cites this build and says REVISE");
  p.w.write("review/code-S1-r2.md", "Fixed.\nVerdict: PASS\n");
  // a REVISE round on this build still blocks: the fix is a new build, reviewed again
  has(p.p0(false, P0_SHORT), "says REVISE");
  p.w.write("review/code-S1-r2.md", "Fixed.\nVerdict: PASS\n");
  p.root.write("items.py", "items=[2,1]  # fixed");
  // the REVISE round on the old build is a repair round: it must be logged, or a relabelled build hides it
  has(p.refused("snapshot", "S1", "--env", "runtime-v1"), "Log the repair first");
  p.cli("retry", "S1", "--failure", "REV-1");
  p.p0(true, P0_FULL);
});

test("risk gates: sensitive or heavy files need a ## Risks line; a named risk needs its own evidence at verify", () => {
  const p = new Project();
  p.w.write("task.md", BRIEF_MD);
  p.cli("init");
  p.specAc();
  p.cli("plan", "S1", "--ac", "AC-1");
  p.cli("assign", "S1", "b-api", "auth/session_query.py");
  const out = p.refused("check-spec");
  has(out, "security: S1");
  has(out, "performance: S1");
  p.w.append("spec.md", "## Risks & rollback\n- security: S1 — session tokens change\n- performance: none — one row per login\n");
  p.cli("check-spec");
  p.cli("start", "S1");
  p.buildNotes();
  has(p.p0(false, P0_SHORT), "security-engineer `Verdict: PASS`");
  p.w.write("review/security-S1.md", "Tokens rotate on login.\nVerdict: PASS\n");
  p.p0(true, P0_FULL);
});

test("every perf round on the build must pass", () => {
  const p = new Project();
  p.w.write("task.md", BRIEF_MD);
  p.cli("init");
  p.specAc();
  p.w.append("spec.md", "## Risks & rollback\n- security: none — no auth\n- performance: S1 — list of 10k items under 200 ms\n");
  p.cli("plan", "S1", "--ac", "AC-1");
  p.cli("assign", "S1", "b-api", "items.py");
  p.cli("check-spec");
  p.cli("start", "S1");
  p.buildNotes();
  const sig = p.snapshot();
  p.w.mkdir("evidence");
  p.w.write("evidence/perf-S1.md", `Snapshot: ${sig}\nBudget: 200 ms\nMeasured: 120 ms\nResult: PASS\n`);
  p.w.write("evidence/perf-S1-r2.md", `Snapshot: ${sig}\nBudget: 200 ms\nMeasured: 340 ms\nResult: FAIL\n`);
  has(p.p0(false, P0_SHORT), "performance risk");
});

test("mismatch and convergence", () => {
  const p = new Project();
  p.init();
  p.cli("start", "S1");
  p.proof();
  p.asksDone();
  p.w.append("spec.md", "AC-8 | Additional criterion | verify: check | P1\n");
  p.cli("build-id"); // no stage has it, so no build is stale; close asks for it
  has(p.refused("close"), "Uncovered spec");
  p.cli("reopen", "S1", "--reason", "spec changed");
  p.cli("start", "S1");
  p.proof();
  has(p.refused("close"), "Uncovered spec");
});

/** Codex round 2: Snapshot never spans lines; extra audits need one Snapshot; empty K evidence; failed perf/audit
 * rounds need wave retry; a negated mock phrase is real data; a changed explained file makes UAT stale. */
test("evidence lines, rows and late rounds", () => {
  const p = new Project();
  p.w.write("task.md", briefKeeping(ORDER_KEPT));
  p.cli("init");
  p.specAc();
  p.w.append("spec.md", "K-1 |\n");
  p.cli("plan", "S1", "--ac", "AC-1");
  p.cli("assign", "S1", "b-api", "items.py");
  has(p.refused("check-spec"), "K-1 row in spec.md needs a check");
  p.w.edit("spec.md", "K-1 |\n", `${ORDER_KEPT} | P0\n`);
  p.cli("check-spec");
  p.cli("start", "S1");
  p.buildNotes();
  let sig = p.snapshot();
  p.w.write("audit/S1-r1.md", `Snapshot: ${sig}\nAC-1 | PARTIAL | flips\n## Verdict: GAPS\n`);
  p.root.write("items.py", "items=[2,1]  # kept, round 2");
  has(p.refused("snapshot", "S1", "--env", "runtime-v1"), "Log the repair first");
  p.cli("retry", "S1", "--failure", "GAP-1", "--class", "impl");
  sig = p.snapshot();
  p.stamp(sig);
  p.w.write("evidence/ci", `Snapshot:\n${sig}\nResult: PASS\n`);
  p.w.write("evidence/p0", `Snapshot: ${sig}\nLevel: E3\nData: order list 2,1 from the dev database, no mocks or stubs\nResult: PASS\n`);
  p.w.write("audit/S1-r2.md", `Snapshot: ${sig}\nAC-1 | MET | run\n| K-1 | MET | |\n## Verdict: PASS\n`);
  p.w.write("audit/other.md", `Snapshot: ${sig}\nSnapshot: ${"0".repeat(64)}\n## Verdict: PASS\n`);
  const out = p.verify(false, sig, "audit/S1-r2.md");
  has(out, "--ci evidence/ci must cite the build");
  has(out, "other.md needs exactly one `Snapshot: <sig>` line");
  lacks(out, "names mock");
  p.w.write("evidence/ci", `Snapshot: ${sig}\nResult: PASS\n`);
  p.w.rm("audit/other.md");
  p.verify(true, sig, "audit/S1-r2.md");
  p.asksDone();
  has(p.refused("close", ...DEMO), "K-1 | MET | evidence` rows only");
});

test("review bound to reviewed code", () => {
  const p = new Project();
  p.autoBrief();
  p.init();
  p.cli("start", "S1");
  p.proof(); // code A reviewed PASS (Snapshot A)
  p.cli("reopen", "S1", "--reason", "fix");
  p.root.write("items.py", "items=[2,1]  # code B");
  p.cli("start", "S1");
  const sig = p.snapshot();
  p.w.write("audit/one", `Snapshot: ${sig}\nAC-1 | MET | fixture\n## Verdict: PASS\n`);
  p.w.write("review/code-S1-r2.md", "**Verdict:** REVISE\n"); // forgot Snapshot
  const out = p.verify(false, sig);
  has(out, "citing `Snapshot:"); // the PASS of code A does not count for code B
  has(out, "code-S1-r2.md needs exactly one `Snapshot: <sig>` line");
  p.w.write("review/code-S1-r2.md", "Verdict: PASS\n");
  p.proof();
  p.w.write("review/code-S1-r3.md", `Snapshot: ${sig}\nVerdict: REVISE\n`);
  has(p.refused("build-id"), "review or audit files changed"); // a new round after verify
});

test("k items and synthetic data", () => {
  const p = new Project(), row = "K-1 | Old orders keep their order | verify: python3 -I old.py";
  p.w.write("task.md", briefKeeping(row));
  p.cli("init");
  p.specAc();
  p.cli("plan", "S1", "--ac", "AC-1");
  p.cli("assign", "S1", "b-api", "items.py");
  has(p.refused("check-spec"), "K-1 (keep working)");
  const spec = p.w.read("spec.md");
  p.w.write("spec.md", spec + "\n## Change log\n- 2026-01-01 · dropped K-1 · not needed\n");
  has(p.refused("check-spec"), "K-1 (keep working)"); // a Change log line cannot drop a K-n
  p.w.write("spec.md", `${spec}${row} | P0\n`);
  p.cli("check-spec");
  p.cli("start", "S1");
  has(p.p0(false, "Level: E3\nData: dữ liệu giả lập\nResult: PASS\n"), "mock");
  p.p0(true, "Level: E3\nData: synthetic legacy orders through the real API and test DB\nOrder kept\nResult: PASS\n");
  p.asksDone();
  has(p.refused("close"), "K-1 | MET");
  p.w.edit("audit/one", "AC-1 | MET | run", "AC-1 | MET | run\nK-1 | MET | old orders 2,1");
  p.cli("reopen", "S1", "--reason", "audit K-1");
  p.cli("start", "S1");
  p.verify(true, p.snapshot());
  p.cli("close");
});

test("every round on the build counts, whatever --audit or ## Risks name", () => {
  const p = new Project();
  p.init();
  p.cli("start", "S1");
  has(p.refused("close"), "Running stages remain: S1");
  p.buildNotes();
  const sig = p.snapshot();
  p.w.write("review/security-S1.md", `Snapshot: ${sig}\nToken leak in logs\nVerdict: REVISE\n`);
  has(p.p0(false, P0_SHORT), "security-S1.md cites this build and says REVISE");
  p.w.rm("review/security-S1.md");
  p.w.write("audit/second.md", `Snapshot: ${sig}\nAC-1 | PARTIAL | order flips\n## Verdict: GAPS\n`);
  has(p.p0(false, P0_SHORT), "audit/second.md audits this build and does not say PASS");
  p.w.rm("audit/second.md");
  p.w.write("evidence/ci", `Snapshot: ${"0".repeat(64)}\nResult: PASS\n`);
  has(p.verify(false, sig), "--ci evidence/ci must cite the build");
  p.proof();
  p.w.write("audit/late.md", `Snapshot: ${sig}\nAC-1 | MISSING | none\n## Verdict: GAPS\n`);
  has(p.refused("build-id"), "review or audit files changed");
});

/** Trial 2: audit/S1-r1.md is a valid --audit; an audit of the stage with no build is refused; a failed
 * round needs its wave retry before the next snapshot; a blocked stage says so. */
test("stage audit files and repair before snapshot", () => {
  const p = new Project();
  p.init();
  p.cli("start", "S1");
  p.buildNotes();
  let sig = p.snapshot();
  p.w.write("review/code-S1.md", `Snapshot: ${sig}\nDoc not updated\nVerdict: REVISE\n`);
  p.root.write("items.py", "items=[2,1]  # kept, round 2");
  has(p.refused("snapshot", "S1", "--env", "runtime-v1"), "Log the repair first");
  p.cli("retry", "S1", "--failure", "REV-DOC", "--class", "solution");
  sig = p.snapshot();
  p.stamp(sig);
  p.w.write("evidence/ci", `Snapshot: ${sig}\nResult: PASS\n`);
  p.w.write("evidence/p0", `Snapshot: ${sig}\nLevel: E3\nData: order list 2,1 from the dev database\nResult: PASS\n`);
  p.w.write("audit/S1-r2.md", `Snapshot: ${sig}\nAC-1 | MET | run\n## Verdict: PASS\n`);
  p.w.write("audit/S1-r3.md", "Snapshot: NONE\nAC-1 | PARTIAL | blocked\n## Verdict: GAPS\n");
  has(p.verify(false, sig, "audit/S1-r2.md"), "S1-r3.md needs exactly one `Snapshot: <sig>` line");
  p.w.rm("audit/S1-r3.md");
  p.verify(true, sig, "audit/S1-r2.md");
  p.w.write("audit/S1-r4.md", "Snapshot: NONE\n## Verdict: GAPS\n");
  has(p.refused("build-id"), "review or audit files changed");
  has(p.cli("report"), "OPEN · not closed");
});

test("limit, stale and diff", () => {
  const p = new Project();
  p.root.write("shared.py", "x = 1");
  p.git("init", "-q");
  p.git("add", ".");
  p.git("commit", "-qm", "base");
  p.w.write("task.md", briefKeeping(ORDER_KEPT));
  p.cli("init");
  p.specAc();
  p.w.append("spec.md", `${ORDER_KEPT} | P0\n`);
  p.cli("plan", "S1", "--ac", "AC-1", "--p0-level", "2", "--limit", "needs the production database");
  p.cli("assign", "S1", "b-api", "items.py");
  p.cli("check-spec");
  p.cli("start", "S1");
  p.root.write("items.py", "items=[2,1]  # kept");
  has(p.cli("diff"), "+items=[2,1]  # kept");
  p.buildNotes();
  const sig = p.snapshot();
  p.stamp(sig);
  p.w.write("evidence/ci", `Snapshot: ${sig}\nResult: PASS\n`);
  p.w.write("evidence/p0", `Snapshot: ${sig}\nLevel: E3\nData: order list 2,1 from the dev database\nResult: PASS\n`);
  p.w.write("audit/one", `Snapshot: ${sig}\nAC-1 | MET | run\nK-1 | MET\n## Verdict: PASS\n`);
  p.verify(true, sig);
  p.asksDone();
  has(p.refused("close"), "K-1 | MET | evidence` rows only"); // a bare MET is no evidence
  p.w.write("audit/one", `Snapshot: ${sig}\nAC-1 | MET | run\nK-1 | MET | old orders 2,1\n## Verdict: PASS\n`);
  p.cli("reopen", "S1", "--reason", "audit rows");
  p.cli("start", "S1");
  p.verify(true, sig);
  p.cli("close", ...DEMO);
  has(p.cli("status"), "READY_FOR_UAT"); // the planning limit fell away: verified at E3
  p.root.write("items.py", "items=[1,2]  # changed after close");
  has(p.cli("status"), "STALE");
  lacks(p.awaitingUat(), SLUG);
});
