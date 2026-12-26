/** Where the files of a wave live, how a wave is read and written, and the child processes it starts. */
import * as fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { fullmatch, isLink, now as clock, partition, search, sorted, strftime, strip, sub, walk } from "../lib/py.js";
import {
  children, ChildFailed, ChildTimeout, type Dict, everything, isDir, isFile, isInside, isRefusalOrOs, loads, nameOf, parent, read, realpath,
  Refusal, size, suffix, textOf, tidy, truthy, under,
} from "./values.js";

declare const __EDITION__: string;
/** "solo" or "enterprise", set by the build; never inferred from markdown. */
export const EDITION = __EDITION__;

export const HERE = path.dirname(realpath(fileURLToPath(import.meta.url)));
const once = <T>(f: () => T): (() => T) => { let v: { v: T } | null = null; return () => (v ??= { v: f() }).v; };
const settings = (name: string): (() => Dict) => once(() => loads(read(path.join(parent(HERE), name), true)));
export const POL = settings("policy.json");
export const ROLES = settings("roles.json");
export const LAYOUT = settings("layout.json");
export const builders = (): string[] => [...ROLES()].filter(([, v]) => v.at("kind") === "builder").map(([k]) => k);
/** The name an agent has now. `was` in roles.json holds its names up to 6.5.1, still found in ledgers and transcripts of that time. */
export const jobOf = (role: string): string => ROLES().has(role) ? role : [...ROLES()].find(([, v]) => (v.get("was", []) as string[]).includes(role))?.[0] ?? role;
const SKILLS = parent(parent(HERE));
export const BRIEF = path.join(SKILLS, "task-brief", "scripts", "brief.mjs");
export const QA = path.join(SKILLS, "acceptance-testing", "scripts", "qa.mjs");

export let ROOT = realpath(process.cwd());
export const setRoot = (p: string): void => { ROOT = p; };

/** 1: a wave started before 5.3 (flat files); 2: a LAYOUT file holding 2 (intent/ spec/ plan/ build/ evidence/ work/). */
export function layout(w: string): "1" | "2" {
  const f = path.join(w, "LAYOUT");
  return isFile(f) && strip(read(f, true)) === "2" ? "2" : "1";
}
const place = (w: string, key: string): string => (LAYOUT().at(layout(w)).at(key) as string).replaceAll("{slug}", nameOf(w));
/** The same path as text, for messages: W/<path>. */
export function L(w: string, key: string): string {
  const r = place(w, key);
  return r.startsWith("@root/") ? r.slice("@root/".length) : "W/" + r;
}
/** The path of a wave file by its role (layout.json), so old and new waves share one code path. */
export function P(w: string, key: string): string {
  const r = place(w, key);
  return r.startsWith("@root/") ? path.join(ROOT, r.slice("@root/".length)) : path.join(w, r);
}

/** Files the storyboard pulls in with `@path` (logic, init, places, frames): inputs of proto-gen, allowed in concept/. */
export function storyRefs(w: string): Set<string> {
  let story: unknown;
  try { story = loads(read(P(w, "storyboard"), true)); }
  catch (e) { if (isRefusalOrOs(e)) return new Set(); throw e; }
  const out = new Set<string>(), todo = [story];
  while (todo.length) {
    const x = todo.pop();
    if (x instanceof Map) todo.push(...x.values());
    else if (Array.isArray(x)) todo.push(...x);
    else if (typeof x === "string" && x.startsWith("@")) out.add(tidy(x.slice(1)));
  }
  return out;
}

/**
 * Layout 2: scripts and tool output inside the wave (probe.mjs, a Playwright test, node_modules, test-results).
 * The wave keeps documents and evidence; scripts go to .qa/<slug>/probes/ or .qa/<slug>/tests/. Worktrees are code, and
 * a contract may be written in the language of the project.
 */
