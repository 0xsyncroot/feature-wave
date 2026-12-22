/** qa.mjs with wave.mjs: runs, test points and case versions, and what a wave takes from them at verify and close. */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";
import { has, lacks, matches } from "./lib.js";
import { DEMO, type Json, points, Project, SLUG } from "./wave-fixture.js";

const REPORT = ["--qa", `.qa/${SLUG}/report.html`];

test("qa integration: from the registered run to the release", () => {
  const p = new Project();
  p.autoBrief();
  p.init();
  p.cli("start", "S1");
  p.proof();
  p.asksDone();
  const bid = p.cli("build-id");
  p.qa("init", SLUG, "--wave", SLUG);
  const q = p.q();
  q.write("testcases.yml", JSON.stringify({
    slug: SLUG, wave: SLUG, feature: "Order",
    basis: [{ id: "AC-1", kind: "ac", text: "Order", priority: "P0", negative: "n/a: fixture" }],
    cases: [{ id: "TC-W-001", title: "Order test", covers: ["AC-1"], type: "functional", priority: "P0", surface: "web", steps: ["Read data"],
      expected: ["ui: order 2,1"], automation: "manual: fixture", status: "ready", preconditions: ["The order list holds 2,1"] }],
  }));
  fs.mkdirSync(q.at("runs/001"));
  has(p.qaRefused("collect", SLUG, "--run", "001", "--build-id", bid), "register the run");
  has(p.qaRefused("start", SLUG, "--run", "001", "--build-id", "0".repeat(64)), "changed");
  p.qa("start", SLUG, "--run", "001", "--build-id", bid);
  has(p.qaRefused("start", SLUG, "--run", "001"), "already registered");
  q.write("runs/001/manual.yml", JSON.stringify([{ tc: "TC-W-001", status: "pass", actual: "2,1", evidence: ["audit.log"] }]));
  q.write("audit.log", "fixture order 2,1");
  p.qa("collect", SLUG, "--run", "001");
  p.qa("report", SLUG);
  has(q.read("report.html"), bid);
  p.cli("close", ...REPORT);
  assert.ok(!("released" in p.state()));
  const args = ["--quote", "fixture grant", "--target", "mock", "--evidence", "evidence/deploy.md"];
  p.w.write("evidence/deploy.md", "Result: PASS");
  p.refused("released", ...args);
  p.w.write("evidence/deploy.md", `Result: PASS\nTarget: mock\n${bid}`);
  p.cli("released", ...args);
  has(p.cli("report"), "RELEASED");
});

// ---- 5.2: evidence bound to the run, the build and the reviewed code (Codex review cases, both editions' logic)

test("qa run order and test points", () => {
  const p = new Project(), q = p.qaCase("orders");
  p.qaResults("orders", "001", [["desktop", "pass"], ["mobile", "pass"]]);
  p.qaResults("orders", "002", [["desktop", "pass"], ["mobile", "fail"]]);
  p.qa("collect", "orders", "--run", "002"); // collected first …
  p.qa("collect", "orders", "--run", "001"); // … the older run collected late must not hide the newer failure
  let st = p.qaStatus("orders");
  assert.equal(st.ready, false);
  assert.equal(st.last_run, "002");
  p.qaResults("orders", "003", [["desktop", "pass"]]); // desktop only: the mobile test point did not run
  p.qa("collect", "orders", "--run", "003");
  const bad: string[] = p.qaStatus("orders").criteria.filter((c: Json) => !c.ok).map((c: Json) => c.value);
  assert.ok(bad.some((v) => v.includes("TC-W-001[mobile]")), bad.join("\n"));
  p.qaResults("orders", "004", [["desktop", "pass"], ["mobile", "pass"]]);
  p.qa("collect", "orders", "--run", "004");
  assert.equal(p.qaStatus("orders").ready, true);
  // results produced before the run was registered belong to another run
  p.qa("start", "orders", "--run", "005");
  q.write("runs/005/pw.json", JSON.stringify({ stats: { startTime: "2020-01-01T00:00:00.000Z" }, suites: [] }));
  has(p.qaRefused("collect", "orders", "--run", "005"), "before run 005 was registered");
  q.rm("runs/005/pw.json");
  q.write("runs/005/manual.yml", JSON.stringify([{ tc: "TC-W-001", status: "pass", evidence: ["shot.png"] }]));
  has(p.qaRefused("collect", "orders", "--run", "005"), "give each row one of them");
  has(p.qaRefused("abort", "orders", "--run", "005", "--reason", "bad rows"), "produced results");
  q.write("runs/005/manual.yml", points([["desktop", "pass"], ["mobile", "pass"]]));
  p.qa("collect", "orders", "--run", "005");
  q.write("runs/005/manual.yml", JSON.stringify([{ tc: "TC-W-001", viewport: "desktop", status: "fail" }]));
  has(p.qaRefused("collect", "orders", "--run", "005"), "not re-written");
  p.qa("start", "orders", "--run", "006"); // registered, never collected: cannot be dropped silently
  st = p.qaStatus("orders");
  assert.deepEqual([st.ready, st.pending], [false, ["006"]]);
  p.qa("abort", "orders", "--run", "006", "--reason", "browser setup failed");
  assert.equal(p.qaStatus("orders").ready, true);
  q.rm("shot.png"); // evidence that no longer exists
  assert.equal(p.qaStatus("orders").ready, false);
});

