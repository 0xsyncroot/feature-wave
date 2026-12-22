/** An environment that cannot run a test does not stop the wave, and does not pass for a test that ran. Events are explained when they happen. */
import * as assert from "node:assert/strict";
import { test } from "node:test";
import { has, lacks } from "./lib.js";
import { DEMO, P0_FULL, Project, SLUG } from "./wave-fixture.js";

const TRIED = "docker compose up db: no space left on device", NEEDS = "a SQL Server test database";
const LIMIT = ["S1", "--level", "2", "--tried", TRIED, "--needs", NEEDS, "--evidence", "evidence/db.log"];
const P0_E2 = P0_FULL.replace(/^Level: E\d/m, "Level: E2");
type Row = Record<string, unknown>;

/** S1 runs; two P0 cases, of which the environment can run the first. */
function wave(): Project {
  const p = new Project();
  p.autoBrief();
  p.init();
  p.cli("start", "S1");
  p.autoQa = false;
  const q = p.q(), doc = JSON.parse(q.read("testcases.yml"));
  doc.feature = "two cases";
  doc.cases.push({ ...doc.cases[0], id: "TC-W-002", title: "Order after a restart" });
  q.write("testcases.yml", JSON.stringify(doc));
  p.reviewCases(SLUG);
  p.w.mkdir("evidence");
  p.w.write("evidence/db.log", "no space left on device\n");
  return p;
}
const ran = (tc: string, status = "pass"): Row => ({ tc, viewport: "desktop", status, evidence: ["shot.png"] });
const held = (tc: string, more: Row = {}): Row => ({ ...ran(tc, "blocked"), actual: TRIED, needs: NEEDS, ...more });
function run(p: Project, rid: string, rows: Row[], build = ""): string {
  p.qa("start", SLUG, "--run", rid, ...(build ? ["--build-id", build] : []));
  p.q().mkdir(`runs/${rid}`);
  p.q().write(`runs/${rid}/manual.yml`, JSON.stringify(rows));
  return p.qa("collect", SLUG, "--run", rid);
}
const verify = (p: Project, ok: boolean, p0 = P0_E2): string => { if (p.w.has("retro.md")) p.fillRetro(); p.buildNotes(); return p.p0(ok, p0); };

test("a case the environment cannot run is recorded once, and the wave goes on to the hand-off", () => {
  const p = wave();
  run(p, "001", [ran("TC-W-001"), held("TC-W-002")]);
  has(verify(p, false, P0_FULL), "wave limit check-wave S1");
  has(p.cli("limit", ...LIMIT), "S1 goes on at E2");
  has(p.w.read("retro.md"), `environment limit S1 · needs: ${NEEDS}`);
  p.w.names("review", /./).forEach((n) => p.w.write(`review/${n}`, "No defects found.\nVerdict: PASS\n"));
  verify(p, true);
  p.asksDone();
  run(p, "002", [ran("TC-W-001"), held("TC-W-002")], p.cli("build-id"));
  p.cli("retro");
  p.w.append("retro.md", "| L-1 | T-1 | NONE | one-off: the fixture has no database | |\n");
  has(p.cli("close", ...DEMO), "Closed with 1 test case(s) this environment could not run: TC-W-002");
  const report = p.cli("report");
  for (const s of ["## Not tested here", "TC-W-002 P0", `needs: ${NEEDS}`, "VERIFIED · limits:"]) has(report, s);
  lacks(report, "READY_FOR_UAT");
  has(p.qa("status", SLUG), "READY TO HAND OVER, 1 CASE(S) NOT RUN HERE");
  p.qa("report", SLUG);
  has(p.q().read("report.html"), "Chưa chạy được ở môi trường này");
});

test("a wave with cases that never ran cannot be recorded as released", () => {
  const p = wave();
  run(p, "001", [ran("TC-W-001"), held("TC-W-002")]);
  p.cli("limit", ...LIMIT);
  verify(p, true);
  p.asksDone();
  const bid = p.cli("build-id"), args = ["--quote", "ship it", "--target", "staging", "--evidence", "evidence/deploy"];
  run(p, "002", [ran("TC-W-001"), held("TC-W-002")], bid);
  p.qa("report", SLUG);
  p.w.append("retro.md", "| L-1 | T-1 | NONE | one-off: the fixture has no database | |\n");
  p.cli("close", "--qa", `.qa/${SLUG}/report.html`, ...DEMO);
  p.w.write("evidence/deploy", `${bid}\nTarget: staging\nResult: PASS\n`);
  has(p.refused("released", ...args), `TC-W-002 (needs ${NEEDS}) never ran`);
  run(p, "003", [ran("TC-W-001"), ran("TC-W-002", "fail")], p.cli("build-id")); // it can run now, and it fails
  p.refused("released", ...args);
  run(p, "004", [ran("TC-W-001"), ran("TC-W-002")], bid);
  p.qa("report", SLUG);
  p.cli("released", ...args);
});

