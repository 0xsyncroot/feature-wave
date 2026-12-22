/** What the lead may not do alone during the build: ask the person without looking first, or hold back a test. The records, and the hook. */
import * as fs from "node:fs";
import * as path from "node:path";
import type { Values } from "../lib/args.js";
import { print, search, splitlines, strip } from "../lib/py.js";
import { builders, check, L, layout, mkdirs, now, P, setRoot } from "./base.js";
import { type Dict, exists, isDir, isFile, isFilled, loads, parent, parents, read, truthy } from "./values.js";

/** What belongs to the person. Everything else in the build is the lead's: how to go on, a technical choice, a spent round limit. */
export const PERSON: Record<string, string> = {
  access: "a login, a permission or a system only the person can open",
  cost: "money or a paid service beyond what was approved",
  irreversible: "deleting, migrating real data, publishing, pushing, sending: hard to undo",
  scope: "the approved concept must change: a rule added, dropped or altered",
  business: "a business rule the sources do not settle (who qualifies, amounts, limits)",
  design: "a new visual direction with no reference to follow",
  untested: "leaving a test out",
  requested: "the person asked to decide this themselves",
};
const HEAD = "# Questions of the build: what was asked, and where the answer was looked for first (wave ask)\n\n" +
  "| Time | About | Question | Looked in | Evidence | State |\n|---|---|---|---|---|---|\n";
const cell = (s: string): string => strip(s).replace(/\s+/g, " ").replaceAll("|", "/");

/** `wave ask`: records one question that belongs to the person. The next question card may then be shown, once. */
export function ask(w: string, a: Values): void {
  const about: string = a.about, tried = cell(a.tried), evidence: string = strip(a.evidence ?? "");
  check(cell(a.question), "Write the question as the person will read it");
  check(tried.length >= 20, "--tried: name where you looked and what it said (code, the wave's files, the project's sources, the running product)");
  if (about === "business") {
    check(evidence, "A business question needs --evidence: the file with what the project's sources answered (ask-sources.md). " +
      "Send them the whole question first; most questions end there");
  }
  if (evidence) {
    const f = path.resolve(w, evidence);
    check(!path.relative(w, f).startsWith("..") && isFilled(f), `--evidence ${evidence}: no such file in the wave, or it is empty`);
  }
  const p = P(w, "asks");
  mkdirs(parent(p));
  if (!isFile(p)) fs.writeFileSync(p, HEAD);
  fs.appendFileSync(p, `| ${now()} | ${about} | ${cell(a.question)} | ${tried} | ${cell(evidence) || "-"} | open |\n`);
  print(`Recorded in ${L(w, "asks")}. Ask it now as one card: options, the recommended one first, what each leads to.`);
}

/** The questions put to the person during the build, for the report. */
export const asked = (w: string): number =>
  isFile(P(w, "asks")) ? splitlines(read(P(w, "asks"))).filter((l) => /\| asked \|\s*$/.test(l)).length : 0;

