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
      expected: ["ui: order 2,1"], automation: "manual: fixture", status: "ready", preconditions: ["The order list holds 2,1"],
      changes: ["fixture: takes the place of the wave's own TC-W-001"] }],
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
  doc.cases[0].changes.push("fixture: AC-1 now asks for 1,2");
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
  has(p.qa("lint", "orders", "--ready"), "what must this P0 criterion refuse, and which ready negative or security case or row shows it?");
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
  p.lintCases(SLUG); // the stage smoke of the repaired build needs a current map of the cases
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

/** The test cases are designed while the build runs: start needs none; verify needs them lint clean, mapped in
 * testcases.md, and the stage's P0 cases passing (the smoke). A review is asked for when somebody wants one; then it counts. */
test("new wave needs cases and smoke, and heeds a review of the cases", () => {
  const p = new Project();
  p.autoQa = false;
  p.init();
  const started = p.cli("start", "S1"), call: Json = JSON.parse(/^\{\n[\s\S]*?^\}$/m.exec(started)![0]);
  has(started, "in the same message as the builders' calls, also when you build the stage yourself");
  assert.equal(call.subagent_type, "test-engineer");
  has(call.prompt, `init ${SLUG} --wave ${SLUG}`, "- S1 · AC-1 · built by b-api (Software Engineer)");
  const next = (): Json[] => JSON.parse(p.cli("next"));
  assert.deepEqual(next().map((x) => x.action), ["execute-or-verify", "design-tests"]);
  assert.equal(next()[1]!.call.prompt, call.prompt);
  has(p.cli("resume"), `td-${SLUG} · Test Engineer · no test cases`);
  has(p.proof(false), "test cases not ready for the stage smoke: no test cases");
  p.autoQa = true;
  const cases = p.fixtureCases()!, q = p.q();
  p.autoQa = false;
  const doc: Json = JSON.parse(q.read("testcases.yml"));
  p.reviewCases(SLUG, "REVISE"); // somebody asked for a review: what it found is not walked past
  has(p.proof(false), "reviews/review-r1.md says REVISE");
  doc.cases[0].expected = ["ui: the list shows 2,1 after a reload"]; // the finding is repaired: another set of cases
  q.write("testcases.yml", JSON.stringify(doc));
  has(p.proof(false), "testcases.md older than testcases.yml");
  p.qa("lint", SLUG);
  assert.deepEqual(next().map((x) => x.action), ["execute-or-verify"], "the cases are there");
  has(p.proof(false), "stage smoke: P0 test case(s) of S1 not passing");
  q.write("testcases.md", "hand edit\n");
  has(p.proof(false), "testcases.md edited by hand");
  p.qa("lint", SLUG);
  has(p.proof(false), "stage smoke: P0 test case(s) of S1 not passing");
  p.passRun("smoke-1", cases);
  p.proof();
});

/** A case anyone can run and judge the same way: one goal, actions in steps, a checkable result, known data. */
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

/** qa lint: every `### R-n` of spec/spec.md is a basis item (kind spec), each scenario a case or a data row; testcases.md is generated. */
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
  has(p.qa("lint", SLUG), "R-1: 2 scenarios in ");
  write([{ ...oneCase(1, ["AC-1", "R-1"]), data: [{ list: "2,1" }, { list: "" }] }]); // a scenario is a row of a table …
  lacks(p.qa("lint", SLUG), "R-1: 2 scenarios");
  write([{ ...oneCase(1, ["AC-1", "R-1"]), expected: ["ui: 2,1 in that order", "ui: an empty list stays empty"] }]); // … or a check in a flow
  lacks(p.qa("lint", SLUG), "R-1: 2 scenarios");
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

