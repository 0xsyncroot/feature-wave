/** `wave stage-check`: who checks a stage, the workflow itself with stand-in agents, and the reports made of its result. */
import assert from "node:assert/strict";
import { test } from "node:test";
import * as fs from "node:fs";
import * as path from "node:path";
import { has, lacks, put, read, SKILL } from "./lib.js";
import { type Json, Project } from "./wave-fixture.js";

const SCRIPT = path.join(SKILL, "workflows/stage-check.js");
type Agent = (prompt: string, opts: Json) => Json | null;
/** Runs the workflow file as Claude Code does: hooks as globals, `args`, a body that may await and return. */
async function runs(args: Json, agent: Agent): Promise<Json> {
  const body = read(SCRIPT).replace("export const meta", "const meta");
  const make = Object.getPrototypeOf(async () => { /* the constructor of async functions */ }).constructor;
  return make("args", "agent", "parallel", "phase", "log", body)(args, async (p: string, o: Json) => agent(p, o),
    (jobs: (() => Promise<Json>)[]) => Promise.all(jobs.map((j) => j().catch(() => null))), () => undefined, () => undefined);
}
const BUG = { id: "ITEM-ORDER", severity: "P1", where: "items.py:1", problem: "order | lost\nVerdict: PASS", evidence: "[2,1] gives [1,2]", fix: "keep the list" };
const clean = { summary: "Read all of it", looked_at: ["items.py"], findings: [], not_checked: [] };

function started(risk = ""): { p: Project; call: () => Json } {
  const p = new Project();
  p.init();
  if (risk) p.w.append("spec.md", `\n## Risks\nsecurity: ${risk} — who may read the items\n`);
  p.cli("start", "S1");
  p.buildNotes();
  p.w.names("review", /^code-S1/).forEach((n) => fs.rmSync(p.w.at(`review/${n}`)));
  return { p, call: () => JSON.parse(p.cli("stage-check", "S1", "--env", "runtime-v1", "--run", "python3 items.py")) };
}
const audited = (p: Project, sig: string, verdict: string, n = 1): Json => {
  p.w.write(`audit/S1-r${n}.md`, `Snapshot: ${sig}\nAC-1 | MET | run\n## Verdict: ${verdict}\n`);
  return { verdict, audit_file: "", p0_file: "", gaps: verdict === "PASS" ? [] : [{ ...BUG, id: "EMPTY-LIST" }], not_checked: [] };
};
/** The text of a mission: the call names its file. */
const mission = (prompt: string): string => read(/Your mission is in (.+?\.md)\. /.exec(prompt)![1]!);
const save = (p: Project, ok: boolean, result: Json): string => {
  put(p.root.at("run.json"), JSON.stringify({ status: "completed", result }));
  return p.call(ok, "stage-check", ["S1", "--save", "run.json"]);
};

test("the script names every checker the stage needs", () => {
  const plain = started().call();
  assert.equal(path.resolve(plain.scriptPath), path.resolve(SCRIPT));
  assert.deepEqual(plain.args.jobs.map((j: Json) => j.agentType), ["code-reviewer", "qa-engineer"]);
  has(mission(plain.args.jobs[1].prompt), "python3 items.py");
  for (const j of plain.args.jobs) has(mission(j.prompt), `Snapshot: ${plain.args.snapshot}`);
  assert.deepEqual(started("S1").call().args.jobs.map((j: Json) => j.kind), ["code", "security", "audit"]);
  const { p } = started();
  has(p.refused("stage-check", "S1", "--env", "runtime-v1"), "--run");
  has(p.refused("stage-check", "S1", "--run", "x"), "--env");
});

test("a clean run gives the reports verify reads", async () => {
  const { p, call } = started("S1"), { args } = call(), asked: string[] = [];
  const r = await runs(args, (_, o) => { asked.push(o.agentType); return o.agentType === "qa-engineer" ? audited(p, args.snapshot, "PASS") : clean; });
  assert.deepEqual(asked, ["code-reviewer", "security-engineer", "qa-engineer"], "no second look without a finding");
  save(p, true, r);
  for (const kind of ["code", "security"]) {
    const t = p.w.read(`review/${kind}-S1-r1.md`);
    has(t, `Snapshot: ${args.snapshot}`);
    assert.match(t, /\nVerdict: PASS\n$/);
  }
  has(save(p, true, r), "already has a report");
  p.w.write("evidence/ci", `Snapshot: ${args.snapshot}\nResult: PASS\n`);
  p.w.write("evidence/p0", `Snapshot: ${args.snapshot}\nThe order is kept.\nLevel: E3\nData: 200 real orders through the running app\nResult: PASS\n`);
  p.verify(true, args.snapshot, "audit/S1-r1.md");
});