const DAY = 24 * 3600 * 1000;
/** The last change in a wave folder, two levels deep. */
function touched(w: string): number {
  let last = 0;
  for (const dir of [w, ...fs.readdirSync(w, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(w, e.name))]) {
    for (const e of fs.readdirSync(dir)) last = Math.max(last, fs.statSync(path.join(dir, e)).mtimeMs);
  }
  return last;
}
/** The wave being built on its own right now, or null: the newest one, approved, not manual, not closed. */
function building(cwd: string): string | null {
  const root = [cwd, ...parents(cwd)].find((p) => isDir(path.join(p, ".wave")));
  if (!root) return null;
  setRoot(root);
  const all = fs.readdirSync(path.join(root, ".wave"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(root, ".wave", e.name));
  const [w, when] = all.map((x): [string, number] => [x, touched(x)]).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  if (!w || Date.now() - when > DAY || layout(w) !== "2" || !isFile(P(w, "task"))) return null;
  const task = read(P(w, "task"));
  if (!search(String.raw`^STATUS:\s*APPROVED\b`, task, "m") || !search(String.raw`^Route:\s*feature-wave\b`, task, "m") || search("^Review: manual$", task, "m")) return null;
  if (!exists(path.join(w, "wave.json"))) return w; // Gate 2 passed, the spec and the plan are being written
  const d: Dict = loads(read(path.join(w, "wave.json")));
  return truthy(d.get("closed")) || d.get("review_mode") === "manual" ? null : w;
}

const NOT = String.raw`(?:\b(?:do not|don['’]?t|never|must not|no need to|ko|k)|không|đừng|khỏi|cấm)\s+(?:cần |được |phải |the )?`;
const BAN = new RegExp(`${NOT}(?:run|re-?run|execute|start|do|chạy|test|kiểm thử)(?![\\p{L}])|(?:\\bskip|bỏ(?: qua)?)\\s+(?:the |all |any |phần |việc |bước )?(?:tests?|testing|qa|e2e|smoke|kiểm thử)(?![\\p{L}])`, "iu");
const TEST = /(?<![\p{L}-])(?:tests?|testing|playwright|e2e|smoke|qa|kiểm thử)(?![\p{L}])/iu;
/** Not a test held back: a safety line about where or how to run. */
const SAFETY = /\b(?:prod|production|live|concurrently|in parallel|twice)\b|song song|đồng thời|trùng/i;
/** These do not run tests in any case. */
const NO_TESTS = ["test-designer", "wave-researcher", "brief-judge", "business-analyst", "code-reviewer", "intent-reviewer", "performance-engineer",
  "security-engineer", "solution-architect", "test-reviewer", "ui-ux-designer", "wave-critic", "wave-design-reviewer"];

/** The sentence of a mission that holds tests back without saying who runs them, or null. */
export function heldTest(text: string): string | null {
  if (/^\W*Tests run by:\s*\S.*(?:→|->)\s*\S/m.test(text)) return null;
  for (const s of text.split(/\n|[;!?]|\.(?=\s|$)/)) if (BAN.test(s) && TEST.test(s) && !SAFETY.test(s)) return strip(s).slice(0, 160);
  return null;
}
/** Every string of a call's input, however deep. */
const strings = (x: unknown): string[] => (typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(strings) : []);

/** A workflow checks, searches or measures. Product code is written by builders with a mission, their own files and a handoff. */
function workflowGuard(x: Record<string, unknown>): string | null {
  const file = typeof x.scriptPath === "string" && isFile(x.scriptPath) ? read(x.scriptPath) : "", code = [file, ...strings(x)].join("\n");
  const who = builders().find((r) => new RegExp(`["'\`]${r}["'\`]`).test(code) || strings(x.args).includes(r));
  const sign = who ? `the builder role ${who}` : /isolation\s*:\s*["'`]worktree["'`]/.test(code) ? "agents with their own worktree" : null;
  return sign && `Not started. This workflow uses ${sign}: product code is not written in a workflow, which has no owner per file, no handoff and no way to talk.\n` +
    "Assign the builders (wave assign, wave mission): two or more form an agent team, one works alone. A workflow is for checks and large read-only sweeps: wave stage-check.";
}
function missionGuard(tool: string, x: Record<string, unknown>): string | null {
  if (tool === "Workflow") { const no = workflowGuard(x); if (no) return no; }
  const text = [x.prompt, x.message, x.script, ...strings(x.args)].filter((s) => typeof s === "string").join("\n");
  if (tool === "Agent" && NO_TESTS.includes(String(x.subagent_type))) return null;
  const s = heldTest(text);
  return s && `Not sent. The mission holds back a test: "${s}".\n` +
    "If someone else runs it, say so on its own line: `Tests run by: <who> → <result file>` (a run in progress, a shared tree, a batch run). Otherwise take the sentence out: every builder runs the checks of its files, the auditor and QA run the real thing.\n" +
    "Leaving a test out is the person's decision: wave ask <slug> --about untested.";
}

/**
 * The PreToolUse hook. During the build a question card needs a record (`wave ask`), and each record lets one card
 * through; a mission that holds back tests must say who runs them. Returns the reason to refuse, or null. Anything
 * unclear passes: the hook must never stop normal work.
 */
export function guard(input: string): string | null {
  try {
    const call = JSON.parse(input) as { tool_name?: string; cwd?: string; tool_input?: Record<string, unknown> };
    const tool = call.tool_name ?? "";
    if (!["AskUserQuestion", "Agent", "SendMessage", "Workflow"].includes(tool) || !call.cwd) return null;
    const w = building(call.cwd);
    if (!w) return null;
    if (tool !== "AskUserQuestion") return missionGuard(tool, call.tool_input ?? {});
    const p = P(w, "asks"), lines = isFile(p) ? splitlines(read(p)) : [], open = lines.findIndex((l) => /\| open \|\s*$/.test(l));
    if (open >= 0) {
      lines[open] = lines[open]!.replace(/\| open \|\s*$/, "| asked |");
      fs.writeFileSync(p, lines.join("\n") + "\n");
      return null;
    }
    const slug = path.basename(w);
    return `Not asked. The build of ${slug} runs on its own, so settle this yourself first:\n` +
      "1. Look it up: CodeGraph and the code; task.md, spec.md and decisions.md of the wave; then the whole question to the project's sources through its own agent (ask-sources.md); the running product.\n" +
      "2. How to go on, a technical choice, a spent review or repair limit: you decide. Take the safe, reversible option, log it in the plan's Decisions as LEAD with the reason, continue, and report it at the end (autonomous.md \"Settle it yourself\").\n" +
      "3. Only these belong to the person: " + Object.entries(PERSON).map(([k, v]) => `${k} (${v})`).join("; ") + ".\n" +
      `If it is one of them, record it, then ask again: wave ask ${slug} --about <kind> --question "<question>" --tried "<where you looked: what it said>" [--evidence <file in the wave>]. Do not put the question in plain text instead.`;
  } catch { return null; }
}