test("many cases ask for a reason, never for more cases", () => {
  const p = new Project(), q = p.qaCase("orders", null, ["desktop"]);
  const doc: Json = JSON.parse(q.read("testcases.yml")), one = doc.cases[0];
  const write = (n: number, p0: number): string => {
    doc.cases = Array.from({ length: n }, (_, i) => ({ ...one, id: `TC-W-${String(i + 1).padStart(3, "0")}`, title: `order of list ${i + 1}`, expected: [`ui: row ${i + 1}`], priority: i < p0 ? "P0" : "P1" }));
    q.write("testcases.yml", JSON.stringify(doc));
    return p.qa("lint", "orders");
  };
  lacks(write(3, 3), "more than one feature mostly needs"); // a small set is judged by nobody's figures
  const out = write(12, 9);
  has(out, "size: 12 cases for 1 criteria (12.0 each), 9 of them P0 (75%)");
  has(out, "more than one feature mostly needs");
  has(write(13, 1), "more than one feature mostly needs"); // however few of them are P0
  lacks(write(12, 1), "more than one feature mostly needs");
  write(13, 1);
  q.write("test-basis.md", "# Test basis\nSize: the one criterion is a price table with twelve sources\n");
  lacks(p.qa("lint", "orders"), "more than one feature mostly needs");
});

test("after a fix the defect's cases and their neighbours run, not every P0", () => {
  const p = new Project(), q = p.qaCase("orders", null, ["desktop"]);
  const doc: Json = JSON.parse(q.read("testcases.yml")), one = doc.cases[0];
  doc.basis.push({ id: "AC-2", kind: "ac", text: "The total shall be shown", priority: "P0", negative: "n/a: fixture" });
  doc.cases.push({ ...one, id: "TC-W-002", title: "total of a list", covers: ["AC-2"], expected: ["ui: total 3"] });
  q.write("testcases.yml", JSON.stringify(doc));
  q.mkdir("defects");
  q.write("defects/BUG-001.md", "---\nid: BUG-001\nseverity: S2\nstatus: fixed\ntc: TC-W-001\ncovers: [AC-1]\n---\nwrong order\n");
  const out = p.qa("select", "orders");
  has(out, "TC-W-001");
  lacks(out, "TC-W-002");
});

test("a data row nobody ran is no pass", () => {
  const p = new Project(), q = p.qaCase("orders", null, ["desktop"]);
  const doc: Json = JSON.parse(q.read("testcases.yml"));
  doc.cases[0].data = [{ total: "499.999" }, { total: "500.000" }, { total: "500.001" }];
  q.write("testcases.yml", JSON.stringify(doc));
  const run = (id: string, rows: number[]): string => {
    p.qa("start", "orders", "--run", id);
    const steps = rows.map((n) => ({ title: `row ${n}: a total`, duration: 3, steps: [{ title: "submit", duration: 1 }, { title: "verify", duration: 1 }] }));
    q.write(`runs/${id}/pw.json`, JSON.stringify({ suites: [{ specs: [{ title: "TC-W-001 prices", tags: ["TC-W-001"], tests: [{ projectName: "desktop",
      results: [{ status: "passed", duration: 3, steps, attachments: [{ name: "db", contentType: "text/plain", body: Buffer.from("3 rows").toString("base64") }] }] }] }] }] }));
    return p.qa("collect", "orders", "--run", id);
  };
  has(run("001", [1]), "1/3 data rows ran"); // what a row does inside is no further row
  assert.equal(p.qaStatus("orders").ready, false);
  has(run("002", [1, 1, 4]), "1/3 data rows ran"); // nor is the same row again, or one the table does not have
  lacks(run("003", [1, 2, 3]), "data rows ran");
  assert.equal(p.qaStatus("orders").ready, true);
});

test("the rows of a table as tests of their own: each is red or green by itself", () => {
  const p = new Project(), q = p.qaCase("orders", null, ["desktop"]);
  const doc: Json = JSON.parse(q.read("testcases.yml"));
  doc.cases[0].data = [{ total: "499.999" }, { total: "500.000" }, { total: "500.001" }];
  q.write("testcases.yml", JSON.stringify(doc));
  const run = (id: string, rows: [number, string[]][]): Json => {
    p.qa("start", "orders", "--run", id);
    q.write(`runs/${id}/pw.json`, JSON.stringify({ suites: [{ specs: rows.map(([n, tries]) => ({ title: `TC-W-001 row ${n}: a total`, tags: ["TC-W-001"],
      tests: [{ projectName: "desktop", results: tries.map((status) => ({ status, duration: 3, errors: status === "passed" ? [] : [{ message: `row ${n} is wrong` }],
        attachments: [{ name: "db", contentType: "text/plain", body: Buffer.from("seen").toString("base64") }] })) }] })) }] }));
    p.qa("collect", "orders", "--run", id);
    return JSON.parse(q.read(`runs/${id}/results.json`)).results[0];
  };
  assert.deepEqual([run("001", [[1, ["passed"]], [2, ["passed"]], [3, ["passed"]]])].map((r) => [r.status, r.rows]), [["pass", undefined]]);
  assert.equal(p.qaStatus("orders").ready, true);
  assert.equal(run("002", [[1, ["passed"]], [3, ["passed"]]]).rows, "2/3"); // row 2 did not run
  assert.equal(p.qaStatus("orders").ready, false);
  const red = run("003", [[1, ["passed"]], [2, ["failed"]], [3, ["failed"]]]);
  assert.equal(red.status, "fail"); // one row fails every time: that is no flaky case
  has(red.error, "row 2 is wrong");
  has(red.error, "row 3 is wrong"); // the second fault is not hidden behind the first
  assert.equal(run("004", [[1, ["passed"]], [2, ["failed", "passed"]], [3, ["passed"]]]).status, "flaky");
});