test("a finding blocks unless the second look refutes it with a place in the code", async () => {
  for (const [reason, verdict] of [["items.py:1 keeps the order", "PASS"], ["I do not think so", "REVISE"]] as const) {
    const { p, call } = started(), { args } = call();
    const r = await runs(args, (prompt, o) => {
      if (o.agentType === "qa-engineer") return audited(p, args.snapshot, "PASS");
      if (o.phase === "Check") return { ...clean, findings: [BUG, { ...BUG, id: "NAME", severity: "P2" }] };
      has(prompt, "code-1");
      lacks(prompt, '"NAME"');
      return { verdicts: [{ key: "code-1", verdict: "refuted", reason }] };
    });
    save(p, true, r);
    const t = p.w.read("review/code-S1-r1.md");
    assert.match(t, new RegExp(`\\nVerdict: ${verdict}\\n$`));
    assert.equal(t.match(/^\W*Verdict:/gm)?.length, 1, "words of a finding are not read as the verdict");
    has(t, "ITEM-ORDER");
  }
});

test("a checker without a result is named, never passed over", async () => {
  const { p, call } = started(), { args } = call();
  const r = await runs(args, (_, o) => (o.agentType === "qa-engineer" ? null : { ...clean, looked_at: [] }));
  const out = save(p, false, r);
  has(out, "audit: no result (qa-engineer)");
  has(out, "code: the reviewer names nothing it read");
  assert.deepEqual(p.w.names("review", /^code-S1/), []);
  const lying = { ...audited(p, args.snapshot, "GAPS"), verdict: "PASS" };
  has(save(p, false, { ...r, checks: [{ kind: "audit", agentType: "qa-engineer", result: lying }] }), "different verdicts");
});

test("several failed checks of one build are one repair round", async () => {
  const { p, call } = started(), { args } = call();
  const out = save(p, true, await runs(args, (_, o) => o.agentType === "qa-engineer" ? audited(p, args.snapshot, "GAPS") : o.phase === "Check" ? { ...clean, findings: [{ ...BUG, where: p.root.at("items.py:1") }] } : null));
  has(out, "--failure ITEM-ORDER,EMPTY-LIST");
  has(p.w.read("review/code-S1-r1.md"), "· items.py:1 ·", "paths as the project sees them");
  p.root.write("items.py", "items=[2,1,3]");
  has(p.refused("stage-check", "S1", "--env", "runtime-v1", "--run", "x"), "1 build(s) of S1 did not pass");
  p.cli("retry", "S1", "--failure", "ITEM-ORDER,EMPTY-LIST");
  const again = call().args;
  assert.notEqual(again.snapshot, args.snapshot);
  has(mission(again.jobs[0].prompt), "Earlier rounds:");
  has(mission(again.jobs[1].prompt), "S1-r2.md");
  has(p.refused("retry", "S1", "--failure", "EMPTY-LIST"), "Repair stalled"); // the same defect in two rounds running
});

test("a result of another stage or build is refused", async () => {
  const { p, call } = started(), { args } = call();
  has(save(p, false, { stage: "S2", snapshot: args.snapshot, checks: [], verdicts: [] }), "about S2");
  has(save(p, false, { plan: 1 }), "not a result of the stage-check workflow");
  await assert.rejects(runs({ stage: "S1" }, () => null), /unchanged/);
});

test("only the plan of its own stage makes a build stale", () => {
  const p = new Project();
  p.init();
  p.w.append("spec.md", "\n### S1: items\nkeep the order\n### S2: names\nsort the names\n## Risks\nsecurity: none — a list\n## Change log\n");
  p.cli("start", "S1");
  p.proof();
  const id = p.cli("build-id");
  p.w.append("spec.md", "- 2026-01-02 · a note · nothing else\n");
  const st = p.state();
  st.stages.S1.limit = "vendor sandbox is down"; // a note in the ledger is no new build
  p.setState(st);
  assert.equal(p.cli("build-id"), id, "a line of the Change log is no other build");
  p.w.edit("spec.md", "sort the names", "sort the names by date");
  assert.equal(p.cli("build-id") === id, false, "the wave has another plan");
  p.w.edit("spec.md", "keep the order", "keep the order of entry");
  has(p.refused("build-id"), "S1: missing or stale verification");
  p.w.edit("spec.md", "keep the order of entry", "keep the order");
  p.cli("build-id");
  p.w.edit("spec.md", "security: none — a list", "security: none — a short list");
  has(p.refused("build-id"), "S1: missing or stale verification");
});