test("qa undeclared viewports follow latest run", () => {
  const p = new Project();
  p.qaCase("orders", null, []);
  p.qaResults("orders", "001", [["mobile", "fail"], ["desktop", "pass"]]);
  p.qa("collect", "orders", "--run", "001");
  assert.equal(p.qaStatus("orders").ready, false);
  p.qaResults("orders", "002", [["chromium", "pass"]]); // the mobile project was removed
  p.qa("collect", "orders", "--run", "002");
  assert.equal(p.qaStatus("orders").ready, true);
});

test("qa case version, negative and deferral", () => {
  const p = new Project(), q = p.qaCase("orders", null, ["desktop"]);
  const ready = (): boolean => p.qaStatus("orders").ready;
  p.qaResults("orders", "001", [["desktop", "pass"]]);
  p.qa("collect", "orders", "--run", "001");
  assert.equal(ready(), true);
  const doc: Json = JSON.parse(q.read("testcases.yml"));
  doc.cases[0].expected = ["ui: order 1,2"]; // expected result changed after the run
  q.write("testcases.yml", JSON.stringify(doc));
  has(p.qaStatus("orders").criteria.find((c: Json) => c.name.includes("phiên bản")).value, "TC-W-001");
  p.qaResults("orders", "002", [["desktop", "pass"]]);
  p.qa("collect", "orders", "--run", "002");
  assert.equal(ready(), true);
  q.mkdir("defects");
  q.write("defects/BUG-001.md", "---\nid: BUG-001\nseverity: S3\nstatus: deferred\n---\nminor\n");
  assert.equal(ready(), false); // deferred without the user's OK counts as open
  q.write("defects/BUG-001.md", '---\nid: BUG-001\nseverity: S3\nstatus: deferred\nuser_ok: "để sau cũng được"\n---\nminor\n');
  assert.equal(ready(), true);
  delete doc.basis[0].negative;
  doc.cases.push({ ...doc.cases[0], id: "TC-W-002", type: "negative", status: "draft" });
  q.write("testcases.yml", JSON.stringify(doc));
  has(p.qaRefused("lint", "orders", "--ready"), "ready negative");
});