test("the case a P0 criterion names for its refusal exists and passes; a failing P1 case of it counts too", () => {
  const p = new Project(), q = p.qaCase("orders", null, ["desktop"]);
  const doc: Json = JSON.parse(q.read("testcases.yml")), one = doc.cases[0];
  const write = (): void => q.write("testcases.yml", JSON.stringify(doc));
  doc.basis[0] = { ...doc.basis[0], kind: "ac", priority: "P0", negative: "TC-W-009 row 1" };
  write();
  has(p.qaRefused("lint", "orders"), "negative: names TC-W-009, which is no live case");
  doc.basis[0].negative = "TC-W-002 row 1";
  // twenty other cases, so that one failure stays inside the 5% of P1
  doc.basis.push({ id: "AC-2", kind: "ac", text: "The total shall be shown", priority: "P1" });
  doc.cases.push({ ...one, id: "TC-W-002", title: "another user's order", type: "security", priority: "P1", expected: ["net: 403"] });
  for (let i = 3; i < 23; i++) doc.cases.push({ ...one, id: `TC-W-${String(i).padStart(3, "0")}`, title: `total ${i}`, covers: ["AC-2"], priority: "P1", expected: [`ui: total ${i}`] });
  write();
  const run = (id: string, failing: string[]): Json => {
    p.qa("start", "orders", "--run", id);
    q.write("shot.png", "x");
    q.write(`runs/${id}/manual.yml`, JSON.stringify(doc.cases.map((c: Json) => ({ tc: c.id, viewport: "desktop", status: failing.includes(c.id) ? "fail" : "pass", evidence: ["shot.png"] }))));
    p.qa("collect", "orders", "--run", id);
    return p.qaStatus("orders");
  };
  assert.equal(run("001", ["TC-W-002"]).ready, false);
  doc.basis[0].negative = "n/a: nothing to refuse";
  write();
  const st = run("002", ["TC-W-002"]);
  assert.equal(st.ready, false);
  has(st.criteria.find((c: Json) => !c.ok).value, "TC-W-002"); // 20 of 21 P1 cases pass, but this one shows a P0 criterion
  assert.equal(run("003", ["TC-W-005"]).ready, true); // the 5% is for the rest
});

