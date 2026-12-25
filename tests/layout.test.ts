/** 5.3: a new wave gets the folder layout (layout.json); a wave started before keeps its flat files. */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { BRIEF, has, lacks, node, PHASE_A, put, QA, type Ran, read, run, SKILL, tmp, WAVE } from "./lib.js";
import { dumps } from "./py-json.js";

const INIT = path.join(SKILL, "scripts/wave-init.sh");
const TASK = `# Task brief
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
`;

/** A grey picture, 390 x 1. */
function png(): Buffer {
  const chunk = (tag: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(tag, "latin1"), data]), n = Buffer.alloc(4), crc = Buffer.alloc(4);
    n.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(body));
    return Buffer.concat([n, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(390, 0); head.writeUInt32BE(1, 4); head[8] = 8;
  return Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), chunk("IHDR", head), chunk("IDAT", deflateSync(Buffer.alloc(391))), chunk("IEND", Buffer.alloc(0))]);
}

const isFile = (p: string): boolean => fs.statSync(p, { throwIfNoEntry: false })?.isFile() ?? false;
const isDir = (p: string): boolean => fs.statSync(p, { throwIfNoEntry: false })?.isDirectory() ?? false;
const mkdir = (p: string): void => { fs.mkdirSync(p, { recursive: true }); };

/** An empty git repository; `call` runs a script in it and checks how it ended. */
function repo() {
  const root = tmp();
  assert.equal(run("git", ["init", "-q", root]).code, 0);
  const o = { cwd: root, timeout: 20_000 };
  const call = (r: Ran): string => { assert.equal(r.code, 0, r.out); return r.out; };
  return {
    root,
    init: (slug: string): string => call(run("bash", [INIT, slug, root], o)),
    script: (file: string, ...args: string[]): string => call(node(file, args, o)),
  };
}

describe("folder layout", () => {
  test("a new wave: folders, paths and stray files", () => {
    const { root, init, script } = repo(), w = path.join(root, ".wave/demo");
    script(BRIEF, "init", "demo", "--root", root);
    assert.equal(read(path.join(w, "LAYOUT")).trim(), "2");
    assert.ok(isFile(path.join(w, "intent/raw.md")));
    init("demo");
    for (const d of ["plan/plan.md", "build/inbox/lead.md", "work/scratch", "evidence/review", "build/design/ref"]) assert.ok(fs.existsSync(path.join(w, d)), d);
    assert.ok(!fs.existsSync(path.join(w, "spec.md")));
    assert.ok(!fs.existsSync(path.join(root, "design")));
    let out = script(WAVE, "paths", "demo");
    has(out, "W/plan/plan.md");
    lacks(out, "stray");
    put(path.join(w, "diag2.mjs"), "x");
    put(path.join(w, "evidence/notes.txt"), "x");
    out = script(WAVE, "paths", "demo");
    has(out, "W/diag2.mjs");
    has(out, "W/evidence/notes.txt");
  });

  /** Why a round was refused, from each report format; a pass and a minor item give no reason. */
  test("the index reads the formats reviewers write", async () => {
    const { roundReasons, roundVerdict } = await import(pathToFileURL(WAVE).href) as typeof import("../src/wave.js"); // the source needs the build's edition
    for (const [text, want] of [
      ["| A1 | same | s:1 | - |\n| R-2 | narrowed | spec.md:9 | the limit case is gone |\n", ["R-2 narrowed: the limit case is gone"]],
      ["| + | invented | plan.md:4 | a retry button |\n", ["+ invented: a retry button"]],
      ["| 1 | minor | a.md:1 | typo | x |\n| 2 | blocker | a.md:2 | no owner | x |\n", ["no owner"]],
      ["| 1 | major | a.md:2 | weak rule | x |\n", ["weak rule"]],
      ["1. blocker · intent.md:7 — contradicts the brief\n2. minor · x — y\n", ["intent.md:7 — contradicts the brief"]],
      ["## Blockers (≤5)\n### B1 · **No rollback**\n- Problem: x\n### B2 · No backup\n## Notes\n- n\n", ["B1 · No rollback", "B2 · No backup"]],
      ["## Criteria\nAC-1 | MET | ok\nAC-2 | MISSING | fee not shown\n## Gaps\n- none\n", ["AC-2 MISSING: fee not shown"]],
      ["## Gaps (priority order)\n1. P1 · b-api · old invoice changed\n2. P2 · b-ui · spacing\n", ["P1 · b-api · old invoice changed"]],
      ["## Findings\n### Major\n- sort is not stable\n### Minor\n", ["sort is not stable"]],
      ["## Blockers\n- none\n", []],
    ] as [string, string[]][]) assert.deepEqual(roundReasons(text), want, text);
    for (const [text, want] of [["**Verdict:** PASS", "PASS"], ["Verdict: REVISE\n\nVerdict: PASS\n", "PASS"], ["## Verdict: GAPS", "GAPS"], ["notes", ""]] as const) assert.equal(roundVerdict(text), want);
  });

  test("an old wave keeps its flat files", () => {
    const { root, init, script } = repo(), w = path.join(root, ".wave/old");
    put(path.join(w, "task.md"), "# Task\n");
    put(path.join(w, "raw.md"), "x");
    init("old");
    assert.ok(!fs.existsSync(path.join(w, "LAYOUT")));
    assert.ok(isFile(path.join(w, "spec.md")) && isDir(path.join(w, "review")));
    const out = script(WAVE, "paths", "old");
    has(out, "Layout 1");
    has(out, "W/spec.md");
  });
});

