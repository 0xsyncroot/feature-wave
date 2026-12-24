/** Shared by the tests. They run the shipped scripts of a built edition (run `npm run build` first), or those in FW_SKILL_DIR. */
import * as assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { after } from "node:test";

// What the session that runs these tests has switched on must not decide them.
delete process.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS;

export const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const SKILL = process.env.FW_SKILL_DIR ?? path.join(REPO, "dist/solo/.claude/skills/feature-wave");
export const WAVE = path.join(SKILL, "scripts/wave.mjs");
export const PHASE_A = path.join(SKILL, "scripts/phase-a.mjs");
export const LIVING = path.join(SKILL, "scripts/living-spec.mjs");
export const BRIEF = path.join(SKILL, "../task-brief/scripts/brief.mjs");
export const QA = path.join(SKILL, "../acceptance-testing/scripts/qa.mjs");
if (!fs.existsSync(WAVE)) throw Error(`Build first: ${WAVE} is missing (npm run build)`);

export interface Ran { code: number; stdout: string; stderr: string; /** both, stdout first */ out: string }
export function run(cmd: string, args: string[], o: { cwd?: string; env?: NodeJS.ProcessEnv; input?: string; timeout?: number } = {}): Ran {
  const r = spawnSync(cmd, args, { encoding: "utf8", input: "", maxBuffer: 1 << 28, timeout: 120_000, ...o });
  if (r.error && (r.error as NodeJS.ErrnoException).code !== "EPIPE") throw r.error; // EPIPE: the script ended without reading its input
  return { code: r.status ?? 1, stdout: r.stdout, stderr: r.stderr, out: r.stdout + r.stderr };
}
/** Runs a script with this Node. */
export const node = (script: string, args: string[], o: Parameters<typeof run>[2] = {}): Ran => run(process.execPath, [script, ...args], o);

/** A new folder, removed after the test file has run. Its long name: on Windows TEMP may hold a short one (RUNNER~1), which the scripts resolve. */
export function tmp(prefix = "fw-"): string {
  const d = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
}
/** Writes a file and the folders above it. */
export function put(file: string, text: string | Buffer): string {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}
export const read = (file: string): string => fs.readFileSync(file, "utf8");
export const has = (text: string, part: string, why = ""): void => assert.ok(text.includes(part), `${why && why + ": "}missing ${JSON.stringify(part)} in:\n${text}`);
export const lacks = (text: string, part: string, why = ""): void => assert.ok(!text.includes(part), `${why && why + ": "}unexpected ${JSON.stringify(part)} in:\n${text}`);
export const matches = (text: string, re: RegExp): void => assert.match(text, re);
