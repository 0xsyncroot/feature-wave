/** Resuming a wave: who stopped where, read from the files the builders left. */
import assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";
import { has, lacks, node, WAVE } from "./lib.js";
import { Project } from "./wave-fixture.js";

/** Two builders at work in S1. */
function atWork(): Project {
  const p = new Project();
  p.autoBrief();
  p.cli("init");
  p.specAc();
  p.cli("plan", "S1", "--ac", "AC-1");
  p.cli("assign", "S1", "b-api", "items.py", "--role", "backend-engineer");
  p.cli("assign", "S1", "b-web", "page.js", "--role", "frontend-engineer");
  p.cli("start", "S1");
  for (const f of ["tasks", "handoff", "review", "contracts"]) p.w.mkdir(f);
  p.root.write("page.js", "// page");
  return p;
}
/** Sets the time of a file, in seconds from now. */
const at = (f: string, s: number): void => { const t = Date.now() / 1000 + s; fs.utimesSync(f, t, t); };
const row = (out: string, owner: string): string => out.split("\n").find((l) => l.startsWith(`- ${owner} · `)) ?? "";
const finish = (p: Project, owner: string, file: string): void => {
  p.root.write(file, "// done");
  p.w.write(`tasks/S1-${owner}.md`, `- [x] T1 [AC-1] ${file}\n`);
  p.w.write(`handoff/${owner}.md`, "STATUS: DONE\n");
};

test("resume names every builder, its next task and the command for a replacement", () => {
  const p = atWork();
  has(row(p.cli("resume"), "b-api"), "Backend Engineer · not started");
  finish(p, "b-api", "items.py");
  p.w.write("tasks/S1-b-web.md", "- [x] T1 [AC-1] the list\n- [ ] T2 [AC-1] the empty state\n");
  p.w.write("handoff/b-web.md", "STATUS: IN PROGRESS\nAgreed with b-api: `total` is a string\n");
  const out = p.cli("resume");
  has(row(out, "b-api"), "· done · 1/1 tasks");
  has(row(out, "b-web"), "· unfinished · 1/2 tasks · next: T2 [AC-1] the empty state");
  has(out, "wave mission check-wave S1 b-web");
  lacks(out, "wave mission check-wave S1 b-api");
  has(out, "agreed by message, is it in W/contracts/? b-web.md: Agreed with b-api: `total` is a string");
  p.w.write("contracts/items.md", "total: string");
  at(p.w.at("contracts/items.md"), 5);
  lacks(p.cli("resume"), "agreed by message");
  p.w.write("handoff/b-web.md", "STATUS: BLOCKED needs the price format\n");
  has(row(p.cli("resume"), "b-web"), "· waiting · 1/2 tasks · BLOCKED needs the price format");
});

test("resume shows files changed after the last note, and an old handoff counts for nothing", () => {
  const p = atWork();
  finish(p, "b-api", "items.py");
  at(p.root.at("items.py"), 60);
  has(row(p.cli("resume"), "b-api"), "changed after its last note: items.py");
  p.w.write("handoff/b-web.md", "STATUS: DONE\n"); // left by an earlier stage of the same owner
  at(p.w.at("handoff/b-web.md"), -3600);
  has(row(p.cli("resume"), "b-web"), "· not started");
});

test("an open finding goes to the owner of the file, until that owner hands over again", () => {
  const p = atWork();
  finish(p, "b-api", "items.py");
  finish(p, "b-web", "page.js");
  has(p.cli("resume"), "everyone handed over: wave stage-check check-wave S1");
  p.w.write("review/code-S1-r1.md", "Snapshot: x\n\n## Findings\n- P0 · RAW-NAME · page.js:1 · not escaped · evidence: items.py:1 returns it as stored\n\n## Suggestions\n- P2 · LATER · items.py:1 · name\n\nVerdict: REVISE\n");
  at(p.w.at("review/code-S1-r1.md"), 5);
  // the note about missing agent teams follows the JSON
  const call = (owner: string): { prompt: string } => JSON.parse(/^\{[^]*?\n\}/.exec(p.mission(true, owner))![0]);
  let out = p.cli("resume");
  has(row(out, "b-web"), "· to repair · 1/1 tasks · findings: RAW-NAME");
  has(row(out, "b-api"), "· done");
  has(out, "open: W/review/code-S1-r1.md says REVISE: RAW-NAME");
  const web = call("b-web");
  has(web.prompt, "This work has begun: to repair");
  has(web.prompt, "code-S1-r1.md: a check that fails because of the finding first, then the fix.");
  lacks(call("b-api").prompt, "Repair the findings");
  p.w.write("tasks/S1-b-web.md", "- [x] T1 [AC-1] the list\n- [ ] T2 [AC-1] the empty state\n");
  has(call("b-web").prompt, "Repair the findings", "unfinished work with a finding needs both");
  finish(p, "b-web", "page.js");
  at(p.w.at("handoff/b-web.md"), 10);
  out = p.cli("resume");
  has(row(out, "b-web"), "· repaired, not checked again");
  has(out, "wave stage-check check-wave S1");
});

