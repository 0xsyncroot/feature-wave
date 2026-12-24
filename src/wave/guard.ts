/** The hook that reads missions and workflows during a build and adds a hint. It never stops a call. */
import * as fs from "node:fs";
import * as path from "node:path";
import { search, strip } from "../lib/py.js";
import { builders, jobOf, layout, P, setRoot } from "./base.js";
import { upwards } from "./trees.js";
import { type Dict, exists, isDir, isFile, loads, read, truthy } from "./values.js";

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
  const root = upwards(cwd).find((p) => isDir(path.join(p, ".wave")));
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
const TESTS = String.raw`(?<![\p{L}-])(?:tests?|testing|playwright|e2e|smoke|qa|kiểm thử)(?![\p{L}]|['’]s|\.\p{L})`;
/** Up to four words between the ban and the test it is about; a comma or a word that opens another thought ends it. */
const GAP = String.raw`(?:\s+(?!(?:before|until|while|when|because|since|with|on|trước|khi|vì|để|do)\s)[^\s,;:]+){0,3}?\s+[^\p{L}\s,;:]*`;
/** The test must be what is banned: "never skip tests" and "do not run prettier on the tests" are not. */
const BAN = new RegExp(`${NOT}(?:(?:run|re-?run|execute|start|do|chạy)${GAP}${TESTS}|(?:test|kiểm thử)(?![\\p{L}]))|` +
  `(?<!${NOT})(?:\\bskip|bỏ(?: qua)?)\\s+(?:the |all |any |phần |việc |bước )?${TESTS}`, "iu");
/** Not a test held back: a safety line about where or how to run. */
const SAFETY = /\b(?:prod|production|live|concurrently|in parallel|twice)\b|song song|đồng thời|trùng/i;
/** These do not run tests in any case. */
const NO_TESTS = ["business-analyst", "solution-architect", "ux-designer", "code-reviewer", "security-engineer"];

/** The sentence of a mission that holds tests back without saying who runs them, or null. */
export function heldTest(text: string): string | null {
  if (/^\W*Tests run by:\s*\S.*(?:→|->)\s*\S/m.test(text)) return null;
  for (const s of text.split(/\n|[;!?]|\.(?=\s|$)/)) if (BAN.test(s) && !SAFETY.test(s)) return strip(s).slice(0, 160);
  return null;
}
/** Every string of a call's input, however deep. */
const strings = (x: unknown): string[] => (typeof x === "string" ? [x] : x && typeof x === "object" ? Object.values(x).flatMap(strings) : []);

/** Product code in a workflow: allowed, and worth a hint, because the ledger learns nothing from a run. */
function workflowHint(x: Record<string, unknown>): string | null {
  const file = typeof x.scriptPath === "string" && isFile(x.scriptPath) ? read(x.scriptPath) : "", code = [file, ...strings(x)].join("\n");
  const writes = /isolation\s*:\s*["'`]worktree["'`]/.test(code) || builders().some((r) => new RegExp(`["'\`]${r}["'\`]`).test(code) || strings(x.args).includes(r));
  return writes ? "This workflow seems to write product code. That suits many similar, independent items. The ledger does not see it: bring the changes into the wave's checkout, " +
    "tick the tasks and write the handoff before `wave verify`. Builders who must agree on an interface work better as an agent team (wave assign, wave mission)." : null;
}
/** Words cannot tell a wrong ban from a good reason; `wave verify` looks at whether the tests ran. */
function missionHint(tool: string, x: Record<string, unknown>): string | null {
  const text = [x.prompt, x.message, x.script, ...strings(x.args)].filter((s) => typeof s === "string").join("\n");
  if (tool === "Agent" && (NO_TESTS.includes(jobOf(String(x.subagent_type))) || /^\W*Job:\s*(?:design|review)\b/m.test(text))) return null; // a QA engineer who writes or reviews cases runs none
  const s = heldTest(text);
  return s && `This mission went out and may hold back a test: "${s}". Nothing was stopped; ignore this if it is not a ban.\n` +
    "If another run has the test (in progress, a shared tree, a batch run), send the agent one line: `Tests run by: <who> → <result file>`. Otherwise tell it to run the checks of its files: `wave verify` refuses the stage without them.\n" +
    "Leaving a test out is the person's decision: ask them.";
}

/** The PreToolUse hook: the hint Claude reads beside the result, or null. The call always goes out under Claude Code's own rules. */
export function guard(input: string): string | null {
  try {
    const call = JSON.parse(input) as { tool_name?: string; cwd?: string; tool_input?: Record<string, unknown> };
    const tool = call.tool_name ?? "", x = call.tool_input ?? {};
    if (!["Agent", "SendMessage", "Workflow"].includes(tool) || !call.cwd || !building(call.cwd)) return null;
    return [tool === "Workflow" ? workflowHint(x) : null, missionHint(tool, x)].filter(Boolean).join("\n") || null;
  } catch { return null; }
}
