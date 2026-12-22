/** Questions during the build: the hook holds back a card without a record, `wave ask` lets one through, the lead settles limits itself. */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { has, lacks, node, put, type Ran, read, run, SKILL, tmp, WAVE } from "./lib.js";
import { BRIEF_MD } from "./wave-fixture.js";

const W = ".wave/pay-table", ASKS = `${W}/evidence/asks.md`;
/** A repo with one wave after Gate 2, before `wave init`. */
function repo(task = BRIEF_MD): string {
  const R = path.join(tmp(), "a repo");
  put(path.join(R, W, "LAYOUT"), "2\n");
  put(path.join(R, W, "task.md"), task);
  return R;
}
const card = (R: string, tool = "AskUserQuestion", cwd = R): Ran =>
  node(WAVE, ["guard"], { cwd: R, input: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: tool, cwd, tool_input: { questions: [{ question: "How do we go on?" }] } }) });
const ask = (R: string, about: string, ...more: string[]): Ran =>
  node(WAVE, ["ask", "pay-table", "--about", about, "--question", "Which tax table | applies?", "--tried", "code: none; wiki: two pages disagree", ...more], { cwd: R });

test("a question card in the build is held back, with what to do instead", () => {
  const R = repo(), r = card(R);
  assert.equal(r.code, 2, r.out);
  for (const part of ["Look it up: CodeGraph", "a spent review or repair limit: you decide", "irreversible", "wave ask pay-table --about"]) has(r.stderr, part);
  assert.equal(card(R, "AskUserQuestion", path.join(R, W)).code, 2, "from a folder below");
});

test("one record lets one card through, and stays as the log", () => {
  const R = repo();
  assert.equal(ask(R, "cost").code, 0);
  has(read(path.join(R, ASKS)), "| cost | Which tax table / applies? | code: none; wiki: two pages disagree | - | open |");
  assert.equal(card(R).code, 0);
  has(read(path.join(R, ASKS)), "| asked |");
  assert.equal(card(R).code, 2);
});

test("a business question needs what the sources answered", () => {
  const R = repo();
  has(ask(R, "business").out, "ask-sources.md");
  has(ask(R, "business", "--evidence", "plan/research/q-1.md").out, "no such file in the wave");
  put(path.join(R, "outside.md"), "x");
  has(ask(R, "business", "--evidence", "../../outside.md").out, "no such file in the wave");
  put(path.join(R, W, "plan/research/q-1.md"), "The wiki names two tables.\n");
  assert.equal(ask(R, "business", "--evidence", "plan/research/q-1.md").code, 0);
  assert.equal(card(R).code, 0);
});

test("how to go on is no kind of question", () => {
  const r = ask(repo(), "limit");
  assert.equal(r.code, 2);
  has(r.out, "invalid choice");
});

test("outside an automatic build every question passes", () => {
  const cases: [string, string][] = [
    ["Phase A", BRIEF_MD.replace(/^STATUS:.*$/m, "STATUS: DRAFT")],
    ["another route", BRIEF_MD.replace("Route: feature-wave", "Route: direct")],
    ["manual", BRIEF_MD.replace("UI: no", "Review: manual\nUI: no")],
  ];
  for (const [name, task] of cases) assert.equal(card(repo(task)).code, 0, name);
  assert.equal(card(repo(), "Bash").code, 0, "another tool");
  assert.equal(card(tmp()).code, 0, "no wave");
  const closed = repo();
  put(path.join(closed, W, "wave.json"), '{"slug": "pay-table", "closed": "2026-12-22", "review_mode": "auto"}');
  assert.equal(card(closed).code, 0, "closed");
  const old = repo(), before = new Date(Date.now() - 2 * 24 * 3600 * 1000);
  for (const f of ["LAYOUT", "task.md"]) fs.utimesSync(path.join(old, W, f), before, before);
  assert.equal(card(old).code, 0, "a wave nobody touched since the day before yesterday");
  const next = repo();
  fs.utimesSync(path.join(next, W, "task.md"), new Date(Date.now() - 60_000), new Date(Date.now() - 60_000));
  fs.utimesSync(path.join(next, W, "LAYOUT"), new Date(Date.now() - 60_000), new Date(Date.now() - 60_000));
  put(path.join(next, ".wave/next-one/LAYOUT"), "2\n");
  assert.equal(card(next).code, 0, "a newer wave is still in Phase A");
});

test("unclear input never blocks", () => {
  for (const input of ["", "not json", "{}", '{"tool_name":"AskUserQuestion"}', '{"tool_name":"AskUserQuestion","cwd":"/no/such/place"}']) {
    const r = node(WAVE, ["guard"], { cwd: repo(), input });
    assert.deepEqual([r.code, r.out], [0, ""], input);
  }
  const broken = repo();
  put(path.join(broken, W, "wave.json"), "{");
  assert.equal(card(broken).code, 0);
});

