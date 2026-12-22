/** wave.mjs: stages, owners, routing, repair limits, cost and the ledger itself. */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { BRIEF, has, lacks, node, PHASE_A, QA, read, SKILL, WAVE } from "./lib.js";
import { BRIEF_MD, gitIn, type Json, Project, sub } from "./wave-fixture.js";

test("specialist routing", () => {
  const p = new Project();
  p.init();
  for (const [role, info] of Object.entries<Json>(JSON.parse(read(path.join(SKILL, "roles.json"))))) {
    if (info.kind !== "builder") {
      p.refused("assign", "S1", "b-api", "items.py", "--role", role);
      continue;
    }
    p.cli("assign", "S1", "b-api", "items.py", "--role", role);
    has(p.w.read("BRIEF.md"), info.title);
    p.cli("start", "S1");
    const call: Json = JSON.parse(p.cli("mission", "S1", "b-api"));
    assert.equal(call.subagent_type, role);
    assert.ok(!("name" in call));
    p.cli("reopen", "S1", "--reason", "test next role");
  }
  assert.equal(p.w.read("BRIEF.md").split("<!-- wave:owners -->").length - 1, 1);
});

test("named team", () => {
  const p = new Project();
  p.init();
  p.cli("assign", "S1", "b-api", "items.py", "--role", "backend-engineer", "--team");
  p.cli("start", "S1");
  assert.equal(JSON.parse(p.cli("mission", "S1", "b-api")).name, "b-api");
});

test("legacy dispatch: a stage recorded without one uses a named teammate", () => {
  const p = new Project();
  p.init();
  p.cli("start", "S1");
  const d = p.state();
  delete d.stages.S1.dispatch;
  p.setState(d);
  assert.equal(JSON.parse(p.cli("mission", "S1", "b-api")).name, "b-api");
});

test("specialist cost", () => {
  const p = new Project();
  p.init();
  const data = JSON.stringify({ type: "assistant", message: { id: "1", model: "sonnet", usage: { output_tokens: 10000 } } });
  p.root.write("trace.jsonl", data);
  p.root.mkdir("trace/subagents");
  ["frontend-engineer", "backend-engineer", "ui-ux-designer"].forEach((agentType, i) => {
    p.root.write(`trace/subagents/${i}.meta.json`, JSON.stringify({ agentType }));
    p.root.write(`trace/subagents/${i}.jsonl`, data);
  });
  p.cli("cost", "trace.jsonl");
  const report = p.cli("report");
  for (const title of ["Frontend Engineer", "Backend Engineer", "UI/UX Designer"]) has(report, `${title} · Agents 1 · Turns 1 · API USD 0.100`);
});

test("ownership", () => {
  const p = new Project();
  p.init();
  p.refused("init");
  p.refused("assign", "S1", "lead", "./items.py");
  p.refused("assign", "S1", "lead", "../outside");
  p.mission(false);
  p.cli("start", "S1");
  p.mission(true);
  p.mission(false, "b-unassigned");
  p.cli("plan", "S2", "--ac", "AC-2");
  p.cli("assign", "S2", "lead", "items.py");
  has(p.refused("start", "S2"), "Files busy in S1"); // the words matter: AC-2 without a spec row would refuse the start too
});

test("solo and sample: no fast lane past a sample gate", () => {
  const p = new Project();
  p.w.write("task.md", sub(BRIEF_MD, "## Goal", "Sample gate: yes\n## Goal"));
  p.refused("init", "--solo", "items.py");
  p.w.write("task.md", BRIEF_MD);
  p.cli("init", "--solo", "items.py");
  assert.deepEqual(p.state().running, []); // 5.3: the fast lane registers S1; it starts after the test cases
  p.specAc();
  p.cli("start", "S1");
  p.proof();
  p.accept();
  p.cli("close");
});