test("an expected value changed after a run needs its reason in changes:", () => {
  const p = new Project(), q = p.qaCase("bent"), doc = JSON.parse(q.read("testcases.yml")), c = doc.cases[0];
  delete c.changes;
  const save = (): void => q.write("testcases.yml", JSON.stringify(doc)), fine = (): void => { save(); p.qa("lint", "bent"); };
  const bent = (rid: string): void => { save(); has(p.qaRefused("lint", "bent"), `TC-W-001: an expected value changed after run ${rid}`); };
  c.expected = ["ui: order 2,1", "ui: total 30"];
  fine(); // nobody ran it yet: the author edits freely
  p.qa("start", "bent", "--run", "001");
  c.expected.push("ui: two rows");
  fine(); // one more check changes nothing that was expected
  c.expected[1] = "ui: total 29"; // bent to what the app shows
  bent("001");
  c.changes = ["2026-12-25 td-bent: total 30 to 29 — AC-1 says the discount comes first"];
  fine();
  p.qa("start", "bent", "--run", "002");
  c.expected[1] = "ui: total 28"; // the old reason does not cover a second change
  bent("002");
  c.expected[1] = "ui: total 29";
  c.data = [{ sum: 499999, fee: 30000 }, { sum: 500000, fee: 0 }];
  fine();
  p.qa("start", "bent", "--run", "003");
  c.data[1].fee = 30000; // the rows of a table are expected values too
  bent("003");
  c.data = [{ sum: 499999, fee: 30000 }]; // a table of one row is a table
  c.changes.push("2026-12-25 td-bent: one row — AC-1 has one limit");
  fine();
  p.qa("start", "bent", "--run", "004");
  c.data[0].fee = 0;
  bent("004");
  c.expected = ["ui: total {total}"];
  c.data = { total: 30, listing: "seed.a" };
  c.changes.push("2026-12-25 td-bent: no table — AC-1 names one total");
  fine();
  p.qa("start", "bent", "--run", "005");
  c.data.listing = "seed.b"; // a name that no expected line uses is no expected value
  fine();
  c.data.total = 29;
  bent("005");
  c.data = [{ sum: 499999, fee: 30000 }, { sum: 500000, fee: 30000 }];
  c.expected = ["ui: order 2,1", "ui: total 29", "ui: two rows"];
  c.changes = c.changes.slice(0, 1);
  for (const rid of ["004", "005"]) q.write(`runs/${rid}/run.json`, JSON.stringify({ ...JSON.parse(q.read(`runs/${rid}/run.json`)), expects: {} }));
  bent("003");
  const { expects, ...older } = JSON.parse(q.read("runs/003/run.json"));
  assert.ok(expects["TC-W-001"]);
  q.write("runs/003/run.json", JSON.stringify(older)); // a run registered before this rule asks for nothing
  fine();
});

/** A verified wave with three cases of its own: 001 is P0 and tried by hand, 002 has a test, 003 is tried by hand. */
function ownCases(before?: (p: Project) => void) {
  const p = new Project();
  p.autoBrief();
  before?.(p);
  p.init();
  p.cli("start", "S1");
  p.proof();
  p.asksDone();
  const q = p.q(), cfg: Json = JSON.parse(q.read("testcases.yml")), one: Json = cfg.cases[0], all = ["TC-W-001", "TC-W-002", "TC-W-003"];
  cfg.feature = "own cases"; // from here on the test runs them itself
  cfg.cases = all.map((id, i) => ({ ...one, id, title: `${one.title} ${i}`, steps: [`Open order ${i}`], priority: i ? "P1" : "P0", ...(i === 1 ? { automation: "tests/order.spec.ts" } : {}) }));
  const save = (): void => q.write("testcases.yml", JSON.stringify(cfg));
  save();
  q.mkdir("tests");
  q.write("tests/order.spec.ts", spec("TC-W-002"));
  p.qa("lint", SLUG);
  const rows = (rid: string, ids: string[], bad: string[] = [], more: Json = {}): void => {
    q.mkdir(`runs/${rid}`);
    q.write(`runs/${rid}/manual.yml`, JSON.stringify(ids.map((tc) => ({ tc, viewport: "desktop", status: bad.includes(tc) ? "fail" : "pass", evidence: ["shot.png"], ...more }))));
  };
  const start = (rid: string, build = true): string => p.qa("start", SLUG, "--run", rid, ...(build ? ["--build-id", /\b[0-9a-f]{64}\b/.exec(p.cli("build-id"))![0]] : []));
  const run = (rid: string, ids = all, bad: string[] = []): string => { start(rid, false); rows(rid, ids, bad); return p.qa("collect", SLUG, "--run", rid); };
  return { p, q, cfg, all, save, rows, start, run };
}
const spec = (id: string): string => `test('${id} order', { tag: ['@${id}'] }, async () => { expect(1).toBe(1); });\n`;
const BOTH = "2 case(s) already passed on these files (r1)";