test("STATUS.md gets the AC board, the stage log and who stands where from the script; list --open names the wave", () => {
  const p = atWork();
  finish(p, "b-api", "items.py");
  p.cli("retry", "S1", "--failure", "BUG-1");
  const s = p.w.read("STATUS.md");
  lacks(s, "## Roster");
  has(s, "## AC board\n- AC-1 · S1 · in work");
  has(s, "· start S1\n");
  has(s, "- b-api · Backend Engineer · done");
  assert.equal(s.split("## Stage log").length, 2, "one stage log");
  const open = (): string => node(WAVE, ["list", "--open"], { cwd: p.root.dir }).stdout.trim();
  assert.equal(open(), "check-wave · open · S1 in work · wave resume check-wave");
  p.setState({ ...p.state(), closed: "2026-12-22" });
  assert.equal(open(), "");
});

test("a team mission says which teammate has handed over", () => {
  const p = atWork();
  finish(p, "b-api", "items.py");
  const env = { ...process.env, CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS: "1", CLAUDE_CODE_ENTRYPOINT: "claude-desktop" };
  const prompt = (owner: string): string => JSON.parse(p.call(true, "mission", ["S1", owner], { env })).prompt;
  has(prompt("b-web"), "items.py · handed over, may be gone: read ");
  lacks(prompt("b-api"), "handed over");
});

test("a team member that says DONE goes on while its own files say otherwise, once per handoff", () => {
  const p = atWork(), idle = (name: string, cwd = p.root.dir): [number | null, string] => {
    const r = node(WAVE, ["idle"], { cwd: p.root.dir, input: JSON.stringify({ hook_event_name: "TeammateIdle", teammate_name: name, cwd }) });
    assert.equal(r.stdout, "");
    return [r.code, r.stderr];
  };
  const note = (text: string, s: number): void => { p.w.write("handoff/b-api.md", text); at(p.w.at("handoff/b-api.md"), s); };
  assert.deepEqual(idle("b-api"), [0, ""], "nothing said yet: it may be waiting for an answer");
  p.w.write("tasks/S1-b-api.md", "- [x] T1 [AC-1] items.py\n- [ ] T2 [AC-1] items.py: the empty list\n");
  note("STATUS: WAITING ON b-web\n", 1);
  assert.deepEqual(idle("b-api"), [0, ""]);
  note("STATUS: DONE\nEVIDENCE:\n", 2);
  const [code, said] = idle("b-api");
  assert.equal(code, 2, "2 sends the member back to work");
  has(said, "1 open task(s), the first: - [ ] T2 [AC-1] items.py: the empty list");
  has(said, "nothing under EVIDENCE");
  assert.deepEqual(idle("b-api"), [0, ""], "told once: a second time the lead decides");
  note("STATUS: DONE\nEVIDENCE:\n- AC-1: `node t.js` → exit 0\n", 3);
  has(idle("b-api-2")[1], "T2", "a replacement keeps its owner");
  p.w.write("tasks/S1-b-api.md", "- [x] T1 [AC-1] items.py\n- [ ] T2 skipped: the caller never sends one\n");
  note("STATUS: DONE\nEVIDENCE:\n- AC-1: `node t.js` → exit 0\n", 4);
  assert.deepEqual(idle("b-api"), [0, ""]);
  for (const x of [idle("somebody"), idle("b-api", "/no/such/place"), idle("../b-api")]) assert.deepEqual(x, [0, ""]);
  for (const input of ["", "{}", "no json"]) assert.equal(node(WAVE, ["idle"], { cwd: p.root.dir, input }).code, 0);
});