test("close recomputes qa for every wave", () => {
  const p = new Project();
  p.autoBrief();
  p.init();
  p.cli("start", "S1");
  p.proof();
  p.asksDone();
  let bid = p.cli("build-id");
  p.qaCase(SLUG, SLUG, ["desktop"]);
  p.reviewCases(SLUG); // the stage smoke of the repaired build needs reviewed cases
  p.qaResults(SLUG, "001", [["desktop", "fail"]], bid);
  p.qa("collect", SLUG, "--run", "001");
  p.qa("report", SLUG);
  has(p.refused("close", ...REPORT), "not passing");
  has(p.refused("close"), "is linked to this wave"); // linked QA for this build fails: no quiet close
  p.qaResults(SLUG, "002", [["desktop", "pass"]]); // passing run registered for no build
  p.qa("collect", SLUG, "--run", "002");
  has(p.refused("close"), "is linked to this wave");
  p.qaResults(SLUG, "003", [["desktop", "pass"]], bid);
  p.qa("collect", SLUG, "--run", "003");
  has(p.refused("close", ...REPORT), "older than run 003");
  p.qa("report", SLUG);
  has(p.refused("close", ...REPORT, ...DEMO), "QA defects repaired outside the repair limits: check-wave 001");
  p.cli("reopen", "S1", "--reason", "QA run 001 failed"); // the defect goes through the repair limits
  p.cli("start", "S1");
  p.cli("retry", "S1", "--failure", `${SLUG} 001 TC-W-001`, "--class", "impl");
  p.proof();
  p.asksDone();
  bid = p.cli("build-id");
  p.qaResults(SLUG, "004", [["desktop", "pass"]], bid);
  p.qa("collect", SLUG, "--run", "004");
  p.qa("report", SLUG);
  p.cli("retro");
  has(p.w.read("retro.md"), "QA check-wave run 001 failed");
  p.fillRetro("| L-1 | T-1, T-2 | NONE | one-off: the test fixture fails on purpose | |");
  p.cli("close", ...REPORT, ...DEMO);
  assert.equal(p.state().qa.run, "004");
});

/** Codex round 2 (N7, N10, N3): the build's own run decides; a later smoke can break it, never complete it. */
test("smoke cannot fill the build run", () => {
  const p = new Project();
  p.autoBrief();
  p.init();
  p.cli("start", "S1");
  p.proof();
  p.asksDone();
  const bid = p.cli("build-id");
  p.qaCase(SLUG, SLUG);
  p.qaResults(SLUG, "001", [["desktop", "pass"]], bid); // mobile never ran on the build
  p.qa("collect", SLUG, "--run", "001");
  p.qaResults(SLUG, "002", [["desktop", "pass"], ["mobile", "pass"]]); // smoke for no build
  p.qa("collect", SLUG, "--run", "002");
  has(p.refused("close", ...DEMO), "is linked to this wave");
  p.qaResults(SLUG, "003", [["desktop", "pass"], ["mobile", "pass"]], bid);
  p.qa("collect", SLUG, "--run", "003");
  p.qaResults(SLUG, "004", [["desktop", "pass"]]); // a partial smoke after a full build run is fine
  p.qa("collect", SLUG, "--run", "004");
  has(p.qa("status", SLUG, "--json", "--upto", "004"), "004");
  p.cli("close", ...DEMO);
  p.qaRefused("abort", SLUG, "--run", "004", "--reason", "x"); // collected runs are never aborted
  p.qaResults(SLUG, "005", [["desktop", "fail"]]); // a smoke after close finds a failure
  p.qa("collect", SLUG, "--run", "005");
  has(p.cli("status"), "QA failed after close");
  has(p.refused("accept", "all", "--build", p.state().build_id.slice(0, 12), "--quote", "ok"), "QA failed after close");
});

// ---- 5.3: two routes, no tiers; test cases in every wave

/** The test cases are designed while the build runs: start needs none; verify needs them lint clean, reviewed on this
 * set of cases, mapped in testcases.md, and the stage's P0 cases passing (the smoke). */
test("new wave needs cases, review and smoke", () => {
  const p = new Project();
  p.autoQa = false;
  p.init();
  p.cli("start", "S1"); // no test cases yet: the build and the test design run side by side
  has(p.proof(false), "test cases not ready for the stage smoke: no test cases");
  p.autoQa = true;
  const cases = p.fixtureCases()!, q = p.q();
  p.autoQa = false;
  const doc: Json = JSON.parse(q.read("testcases.yml"));
  doc.cases[0].expected = ["ui: the list shows 2,1 after a reload"]; // changed after the review
  q.write("testcases.yml", JSON.stringify(doc));
  p.qa("lint", SLUG);
  has(p.proof(false), "of an older set of cases");
  p.reviewCases(SLUG); // a new round on this set of cases
  q.write("testcases.md", "hand edit\n");
  has(p.proof(false), "testcases.md edited by hand");
  p.qa("lint", SLUG);
  has(p.proof(false), "stage smoke: P0 test case(s) of S1 not passing");
  p.passRun("smoke-1", cases);
  p.proof();
});