export function scriptsIn(w: string): string[] {
  if (layout(w) !== "2") return [];
  const ext = new Set<string>(LAYOUT().at("script_ext")), tools = new Set<string>(LAYOUT().at("tool_dirs"));
  const concept = parent(P(w, "storyboard")), refs = storyRefs(w), wt = P(w, "wt"), contracts = P(w, "contracts"), bad: string[] = [];
  for (const p of everything(w)) {
    const r = tidy(path.relative(w, p));
    if (p === wt || isInside(p, wt) || isInside(p, contracts) || r.split("/").slice(0, -1).some((t) => tools.has(t))) continue;
    if (tools.has(nameOf(p)) && isDir(p)) bad.push(r + "/");
    else if (ext.has(suffix(p).toLowerCase()) && isFile(p)) {
      if (isInside(p, concept) && refs.has(tidy(path.relative(concept, p)))) continue;
      bad.push(r);
    }
  }
  return bad;
}

/**
 * Layout 2: what sits in the wave root or a top folder but has no place in layout.json (diag.mjs, *.css, spec.r1.md …),
 * and any script or tool output deeper in the wave.
 */
export function stray(w: string): string[] {
  if (layout(w) !== "2") return [];
  const all = LAYOUT();
  const ok = new Set<string>([...all.at("root_files"), ...all.at("folders")]);
  const bad = children(w).map(nameOf).filter((n) => !ok.has(n) && !n.startsWith(".") && !(all.at("root_patterns") as string[]).some((x) => fullmatch(x, n)));
  const places = new Map<string, Set<string>>();
  for (const v of all.at("2").values() as Iterable<string>) {
    if (!v.includes("/") || v.startsWith("@")) continue;
    const [top, name] = v.split("/") as [string, string];
    places.set(top, (places.get(top) ?? new Set()).add(name));
  }
  const topRefs = [...storyRefs(w)].map((r) => r.split("/")[0]!);
  for (const [top, names] of places) {
    if (!isDir(path.join(w, top))) continue;
    const allowed = new Set([...names, ...(top === nameOf(parent(P(w, "storyboard"))) ? topRefs : [])]);
    bad.push(...children(path.join(w, top)).map(nameOf).filter((n) => !allowed.has(n) && !n.startsWith(".")).map((n) => `${top}/${n}`));
  }
  return sorted(new Set([...bad, ...scriptsIn(w)]));
}

export function layoutGuard(w: string): void {
  const bad = stray(w);
  check(!bad.length, "Files outside the wave layout (layout.json): " + bad.slice(0, 12).join(", ") +
    `. The wave keeps documents and evidence only: move scripts and probes (Playwright included) to ${L(w, "probes")}/<owner>/, ` +
    `acceptance tests to .qa/${nameOf(w)}/tests/, notes to ${L(w, "scratch")}/<owner>/, reports to their folder; ` +
    "`wave paths SLUG` prints where each file goes");
}

/** `AC-3 ← R-2 |`: the req.md rule a criterion comes from (front.md, after Gate 2) */
export const TRACE = String.raw`(?:\s*(?:←|<-)[^|\n]*)?`;
/**
 * Ledger rules version written at init; older ledgers keep the checks they started with.
 * 3 (5.3): no S/M/L tiers. Code review, test cases (a linked QA) and the final QA run are required in every wave.
 * 4 (6.3): an event of the wave is explained when it happens: `wave start` and `wave verify` ask for the rows of retro.md.
 * 5 (6.12): a build is bound to the part of the plan that concerns its stage; a line in the Change log or a change to
 *    another stage no longer makes a passed review stale.
 */
export const RULES = 5;

export const v2 = (d: Dict): boolean => d.get("rules", 1) >= 2;
/** A ledger from before 5.3 carries its tier and keeps the tier's rules; a 5.3 wave has none. */
export const tiered = (d: Dict): boolean => truthy(d.get("tier"));
/** Checks that used to be tier M/L only: every 5.3 wave runs them. */
export const teamChecks = (d: Dict): boolean => !tiered(d) || d.at("tier") === "M" || d.at("tier") === "L";
/** No implicit migration of an existing ledger or its pending approvals. */
export const auto = (d: Dict): boolean => d.get("review_mode") === "auto";
export const finished = (d: Dict): Dict => (auto(d) ? d.at("verified") : d.at("accepted"));

export const now = (): string => strftime("%Y-%m-%dT%H:%M:%S", clock(), true) + "+00:00";

/** Refuses with the reason. An empty list, set, dictionary or text does not pass. */
export function check(ok: unknown, why: string): asserts ok {
  if (!truthy(ok)) throw new Refusal(why);
}