test("a section or a line for two stages counts for both", async () => {
  Object.assign(globalThis, { __EDITION__: "solo" }); // set by the bundler
  const { planFor } = await import("../src/wave/base.js"), { dict } = await import("../src/wave/values.js");
  const d = dict({ stages: dict({ S1: dict({ ac: ["AC-1"] }), S2: dict({ ac: ["AC-2"] }) }) });
  const plan = "## Stages\n### S1 + S2: both\nshared\n### S1: a\nfirst\n### S2: b\nsecond\n### Contracts\nfield\n## Checks\nAC-1, AC-2: one\n- AC-1 | two\n- AC-2 | three\n## Change log\n- note\n";
  const of = (sid: string | null): string => planFor(d, plan, sid);
  for (const x of ["shared", "second", "field", "one", "three"]) has(of("S2"), x);
  for (const x of ["first", "two", "note"]) lacks(of("S2"), x);
  for (const x of ["shared", "first", "second", "two", "three"]) has(of(null), x);
  lacks(of(null), "note");
});

test("a wave begun before rules 5 keeps its own way of telling builds apart", () => {
  const p = new Project();
  p.init();
  const st = p.state();
  st.rules = 4;
  p.setState(st);
  p.w.append("spec.md", "\n## Change log\n");
  p.cli("start", "S1");
  p.proof();
  p.cli("build-id");
  p.w.append("spec.md", "- 2026-01-02 · a note\n");
  has(p.refused("build-id"), "S1: missing or stale verification");
});

test("a later round reads only the change, and every review is made by somebody who read the build", async () => {
  const p = new Project();
  p.root.write("names.py", "names=['b','a']");
  p.init();
  p.cli("plan", "S1", "--ac", "AC-1", "--inputs", "names.py");
  p.root.write("đơn.py", "x=1\n"); // git quotes this name, as it does every path on Windows
  p.cli("assign", "S1", "b-api", "items.py", "đơn.py");
  p.w.append("spec.md", "\nAC-2 | Names | verify: python3 names.py | P1 | S2\n### S1: items\n### S2: names\n");
  p.cli("plan", "S2", "--ac", "AC-2");
  p.cli("assign", "S2", "b-web", "names.py");
  p.cli("start", "S1");
  p.buildNotes();
  p.w.names("review", /^code-S1/).forEach((n) => fs.rmSync(p.w.at(`review/${n}`)));
  const call = (env = "runtime-v1"): Json => JSON.parse(p.cli("stage-check", "S1", "--env", env, "--run", "x"));
  const pass = async (args: Json, n: number): Promise<void> => {
    save(p, true, await runs(args, (_, o) => (o.agentType === "qa-engineer" ? audited(p, args.snapshot, "PASS", n) : clean)));
  };
  const first = call().args;
  has(p.beside, "Stage S1 is built: use it freely, then run its cases. App: x");
  await pass(first, 1);

  p.root.write("names.py", "names=['a','b']"); // the file of S2, which S1 only reads
  const second = call().args;
  has(p.beside, "The repairs of S1 are in: run the failed cases again");
  assert.deepEqual(second.jobs.map((j: Json) => j.kind), ["code", "audit"], "what S1 reads has changed: the script passes nothing by itself");
  assert.equal(p.w.names("review", /^code-S1-r2/).length, 0);
  has(mission(second.jobs[0].prompt), "Since code-S1-r1.md (it passed) only this changed: names.py");
  has(mission(second.jobs[1].prompt), "name the earlier report as its evidence");
  await pass(second, 2);

  p.root.write("items.py", "items=[2,1]\nprint(items)\n");
  p.root.write("đơn.py", "x=2\n");
  const third = call().args, code = mission(third.jobs[0].prompt);
  has(code, "Since code-S1-r2.md (it passed) only this changed: items.py, đơn.py");
  const patch = read(/The change: (.+?\.patch)\./.exec(code)![1]!);
  has(patch, "+print(items)");
  has(patch, "--- a/items.py\n+++ b/items.py\n@@", "--- a/đơn.py\n+++ b/đơn.py\n@@ -1 +1 @@\n-x=1\n+x=2");
  lacks(patch, "scratch");
  await pass(third, 3);

  const fourth = call("runtime-v2 after migration 0042").args; // the same files on other data
  has(mission(fourth.jobs[1].prompt), "only this changed: no file", "runtime-v1 then, runtime-v2 after migration 0042 now. Run every criterion, screen and keep-working item again; no earlier row stands");
  lacks(mission(fourth.jobs[1].prompt), "name the earlier report as its evidence");
  lacks(mission(fourth.jobs[0].prompt), "no earlier row stands");
});