/** A case anyone can run and judge the same way: one objective, actions in steps, a checkable result, known data. */
test("lint refuses unclear cases", () => {
  const p = new Project(), q = p.qaCase("clarity");
  const doc: Json = JSON.parse(q.read("testcases.yml")), c: Json = doc.cases[0];
  Object.assign(c, { title: "Order page works correctly", steps: ["Open the order", "Check the list"], expected: ["ui: the list is shown properly"],
    preconditions: [], covers: ["AC-1"] });
  delete c.data;
  doc.cases.push({ ...c, id: "TC-W-002", title: "Save the list", steps: ["Save <list name>"], expected: ["ui: TBD"], preconditions: ["Owner logged in"] });
  q.write("testcases.yml", JSON.stringify(doc));
  const out = p.qaRefused("lint", "clarity");
  for (const want of ['vague title "Order page works correctly"', 'step "Check the list" is a check, not an action',
    'vague expected "ui: the list is shown properly"', "ready P0 case needs preconditions or data",
    'placeholder in steps: "Save <list name>"', 'placeholder in expected: "ui: TBD"']) has(out, want);
  matches(out, /^Cases: [0-9a-f]{12}/m);
});

/** qa lint: every `### R-n` of spec/spec.md is a basis item (kind spec) with a case per scenario; testcases.md is generated. */
test("testcases from spec scenarios and map", () => {
  const p = new Project();
  p.w.write("LAYOUT", "2\n");
  p.w.mkdir("plan");
  p.w.mkdir("spec");
  p.w.write("plan/plan.md", "# Plan\nAC-1 | The items shall preserve order | verify: python3 -I t.py | S1 | P0\n");
  p.w.write("spec/spec.md", "# Spec\n## Quy tắc\n\n### R-1 · Saving keeps the order. · nguồn: req.md:4\n"
    + "- Kịch bản: Cho 2,1, khi lưu, thì thấy 2,1\n- Kịch bản: Cho danh sách rỗng, khi lưu, thì thấy rỗng\n- Kiểm: AC-1 · e2e\n");
  p.qa("init", SLUG, "--wave", SLUG);
  const q = p.q();
  const oneCase = (i: number, covers: string[]): Json => ({ id: `TC-W-00${i}`, title: `case ${i}`, covers, type: "functional", priority: "P0", surface: "web",
    steps: ["Save"], expected: [`ui: result ${i}`], automation: "manual: fixture", status: "ready", viewports: ["desktop"], stage: "S1", preconditions: ["The list holds 2,1"] });
  const ac = { id: "AC-1", kind: "ac", text: "The items shall preserve order", priority: "P0", negative: "n/a: fixture" };
  const rule = { id: "R-1", kind: "spec", text: "Saving keeps the order", priority: "P1" };
  const write = (cases: Json[], basis: Json[] = [ac, rule]): void =>
    q.write("testcases.yml", JSON.stringify({ slug: SLUG, wave: SLUG, feature: "order", basis, cases, surfaces: ["web"], viewports: ["desktop"] }));
  write([oneCase(1, ["AC-1", "R-1"])]);
  has(p.qaRefused("lint", SLUG), "R-1: 2 scenario(s)");
  write([oneCase(1, ["AC-1", "R-1"])], [ac]);
  has(p.qaRefused("lint", SLUG), "R-1 ("); // a rule of the behaviour spec must be a basis item
  write([oneCase(1, ["AC-1", "R-1"]), oneCase(2, ["R-1"])]);
  p.qa("lint", SLUG);
  const map = q.read("testcases.md");
  for (const part of ["**Trước khi chạy**", "- The list holds 2,1", "**Các bước**", "**Kết quả phải thấy**"]) has(map, part); // a person reads the whole case, not a list repr
  for (const part of ["TỰ SINH", "R-1", "TC-W-002"]) has(map, part);
  q.write("testcases.md", map + "\nghi tay\n");
  has(p.qa("lint", SLUG), "edited by hand");
  lacks(q.read("testcases.md"), "ghi tay");
});