/** Writes beside the file and renames, so a stopped run never leaves half a ledger. */
export function save(p: string, data: string): void {
  const t = path.join(parent(p), `tmp${process.pid}${Math.random().toString(36).slice(2, 10)}`);
  fs.writeFileSync(t, data, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(t, p);
}
export const mkdirs = (p: string): void => { fs.mkdirSync(p, { recursive: true }); };

/** The plan without its Change log; for a stage also without the sections and criteria of the other stages: what a build rests on. */
export function planFor(d: Dict, plan: string, sid: string | null = null): string {
  const acs: string[] = sid ? d.at("stages").at(sid).at("ac") : [];
  let skip = false;
  return plan.split("\n").filter((l) => {
    if (/^#{1,2} /.test(l)) skip = /^## Change log\b/i.test(l);
    else if (/^### /.test(l)) skip = Boolean(sid) && /^### S\d+\b/.test(l) && !new RegExp(`\\b${sid}\\b`).test(l); // `### S1 + S2` is both
    const said = sid ? /^\s*(?:[-*|]\s*)?(AC-\d+(?:\s*(?:,|\/|&|\+|and|và)\s*AC-\d+)*)\b/.exec(l)?.[1]?.match(/AC-\d+/g) : null;
    return !skip && !(said && !said.some((x) => acs.includes(x)));
  }).map((l) => l.trimEnd()).join("\n");
}
/** Fingerprint of a plan file as `planFor` sees it; the whole file in a wave that began before rules 5. */
export function planPrint(d: Dict, p: string, sid: string | null = null): string {
  return d.get("rules", 1) >= 5 ? createHash("sha256").update(planFor(d, read(p), sid)).digest("hex") : hashFile(p);
}
export function digest(p: string): string {
  check(isFile(p) && size(p), `Missing or empty: ${p}`);
  return hashFile(p);
}
export function hashFile(p: string): string {
  const sha = createHash("sha256"), chunk = Buffer.allocUnsafe(1024 * 1024), f = fs.openSync(p, "r");
  try { for (let n; (n = fs.readSync(f, chunk)) > 0;) sha.update(chunk.subarray(0, n)); }
  finally { fs.closeSync(f); }
  return sha.digest("hex");
}
export function firstBytes(p: string, n: number): Buffer {
  const b = Buffer.alloc(n), f = fs.openSync(p, "r");
  try { return b.subarray(0, fs.readSync(f, b)); } finally { fs.closeSync(f); }
}
export const PNG = Buffer.from("\x89PNG\r\n\x1a\n", "latin1");

/** A project path from an option or the ledger: relative, and inside its root also after links are followed. */
export function scoped(name: string, root = ROOT): string {
  check(typeof name === "string" && strip(name) && !path.isAbsolute(name), `Expected relative path: ${name}`);
  const p = realpath(under(root, name));
  check(isInside(p, root), `Path outside scope: ${name}`);
  return p;
}

function which(name: string): string | null {
  const win = process.platform === "win32";
  const ext = win ? (process.env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";") : [""];
  for (const dir of (process.env.PATH ?? "").split(path.delimiter).filter(Boolean)) {
    for (const x of ext) {
      const p = path.join(dir, name + x);
      try { if (isFile(p)) { if (!win) fs.accessSync(p, fs.constants.X_OK); return p; } } catch { /* the next one */ }
    }
  }
  return null;
}
/** Git Bash on Windows. CreateProcess searches System32 before PATH, so a bare "bash" there is WSL's launcher. */
export function bash(): string {
  if (process.platform !== "win32") return "bash";
  const pf = process.env.ProgramFiles ?? "C:\\Program Files";
  for (const cand of [which("bash"), path.join(pf, "Git", "bin", "bash.exe"), path.join(pf, "Git", "usr", "bin", "bash.exe")]) {
    if (cand && isFile(cand) && !cand.toLowerCase().includes("system32") && !cand.toLowerCase().includes("windowsapps")) return cand;
  }
  throw new Refusal("Git Bash not found. Install Git for Windows (see windows.md).");
}

export interface Child { code: number; stdout: string; stderr: string }
/** Runs a program without a shell and returns what it wrote, whatever its exit code. */
export function child(cmd: string, args: string[], seconds = 90): Child {
  const r = spawnSync(cmd, args, { timeout: seconds * 1000, killSignal: "SIGKILL", maxBuffer: 1 << 30, windowsHide: true, encoding: "utf8" });
  const e = r.error as NodeJS.ErrnoException | undefined;
  if (e?.code === "ETIMEDOUT") throw new ChildTimeout([cmd, ...args], seconds);
  if (e && r.status === null) throw Object.assign(e, { path: cmd });
  const plain = (s: string | null): string => (s ?? "").replace(/\r\n?/g, "\n");
  return { code: r.status ?? 1, stdout: plain(r.stdout), stderr: plain(r.stderr) };
}
/** The output of a program that must succeed. */
export function run(cmd: string, ...args: string[]): string {
  const r = child(cmd, args);
  if (r.code !== 0) throw new ChildFailed([cmd, ...args], r.code, r.stdout, r.stderr);
  return r.stdout;
}
export const script = (file: string, ...args: string[]): string => run(process.execPath, file, ...args);

const versionOf = (s: string | null): number[] | null => { const m = search(String.raw`(\d+)\.(\d+)\.(\d+)`, s ?? ""); return m ? m.slice(1).map(Number) : null; };
const compare = (a: number[], b: number[]): number => a.map((x, i) => x - b[i]!).find((x) => x) ?? 0;
/** One line when Claude Code moved well past the version this package was checked against. */
/** An agent file of the project wins over the installed one of the same name (code.claude.com/docs/en/sub-agents). Its owner should know. */
export function sameNameNotice(print: (s: string) => void): void {
  const dir = path.join(ROOT, ".claude", "agents");
  if (!isDir(dir)) return;
  const theirs = children(dir).filter((f) => f.endsWith(".md")).map((f) => read(f)).filter((t) => !t.includes("Feature Wave"))
    .map((t) => search(String.raw`^name:\s*["']?([\w-]+)`, t, "m")?.[1] ?? "").filter((name) => ROLES().has(name));
  if (theirs.length) print(`NOTE: this project has its own ${sorted(theirs).join(", ")} in .claude/agents; Claude Code runs those instead of Feature Wave's.`);
}
export function maintenanceNotice(print: (s: string) => void): void {
  const m: Dict | null = POL().get("maintenance"), exe = which("claude");
  if (!truthy(m) || !m || !exe) return;
  let out: string;
  try { out = (/\.(?:cmd|bat)$/i.test(exe) ? child(process.env.ComSpec ?? "cmd.exe", ["/d", "/c", exe, "--version"], 10) : child(exe, ["--version"], 10)).stdout; }
  catch { return; }
  const have = versionOf(out), checked = versionOf(m.get("claude_code_checked"));
  if (!have || !checked || compare(have, checked) <= 0) return;
  if (compare(have.slice(0, 2), checked) || have[2]! - checked[2]! >= m.get("recheck_after_releases", 25)) {
    print(`NOTE: Feature Wave was checked against Claude Code ${m.at("claude_code_checked")} on ${m.get("checked_on", "?")};` +
      ` this is ${have.join(".")}. Update with \`npx feature-wave@latest\`; if already latest,` +
      " run the maintenance check: https://github.com/0xsyncroot/sdlc-native-wave/blob/main/MAINTENANCE.md");
  }
}

/** Deletes a folder of throwaway files; one that cannot be deleted is left. */
export function removeFolder(p: string): void {
  if (isLink(p)) return;
  try { fs.rmSync(p, { recursive: true, force: true }); } catch { /* left as it is */ }
}
export const countFiles = (dir: string): number => walk(dir).filter(isFile).length;

// Reading the documents of a wave

export const squeeze = (s: string): string => sub(String.raw`\s+`, " ", s);
/** The text after the first mark, null when it is not there. */
export const after = (s: string, mark: string): string | null => (s.includes(mark) ? partition(s, mark)[2] : null);
export const before = (s: string, mark: string): string => partition(s, mark)[0];
export const intentDir = (w: string): string => { const m = search(String.raw`^See:\s*(\S+)/raw\.md`, textOf(P(w, "raw")), "m"); return m ? path.normalize(tidy(m[1]!)) : w; };