test("the final run takes over what already passed on the same files, but never a P0 case", () => {
  const { p, q, cfg, save, rows, start, run } = ownCases(), missing = (): string => p.qaStatus(SLUG).criteria.at(-1).value;
  run("r1", undefined, ["TC-W-003"]);
  let out = start("r2"); // the failed case is left, and the P0 case runs on the delivered build
  has(out, "1 case(s) already passed on these files (r1)", '--grep "(@TC-W-001|@TC-W-003)');
  rows("r2", ["TC-W-001", "TC-W-003"]);
  has(p.qa("collect", SLUG, "--run", "r2"), "3 results", "1 of them taken over from r1");
  has(missing(), "1 kết quả lấy lại từ r1");
  assert.equal(p.qaStatus(SLUG).ready, true);
  p.qa("report", SLUG);

  q.write("tests/order.spec.ts", spec("TC-W-002").replace("toBe(1)", "toBe(2)")); // another test
  out = start("r3"); // r1 failed on 003 on these same files: it is run again, whatever came later
  lacks(out, "already passed");
  rows("r3", ["TC-W-001"]);
  p.qa("collect", SLUG, "--run", "r3");
  has(missing(), "thiếu 2");

  start("r4", false); // a run that is not for the build takes nothing over
  rows("r4", ["TC-W-002"]);
  has(p.qa("collect", SLUG, "--run", "r4"), "r4: 1 results");

  start("r5");
  p.root.write("items.py", p.root.read("items.py") + "\n# another build\n"); // the product moved
  p.refused("build-id");
  rows("r5", ["TC-W-003"]);
  p.qaRefused("collect", SLUG, "--run", "r5");
  run("r6");
  p.cli("reopen", "S1", "--reason", "fixture");
  p.cli("start", "S1");
  p.proof();
  has(start("r7"), "2 case(s) already passed on these files (r6)", '--grep "(@TC-W-001)');
  rows("r7", ["TC-W-001"]);
  has(p.qa("collect", SLUG, "--run", "r7"), "3 results", "2 of them taken over from r6");
  cfg.cases[2].steps = ["Open the last order"]; // another case
  save();
  has(start("r8"), "1 case(s) already passed on these files (r6)");
});

test("another test is another test: its helper, its hook, its group, a file it reads", () => {
  const { q, start, run } = ownCases(), file = "tests/order.spec.ts";
  const group = (value: number): string => `test.describe('orders', { tag: '@TC-W-002' }, () => {\n  test('order', async () => {\n    expect(1).toBe(${value});\n  });\n});\n`;
  const first = "const sorted = (xs) => xs.length >= 1;\ntest.beforeEach(async ({ page }) => { await page.goto('/'); });\n" + spec("TC-W-002") + "test('other', { tag: ['@TC-W-003'] }, async () => {\n  expect(1).toBe(1);\n});\n";
  let n = 1;
  const kept = (before: string, after: string): string[] => {
    q.write(file, before);
    run(`a${n}`);
    q.write(file, after);
    const out = start(`b${n}`);
    q.mkdir(`runs/b${n}`);
    q.write(`runs/b${n++}/manual.yml`, "[]");
    return /already passed on these files/.test(out) ? [/^(\d) case/m.exec(out)![1]!, /@TC-W-002/.test(out) ? "again" : "kept"] : ["0", "again"];
  };
  assert.deepEqual(kept(first, first.replace(">= 1", ">= 99")), ["1", "again"], "a helper of the file");
  assert.deepEqual(kept(first, first.replace("goto('/')", "goto('/orders')")), ["1", "again"], "a hook of the file");
  assert.deepEqual(kept(group(1), group(2)), ["1", "again"], "the tag stands on the group");
  const other = (text: string): string => text.replace("  expect(1).toBe(1);\n});", "  expect(1).toBe(3);\n});"), flow = "test.describe.configure({ mode: 'serial' });\n" + first;
  assert.deepEqual(kept(first, other(first)), ["2", "kept"], "the test of another case");
  assert.deepEqual(kept(flow, other(flow)), ["1", "again"], "the test before it in a flow");
});

