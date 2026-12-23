/** wave-guard.sh, the PreToolUse hook: refuses a script inside a 5.3 wave, lets everything else pass, never breaks a session. */
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { has, put, type Ran, read, run, SKILL, tmp } from "./lib.js";

const GUARD = path.join(SKILL, "scripts/wave-guard.sh");
const AGENTS = path.join(SKILL, "../../agents");

/** A repo (its path has a space) with one 5.3 wave, x. */
function repo(): string {
  const R = path.join(tmp(), "a repo");
  put(path.join(R, ".wave/x/LAYOUT"), "2\n");
  return R;
}
const hook = (input: string): Ran => run("sh", [GUARD], { input });
const write = (file: string, content = "x"): Ran =>
  hook(JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Write", tool_input: { file_path: file, content } }));
/** Runs a hook command as Claude Code does. It may end without reading its input: that EPIPE is no failure (lib's run throws on it). */
function hookCommand(cmd: string, env: NodeJS.ProcessEnv): { code: number | null; stdout: string; stderr: string } {
  const r = spawnSync("sh", ["-c", cmd], { encoding: "utf8", input: "{}", env, timeout: 120_000 });
  if (r.error && (r.error as NodeJS.ErrnoException).code !== "EPIPE") throw r.error;
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

test("a script in a wave is refused, with the place where it belongs", () => {
  const R = repo();
  const { script_ext } = JSON.parse(read(path.join(SKILL, "layout.json"))) as { script_ext: string[] };
  let stderr = "";
  for (const ext of script_ext) {
    const r = write(`${R}/.wave/x/evidence/probe${ext}`);
    assert.equal(r.code, 2, ext);
    stderr = r.stderr;
  }
  has(stderr, `${R.replaceAll("\\", "/")}/.qa/x/probes/`); // Windows: the hook answers with forward slashes
});

test("everything else passes", () => {
  const R = repo();
  fs.mkdirSync(path.join(R, ".wave/old"));
  for (const file of [".wave/x/intent/raw.md", ".wave/x/evidence/shot.png", ".qa/x/probes/me/probe.mjs", "src/app.ts", ".wave/old/probe.mjs",
    ".wave/x/work/wt/me/src/app.ts", ".wave/x/concept/places/list.js", ".wave/x/plan/contracts/order.ts", ".wave/readme.js"]) {
    const r = write(`${R}/${file}`);
    assert.deepEqual([r.code, r.stderr], [0, ""], file);
  }
});

test("every write is noted with its session, in the folder that holds the waves", () => {
  const R = repo(), log = path.join(R, ".wave/touched.log");
  const from = (session: unknown, file: string): Ran => hook(JSON.stringify({ session_id: session, tool_input: { content: '"session_id":"fake"', file_path: file } }));
  from("s-1", `${R}/src/deep/a b.ts`);
  from("s-2", `${R}/.wave/x/plan/plan.md`);
  assert.deepEqual(read(log).trim().split("\n").map((l) => l.split("\t").slice(1)), [["s-1", "src/deep/a b.ts"], ["s-2", ".wave/x/plan/plan.md"]]);
  const other = path.join(tmp(), "no-wave-here/a.ts");
  assert.deepEqual([from("s-1", other).code, write(`${R}/src/b.ts`).code], [0, 0]); // no wave, no session: nothing to note
  assert.equal(read(log).trim().split("\n").length, 2);
  fs.rmSync(log);
  fs.mkdirSync(log); // cannot be written
  const r = from("s-1", `${R}/src/a.ts`);
  assert.deepEqual([r.code, r.stderr], [0, ""]);
});

test("a path inside the content does not count", () => {
  const R = repo();
  const r = write(`${R}/.wave/x/intent/raw.md`, `{"file_path":"${R}/.wave/x/probe.mjs"}`);
  assert.equal(r.code, 0, r.out);
});

test("unclear input never blocks", () => {
  for (const raw of ["", "not json", "{}", '{"tool_input":{}}']) assert.equal(hook(raw).code, 0, raw);
});

test("a Windows path is refused too", () => {
  const file = `${repo()}/.wave/x/probe.mjs`.replaceAll("/", "\\");
  assert.equal(hook(`{"tool_input": {"file_path": ${JSON.stringify(file)}}}`).code, 2); // the spaces are part of the case
});

/** The skill folder was deleted by hand: the hook in the agent files must not stop their work. */
test("the registered command passes when the skill is gone", () => {
  const R = repo();
  const files = fs.readdirSync(AGENTS).filter((f) => f.endsWith(".md") && read(path.join(AGENTS, f)).includes("wave-guard.sh"));
  assert.ok(files.length >= 7, `only ${files.length} agent files register the hook`);
  for (const f of files) {
    const cmd = /command: '(.+)'/.exec(read(path.join(AGENTS, f)))?.[1];
    assert.ok(cmd, f);
    const r = hookCommand(cmd, { PATH: process.platform === "win32" ? process.env.PATH : "/usr/bin:/bin", HOME: R });
    assert.deepEqual([r.code, r.stderr], [0, ""], f);
  }
});