test("builders follow the plan: the skill sets no builder count", () => {
  const p = new Project();
  p.init();
  for (let i = 2; i < 10; i++) p.cli("assign", "S1", `b-${i}`, `part${i}.py`); // nine builders: Claude Code's own limits apply
});

test("team and budget", () => {
  const p = new Project();
  p.w.write("task.md", sub(BRIEF_MD, "USER:", "LEAD:"));
  p.refused("init");
  p.w.write("task.md", BRIEF_MD);
  p.init();
  p.cli("assign", "S1", "b-ui", "client.py");
  p.cli("start", "S1");
  p.mission(true, "b-ui");
});

test("cost: one message counts once, whatever files it is in", () => {
  const p = new Project();
  p.init("--budget", "1");
  const data = JSON.stringify({ type: "assistant", message: { id: "test", model: "opus", usage: { output_tokens: 50000 } } });
  p.root.write("demo.jsonl", `${data}\n`.repeat(2));
  const out = p.cli("cost", "demo.jsonl", "demo.jsonl");
  has(out, "WARNING");
  has(out, "$1.000");
  p.refused("cost", "demo.jsonl", "missing.jsonl");
  p.cli("miss", "order", "--quote", "fixture complaint", "--test", "order test");
  has(p.cli("report"), "order test");
});

test("legacy and quick: no ledger for an old wave or a direct route", () => {
  const p = new Project();
  p.w.write("STATUS.md", "Tier M — active");
  has(p.cli("resume"), "Legacy");
  p.refused("init");
  p.w.write("task.md", sub(BRIEF_MD, "Route: feature-wave", "Route: direct"));
  p.refused("init");
  assert.ok(!p.w.has("wave.json"));
});

test("failure classes", () => {
  const p = new Project();
  p.init();
  p.cli("start", "S1");
  for (let i = 0; i < 3; i++) has(p.cli("retry", "S1", "--failure", `429-${i}`, "--class", "infra"), "infra:");
  has(p.refused("retry", "S1", "--failure", "429", "--class", "infra"), "Environment");
  p.cli("unblock", "S1", "--quote", "quota restored");
  has(p.cli("retry", "S1", "--failure", "T-1", "--class", "harness"), "harness:");
  p.cli("retry", "S1", "--failure", "BUG-2");
  p.refused("retry", "S1", "--failure", "BUG-3");
  assert.deepEqual(p.state().past_retries.map((r: Json) => r.kind), Array(4).fill("infra"));
});

test("multi repo", () => {
  const p = new Project();
  for (const name of ["be", "fe"]) {
    p.root.mkdir(name);
    gitIn(p.root.at(name), "init", "-q");
    p.root.write(`${name}/app.py`, "x=1");
    gitIn(p.root.at(name), "add", ".");
    gitIn(p.root.at(name), "commit", "-qm", "a");
  }
  p.root.write("be/app.py", "x=2");
  p.cli("init");
  const repos: Json = p.state().repos;
  assert.deepEqual(Object.keys(repos).sort(), ["be", "fe"]);
  assert.equal(repos.be.dirty, 1);
  assert.equal(repos.fe.base.length, 40);
  has(p.call(true, "status", [], { cwd: p.root.at("be") }), `git -C be diff ${repos.be.base}`);
  p.call(true, "plan", ["S1", "--ac", "AC-1"], { cwd: p.root.at("fe") });
  p.call(true, "assign", ["S1", "b-api", "be/app.py", "fe/app.py"], { cwd: p.root.at("fe") });
});

/** The text between the brackets of each call of `name` in a script. */
function* calls(text: string, name: RegExp): Generator<{ line: number; args: string }> {
  for (const m of text.matchAll(name)) {
    let at = m.index + m[0].length, depth = 1;
    const from = at;
    for (; depth && at < text.length; at++) depth += "([{".includes(text[at]!) ? 1 : ")]}".includes(text[at]!) ? -1 : 0;
    yield { line: text.slice(0, from).split("\n").length, args: text.slice(from, at - 1) };
  }
}