/**
 * One wave through every step, in both layouts (5.3 audit: verify and close broke in layout 2):
 * brief → init → plan → tasks → behaviour spec → check-spec → plan check (when needed) → test cases designed
 * and linted → start → build → code review → stage smoke → verify → final test run → close.
 */
describe("a wave from the brief to the close", () => {
  for (const lay of ["1", "2"] as const) test(`layout ${lay}`, async () => {
    const root = tmp(), two = lay === "2";
    const git = (...a: string[]): void => { const r = run("git", ["-c", "user.email=a@b", "-c", "user.name=t", ...a], { cwd: root }); assert.equal(r.code, 0, r.out); };
    git("init", "-q", ".");
    put(path.join(root, "items.py"), "items=[2,1]\n");
    git("add", "-A"); git("commit", "-qm", "init");

    const o = { cwd: root, timeout: 60_000 };
    /** stdout of a call that must pass; stdout and stderr of one that must fail. */
    const ended = (r: Ran, ok: boolean, what: string): string => { assert.equal(r.code === 0, ok, `${what}: ${r.out}`); return (ok ? r.stdout : r.out).trim(); };
    const cli = (script: string, ok: boolean) => (cmd: string, ...a: string[]): string => ended(node(script, [cmd, "demo", ...a], o), ok, cmd);
    const wave = cli(WAVE, true), refuses = cli(WAVE, false), qa = cli(QA, true);
    const W = path.join(root, ".wave/demo"), Q = path.join(root, ".qa/demo");
    const cases = [{ id: "TC-W-001", title: "Saved order is kept", covers: ["AC-1"], type: "functional", priority: "P0",
      surface: "web", steps: ["Save the list 2,1"], expected: ["ui: the list shows 2,1"],
      automation: "manual: fixture", status: "ready", viewports: ["desktop"], stage: "S1",
      preconditions: ["Logged in as the list owner", "The list holds 2,1"] }];
    const qaPass = (id: string, ...build: string[]): void => {
      qa("start", "--run", id, ...build);
      put(path.join(Q, "runs", id, "manual.yml"), dumps(cases.map((c) => ({ tc: c.id, viewport: "desktop", status: "pass", evidence: ["shot.png"] }))));
      qa("collect", "--run", id);
    };
    if (two) ended(node(BRIEF, ["init", "demo", "--root", root], o), true, "brief init");
    else { put(path.join(W, "task.md"), "# placeholder\n"); put(path.join(W, "raw.md"), "x\n"); }
    ended(run("bash", [INIT, "demo", root], o), true, "wave-init");
    const at = (JSON.parse(read(path.join(SKILL, "layout.json"))) as Record<string, Record<string, string>>)[lay]!;
    const p = (k: string, ...more: string[]): string => path.join(W, at[k]!, ...more);
    const task = path.join(W, "task.md"), index = two ? path.join(W, at.index!) : "", log = two ? path.join(W, at.trace!) : "";
    put(task, TASK);
    fs.writeFileSync(p("raw"), "Preserve item order\n");
    fs.appendFileSync(p("plan"), "\nAC-1 | The items shall preserve order | verify: python3 -I check_order.py | S1 | P0\n");
    wave("init"); wave("plan", "S1", "--ac", "AC-1"); wave("assign", "S1", "b-api", "items.py");
    if (two) {
      has(refuses("check-spec"), "no task list");
      put(p("tasks"), "# Tasks\n- [ ] T001 [S1] Keep the order in `items.py`\n");
      // Phase A ran: the approved req.md needs its behaviour spec before the build (spec-phase.md)
      put(p("req"), "# Concept & requirement: order\n\n## Quy tắc (EARS)\n- R-1 · When the list is saved, the system shall keep the order. · nguồn: raw.md:1\n");
      put(p("prototype"), "<html>order</html>\n");
      has(refuses("check-spec"), "spec.md is missing");
      const { fingerprint } = await import(pathToFileURL(PHASE_A).href) as typeof import("../src/phase-a.js");
      put(p("spec"), `# Spec: order\nBuilt from: req.md ${fingerprint(p("req"))} · prototype.html ${fingerprint(p("prototype"))}\n`
        + "Domain: items · base: new\n\n## Quy tắc\n\n"
        + "### R-1 · When the list is saved, the system shall keep the order. · nguồn: req.md:4\n"
        + "- Kịch bản: Cho danh sách 2,1, khi lưu, thì vẫn thấy 2,1\n- Kiểm: AC-1 · unit\n");
      put(p("checklists", "requirements.md"), "- [x] CHK-1 · Is the saved order stated? [Clarity] [spec.md:8] → yes\n");
      // a shared contract in the plan: solo needs the plan check before the build
      fs.appendFileSync(p("plan"), "\n## Contracts\n- items.py `items` keeps the saved order (read by the report)\n");
    }
    /** The line a reviewer copies from check-spec. */
    const chainLine = (out: string): string => /^(Chain: .*?)  \(the intent check/m.exec(out)![1]!;
    const chain = wave("check-spec");
    if (two) {
      // the intent check: spec and plan say what task.md and the approved req.md say, nothing more
      has(refuses("start", "S1"), "no W/evidence/review/fidelity-r<n>.md");
      const line = chainLine(chain), fid = p("review", "fidelity-r1.md");
      const refused = (text: string): string => { fs.writeFileSync(fid, text); return refuses("start", "S1"); };
      has(refused(`| A1 | same | spec.md:5 | - |\n| R-1 | widened | plan.md:9 | adds a sort option |\n${line}\nVerdict: PASS\n`), "PASS with R-1 widened");
      has(refused(`| A1 | same | spec.md:5 | - |\n${line}\nVerdict: PASS\n`), "no row for R-1");
      const rows = "| A1 | same | spec.md:5 | - |\n| R-1 | same | spec.md:9 | - |\n";
      const gap = "| G1 | R-1 | plan.md:12 | Wrong build: the order resets on reload and the check still passes | reload, then check |\n";
      has(refused(`${rows}| 1 | major | plan.md:12 | weak | x |\n${line}\nVerdict: PASS\n`), "is major, which this check does not use");
      has(refused(`${rows}| 1 | blocker | plan.md:12 | no check | x |\n${line}\nVerdict: PASS\n`), "PASS with finding #1 blocker");
      has(refused(`${rows}${gap}${line}\nVerdict: REVISE\n`), "the rule gives PASS");
      // a gap and a minor finding do not hold the build: the gap is a hint for the test cases
      // the review index: written even when start is refused, it names the open finding
      assert.ok(refused(`${rows}| 1 | blocker | plan.md:12 | no check \\| refusal | x |\n${line}\nVerdict: REVISE\n`));
      has(read(index), "open in r1");
      put(p("review", "fidelity-r2.md"), `${rows}${line}\nVerdict: PASS\n`);
      wave("retro"); // a refused round followed by another one is an event of the wave
      const retro = path.join(W, "retro.md");
      has(read(retro), "Intent check: spec and plan round 2 after a refusal | | | | evidence/review/fidelity-r1.md");
      fs.unlinkSync(retro); fs.unlinkSync(p("review", "fidelity-r2.md"));
      has(refused(`${rows}| 1 | minor | plan.md:3 | summary misses A2 | add it |\n${gap}${line}\nVerdict: PASS\n`), "Plan check needed (shared contracts in the plan)");
      put(p("review", "plan-r1.md"), "# Plan review\n## Verdict: APPROVE\n");
    }
    wave("start", "S1"); wave("mission", "S1", "b-api");
    // the test cases are designed from the plan while the build runs
    // test cases: from task.md, the plan's ACs and (layout 2) every scenario of spec/spec.md
    qa("init", "--wave", "demo");
    const basis: Record<string, string>[] = [{ id: "AC-1", kind: "ac", text: "The items shall preserve order", priority: "P0", negative: "n/a: fixture" }];
    if (two) {
      basis.push({ id: "R-1", kind: "spec", text: "When the list is saved, the system shall keep the order", priority: "P1" });
      cases[0]!.covers.push("R-1");
    }
    const write = (status: string): void => { put(path.join(Q, "testcases.yml"),
      dumps({ slug: "demo", wave: "demo", feature: "order", basis, cases: cases.map((c) => ({ ...c, status })), surfaces: ["web"], viewports: ["desktop"] })); };
    put(path.join(Q, "shot.png"), png());
    if (two) { // a draft is not in the chain yet: the designer edits it freely
      write("draft");
      has(wave("trace"), "once the cases are ready");
      refuses("trace", "plan", "--reason", "short"); // looks for new links first
      assert.ok(!read(log).includes("testcases.yml"), read(log));
    }
    write("ready");
    qa("lint");
    has(read(path.join(Q, "testcases.md")), "TỰ SINH"); // the map a person reads
    const casesLine = /^Cases: (\w{12})/m.exec(qa("lint"))![1]!, review = path.join(Q, "reviews/review-r1.md");
    const design = (): { approved: boolean; reviewed: boolean; review_open: boolean } => (JSON.parse(qa("status", "--json")) as { design: ReturnType<typeof design> }).design;
    assert.equal(design().review_open, false); // nobody asked for a review
    put(review, `Cases cover AC-1 and every scenario.\nCases: ${"0".repeat(12)}\n## Verdict: APPROVE\n`);
    assert.deepEqual([design().approved, design().reviewed], [true, false]); // an APPROVE of another set of cases is not one of this set
    put(review, "The expected order is wrong.\n## Verdict: REVISE\n");
    assert.equal(design().review_open, true); // it does not say which set it read: it stands
    fs.appendFileSync(review, "## Lead ruling: the order is right — AC-1 says so\n## Verdict: APPROVE\n");
    assert.equal(design().review_open, false); // the lead overruled the finding, with the reason in the file
    put(review, `Cases cover AC-1 and every scenario.\nCases: ${casesLine}\n## Verdict: APPROVE\n`);
    put(path.join(root, "items.py"), "items=[2,1]  # kept\n");
    for (const k of ["progress", "handoff", "review", "checks", "audit"]) mkdir(p(k));
    put(p("progress", "S1-b-api.md"), "- [x] T001 [AC-1] items.py — keep order\n");
    put(p("handoff", "b-api.md"), "RED: AC-1 python3 -I check_order.py → exit 1\n");
    if (two) { // the trace chain: a change during the build reaches every file below it, with its reason
      has(read(log), "baseline at the first wave start");
      fs.appendFileSync(p("plan"), "- 2026-12-21 · AC-1 checks the saved order, not the shown one · review note · AC-1\n");
      has(refuses("close"), "W/plan/plan.md changed with no logged reason");
      has(refuses("trace", "tasks", "--reason", "tasks follow the new plan"), "Stamp the files above first");
      has(refuses("trace", "plan", "--reason", "short"), "--reason");
      wave("trace", "plan", "--reason", "Clarified what AC-1 checks after the code review", "--ids", "AC-1");
      has(wave("trace"), "W/plan/plan.md changed after W/plan/tasks.md was built from it");
      has(refuses("trace", "tasks", "--reason", "tasks follow the new plan"), "did not: update it");
      wave("trace", "tasks", "--reason", "No task depends on the clarified wording", "--no-change");
      has(refuses("close"), "changed after .qa/demo/testcases.yml");
      wave("trace", "testcases", "--reason", "TC-W-001 already checks the saved order", "--no-change", "--ids", "TC-W-001");
      const cases = read(path.join(Q, "testcases.yml"));
      put(path.join(Q, "testcases.yml"), cases.replaceAll("2,1", "1,2")); // an expected result bent to what the app shows
      has(refuses("close"), "testcases.yml changed with no logged reason");
      put(path.join(Q, "testcases.yml"), cases);
      has(refuses("close"), "reviewed another version of plan.md"); // the change gets an intent check too
      put(p("review", "fidelity-r2.md"), `| A1 | same | plan.md:20 | - |\n| R-1 | same | spec.md:9 | - |\n${chainLine(wave("check-spec"))}\nVerdict: PASS\n`);
      const text = read(log);
      assert.equal(text.split("· why: ").length - 1, 3);
      has(text, "W/plan/plan.md · updated · after: its own edit · why: Clarified what AC-1 checks");
      has(text, ".qa/demo/testcases.yml · no change needed · after: W/plan/plan.md");
      const { events } = JSON.parse(read(path.join(W, "wave.json"))) as { events: string[][] };
      assert.ok(events.some((e) => e[1]!.startsWith("trace plan")), JSON.stringify(events));
    }
    const sig = wave("snapshot", "S1", "--env", "runtime-v1").split("\n").at(-1)!.trim();
    put(p("review", "code-S1.md"), `Snapshot: ${sig}\nNo defects found.\nVerdict: PASS\n`);
    put(p("checks", "ci"), `Snapshot: ${sig}\nResult: PASS\n`);
    put(p("checks", "p0"), `Snapshot: ${sig}\nLevel: E3\nData: order list 2,1 from the dev database\nOrder kept 2,1\nResult: PASS\n`);
    put(p("audit", "one"), `Snapshot: ${sig}\nAC-1 | MET | fixture\n## Verdict: PASS\n`);
    const verify = ["S1", "--env", "runtime-v1", "--snapshot", sig, "--ci", `${at.checks}/ci`, "--p0", `${at.checks}/p0`, "--audit", `${at.audit}/one`];
    has(refuses("verify", ...verify), "stage smoke");
    qaPass("smoke-S1"); // the stage's P0 cases, run by the auditor
    wave("verify", ...verify);
    wave("accept", "S1", "--quote", "fixture accepted");
    const asks = path.join(W, "ASKS.md");
    put(asks, read(asks).replaceAll("· open · brief: AC-1", `· done · ${at.audit}/one`));
    has(refuses("close"), "registered for this build"); // the stage smoke is not the final run
    qaPass("final", "--build-id", wave("build-id")); // every ready case on the delivered build
    qa("report");
    const probes = path.join(root, ".qa/demo/probes");
    if (two) {
      put(p("scratch", "notes.md"), "x");
      put(path.join(W, "diag.mjs"), "x");
      put(p("scratch", "probe.mjs"), "x");
      fs.mkdirSync(p("audit", "node_modules"));
      fs.writeFileSync(p("storyboard"), '{"logic": "@logic.js", "places": []}');
      put(path.join(path.dirname(p("storyboard")), "logic.js"), "function fwCompute(s) {}");
      const out = refuses("close");
      for (const bad of ["diag.mjs", "work/scratch/probe.mjs", "evidence/audit/node_modules/"]) has(out, bad);
      lacks(out, "concept/logic.js"); // an input of the prototype generator
      has(out, ".qa/demo/probes/<owner>/");
      fs.unlinkSync(path.join(W, "diag.mjs")); fs.unlinkSync(p("scratch", "probe.mjs")); fs.rmdirSync(p("audit", "node_modules"));
      put(path.join(probes, "verify-S1/check.spec.ts"), "x");
      put(path.join(root, ".qa/loose.mjs"), "x");
      put(path.join(root, ".qa/playwright.config.ts"), "x");
      fs.writeFileSync(index, "edited by hand");
    }
    const out = wave("close");
    if (two) has(out, "Note: loose scripts at the .qa root: loose.mjs"); // a hint: it harms no product code
    if (two) { // a later agent finds the round that counts without opening every report
      const text = read(index), row = text.split("\n").find((x) => x.startsWith("| Intent check"));
      has(row ?? "", "| 2 | [fidelity-r2.md](review/fidelity-r2.md) | PASS | yes | r1 passed; checked again later |");
      has(text, "| Code review S1 | 1 | [code-S1.md](review/code-S1.md) | PASS | yes: the verified build | - |");
      has(text, "| Test cases | 1 |");
      has(read(path.join(W, "report.md")), "W/evidence/INDEX.md names the round that counts");
      lacks(text, "edited by hand"); // generated: a hand edit does not survive
    } else assert.ok(!fs.existsSync(path.join(W, "evidence/INDEX.md")));
    assert.equal(two, !fs.existsSync(p("scratch")));
    if (two) {
      assert.ok(!fs.existsSync(probes));
      has(out, "Removed .qa/demo/probes/ (1 throwaway file(s))");
      // the approved rule and its scenario joined the living spec
      const living = read(path.join(root, "docs/specs/items/spec.md"));
      has(living, "items-1 · When the list is saved, the system shall keep the order.");
      has(living, "Kịch bản: Cho danh sách 2,1");
      lacks(living, "Kiểm:");
    }
  });
});
