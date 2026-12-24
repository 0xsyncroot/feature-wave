/** The hooks of a wave: a hint beside a mission, a workflow, a cut-short research prompt or a reviewer sent into the team, which stops nothing, and one second look when a team member goes idle. */
import * as fs from "node:fs";
import * as path from "node:path";
import { search, strip } from "../lib/py.js";
import { builders, jobOf, layout, P, ROLES, setRoot } from "./base.js";
import { teamsHere } from "./stages.js";
import { upwards } from "./trees.js";
import { type Dict, exists, isDir, isFile, loads, read, textOf, truthy } from "./values.js";

const DAY = 24 * 3600 * 1000;
/** The last change in a wave folder, two levels deep. */
function touched(w: string): number {
  let last = 0;
  for (const dir of [w, ...fs.readdirSync(w, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(w, e.name))]) {
    for (const e of fs.readdirSync(dir)) last = Math.max(last, fs.statSync(path.join(dir, e)).mtimeMs);
  }
  return last;
}
/** The wave this folder works on, in any phase and mode, or null: the newest one, touched within a day, not closed. */
function current(cwd: string): string | null {
  const root = upwards(cwd).find((p) => isDir(path.join(p, ".wave")));
  if (!root) return null;
  setRoot(root);
  const all = fs.readdirSync(path.join(root, ".wave"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(root, ".wave", e.name));
  const [w, when] = all.map((x): [string, number] => [x, touched(x)]).sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  if (!w || Date.now() - when > DAY) return null;
  const book = path.join(w, "wave.json");
  return exists(book) && truthy((loads(read(book)) as Dict).get("closed")) ? null : w;
}
/** Is this wave being built on its own right now: approved, not manual? */
function building(w: string): boolean {
  if (layout(w) !== "2" || !isFile(P(w, "task"))) return false;
  const task = read(P(w, "task"));
  if (!search(String.raw`^STATUS:\s*APPROVED\b`, task, "m") || !search(String.raw`^Route:\s*feature-wave\b`, task, "m") || search("^Review: manual$", task, "m")) return false;
  if (!exists(path.join(w, "wave.json"))) return true; // Gate 2 passed, the spec and the plan are being written
  return (loads(read(path.join(w, "wave.json"))) as Dict).get("review_mode") !== "manual";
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
  if (tool === "Agent" && (NO_TESTS.includes(jobOf(String(x.subagent_type))) || /^\W*(?:Job:\s*design|Mission:\s*cases)\b/m.test(text))) return null; // whoever writes or reviews cases runs none
  const s = heldTest(text);
  return s && `This mission went out and may hold back a test: "${s}". Nothing was stopped; ignore this if it is not a ban.\n` +
    "If another run has the test (in progress, a shared tree, a batch run), send the agent one line: `Tests run by: <who> → <result file>`. Otherwise tell it to run the checks of its files: `wave verify` refuses the stage without them.\n" +
    "Leaving a test out is the person's decision: ask them.";
}

/**
 * A reviewer called with a `name` in a session with Agent Teams joins the team, where the one it judges can write to it.
 * Without Agent Teams a name is only a label. The same roles also propose (a screen, a contract), which is no judgement.
 */
function memberHint(x: Record<string, unknown>): string | null {
  const role = jobOf(String(x.subagent_type)), info = ROLES().get(role) as Dict | undefined;
  if (typeof x.name !== "string" || !x.name.trim() || !["review", "verification"].includes(info?.get("kind") as string) || !teamsHere()) return null;
  const name = x.name.trim().slice(0, 60);
  return `The ${info!.at("title")} went out with \`name: "${name}"\` and is now a member of the agent team, where the builders it judges can write to it. ` +
    `If it judges anything (code, test cases, a plan, a screen, the build), stop it (TaskStop, task_id "${name}"), send the same call again without \`name\`, and use only the report of the new one. ` +
    "If it only proposes and somebody else will judge, leave it.";
}

const wordsOf = (s: string): string[] => s.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
/** Does the text hold five words of the request in a row (all of a shorter one)? */
function quotes(text: string, request: string): boolean {
  const r = wordsOf(request), n = Math.min(5, r.length), t = ` ${wordsOf(text).join(" ")} `;
  return !n || r.slice(0, r.length - n + 1).some((_, i) => t.includes(` ${r.slice(i, i + n).join(" ")} `));
}
/** The files and folders a text names that exist here. An absolute path may hold spaces, so it is tried from the end of its line backwards. */
function pathsIn(text: string, cwd: string): string[] {
  const out = text.split(/[\s"'`()<>,;]+/).filter((t) => /[\\/]/.test(t)).map((t) => path.resolve(cwd, t.replace(/[.:]+$/, ""))).filter(exists);
  for (const m of text.matchAll(/(?<![^\s"'`(<])(?=((?:\/|[A-Za-z]:[\\/])[^\n"'`<>]{1,400}))/g)) {
    for (let p = m[1]!; p.length > 1; p = p.replace(/[\s,;:.)]*[^\s,;:.)]*$/, "")) if (exists(p)) { out.push(p); break; }
  }
  return out;
}
/**
 * A researcher has seen neither the request nor the conversation. This names what its prompt leaves out, and only what a
 * script can see: the request itself (until Gate 2; then the plan asks the questions), a place to look, the index of a repo it was given.
 */
function briefHint(w: string, cwd: string, x: Record<string, unknown>): string | null {
  if (typeof x.prompt !== "string" || !["", "general-purpose"].includes(String(x.subagent_type ?? ""))) return null;
  const text = x.prompt, task = textOf(P(w, "task")), raw = textOf(P(w, "raw"));
  const found = pathsIn(text, cwd);
  const somewhere = found.length > 0 || /(?:^|[\s"'`(])(?:~?\/|[A-Za-z]:[\\/])[^\s/]|https?:\/\/|\bmcp__/.test(text);
  const indexed = found.find((p) => isDir(path.join(p, ".codegraph")));
  const missing = [
    ...(/^STATUS:\s*APPROVED\b/m.test(task) || /^See:/m.test(raw) || quotes(text, raw) ? [] : ["the request in the person's own words (raw.md)"]),
    ...(somewhere ? [] : ["where to look: the path of the repo or the wiki, a URL, an MCP tool"]),
    ...(indexed && !/codegraph/i.test(text) ? [`that ${indexed} is indexed, and how CodeGraph answers (names, not sentences)`] : []),
  ];
  return missing.length ? `This agent went out without:\n- ${missing.join("\n- ")}\nIt has seen neither the request nor this conversation, so it will guess. Nothing was stopped. ` +
    "If it is to find something out, send it what is missing now, in one message; ask-sources.md section 2 has the whole brief. If it does something else, ignore this." : null;
}

/** The PreToolUse hook: the hint Claude reads beside the result, or null. The call always goes out under Claude Code's own rules. */
export function guard(input: string): string | null {
  try {
    const call = JSON.parse(input) as { tool_name?: string; cwd?: string; tool_input?: Record<string, unknown> };
    const tool = call.tool_name ?? "", x = call.tool_input ?? {};
    if (!["Agent", "SendMessage", "Workflow"].includes(tool) || !call.cwd) return null;
    const w = current(call.cwd);
    if (!w) return null;
    return [...(tool === "Agent" ? [memberHint(x), briefHint(w, call.cwd, x)] : []), ...(building(w) ? [tool === "Workflow" ? workflowHint(x) : null, missionHint(tool, x)] : [])].filter(Boolean).join("\n") || null;
  } catch { return null; }
}

/**
 * The TeammateIdle hook (in settings.json: no hook of a skill or an agent file runs for a team member). A member that says
 * STATUS: DONE while its own files say otherwise goes on, once per handoff it writes. Only that is certain: a member that
 * waits, asks or has not begun may go idle, and `wave verify` stays the check that holds.
 */
export function idle(input: string): string | null {
  try {
    const call = JSON.parse(input) as { cwd?: string; teammate_name?: string }, owner = (call.teammate_name ?? "").replace(/-(?:fix|\d+)$/, "");
    const root = call.cwd && upwards(call.cwd).find((p) => isDir(path.join(p, ".wave")));
    if (!root || !/^[\w-]+$/.test(owner)) return null;
    setRoot(root);
    const at: [string, string][] = fs.readdirSync(path.join(root, ".wave"), { withFileTypes: true }).filter((e) => e.isDirectory()).flatMap((e) => {
      const w = path.join(root, ".wave", e.name), j = path.join(w, "wave.json");
      if (!isFile(j)) return [];
      const d: Dict = loads(read(j));
      return truthy(d.get("closed")) ? [] : (d.at("running") as string[]).filter((sid) => !d.at("verified").has(sid) && d.at("stages").at(sid).at("owners").has(owner)).map((sid): [string, string] => [w, sid]);
    });
    if (at.length !== 1) return null; // nobody's, or two waves know this name
    const [w, sid] = at[0]!, note = path.join(P(w, "handoff"), `${owner}.md`), list = path.join(P(w, "progress"), `${sid}-${owner}.md`);
    if (!isFile(note) || !search(String.raw`^STATUS:\s*DONE\b`, read(note), "m")) return null;
    const open = isFile(list) ? read(list).split("\n").filter((l) => /^\s*- \[ \]/.test(l) && !l.includes("skipped:")) : [];
    const proof = search(String.raw`^\W*EVIDENCE\W*(.*)`, read(note), "ms"), said = [
      ...(open.length ? [`${list} has ${open.length} open task(s), the first: ${strip(open[0]!).slice(0, 140)}`] : []),
      ...(proof && /[\p{L}\p{N}]/u.test(proof[1]!) ? [] : [`${note} has nothing under EVIDENCE`]),
    ];
    if (!said.length) return null;
    const seen = path.join(P(w, "scratch"), `idle-${sid}-${owner}`), when = String(fs.statSync(note).mtimeMs);
    if (isFile(seen) && read(seen) === when) return null; // told already, and nothing new since: the lead decides
    fs.mkdirSync(path.dirname(seen), { recursive: true });
    fs.writeFileSync(seen, when);
    return `Your handoff says STATUS: DONE, but:\n- ${said.join("\n- ")}\nFinish it, or write what is true (IN PROGRESS, WAITING ON <who>, BLOCKED <why>; a task that is not needed: skipped: <reason>). Then report to the lead.`;
  } catch { return null; }
}