test("nothing is taken over when what every test shares has changed, and the run says what", () => {
  const { p, q, start, run } = ownCases((p) => p.root.write("config.py", "LIMIT=10\n"));
  q.mkdir("lib");
  q.write("lib/data.ts", "export const orders = [2, 1];\n");
  run("r1");
  has(start("r2"), BOTH);
  p.qa("abort", SLUG, "--run", "r2", "--reason", "only looked");

  q.write("lib/data.ts", "export const orders = [];\n");
  let out = start("r3");
  lacks(out, "already passed");
  has(out, "changed since r1: ", "lib/data.ts");
  q.write("lib/data.ts", "export const orders = [2, 1];\n");
  has(start("r4"), BOTH);
  p.qa("abort", SLUG, "--run", "r4", "--reason", "only looked");
  // wherever an agent puts what the tests load; what runs and people write there is no part of a test
  for (const [i, f] of ["pages/OrderPage.ts", "tests/support/login.ts", "playwright.config.ts", "../global-setup.ts"].entries()) {
    q.mkdir(f.includes("/") ? f.replace(/\/[^/]*$/, "") : ".");
    q.write(f, "export default {};\n");
    const said = start(`h${i}`);
    has(said, "changed since r1: ", f.replaceAll("../", ""));
    lacks(said, "already passed");
    q.rm(f);
    p.qa("abort", SLUG, "--run", `h${i}`, "--reason", "only looked");
  }
  for (const f of ["defects/shot.png", "evidence/walks/walks.json", "probes/look.ts", "report.html", "../other/testcases.yml", "../other/tests/a.ts"]) {
    q.mkdir(f.includes("/") ? f.replace(/\/[^/]*$/, "") : ".");
    q.write(f, "x: 1\n");
  }
  has(start("r4b"), BOTH);

  p.cli("reopen", "S1", "--reason", "database migrated"); // same files, other data
  p.cli("start", "S1");
  const env = "runtime-v2 after migration 0042", sig = p.cli("snapshot", "S1", "--env", env).trim();
  p.stamp(sig);
  p.w.write("evidence/ci", `Snapshot: ${sig}\nResult: PASS\n`);
  p.w.write("evidence/p0", `Snapshot: ${sig}\nLevel: E3\nData: order list 2,1 from the dev database\nOrder kept 2,1\nResult: PASS\n`);
  p.w.write("audit/one", `Snapshot: ${sig}\nAC-1 | MET | fixture\n## Verdict: PASS\n`);
  p.call(true, "verify", ["S1", "--env", env, "--snapshot", sig, "--ci", "evidence/ci", "--p0", "evidence/p0", "--audit", "audit/one"]);
  out = start("r5");
  lacks(out, "already passed");
  has(out, "changed since r1: the environment (--env)");
});

test("a file no stage owns: another session's edit is named, any other voids the earlier results", () => {
  const { p, start, run } = ownCases((p) => {
    p.root.write("config.py", "LIMIT=10\n");
    p.root.write(".gitignore", ".wave/\n.qa/\n");
    p.git("init", "-q"); p.git("add", "."); p.git("commit", "-qm", "base");
  });
  const wrote = (session: string, file: string): void => p.root.append(".wave/touched.log", `${Math.floor(Date.now() / 1000) + 2}\t${session}\t${file}\n`);
  const look = (rid: string): string => { const out = start(rid); p.qa("abort", SLUG, "--run", rid, "--reason", "only looked"); return out; };
  wrote("mine", `.wave/${SLUG}/task.md`);
  run("r1");
  p.root.write("config.py", "LIMIT=5\n");
  wrote("theirs", "config.py");
  has(look("r2"), BOTH);
  has(p.call(true, "build-id", []), "Changed by another session, and no stage owns it: config.py");

  wrote("mine", "config.py"); // this wave's own hand in it
  has(p.call(true, "build-id", []), "Changed, and no stage owns it: config.py", "wave scope");
  const out = look("r3");
  lacks(out, "already passed");
  has(out, "config.py (no stage owns it)");
  p.cli("scope", "config.py", "--reason", "a limit for the import, nothing here reads it");
  has(look("r4"), BOTH);
});

test("results of a run during which something changed hold for no later run", () => {
  const { p, q, rows, start } = ownCases();
  start("r1", false);
  q.mkdir("lib");
  q.write("lib/data.ts", "export const orders = [];\n"); // while it runs
  rows("r1", ["TC-W-002", "TC-W-003"]);
  has(p.qa("collect", SLUG, "--run", "r1"), "Changed during this run: ", "lib/data.ts");
  lacks(start("r2"), "already passed");
  p.qa("abort", SLUG, "--run", "r2", "--reason", "only looked");

  start("r3", false);
  q.write("tests/order.spec.ts", spec("TC-W-002").replace("toBe(1)", "toBe(2)")); // only one test, while it runs
  rows("r3", ["TC-W-002", "TC-W-003"]);
  p.qa("collect", SLUG, "--run", "r3");
  has(start("r4"), "1 case(s) already passed on these files (r3)", "@TC-W-002");
});