test("the skill carries the hook, and it answers as Claude Code runs it", () => {
  const cmd = /matcher: "AskUserQuestion\|Agent\|SendMessage\|Workflow"[\s\S]*?command: '([^'\n]+)'/.exec(read(path.join(SKILL, "SKILL.md")))?.[1];
  assert.ok(cmd, "no AskUserQuestion hook in SKILL.md");
  const R = repo(), input = JSON.stringify({ tool_name: "AskUserQuestion", cwd: R });
  const env = { ...process.env, CLAUDE_CONFIG_DIR: path.join(SKILL, "../..") };
  assert.equal(run("sh", ["-c", cmd], { cwd: R, env, input }).code, 2);
  assert.equal(run("sh", ["-c", cmd], { cwd: R, env: { ...env, CLAUDE_CONFIG_DIR: path.join(R, "gone") }, input }).code, 0, "skill removed");
  lacks(cmd, "python");
});

const send = (R: string, tool: string, input: Record<string, unknown>): Ran =>
  node(WAVE, ["guard"], { cwd: R, input: JSON.stringify({ tool_name: tool, cwd: R, tool_input: input }) });

/** The warning Claude reads, or "" when the hook says nothing. The call always goes out. */
function warned(R: string, tool: string, input: Record<string, unknown>): string {
  const r = send(R, tool, input);
  assert.equal(r.code, 0, r.out);
  if (!r.stdout.trim()) return "";
  const out = JSON.parse(r.stdout).hookSpecificOutput;
  assert.deepEqual([out.hookEventName, out.permissionDecision], ["PreToolUse", undefined], "a warning decides nothing");
  return out.additionalContext;
}

test("a mission that seems to forbid tests goes out with a warning", () => {
  const R = repo();
  for (const s of ["Do NOT run the full test suite.", "Không chạy test, chỉ đọc code.", "QA k test phần này", "Skip the tests for now", "Bỏ qua phần kiểm thử.",
    "Static review only, don't run `npm test`.", "đừng chạy playwright", "No need to run e2e", "Do not run build or tests there."]) {
    const said = warned(R, "Agent", { subagent_type: "wave-auditor", prompt: `Audit S1.\n${s}\nReturn the report.` });
    for (const part of ["Tests run by:", "Nothing was stopped", "wave verify"]) has(said, part);
  }
  has(warned(R, "SendMessage", { to: "a1", message: "don't run the tests" }), "Tests run by:");
  has(warned(R, "Workflow", { script: "agent('Fix it. Do not run tests.')" }), "Tests run by:");
  has(warned(R, "Workflow", { scriptPath: "x.js", args: { jobs: [{ prompt: "Audit S1. Do not run the tests." }] } }), "Tests run by:");
  assert.equal(warned(R, "Agent", { subagent_type: "wave-auditor", prompt: "Do not run npm test, the lead has it.\nTests run by: lead → evidence/checks/ci-S1.log" }), "");
});

test("a workflow does not write product code during the build", () => {
  const R = repo();
  const write = "export const meta = {}\nawait agent('Build the page', { agentType: 'frontend-engineer' })";
  put(path.join(R, "build.js"), write);
  for (const input of [{ script: write }, { scriptPath: path.join(R, "build.js") }, { script: "agent(args.p, { agentType: args.who })", args: { who: "wave-builder", p: "x" } },
    { script: "agent('Migrate it', { isolation: 'worktree' })" }]) {
    const r = send(R, "Workflow", input);
    assert.equal(r.code, 2, JSON.stringify(input));
    has(r.stderr, "product code is not written in a workflow");
  }
  assert.equal(send(R, "Workflow", { scriptPath: path.join(SKILL, "workflows/stage-check.js"), args: { jobs: [{ agentType: "code-reviewer", prompt: "Review it." }] } }).code, 0);
  assert.equal(send(R, "Workflow", { script: "agent('Look for dead links', { agentType: 'Explore' })" }).code, 0);
  assert.equal(send(tmp(), "Workflow", { script: write }).code, 0, "no wave");
});

test("other missions pass", () => {
  const R = repo();
  for (const s of ["Write the failing test first, then the code. Run the tests of your files.", "Never run tests against the production database.", "Don't run the tests concurrently.",
    "Do not edit the tests to make them pass.", "The latest test run is in evidence/checks.", "Không sửa test để cho qua.", "Kiểm tra lại, không chạy lệnh git.",
    "Never skip tests.", "Không được bỏ qua test nào.", "Do not start the server yourself, the tests start it.", "Never do a broad refactor while the tests are red.",
    "Write unit tests, but do not run prettier on them.", "Không chạy lệnh git, chỉ chạy test của file mình.", "Đừng chạy seed vì test đã tự seed.",
    "Do not run the whole suite, only the tests of your files.", "Không cần chạy build trước khi test.", "Do not do QA's job: report defects.", "Do not run qa.py here.",
    "If the test database is down, do not run the migration; report it."]) {
    const r = send(R, "Agent", { subagent_type: "wave-builder", prompt: s });
    assert.deepEqual([r.code, r.out], [0, ""], s);
  }
  assert.equal(send(R, "Agent", { subagent_type: "test-designer", prompt: "Design only, do not run tests." }).code, 0);
  assert.equal(send(tmp(), "Agent", { subagent_type: "wave-auditor", prompt: "do not run tests" }).code, 0, "no wave");
});