test("an environment failure does not stand in for the repair of a review finding", () => {
  const p = wave();
  run(p, "001", [ran("TC-W-001"), held("TC-W-002")]);
  p.cli("limit", ...LIMIT);
  p.w.mkdir("review");
  p.w.write("review/code-S1.md", `Snapshot: ${"a".repeat(64)}\nM1: sort is not stable\nVerdict: REVISE\n`);
  has(p.refused("snapshot", "S1", "--env", "v1"), "retry");
});

test("a blocked case needs its reason, and never covers a failure", () => {
  const p = wave();
  has(run(p, "001", [ran("TC-W-001"), held("TC-W-002", { needs: "" })]), "it counts as a failure");
  assert.deepEqual(p.qaStatus(SLUG).cannot_run, []);
  run(p, "002", [ran("TC-W-001"), held("TC-W-002", { evidence: ["gone.log"] })]);
  assert.deepEqual(p.qaStatus(SLUG).cannot_run, [], "no file shows the attempt");
  run(p, "003", [ran("TC-W-001"), ran("TC-W-002", "fail")]);
  run(p, "004", [ran("TC-W-001"), held("TC-W-002")]);
  assert.deepEqual(p.qaStatus(SLUG).cannot_run, [], "it failed when it last ran");
  p.cli("limit", ...LIMIT);
  has(verify(p, false), "TC-W-002");
  run(p, "005", [held("TC-W-001"), held("TC-W-002")]);
  assert.equal(p.qaStatus(SLUG).ready, false, "nothing ran at all: not ready to hand over");
});

test("an environment that keeps failing leads to wave limit, which frees the stage", () => {
  const p = wave();
  for (let i = 0; i < 3; i++) p.cli("retry", "S1", "--failure", "db down", "--class", "infra");
  const said = p.refused("retry", "S1", "--failure", "db down", "--class", "infra");
  for (const s of ["not a reason to stop the wave", "wave limit check-wave S1"]) has(said, s);
  has(p.refused("snapshot", "S1", "--env", "v1"), "is blocked");
  p.cli("limit", ...LIMIT);
  p.snapshot();
});

test("wave limit asks for proof, and a destructive wave for the person", () => {
  const p = wave(), but = (flag: string, value: string): string[] => LIMIT.map((x, i) => (LIMIT[i - 1] === flag ? value : x));
  has(p.refused("limit", ...but("--tried", "no db")), "--tried");
  has(p.refused("limit", ...but("--evidence", "evidence/none.log")), "--evidence");
  has(p.refused("limit", ...but("--level", "3")), "below E3");
  p.setState({ ...p.state(), destructive: true });
  has(p.refused("limit", ...LIMIT), "the person's decision");
  p.cli("limit", ...LIMIT, "--quote", "go on without it");
  p.w.write("wave.json", p.w.read("wave.json").replace('"rules": 4', '"rules": 3')); // older waves have it too
  p.cli("limit", ...LIMIT, "--quote", "go on without it");
});

test("an event gets its row when it happens, and the next builder reads why", () => {
  const p = new Project();
  p.explain = false;
  p.init();
  p.cli("start", "S1");
  has(p.cli("retry", "S1", "--failure", "SORT", "--class", "impl"), "retro.md: 1 new event(s)");
  lacks(p.cli("retry", "S1", "--failure", "SORT", "--class", "impl", "--progress"), "new event");
  has(p.w.read("retro.md"), "| T-1 | repair S1 · impl · SORT · 2 round(s) |");
  lacks(p.w.read("retro.md"), "T-2");
  lacks(p.mission(true), "Already happened");
  has(p.p0(false, P0_FULL), "retro.md T-1 (repair S1 · impl · SORT · 2 round(s)): fill expected");
  p.fillRetro();
  has(p.mission(true), "Why: the fixture reversed it");
  p.proof();
});

test("what went differently before the build is explained before it starts", () => {
  const p = new Project();
  p.explain = false;
  p.w.write("decisions.md", "- D-1 · Free shipping counts before the discount · USER (2026-12-22): \"before\"\n");
  p.init();
  has(p.refused("start", "S1"), "person decided");
  p.fillRetro();
  p.cli("start", "S1");
});

test("a wave from before these rules is not asked for its rows until close", () => {
  const p = new Project();
  p.explain = false;
  p.init();
  p.setState({ ...p.state(), rules: 3 });
  p.cli("start", "S1");
  lacks(p.cli("retry", "S1", "--failure", "SORT", "--class", "impl"), "retro.md");
  p.proof();
});