test("scripts use utf8: Node never asks the system for its encoding, so no text read or write may name another", () => {
  const bad: string[] = [], other = /["'`](?:latin1|binary|ascii|ucs-?2|utf-?16(?:le|be)?|windows-\d+|iso-8859-\d+)["'`]/i;
  const io = /\b(?:readFile|writeFile|appendFile|spawn|execFile|exec|createReadStream|createWriteStream|write|TextDecoder|setEncoding)(?:Sync)?\(/g;
  for (const f of [WAVE, path.join(SKILL, "scripts/wave-cost.mjs"), BRIEF, PHASE_A, QA]) {
    const text = read(f);
    for (const { line, args } of calls(text, io)) if (other.test(args)) bad.push(`${path.basename(f)}:${line} ${args}`);
    // text of a child without an encoding is a Buffer, not text
    for (const { line, args } of calls(text, /\b(?:spawn|execFile|exec)Sync\(/g)) if (!/encoding:/.test(args)) bad.push(`${path.basename(f)}:${line} child without an encoding`);
    text.split("\n").forEach((l, i) => { // raw bytes shown as Python would (a YAML !!binary value) are not text
      if (/\.toString\(/.test(l) && other.test(l) && !l.includes('v.data.toString("latin1")')) bad.push(`${path.basename(f)}:${i + 1} ${l.trim()}`);
    });
  }
  assert.deepEqual(bad, []);
});

test("maintenance notice", () => {
  const p = new Project(), tool = "bin/claude";
  p.root.mkdir("bin");
  const env = { ...process.env, PATH: p.root.at("bin") + path.delimiter + (process.env.PATH ?? "") };
  p.init();
  p.root.write(tool, "#!/bin/sh\necho '9.0.0 (Claude Code)'\n");
  fs.chmodSync(p.root.at(tool), 0o755);
  if (process.platform === "win32") return;
  has(p.call(true, "resume", [], { env }), "NOTE: Feature Wave was checked");
  p.root.write(tool, "#!/bin/sh\necho '1.0.0 (Claude Code)'\n");
  lacks(p.call(true, "resume", [], { env }), "NOTE");
});

test("blocked repair and recovery", () => {
  const p = new Project();
  p.init();
  p.cli("start", "S1");
  p.cli("retry", "S1", "--failure", "BUG-1");
  p.refused("retry", "S1", "--failure", "BUG-1");
  p.mission(false);
  has(p.cli("next"), "blocked");
  p.cli("unblock", "S1", "--quote", "fixture decision");
  p.mission(true);
  for (let i = 0; i < 4; i++) p.cli("retry", "S1", "--failure", String(i), "--progress");
  p.refused("retry", "S1", "--failure", "x", "--progress");
});

test("budget and destructive", () => {
  const p = new Project();
  p.autoBrief();
  p.w.edit("task.md", "Destructive: no", "Destructive: yes");
  p.refused("init");
  p.autoBrief();
  p.init("--estimate", "6", "--budget", "5");
  has(p.refused("start", "S1"), "Budget");
});

test("routes", () => {
  const p = new Project();
  for (const [args, expected] of [
    ["", "solo"],
    ["--specialist", "subagent"],
    ["--items 5 --coupled", "solo"],
    ["--items 2 --dialogue --teams-available", "parallel-subagents"],
    ["--items 2 --dialogue --teams-available --interactive", "agent-teams"],
    ["--items 20 --repeated", "parallel-subagents"],
    ["--items 20 --repeated --workflows-available", "dynamic-workflow"],
  ] as const) {
    const r = node(WAVE, ["route", ...args.split(" ").filter(Boolean)], { cwd: p.root.dir });
    if (r.code) throw Error(r.out);
    assert.equal(JSON.parse(r.stdout).strategy, expected, args);
  }
});
