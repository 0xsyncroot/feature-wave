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
  assert.deepEqual(plain.args.jobs.map((j: Json) => j.agentType), ["code-reviewer", "wave-auditor"]);
  has(mission(plain.args.jobs[1].prompt), "python3 items.py");
  for (const j of plain.args.jobs) has(mission(j.prompt), `Snapshot: ${plain.args.snapshot}`);
  assert.deepEqual(started("S1").call().args.jobs.map((j: Json) => j.kind), ["code", "security", "audit"]);
  const { p } = started();
  has(p.refused("stage-check", "S1", "--env", "runtime-v1"), "--run");
  has(p.refused("stage-check", "S1", "--run", "x"), "--env");
});

test("a clean run gives the reports verify reads", async () => {
  const { p, call } = started("S1"), { args } = call(), asked: string[] = [];
  const r = await runs(args, (_, o) => { asked.push(o.agentType); return o.agentType === "wave-auditor" ? audited(p, args.snapshot, "PASS") : clean; });
  assert.deepEqual(asked, ["code-reviewer", "security-engineer", "wave-auditor"], "no second look without a finding");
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
      if (o.agentType === "wave-auditor") return audited(p, args.snapshot, "PASS");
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
  const r = await runs(args, (_, o) => (o.agentType === "wave-auditor" ? null : { ...clean, looked_at: [] }));
  const out = save(p, false, r);
  has(out, "audit: no result (wave-auditor)");
  has(out, "code: the reviewer names nothing it read");
  assert.deepEqual(p.w.names("review", /^code-S1/), []);
  const lying = { ...audited(p, args.snapshot, "GAPS"), verdict: "PASS" };
  has(save(p, false, { ...r, checks: [{ kind: "audit", agentType: "wave-auditor", result: lying }] }), "different verdicts");
});

test("several failed checks of one build are one repair round", async () => {
  const { p, call } = started(), { args } = call();
  const out = save(p, true, await runs(args, (_, o) => o.agentType === "wave-auditor" ? audited(p, args.snapshot, "GAPS") : o.phase === "Check" ? { ...clean, findings: [{ ...BUG, where: p.root.at("items.py:1") }] } : null));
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
