/**
 * Install, upgrade, check, uninstall or restore a Feature Wave edition in a Claude Code config directory.
 *
 * node install.mjs [install|check|uninstall|restore [STAMP]] [--target DIR] [--dry-run] [--force]
 *                  [--adopt] [--keep-legacy] [--no-claude-md]
 *
 * Target: --target, else $CLAUDE_CONFIG_DIR, else ~/.claude. Windows 10/11, macOS and Linux. Node 20+, nothing to install.
 *
 * What it owns, and nothing else:
 * - the files it copies, listed with their sha256 in <target>/feature-wave-version.json (the manifest);
 * - one block in <target>/CLAUDE.md between `<!-- feature-wave:start ... -->` and `<!-- feature-wave:end -->`.
 *   Text outside the block is kept byte for byte. The 4.x block (FEATURE_WAVE_WINDOWS_START/END) is replaced.
 *   Lines of the user's that leave the file (written inside the block, or since the run that restore undoes) are named.
 * - On upgrade from 4.x or 5.0: files those versions shipped (legacy-files.txt), their launchers and their hooks.
 *
 * A file of yours at a path the package ships (for example agents/code-reviewer.md) stops the install, unless
 * --adopt: then it is saved, replaced, and put back by uninstall.
 *
 * Every change is a transaction: each path it overwrites or removes is first saved in
 * <target>/backups/feature-wave-<UTC stamp>/files/ and logged in journal.jsonl. An error rolls the change back;
 * `restore` undoes the last committed run (or the run you name). Nothing is deleted outright.
 */
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { isatty } from "node:tty";
import { Parser } from "./lib/args.js";
import { HERE, cut, dumps, eprint, exists, finditer, flush, fnmatch, isDir, isFile, isLink, listdir, mkdirs, now, posix, print, re, relTo, repr, resolve, run, search, sh, sha256, sorted, splitlines, str, strftime, strip, walk, write } from "./lib/py.js";

const PAYLOAD = path.join(HERE, ".claude");
const VERSION_FILE = "feature-wave-version.json";
const SKILL_DIRS = ["skills/feature-wave", "skills/task-brief", "skills/acceptance-testing"];
const KEEP = ["node_modules", ".qa", "results", ".venv", "__pycache__"]; // local state inside skill dirs, never touched
// 4.x files outside the skill dirs. runtime/ (bundled Windows Python) and feature-wave-tools/ (Playwright) are kept.
const LEGACY_PATHS = ["hooks/wave-spawn-guard.py", "fw", "fw.cmd", "fw-python.txt", "feature-wave-profiles"];
const LEGACY_HOOK_MARKERS = ["skills/feature-wave/scripts/fw", "wave-spawn-guard.py", ".claude/fw.cmd", ".claude/fw "];
const SETTINGS = ["settings.json", "settings.local.json"];
const START_RE = re(String.raw`^<!-- feature-wave:start\b[^\r\n]*-->[ \t]*\r?$`, "m");
const END_RE = re(String.raw`^<!-- feature-wave:end -->[ \t]*\r?$`, "m");
const LEGACY_START_RE = re(String.raw`^<!-- FEATURE_WAVE_WINDOWS_START -->[ \t]*\r?$`, "m");
const LEGACY_END_RE = re(String.raw`^<!-- FEATURE_WAVE_WINDOWS_END -->[ \t]*\r?$`, "m");
const BLOCK_VERSION = /^<!-- feature-wave:start version=(\S+) edition=(\S+)/;
const WIN = process.platform === "win32";
const MIN_NODE = 20;

/** A precondition failed. Nothing was written. */
class Refused extends Error {}

// ---------------------------------------------------------------- JSON that keeps a person's file as it was

/** A number as the file spells it, so 1.0 stays 1.0 and a long id keeps every digit. */
class Num { constructor(readonly text: string) {} }
type Json = null | boolean | string | number | Num | Json[] | Dict;
type Dict = Map<string, Json>;

/** Reads JSON with key order, numbers and NaN kept. Throws SyntaxError when it is not JSON. */
function parseJson(s: string): Json {
  let i = 0;
  const fail = (): never => { throw new SyntaxError(`not JSON at character ${i}`); };
  const space = (): void => { while (i < s.length && " \t\n\r".includes(s[i]!)) i++; };
  const text = (): string => {
    const m = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
    m.lastIndex = i;
    const hit = m.exec(s) ?? fail();
    i = m.lastIndex;
    return JSON.parse(hit[0]) as string;
  };
  const value = (): Json => {
    space();
    const c = s[i];
    if (c === '"') return text();
    if (c === "{") {
      const d: Dict = new Map();
      i++; space();
      if (s[i] === "}") { i++; return d; }
      for (;;) {
        space();
        if (s[i] !== '"') fail();
        const k = text();
        space();
        if (s[i++] !== ":") fail();
        d.set(k, value());
        space();
        if (s[i] === "}") { i++; return d; }
        if (s[i++] !== ",") fail();
      }
    }
    if (c === "[") {
      const a: Json[] = [];
      i++; space();
      if (s[i] === "]") { i++; return a; }
      for (;;) {
        a.push(value());
        space();
        if (s[i] === "]") { i++; return a; }
        if (s[i++] !== ",") fail();
      }
    }
    const m = /true|false|null|NaN|-?Infinity|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][-+]?[0-9]+)?/y;
    m.lastIndex = i;
    const w = (m.exec(s) ?? fail())[0];
    i = m.lastIndex;
    return w === "true" ? true : w === "false" ? false : w === "null" ? null : new Num(w);
  };
  const v = value();
  space();
  if (i < s.length) fail();
  return v;
}

/** The number as the installer has always written it: whole numbers as they are, others in the shortest form. */
function numText(n: Num): string {
  if (/^-?\d+$/.test(n.text)) return n.text === "-0" ? "0" : n.text;
  const x = Number(n.text);
  if (!Number.isFinite(x)) return Number.isNaN(x) ? "NaN" : x > 0 ? "Infinity" : "-Infinity";
  const [m, e] = x.toExponential().split("e") as [string, string];
  const exp = Number(e);
  if (x !== 0 && (exp < -4 || exp >= 16)) return `${m}e${exp < 0 ? "-" : "+"}${String(Math.abs(exp)).padStart(2, "0")}`;
  const t = String(x);
  return Object.is(x, -0) ? "-0.0" : /e/.test(t) ? x.toFixed(m.replace(/^-?\d\.?/, "").length - exp) : t.includes(".") ? t : t + ".0";
}

/** JSON text with the file's own indent (spaces or tabs). Letters stay readable. */
function writeJson(v: Json, indent: string, pad = ""): string {
  if (v instanceof Num) return numText(v);
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  const inner = pad + indent;
  const parts = Array.isArray(v) ? v.map((x) => writeJson(x, indent, inner)) : [...v].map(([k, x]) => `${JSON.stringify(k)}: ${writeJson(x, indent, inner)}`);
  const [a, b] = Array.isArray(v) ? ["[", "]"] : ["{", "}"];
  return parts.length ? `${a}\n${inner}${parts.join(",\n" + inner)}\n${pad}${b}` : a + b;
}

const isDict = (v: unknown): v is Dict => v instanceof Map;
const dict = (v: unknown): Dict => (isDict(v) ? v : new Map());
const text = (v: unknown): string | null => (typeof v === "string" ? v : v instanceof Num ? v.text : null);
/** Text of a UTF-8 file without its BOM; line ends as they are. Bytes that are not UTF-8 throw TypeError. */
const decode = (b: Buffer): string => new TextDecoder("utf-8", { fatal: true }).decode(b);
const readLf = (p: string): string => decode(fs.readFileSync(p)).replace(/\r\n?/g, "\n");

// ---------------------------------------------------------------- paths and files

/** Joins path parts as written: an absolute part starts again, "." and doubled slashes go, ".." stays. */
function under(...parts: string[]): string {
  let r = "";
  for (const p of parts) r = path.isAbsolute(p) || !r ? p || r : p ? r + path.sep + p : r;
  const root = path.parse(r).root;
  const rest = r.slice(root.length).split(WIN ? /[\\/]+/ : /\/+/).filter((x) => x && x !== ".").join(path.sep);
  return path.normalize(root || ".").replace(/^\.$/, "") + rest || ".";
}

/** The file a link points to, also when that file does not exist yet. */
function linkTarget(p: string): string {
  for (let i = 0; i < 40 && isLink(p); i++) p = path.resolve(resolve(path.dirname(p)), fs.readlinkSync(p));
  return resolve(p);
}

/** An error in the words of the operating system, with the paths it is about. */
function errorText(e: unknown): string {
  const x = e as NodeJS.ErrnoException & { dest?: string };
  if (!x.errno || !x.code || WIN) return x.message ?? String(e);
  const known: Record<string, string> = { EISDIR: "Is a directory", EEXIST: "File exists", ENOSPC: "No space left on device" };
  const t = /^\w+: (.+?)(?:, |$)/.exec(x.message)?.[1] ?? x.code;
  return `[Errno ${Math.abs(x.errno)}] ${known[x.code] ?? t[0]!.toUpperCase() + t.slice(1)}${x.path ? `: ${repr(x.path)}` : ""}${x.dest ? ` -> ${repr(x.dest)}` : ""}`;
}

const fsha = (p: string): string | null => (isFile(p) ? sha256(fs.readFileSync(p)) : null);

function editionInfo(): [version: string, edition: string] {
  const w = strip(readLf(path.join(HERE, "VERSION"))).split(/\s+/);
  return [w[1]!, w[2]!];
}

const vtuple = (v: unknown): number[] => (str(v || "0").match(/\d+/g) ?? []).slice(0, 3).map(Number);
/** -1, 0 or 1; a shorter version that is equal so far is the older one. */
function vcmp(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i]! < b[i]! ? -1 : 1;
  return Math.sign(a.length - b.length);
}

const fold = (rel: string): string => (WIN || process.platform === "darwin" ? rel.toLowerCase() : rel);

/** Reject manifest or journal paths that could point outside the target. */
function checkRel(rel: string): void {
  const pure = rel.replace(/\\/g, "/");
  if (!pure || pure.startsWith("/") || /^[A-Za-z]:/.test(pure) || pure.split("/").includes("..")) throw new Refused(`unsafe path in the install records: ${repr(rel)}`);
}

function legacyPatterns(): string[] {
  const f = path.join(HERE, "legacy-files.txt");
  return exists(f) ? splitlines(readLf(f)).filter((l) => strip(l) && !l.startsWith("#")).map((l) => strip(l)) : [];
}

const shippedBefore = (rel: string, patterns: string[]): boolean => patterns.some((p) => fnmatch(rel, p));

/** Without the install record a role file shows by its text whose it is: every one of ours names a skill of this package. */
const roleOfOurs = (target: string, rel: string): boolean =>
  /^agents\/[^/]+\.md$/.test(rel) && isFile(under(target, rel)) && /feature[- ]wave|acceptance-testing|task-brief/i.test(readLf(under(target, rel)));

// ---------------------------------------------------------------- platform

/** The operating system in words, such as "Windows 11 (build 22631)" or "Ubuntu 24.04.1 LTS (WSL)". */
function platformName(): string {
  if (WIN) {
    const build = Number(os.release().split(".")[2] ?? 0);
    return `Windows ${build >= 22000 ? "11" : "10"} (build ${build})`;
  }
  if (process.platform === "darwin") {
    let v = "";
    try { v = /<key>ProductVersion<\/key>\s*<string>([^<]*)</.exec(fs.readFileSync("/System/Library/CoreServices/SystemVersion.plist", "utf8"))?.[1] ?? ""; } catch { /* unknown */ }
    return `macOS ${v}`;
  }
  let name = "Linux";
  const f = ["/etc/os-release", "/usr/lib/os-release"].find((p) => isFile(p));
  if (f) {
    try {
      for (const l of splitlines(fs.readFileSync(f, "utf8"))) {
        const m = /^PRETTY_NAME=(["']?)(.*)\1$/.exec(l);
        if (m) name = m[2]!.replace(/\\([\\$"'`])/g, "$1");
      }
    } catch { /* keep "Linux" */ }
  }
  return name + (os.release().toLowerCase().includes("microsoft") ? " (WSL)" : "");
}

type Level = "ok" | "warn" | "fail";
type CheckRow = [Level, string];

function windowsChecks(target: string): CheckRow[] {
  let env: Dict = new Map();
  try { env = dict(dict(parseJson(readLf(under(target, "settings.json")))).get("env")); } catch { /* no settings */ }
  const bash = text(env.get("CLAUDE_CODE_GIT_BASH_PATH")) || process.env.CLAUDE_CODE_GIT_BASH_PATH;
  const cands = bash ? [bash] : [String.raw`C:\Program Files\Git\bin\bash.exe`, String.raw`C:\Program Files (x86)\Git\bin\bash.exe`];
  const found = cands.find(isFile);
  const reg = sh("reg", ["query", String.raw`HKLM\SYSTEM\CurrentControlSet\Control\FileSystem`, "/v", "LongPathsEnabled"], { timeout: 10_000 });
  const on = reg.code === 0 ? /LongPathsEnabled\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(reg.stdout) : null;
  return [
    found ? ["ok", `Git Bash: ${found}`] : ["warn", "Git Bash not found. Install Git for Windows; Claude Code runs commands in Git Bash."],
    !on ? ["warn", "Could not read LongPathsEnabled."] : parseInt(on[1]!, 16) === 1 ? ["ok", "Long paths enabled"]
      : ["warn", "Long paths are off; Playwright under .qa/node_modules can exceed 260 characters."],
  ];
}

// ---------------------------------------------------------------- state

interface State {
  /** there is a state file with something in it */
  known: boolean;
  corrupt: boolean;
  version: string | null;
  edition: string | null;
  files: Dict;
  preexisting: Dict;
  /** the claude_md value as stored */
  claudeMd: Json;
  /** Agent Teams: what this installer added to settings.json ("hooks", "switch", "file" when it made the file), or "no" when the person said no */
  teams: string | null;
}

function loadState(target: string): State {
  const none: State = { known: false, corrupt: false, version: null, edition: null, files: new Map(), preexisting: new Map(), claudeMd: null, teams: null };
  const p = under(target, VERSION_FILE);
  if (!exists(p)) return none;
  let raw: Buffer, data: Json;
  try { raw = fs.readFileSync(p); } catch (e) { throw new Refused(`cannot read ${p}: ${errorText(Object.assign(e as Error, { path: p }))}`); }
  try { data = parseJson(decode(raw)); } catch { return { ...none, known: true, corrupt: true }; }
  if (!isDict(data)) return { ...none, known: true, corrupt: true };
  const files = dict(data.get("files")), preexisting = dict(data.get("preexisting"));
  for (const rel of [...files.keys(), ...preexisting.keys()]) checkRel(rel);
  return { known: data.size > 0, corrupt: false, version: text(data.get("version")), edition: text(data.get("edition")), files, preexisting, claudeMd: data.get("claude_md") ?? null, teams: text(data.get("teams")) };
}

/** What the package ships: path → file, in the order of its folders. */
function payloadFiles(): Map<string, string> {
  const parts = (p: string): string[] => (WIN ? p.toLowerCase() : p).split(path.sep);
  return new Map(sorted(walk(PAYLOAD), parts).filter((p) => isFile(p) && !p.split(path.sep).includes("__pycache__")).map((p) => [posix(relTo(p, PAYLOAD)!), p]));
}

function installedSkillFiles(target: string): string[] {
  return sorted(SKILL_DIRS.flatMap((top) => walk(under(target, top))).filter(isFile).map((f) => posix(relTo(f, target)!)).filter((r) => !r.split("/").some((x) => KEEP.includes(x))));
}

const legacyPresent = (target: string): string[] => LEGACY_PATHS.filter((rel) => exists(under(target, rel)));

const hadFeatureWave = (target: string, state: State): boolean =>
  state.known || legacyPresent(target).length > 0 || isFile(under(target, "skills/feature-wave/SKILL.md"));

// ---------------------------------------------------------------- text files (CLAUDE.md, settings)

interface TextFile { text: string | null; bom: boolean; nl: string }
/** The text keeps its original line endings; null when there is no file. */
function readTextFile(p: string): TextFile {
  if (!exists(p)) return { text: null, bom: false, nl: "\n" };
  let raw: Buffer, t: string;
  try { raw = fs.readFileSync(p); } catch (e) { throw new Refused(`cannot read ${p}: ${errorText(Object.assign(e as Error, { path: p }))}`); }
  try { t = decode(raw); } catch { throw new Refused(`${p} is not UTF-8. Convert it, or use --no-claude-md.`); }
  const crlf = t.split("\r\n").length - 1;
  return { text: t, bom: raw.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), nl: crlf && crlf >= t.split("\n").length - 1 - crlf ? "\r\n" : "\n" };
}

const encodeText = (t: string, bom: boolean): Buffer => Buffer.from((bom ? "\uFEFF" : "") + t, "utf8");

interface Block { kind: "current" | "legacy"; start: number; end: number; body: string }
/** The managed block; end excludes the end marker's newline. Broken markers are refused, so a bad file is never rewritten. */
function findBlock(t: string): Block | null {
  const found: Block[] = [];
  for (const [kind, sre, ere] of [["current", START_RE, END_RE], ["legacy", LEGACY_START_RE, LEGACY_END_RE]] as const) {
    const starts = finditer(sre, t), ends = finditer(ere, t);
    if (!starts.length && !ends.length) continue;
    const s = starts[0], e = ends[0];
    if (starts.length !== 1 || ends.length !== 1 || !s || !e || e.index < s.index + s[0].length) {
      const where = [...starts, ...ends].map((m) => `line ${t.slice(0, m.index).split("\n").length}`).join(", ");
      throw new Refused(`CLAUDE.md has broken Feature Wave markers (${kind}: ${where}). Fix them by hand, or run with --no-claude-md.`);
    }
    const end = e.index + e[0].length;
    found.push({ kind, start: s.index, end: end - (t[end - 1] === "\r" ? 1 : 0), body: strip(t.slice(s.index + s[0].length, e.index).replace(/\r\n/g, "\n"), "\n") });
  }
  if (found.length > 1) throw new Refused("CLAUDE.md has both a 4.x and a 5.x Feature Wave block. Remove one by hand.");
  return found[0] ?? null;
}

/** The text between the markers. Only Windows needs a line of its own; elsewhere the {{platform}} line goes away. */
function renderBlock(version: string, edition: string): string {
  const tpl = strip(readLf(path.join(HERE, "claude-block.md")), "\n");
  const windows = WIN ? `- ${platformName().split(" (")[0]}: Claude Code runs commands in Git Bash. Command equivalents: \`~/.claude/skills/feature-wave/windows.md\`.` : "";
  return (windows ? tpl.replaceAll("{{platform}}", () => windows) : strip(tpl.replace(/^\{\{platform\}\}\n?/gm, ""), "\n"))
    .replaceAll("{{version}}", () => version).replaceAll("{{edition}}", () => edition);
}

/** Lines that leave CLAUDE.md; mixed: nothing tells the user's lines from the ones an installer wrote, so both are in the list. */
interface Gone { lines: string[]; mixed: boolean }
const NONE: Gone = { lines: [], mixed: false };

/** The lines of `was` that `will` lacks, without blank ones, the markers and what the installer wrote. It only reports: nothing is refused here. */
function linesGone(was: string, will: string, claudeMd: Json): Gone {
  const lines = (t: string): string[] => t.split(/\r\n?|\n/);
  let b: Block | null = null, own = "", mixed = false;
  try { b = findBlock(was); } catch (e) { if (!(e instanceof Refused)) throw e; mixed = true; }
  if (b?.kind === "legacy") mixed = true;
  else if (b) {
    const head = strip(lines(was.slice(b.start))[0]!), rec = dict(claudeMd), known = text(rec.get("block"));
    if (sha256(b.body) === text(rec.get("sha"))) own = b.body;
    else if (known !== null && lines(known)[0] === head) own = known;
    else { // no record of this block (6.8.0 and earlier kept only its sha): the text this package writes, right for its own version and edition
      const [version, edition] = editionInfo(), m = BLOCK_VERSION.exec(head);
      own = renderBlock(m?.[1] ?? version, m?.[2] ?? edition);
      mixed = m?.[1] !== version || m[2] !== edition;
    }
  }
  const have = new Map<string, number>();
  for (const l of [...lines(will), ...lines(own)]) have.set(l, (have.get(l) ?? 0) + 1);
  const gone = lines(was).filter((l) => {
    const n = have.get(l) ?? 0;
    if (n) have.set(l, n - 1);
    return !n && strip(l) && ![START_RE, END_RE, LEGACY_START_RE, LEGACY_END_RE].some((r) => finditer(r, l).length);
  });
  return { lines: gone, mixed };
}

/** Skill and agent files a run is about to replace or remove and that are not as an installer left them; unsure: no record tells whose text it is. */
interface Edits { edited: string[]; unsure: string[] }
function editsOf(target: string, manifest: Dict, rels: string[]): Edits {
  const out: Edits = { edited: [], unsure: [] }, ship = payloadFiles();
  const same = !manifest.size && blockVersion(target) === editionInfo().join(" "); // the record is lost, but this very version was installed
  for (const rel of rels) {
    const cur = fsha(under(target, rel)), was = text(manifest.get(rel)), src = ship.get(rel);
    if (cur === null || cur === (was ?? (src ? fsha(src) : null))) continue;
    (was !== null || (same && src) ? out.edited : out.unsure).push(rel);
  }
  return out;
}

/** The version and edition the block in CLAUDE.md names; null without a block that can be read. */
function blockVersion(target: string): string | null {
  try {
    const t = readTextFile(under(target, "CLAUDE.md")).text, b = t === null ? null : findBlock(t);
    return t !== null && b?.kind === "current" ? BLOCK_VERSION.exec(t.slice(b.start))?.slice(1).join(" ") ?? null : null;
  } catch (e) { if (!(e instanceof Refused)) throw e; return null; }
}

function printEdits({ edited, unsure }: Edits): void {
  for (const rel of edited) print(`  note: you edited ${rel}; your copy goes to the backup`);
  if (unsure.length) print("  note: these files differ from this package and no record says whether they are yours; copies go to the backup:");
  for (const rel of unsure) print(`    ${rel}`);
}

/** Names the lines that leave CLAUDE.md, and where the copy goes: before the run, also in a dry run. */
function printGone(target: string, { lines, mixed }: Gone): void {
  if (!lines.length) return;
  const n = `${lines.length} line${lines.length > 1 ? "s" : ""}`, leave = lines.length > 1 ? "leave" : "leaves";
  print(mixed ? `  ${n} ${leave} CLAUDE.md; Feature Wave's own may be among them:` : `  ${n} of yours ${leave} CLAUDE.md:`);
  for (const l of lines) print(`    | ${l}`);
  print(`  the whole file is first copied to ${under(target, "backups", "feature-wave-<time>", "files", "CLAUDE.md")}`);
}
/** The same copy after the run, by its real path. */
const printCopy = (tx: Tx, gone: Gone): void => { if (gone.lines.length) print(`CLAUDE.md as it was: ${under(tx.dir, "files", "CLAUDE.md")}`); };

interface ClaudePlan { data: Buffer | null; note: string; rec: Json; gone: Gone }
function planClaudeMd(target: string, state: State, body: string, version: string, edition: string, force: boolean): ClaudePlan {
  const { text: t, bom, nl: fileNl } = readTextFile(under(target, "CLAUDE.md"));
  const old = dict(state.claudeMd);
  const head = `<!-- feature-wave:start version=${version} edition=${edition} · managed by the Feature Wave installer: `
    + "edits inside this block are replaced on upgrade; put your own rules outside it -->";
  const rec = (more: [string, Json][] = []): Dict => new Map<string, Json>([["sha", sha256(body)], ["created", old.get("created") ?? false], ["sep", old.get("sep") ?? null], ["block", head + "\n" + body], ...more]);
  const nl = t === null ? (WIN ? "\r\n" : "\n") : fileNl;
  const block = [head, ...body.split("\n"), "<!-- feature-wave:end -->"].join(nl);
  if (t === null) return { data: encodeText(block + nl, false), note: "created with the managed block", rec: rec([["created", true], ["sep", ""]]), gone: NONE };
  const b = findBlock(t);
  if (!b) {
    const sep = !t || t.endsWith(nl + nl) ? "" : t.endsWith("\n") ? nl : nl + nl;
    return { data: encodeText(t + sep + block + nl, bom), note: "managed block appended at the end", rec: rec([["sep", sep]]), gone: NONE };
  }
  if (b.kind === "current" && b.body === body) return { data: null, note: "managed block is current", rec: rec(), gone: NONE };
  const sha = text(old.get("sha"));
  const edited = b.kind === "current" && !!sha && sha256(b.body) !== sha;
  if (edited && !force) {
    throw new Refused("The Feature Wave block in CLAUDE.md was edited by hand. Move your lines outside the block, "
      + "or run again with --force (the edited block is saved in the backup).");
  }
  const next = t.slice(0, b.start) + block + t.slice(b.end);
  const note = b.kind === "legacy" ? "4.x block replaced" : edited ? "hand-edited block replaced" : "managed block updated";
  return { data: encodeText(next, bom), note, rec: rec(), gone: linesGone(t, next, state.claudeMd) };
}

/** CLAUDE.md without the block, and whether nothing of the user's is left; null when there is no block. */
function removeClaudeMdBlock(target: string, rec: Dict): { data: Buffer; drop: boolean; gone: Gone } | null {
  const { text: t, bom } = readTextFile(under(target, "CLAUDE.md"));
  const b = t === null ? null : findBlock(t);
  if (t === null || !b) return null;
  let before = t.slice(0, b.start);
  const sep = text(rec.get("sep"));
  if (sep && before.endsWith(sep)) before = before.slice(0, -sep.length);
  const rest = before + t.slice(b.end).replace(/^\r?\n/, "");
  return { data: encodeText(rest, bom), drop: rec.get("created") === true && !strip(rest), gone: linesGone(t, rest, rec) };
}

interface SettingsPlan { data: Buffer; n: number }
/** The settings files whose hooks point at Feature Wave 4.x or at removed files, without those hooks. */
function planSettings(target: string, removed: Set<string>, keepLegacy: boolean): Map<string, SettingsPlan> {
  const out = new Map<string, SettingsPlan>();
  if (keepLegacy) return out;
  const paths = [...removed].filter((r) => r.includes("/")); // bare names like `fw` would match unrelated commands
  const stale = (h: Json): boolean => {
    if (!isDict(h)) return false;
    const c = h.get("command");
    const cmd = (text(c) ?? (h.has("command") ? str(c) : "")).replace(/\\/g, "/") + " ";
    return LEGACY_HOOK_MARKERS.some((m) => cmd.includes(m)) || paths.some((r) => cmd.includes(r));
  };
  for (const name of SETTINGS) {
    const p = under(target, name);
    const { text: t, bom, nl } = readTextFile(p);
    if (t === null) continue;
    let data: Json;
    try { data = parseJson(t); } catch { throw new Refused(`${p} is not valid JSON. Fix it first; the installer will not rewrite it.`); }
    const hooks = isDict(data) ? data.get("hooks") : null;
    if (!isDict(data) || !isDict(hooks)) continue;
    let n = 0;
    for (const [ev, list] of [...hooks]) {
      if (!Array.isArray(list)) continue;
      const groups: Json[] = [];
      for (const g of list) {
        const hs = isDict(g) ? g.get("hooks") : null;
        if (!isDict(g) || !Array.isArray(hs)) { groups.push(g); continue; }
        const keep = hs.filter((h) => !stale(h));
        n += hs.length - keep.length;
        if (keep.length) groups.push(new Map(g).set("hooks", keep));
      }
      if (groups.length) hooks.set(ev, groups);
      else hooks.delete(ev);
    }
    if (!n) continue;
    if (!hooks.size) data.delete("hooks");
    const indent = search(String.raw`\n([ \t]+)\S`, t)?.[1] ?? "  ";
    out.set(name, { data: encodeText(writeJson(data, indent).replace(/\n/g, nl) + nl, bom), n });
  }
  return out;
}

// ---------------------------------------------------------------- the switch for Agent Teams
const TEAMS = "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS";
const isOn = (v: unknown): boolean => /^(?:1|true|yes|on)$/i.test(text(v) ?? "");
/** No hook of a skill or an agent file runs for a team member, one in settings.json does (tried in 2.1.357). Each passes when its script is gone. */
const TEAM_HOOKS: [event: string, matcher: string | null, script: string, command: string][] = [
  ["PreToolUse", "Write|Edit", "wave-guard.sh", 'f="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/feature-wave/scripts/wave-guard.sh"; [ ! -f "$f" ] || sh "$f"'],
  ["TeammateIdle", null, "wave.mjs", 'f="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills/feature-wave/scripts/wave.mjs"; [ ! -f "$f" ] || node "$f" idle'],
];
const hooksIn = (data: Json, event: string): Json[] => { const l = dict(dict(data).get("hooks")).get(event); return Array.isArray(l) ? l : []; };
const isTeamHook = (h: Json): boolean => isDict(h) && TEAM_HOOKS.some(([, , , c]) => h.get("command") === c);
const hasTeamHooks = (data: Json): boolean => TEAM_HOOKS.every(([event, , , c]) => hooksIn(data, event).some((g) => { const l = dict(g).get("hooks"); return Array.isArray(l) && l.some((h) => dict(h).get("command") === c); }));
const settingsOf = (target: string): Json => { try { return parseJson(readLf(under(target, "settings.json"))); } catch { return null; } };
/** Agent Teams are on for sessions of this folder, or in the shell this runs in. */
const teamsOn = (target: string): boolean => isOn(process.env[TEAMS])
  || SETTINGS.some((name) => { try { return isOn(dict(dict(parseJson(readLf(under(target, name)))).get("env")).get(TEAMS)); } catch { return false; } });

/** One question at a terminal; Enter is yes. No terminal, or an answer that cannot be read, is null: nothing was decided. */
function askTeams(file: string, off: boolean): boolean | null {
  if (!isatty(0) || !isatty(1)) return null; // not process.stdin: touching it makes the terminal answer "try again" instead of waiting
  write("\nBuilders and test engineers work best as an agent team that talks to each other, an experimental feature of Claude Code.\n" +
    `For that ${file} gets, for all your projects:\n` + (off ? `  - the switch: "env": { "${TEAMS}": "1" }\n` : "") +
    "  - two hooks: one notes which files a team member writes, one sends back a report that says DONE with open tasks or no evidence\n    (both do nothing in a project without a .wave folder; uninstall removes what was added)\nAdd them? [Y/n] ");
  flush(); // the plan above it first
  const buf = Buffer.alloc(256);
  try {
    const said = buf.toString("utf8", 0, fs.readSync(0, buf, 0, buf.length, null)).trim().toLowerCase();
    return said === "" || said.startsWith("y") ? true : said.startsWith("n") ? false : null;
  } catch { return null; }
}
/** settings.json with the switch and the hooks, or without what this installer added (`had`); null when nothing is left in a file it made. */
function switchTeams({ text: t, bom, nl }: TextFile, on: boolean, had: string[]): Buffer | null {
  let data: Json;
  try { data = t === null || !strip(t) ? new Map<string, Json>() : parseJson(t); } catch { data = null; }
  if (!isDict(data) || ["env", "hooks"].some((k) => (data as Dict).has(k) && !isDict((data as Dict).get(k)))) throw new Refused("settings.json is not as Claude Code writes it, so it stays as it is. Repair it, or use --no-teams.");
  const env = dict(data.get("env")), hooks = dict(data.get("hooks"));
  for (const [event] of TEAM_HOOKS) { // ours go first, so a second run adds nothing twice
    const groups = hooksIn(data, event).flatMap((g) => {
      const l = dict(g).get("hooks");
      if (!Array.isArray(l) || !l.some(isTeamHook)) return [g];
      const keep = l.filter((h) => !isTeamHook(h));
      return keep.length ? [new Map(dict(g)).set("hooks", keep)] : [];
    });
    if (groups.length) hooks.set(event, groups);
    else hooks.delete(event);
  }
  if (on) {
    if (had.includes("switch")) env.set(TEAMS, "1");
    for (const [event, matcher, , command] of TEAM_HOOKS) {
      const hook = new Map<string, Json>([["type", "command"], ["command", command]]);
      hooks.set(event, [...(hooks.get(event) as Json[] | undefined ?? []), new Map<string, Json>([...(matcher ? [["matcher", matcher] as const] : []), ["hooks", [hook]]])]);
    }
  } else if (had.includes("switch")) env.delete(TEAMS);
  for (const [k, v] of [["env", env], ["hooks", hooks]] as const) if (v.size) data.set(k, v); else data.delete(k);
  if (!on && had.includes("file") && !data.size) return null;
  return encodeText(writeJson(data, search(String.raw`\n([ \t]+)\S`, t ?? "")?.[1] ?? "  ").replace(/\n/g, nl) + nl, bom);
}

// ---------------------------------------------------------------- transaction

const wait = (ms: number): void => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };
/** Windows: antivirus and indexers hold files for a moment. Retry briefly when a file is locked. */
function retry<T>(fn: () => T): T {
  for (let i = 0; ; i++) {
    try { return fn(); }
    catch (e) {
      if (!WIN || i === 4 || !["EPERM", "EACCES", "EBUSY"].includes((e as NodeJS.ErrnoException).code ?? "")) throw e;
      wait(200 * (i + 1));
    }
  }
}

/** Copies a file with its mode and times. */
function copyFile(src: string, dst: string): void {
  if (isDir(dst)) dst = under(dst, path.basename(src));
  const st = fs.statSync(src);
  fs.writeFileSync(dst, fs.readFileSync(src));
  fs.chmodSync(dst, st.mode & 0o7777);
  fs.utimesSync(dst, st.atimeMs / 1000, st.mtimeMs / 1000);
}

const newStamp = (): string => { const d = now(); return strftime("%Y%m%dT%H%M%S", d, true) + String(d.getUTCMilliseconds()).padStart(3, "0") + "Z"; };

interface Saved { rel: string; link?: string; op: "saved" | "created" }

/** Saves every path before its first change; rollback() and `restore` put them back. */
class Tx {
  readonly stamp = newStamp();
  readonly dir: string;
  private readonly journal: string;
  private readonly seen = new Map<string, Saved>();
  constructor(readonly target: string, command: string) {
    this.dir = under(target, "backups", `feature-wave-${this.stamp}`);
    mkdirs(path.dirname(this.dir));
    fs.mkdirSync(this.dir);
    this.journal = under(this.dir, "journal.jsonl");
    this.log({ op: "begin", command, time: this.stamp });
  }
  private log(rec: object): void { fs.appendFileSync(this.journal, dumps(rec, { ascii: false }) + "\n"); }

  save(rel: string): void {
    if (this.seen.has(rel)) return;
    const p = under(this.target, rel);
    const link = isLink(p) ? { link: fs.readlinkSync(p) } : {};
    const file = isFile(p);
    if (file) {
      const dst = under(this.dir, "files", rel);
      mkdirs(path.dirname(dst));
      retry(() => copyFile(p, dst));
    }
    const rec: Saved = { rel, ...link, op: file ? "saved" : "created" };
    this.seen.set(rel, rec);
    this.log(rec);
  }

  /** Write via a temp file next to the real file (through a symlink, so dotfile links keep working). */
  private put(p: string, writer: (tmp: string) => void): void {
    const real = isLink(p) ? linkTarget(p) : p;
    mkdirs(path.dirname(real));
    const tmp = real + ".fw-tmp";
    try {
      writer(tmp);
      retry(() => fs.renameSync(tmp, real));
    } finally { if (isFile(tmp)) fs.unlinkSync(tmp); }
  }
  write(rel: string, data: Buffer): void {
    this.save(rel);
    this.put(under(this.target, rel), (t) => fs.writeFileSync(t, data));
  }
  copy(rel: string, src: string): void {
    this.save(rel);
    this.put(under(this.target, rel), (t) => copyFile(src, t));
  }
  remove(rel: string): void {
    const p = under(this.target, rel);
    if (!isFile(p) && !isLink(p)) return;
    this.save(rel);
    retry(() => fs.unlinkSync(p));
    prune(path.dirname(p), this.target);
  }
  rollback(): string[] {
    const failed: string[] = [];
    for (const [rel, rec] of [...this.seen].reverse()) {
      try { putBack(this.target, this.dir, rec); }
      catch (e) { failed.push(`${rel}: ${errorText(e)}`); }
    }
    this.log({ op: "rolled-back", failed });
    return failed;
  }
  commit(summary: object): void { this.log({ op: "commit", ...summary }); }
}

function putBack(target: string, bdir: string, rec: Saved): void {
  const p = under(target, rec.rel);
  if (rec.op === "created") {
    if (isFile(p) || isLink(p)) {
      retry(() => fs.unlinkSync(p));
      prune(path.dirname(p), target);
    }
    return;
  }
  if (rec.link && !isLink(p)) {
    if (exists(p)) retry(() => fs.unlinkSync(p));
    mkdirs(path.dirname(p));
    fs.symlinkSync(rec.link, p);
  }
  const real = isLink(p) ? linkTarget(p) : p;
  mkdirs(path.dirname(real));
  retry(() => copyFile(under(bdir, "files", rec.rel), real));
}

/** Removes the folders that became empty, up to the root. */
function prune(d: string, root: string): void {
  while (d !== root && isDir(d) && !listdir(d).length) {
    fs.rmdirSync(d);
    d = path.dirname(d);
  }
}

/** Apply steps(tx) as one transaction. Returns the Tx, or null after a rollback. */
function runTx(target: string, command: string, steps: (tx: Tx) => void, summary: object): Tx | null {
  const tx = new Tx(target, command);
  const hold = (): void => {}; // Ctrl-C waits for the end of the transaction: half an install is never left
  process.on("SIGINT", hold);
  try {
    try { steps(tx); }
    catch (e) {
      const failed = tx.rollback();
      eprint(`FAILED: ${errorText(e)}`);
      if (failed.length) eprint("Rollback could not put back:\n  " + failed.join("\n  ") + `\nClose Claude Code and run: npx feature-wave restore ${tx.stamp}`);
      else eprint("Rolled back. Nothing changed.");
      return null;
    }
    tx.commit(summary);
    return tx;
  } finally { process.off("SIGINT", hold); }
}

/** The user's own file as it was before --adopt replaced it. */
const original = (target: string, stamp: Json, rel: string): string => under(target, "backups", `feature-wave-${text(stamp)}`, "files", rel);

// ---------------------------------------------------------------- install / upgrade

interface Options { stamp: string | null; dryRun: boolean; force: boolean; adopt: boolean; keepLegacy: boolean; noClaudeMd: boolean; teams: boolean | null }
interface Plan {
  version: string; edition: string; from: string | null;
  copy: { rel: string; src: string; kind: "new" | "update" | "adopt" }[];
  same: number;
  remove: { rel: string; why: string }[];
  restoreOrig: { rel: string; stamp: Json }[];
  left: string[]; edits: Edits; adopt: string[]; warn: string[]; legacy: string[];
  files: Map<string, string>;
  settings: Map<string, SettingsPlan>;
  claude: ClaudePlan;
  preexisting: Dict;
}

function planInstall(target: string, a: Options): Plan {
  const [version, edition] = editionInfo();
  const state = loadState(target);
  if (state.corrupt) throw new Refused(`${under(target, VERSION_FILE)} is not valid JSON. Move it away and run again.`);
  const { version: oldV, edition: oldEd, files: manifest, preexisting: pre } = state;
  if (oldV && vcmp(vtuple(oldV), vtuple(version)) > 0 && !a.force) {
    throw new Refused(`${target} has Feature Wave ${oldV}, newer than this package (${version}). Run \`npx feature-wave@latest\`, or use --force to downgrade.`);
  }
  if (oldEd && oldEd !== edition && !a.force) {
    throw new Refused(`${target} has the ${oldEd} edition. Installing ${edition} over it changes every gate rule; use --force to replace it.`);
  }
  const files = payloadFiles();
  const prior = hadFeatureWave(target, state);
  const patterns = legacyPatterns();
  const plan: Plan = {
    version, edition, from: oldV, copy: [], same: 0, remove: [], restoreOrig: [], left: [], edits: { edited: [], unsure: [] }, adopt: [], warn: [], legacy: [],
    files: new Map(), settings: new Map(), claude: { data: null, note: "skipped (--no-claude-md)", rec: state.claudeMd, gone: NONE }, preexisting: new Map(),
  };
  const conflicts: string[] = [];
  // The manifest names every file of ours. Installs before 5.1 left none: there the skill folders and the paths shipped then are ours.
  const ours = (rel: string): boolean => manifest.has(rel) || pre.has(rel) || (!manifest.size && prior && (rel.startsWith("skills/") || shippedBefore(rel, patterns) || roleOfOurs(target, rel)));
  for (const [rel, src] of files) {
    const fresh = fsha(src)!, cur = fsha(under(target, rel));
    plan.files.set(rel, fresh);
    if (cur === fresh) { plan.same++; continue; }
    if (cur !== null && !ours(rel)) {
      conflicts.push(rel); // a file of the user's at a path we ship
      continue;
    }
    plan.copy.push({ rel, src, kind: cur === null ? "new" : "update" });
  }
  if (conflicts.length) {
    if (!a.adopt) {
      throw new Refused("These files are yours, not Feature Wave's, and the package ships the same paths:\n  " + conflicts.join("\n  ")
        + "\nRename them, or run with --adopt (they are saved, replaced, and put back by uninstall).");
    }
    plan.adopt = conflicts;
    for (const rel of conflicts) plan.copy.push({ rel, src: files.get(rel)!, kind: "adopt" });
  }
  const shipped = new Set([...files.keys()].map(fold));
  for (const rel of manifest.keys()) {
    if (files.has(rel) || shipped.has(fold(rel)) || !isFile(under(target, rel))) continue; // still shipped (case-only renames included) or already gone
    if (pre.has(rel)) plan.restoreOrig.push({ rel, stamp: pre.get(rel)! });
    else plan.remove.push({ rel, why: "no longer shipped" });
  }
  plan.edits = editsOf(target, manifest, [...plan.copy.filter((c) => c.kind === "update"), ...plan.remove, ...plan.restoreOrig].map((f) => f.rel));
  if (!manifest.size && prior && !a.keepLegacy) {
    for (const rel of installedSkillFiles(target)) {
      if (files.has(rel) || shipped.has(fold(rel))) continue;
      if (shippedBefore(rel, patterns)) plan.remove.push({ rel, why: "shipped by an older version" });
      else plan.left.push(rel);
    }
    for (const rel of patterns.filter((p) => p.startsWith("agents/") && !files.has(p) && !shipped.has(fold(p)) && roleOfOurs(target, p))) plan.remove.push({ rel, why: "shipped by an older version" });
  }
  if (!a.keepLegacy) {
    for (const rel of legacyPresent(target)) {
      const p = under(target, rel);
      plan.legacy.push(...(isDir(p) ? sorted(walk(p).filter(isFile).map((f) => posix(relTo(f, target)!))) : [rel]));
    }
  }
  plan.settings = planSettings(target, new Set([...plan.remove.map((r) => r.rel), ...plan.legacy]), a.keepLegacy);
  if (!a.noClaudeMd) plan.claude = planClaudeMd(target, state, renderBlock(version, edition), version, edition, a.force);
  plan.preexisting = new Map([...pre].filter(([r]) => files.has(r)));
  if (oldV && vcmp(vtuple(oldV), [5]) < 0) plan.warn.push(`upgrading from ${oldV}: files and hooks of 4.x move to the backup (--keep-legacy skips this)`);
  return plan;
}

function printPlan(plan: Plan, target: string): void {
  const fresh = plan.copy.filter((c) => c.kind === "new").length;
  print(`Feature Wave ${plan.version} ${plan.edition}  ->  ${target}` + (plan.from ? `  (upgrade from ${plan.from})` : "  (new install)"));
  print(`  files: ${fresh} new, ${plan.copy.length - fresh} updated, ${plan.same} unchanged, `
    + `${plan.remove.length + plan.restoreOrig.length} removed, ${plan.legacy.length} 4.x leftovers moved`);
  for (const { rel, why } of plan.remove) print(`  - remove ${rel} (${why})`);
  for (const { rel } of plan.restoreOrig) print(`  - put back your own ${rel}`);
  for (const rel of sorted(new Set(plan.legacy.map((r) => (r.startsWith("feature-wave-profiles/") ? r.split("/").slice(0, 2).join("/") : r))))) print(`  - move 4.x ${rel} to the backup`);
  for (const rel of plan.adopt) print(`  - adopt your ${rel}: saved to the backup, replaced, put back by uninstall`);
  printEdits(plan.edits);
  for (const rel of plan.left) print(`  note: left in place, not from Feature Wave: ${rel}`);
  print(`  CLAUDE.md: ${plan.claude.note}`);
  printGone(target, plan.claude.gone);
  for (const [name, { n }] of plan.settings) if (n) print(`  ${name}: ${n} Feature Wave 4.x hooks removed`);
  for (const w of plan.warn) print(`  note: ${w}`);
}

function cmdInstall(target: string, a: Options): number {
  const plan = planInstall(target, a);
  printPlan(plan, target);
  const st = loadState(target), settings = under(target, "settings.json"), off = !teamsOn(target), ready = !off && hasTeamHooks(settingsOf(target));
  // asked once: a "no" is remembered, --teams changes it
  const teams = ready ? null : a.teams ?? (st.teams === "no" || a.dryRun ? null : askTeams(posix(settings), off));
  let added = st.teams;
  if (teams) {
    const planned = plan.settings.get("settings.json"), file = planned ? { ...readTextFile(settings), text: decode(planned.data) } : readTextFile(settings);
    const had = new Set([...(st.teams && st.teams !== "no" ? st.teams.split(",") : []), "hooks", ...(off ? ["switch"] : []), ...(exists(settings) ? [] : ["file"])]);
    added = [...had].join(",");
    plan.settings.set("settings.json", { data: switchTeams(file, true, [...had])!, n: planned?.n ?? 0 });
    print(`  settings.json: ${off ? `Agent Teams switched on (${TEAMS}), ` : ""}two hooks for team members`);
  } else if (teams === false) added = "no";
  else if (!ready) print(off ? "  Agent Teams are off: builders then run as plain subagents. Switch them on with --teams." : "  The hooks for team members are not in settings.json: add them with --teams.");
  if (!plan.copy.length && !plan.remove.length && !plan.restoreOrig.length && !plan.legacy.length && !plan.settings.size && plan.claude.data === null
    && st.files.size === plan.files.size && [...plan.files].every(([r, h]) => st.files.get(r) === h) && st.edition === plan.edition && st.version === plan.version && st.teams === added) {
    print("Already up to date. Nothing changed.");
    return 0;
  }
  if (a.dryRun) {
    print("dry run: nothing changed");
    return 0;
  }
  mkdirs(target);

  const steps = (tx: Tx): void => {
    for (const { rel, stamp } of plan.restoreOrig) {
      const orig = original(target, stamp, rel);
      if (isFile(orig)) tx.copy(rel, orig);
      else tx.remove(rel);
    }
    for (const { rel } of plan.remove) tx.remove(rel); // removals first: a case-only rename must not delete the new file
    for (const rel of plan.legacy) tx.remove(rel);
    for (const { rel, src } of plan.copy) tx.copy(rel, src);
    for (const [name, { data }] of plan.settings) tx.write(name, data);
    if (plan.claude.data !== null) tx.write("CLAUDE.md", plan.claude.data);
    const state = {
      package: "feature-wave", version: plan.version, edition: plan.edition, installed: now().toISOString().slice(0, 19) + "+00:00",
      platform: platformName(), claude_md: plan.claude.rec, preexisting: new Map<string, Json>([...plan.preexisting, ...plan.adopt.map((r) => [r, tx.stamp] as const)]),
      files: plan.files, ...(added ? { teams: added } : {}),
    };
    tx.write(VERSION_FILE, Buffer.from(dumps(state, { indent: 1 }) + "\n", "utf8"));
    if (process.env.FW_TEST_FAIL_AFTER_WRITE) throw Error("test failure after all writes"); // test hook: prove rollback after every step ran
  };

  const tx = runTx(target, "install", steps, { version: plan.version, edition: plan.edition });
  if (!tx) return 1;
  print(`backup: ${tx.dir}`);
  printCopy(tx, plan.claude.gone);
  const snippet = path.join(HERE, "CLAUDE-snippet.md");
  if (exists(snippet)) { // print the text: under npx, HERE is a cache folder that npm may clear
    print("\nEnterprise: paste the block below into the product (or organisation) CLAUDE.md and fill in every <...>.");
    print("Same text: https://github.com/0xsyncroot/sdlc-native-wave/blob/main/editions/enterprise/CLAUDE-snippet.md\n");
    print(strip(readLf(snippet), "\n") + "\n");
  }
  print("Done. Restart Claude Code to load the skills. Undo: npx feature-wave restore. Check: npx feature-wave check");
  return 0;
}

// ---------------------------------------------------------------- uninstall / restore / check

function cmdUninstall(target: string, a: Options): number {
  const state = loadState(target);
  if (state.corrupt) throw new Refused(`${under(target, VERSION_FILE)} is not valid JSON. Move it away and run again.`);
  const { files: manifest, preexisting: pre } = state;
  let files: string[], left: string[] = [];
  if (manifest.size) files = [...manifest.keys()].filter((r) => isFile(under(target, r)) && !pre.has(r));
  else { // no manifest: remove only files identical to what this package ships
    const ship = payloadFiles();
    files = [...ship].filter(([r, src]) => fsha(under(target, r)) === fsha(src)).map(([r]) => r);
    left = [...ship.keys()].filter((r) => isFile(under(target, r)) && !files.includes(r));
  }
  const claude = a.noClaudeMd ? null : removeClaudeMdBlock(target, dict(state.claudeMd));
  const settings = under(target, "settings.json"), ours = state.teams && state.teams !== "no" ? state.teams.split(",") : [], ourSwitch = ours.length > 0 && isFile(settings);
  print(`Uninstall Feature Wave from ${target}: ${files.length} files, ${pre.size} of yours put back`
    + (claude ? ", the CLAUDE.md block" : "") + (ourSwitch ? ", what it added for Agent Teams in settings.json" : "") + ". Packs, .qa and node_modules stay.");
  for (const r of left) print(`  note: left in place, differs from this package: ${r}`);
  printEdits(editsOf(target, manifest, [...files, ...pre.keys()]));
  const gone = claude?.gone ?? NONE;
  printGone(target, gone);
  if (a.dryRun) {
    print("dry run: nothing changed");
    return 0;
  }

  const without = ourSwitch ? switchTeams(readTextFile(settings), false, ours) : null;
  const steps = (tx: Tx): void => {
    if (ourSwitch && without) tx.write("settings.json", without);
    else if (ourSwitch) tx.remove("settings.json");
    for (const r of files) tx.remove(r);
    for (const [r, stamp] of pre) {
      const orig = original(target, stamp, r);
      if (isFile(orig)) tx.copy(r, orig);
      else tx.remove(r);
    }
    if (claude?.drop) tx.remove("CLAUDE.md");
    else if (claude) tx.write("CLAUDE.md", claude.data);
    tx.remove(VERSION_FILE);
  };

  const tx = runTx(target, "uninstall", steps, { uninstalled: true });
  if (!tx) return 1;
  print(`backup: ${tx.dir}  (undo: npx feature-wave restore ${tx.stamp})`);
  printCopy(tx, gone);
  return 0;
}

function readJournal(d: string): Dict[] {
  const recs: Dict[] = [];
  for (const line of splitlines(fs.readFileSync(under(d, "journal.jsonl"), "utf8"))) {
    try { recs.push(dict(parseJson(line))); }
    catch { break; } // torn last line after a crash
  }
  return recs;
}

/** What a restore does to CLAUDE.md, in words, and the lines that leave with it. */
function restoredClaudeMd(target: string, src: string, ops: Saved[], rec: Json): { note: string; gone: Gone } | null {
  const op = ops.find((o) => o.rel === "CLAUDE.md")?.op, p = under(target, "CLAUDE.md"), saved = under(src, "files", "CLAUDE.md");
  if (!op || !isFile(p) || (op === "saved" && !isFile(saved))) return null; // not touched, or nothing there that could leave
  const was = fs.readFileSync(p), will = op === "saved" ? fs.readFileSync(saved) : Buffer.alloc(0);
  if (op === "saved" && was.equals(will)) return null;
  const plain = (b: Buffer): string => new TextDecoder().decode(b); // without the BOM; bytes that are not UTF-8 do not throw
  return { note: op === "saved" ? "back to the whole file as it was before that run" : "removed, that run created it", gone: linesGone(plain(was), plain(will), rec) };
}

function cmdRestore(target: string, a: Options): number {
  const root = under(target, "backups");
  let runs = isDir(root) ? sorted(listdir(root).filter((n) => n.startsWith("feature-wave-2"))).filter((n) => isFile(under(root, n, "journal.jsonl"))) : [];
  if (a.stamp) {
    runs = runs.filter((n) => n === `feature-wave-${a.stamp}`);
    if (!runs.length) throw new Refused(`No Feature Wave backup ${a.stamp} in ${root}.`);
  } else { // default: the last run that committed and was not rolled back
    runs = runs.filter((n) => { const ops = readJournal(under(root, n)).map((r) => r.get("op")); return ops.includes("commit") && !ops.includes("rolled-back"); });
    if (!runs.length) throw new Refused(`No committed Feature Wave run to undo in ${root}.`);
  }
  const name = runs.at(-1)!, src = under(root, name);
  const recs = readJournal(src);
  const ops: Saved[] = [];
  for (const r of recs) {
    const op = r.get("op"), rel = r.get("rel"), link = r.get("link");
    if (op !== "saved" && op !== "created") continue;
    if (typeof rel !== "string") throw Error(`${src}: a journal line has no path`);
    checkRel(rel);
    ops.push({ rel, ...(typeof link === "string" ? { link } : {}), op });
  }
  print(`Restore ${name} (before its ${recs.length ? str(recs[0]!.get("command")) : "?"}): ${ops.length} paths -> ${target}`);
  let state: State | null = null; // a record that cannot be read stops no restore
  try { state = loadState(target); } catch (e) { if (!(e instanceof Refused)) throw e; }
  const back = (o: Saved): boolean => o.op === "saved" && fsha(under(src, "files", o.rel)) === fsha(under(target, o.rel)); // stays as it is
  printEdits(editsOf(target, state?.files ?? new Map(), ops.filter((o) => /^(skills|agents)\//.test(o.rel) && !back(o)).map((o) => o.rel)));
  const claude = restoredClaudeMd(target, src, ops, state?.claudeMd ?? null);
  if (claude) {
    print(`  CLAUDE.md: ${claude.note}`);
    printGone(target, claude.gone);
  }
  if (a.dryRun) {
    print("dry run: nothing changed");
    return 0;
  }

  const steps = (tx: Tx): void => {
    for (const r of [...ops].reverse()) {
      if (r.op === "created") tx.remove(r.rel);
      else {
        tx.save(r.rel);
        putBack(target, src, r);
      }
    }
  };

  const tx = runTx(target, `restore ${name}`, steps, { restored: name });
  if (!tx) return 1;
  print(`restored. The state before this restore is in ${tx.dir}`);
  if (claude) printCopy(tx, claude.gone);
  return 0;
}

function cmdCheck(target: string): number {
  const [version, edition] = editionInfo();
  const rows: CheckRow[] = [["ok", `Platform: ${platformName()}`], nodeRow()];
  if (WIN) rows.push(...windowsChecks(target));
  const guard = <T>(f: () => T): T | null => {
    try { return f(); }
    catch (e) { if (!(e instanceof Refused)) throw e; rows.push(["fail", e.message]); return null; }
  };
  const state = guard(() => loadState(target));
  if (state && !state.known) rows.push(["fail", `Feature Wave is not installed in ${target}`]);
  else if (!state || state.corrupt) rows.push(["fail", `${VERSION_FILE} is not valid`]);
  else {
    const same = state.version === version && state.edition === edition;
    rows.push([same ? "ok" : "warn", `Installed: ${str(state.version)} ${str(state.edition)}` + (same ? "" : `; this package is ${version} ${edition}`)]);
    const all = [...state.files.keys()];
    const missing = all.filter((r) => !isFile(under(target, r)));
    const changed = all.filter((r) => !missing.includes(r) && fsha(under(target, r)) !== state.files.get(r));
    if (!all.length) rows.push(["warn", "No file manifest (installed by 5.0.0 or earlier); run install to adopt the files"]);
    else rows.push([missing.length ? "fail" : "ok", `Files: ${all.length - missing.length}/${all.length} present` + (missing.length ? `; missing e.g. ${missing[0]}` : "")]);
    if (changed.length) rows.push(["warn", `${changed.length} files differ from the install, e.g. ${changed[0]}`]);
  }
  guard(() => {
    const t = readTextFile(under(target, "CLAUDE.md")).text;
    const b = t === null ? null : findBlock(t);
    const sha = text(dict(state?.claudeMd).get("sha"));
    if (!b) rows.push(["warn", "CLAUDE.md has no Feature Wave block; run install"]);
    else if (b.kind === "legacy") rows.push(["fail", "CLAUDE.md still has the 4.x block; run install to replace it"]);
    else if (sha && sha256(b.body) !== sha) rows.push(["warn", "The CLAUDE.md block was edited by hand; install will refuse without --force"]);
    else rows.push(["ok", "CLAUDE.md block present"]);
  });
  const left = legacyPresent(target);
  if (left.length) rows.push(["warn", "4.x leftovers: " + left.join(", ") + " (install moves them to a backup)"]);
  if (isDir(under(target, "runtime"))) rows.push(["ok", "Kept from 4.x: runtime/ (bundled Python; Feature Wave no longer uses it)"]);
  guard(() => {
    for (const [name, { n }] of planSettings(target, new Set(), false)) rows.push(["fail", `${name} has ${n} Feature Wave 4.x hooks; run install to remove them`]);
  });
  rows.push(claudeCodeRow(target), teamsRow(target));
  const packs = under(target, "packs");
  rows.push(["ok", "Product packs: " + ((isDir(packs) ? sorted(listdir(packs).filter((n) => isDir(under(packs, n)))) : []).join(", ") || "none")]);
  const mark = { ok: "OK  ", warn: "WARN", fail: "FAIL" };
  for (const [level, m] of rows) print(`${mark[level]}  ${m}`);
  return rows.some(([l]) => l === "fail") ? 1 : 0;
}

function nodeRow(): CheckRow {
  const v = process.versions.node;
  const t = `Node ${v} (${posix(process.execPath)})`;
  return Number(v.split(".")[0]) < MIN_NODE ? ["warn", `${t}: the skill scripts need Node ${MIN_NODE} or newer. Install it from https://nodejs.org`] : ["ok", t];
}

/** The program on PATH, or null. */
function which(name: string): string | null {
  const exts = WIN ? (process.env.PATHEXT ?? ".COM;.EXE;.BAT;.CMD").split(";").filter(Boolean) : [""];
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    for (const ext of exts) {
      const p = path.join(dir, name + ext);
      try { fs.accessSync(p, fs.constants.X_OK); if (!isDir(p)) return p; } catch { /* next */ }
    }
  }
  return null;
}

/** Builders and test engineers work as an agent team; with the switch off they run as plain subagents, and nothing else says so before a wave. */
function teamsRow(target: string): CheckRow {
  if (teamsOn(target) && !hasTeamHooks(settingsOf(target))) return ["warn", "Agent Teams: on, without the hooks for team members (who wrote which file, a report without evidence). Add them: npx feature-wave --teams"];
  return teamsOn(target) ? ["ok", "Agent Teams: on, with the hooks for team members"]
    : ["warn", `Agent Teams: off. Builders and test engineers then run as plain subagents and the lead passes their messages on. Switch them on: npx feature-wave --teams, or "env": { "${TEAMS}": "1" } in ${posix(under(target, "settings.json"))}`];
}

/** Compare the local Claude Code with the version this package was last checked against (maintenance trigger). */
function claudeCodeRow(target: string): CheckRow {
  let m: Dict = new Map();
  try { m = dict(dict(parseJson(readLf(under(target, "skills/feature-wave/policy.json")))).get("maintenance")); } catch { /* not installed */ }
  const exe = which("claude");
  if (!exe) return ["warn", "Claude Code not found on PATH"];
  // Node starts a .cmd file only through the shell
  const o = { encoding: "utf8", timeout: 20_000, windowsHide: true } as const;
  const r = /\.(cmd|bat)$/i.test(exe) ? spawnSync(`"${exe}" --version`, { ...o, shell: true }) : spawnSync(exe, ["--version"], o);
  if (r.error) return ["warn", "Claude Code did not answer --version"];
  const num = (s: string): number[] | null => /(\d+)\.(\d+)\.(\d+)/.exec(s)?.slice(1).map(Number) ?? null;
  const h = num(r.stdout), c = num(text(m.get("claude_code_checked")) ?? "");
  if (!h || !c) return ["ok", `Claude Code ${cut(strip(r.stdout), 0, 40)}`];
  const t = `Claude Code ${h.join(".")} (package checked against ${c.join(".")} on ${text(m.get("checked_on")) ?? "?"})`;
  if (vcmp(h, c) > 0 && (h[0] !== c[0] || h[1] !== c[1] || h[2]! - c[2]! >= Number(text(m.get("recheck_after_releases")) ?? 25))) {
    return ["warn", t + ": update Feature Wave; if already latest, run the maintenance check: https://github.com/0xsyncroot/sdlc-native-wave/blob/main/MAINTENANCE.md"];
  }
  return ["ok", t];
}

/** $NAME and ${NAME}, on Windows also %NAME%; a name that is not set stays as written. */
function expandVars(s: string): string {
  const get = (whole: string, name: string): string => process.env[name] ?? whole;
  s = s.replace(/\$(?:(\w+)|\{([^}]*)\})/g, (w: string, a?: string, b?: string) => get(w, a ?? b ?? ""));
  return WIN ? s.replace(/%([^%]+)%/g, get) : s;
}
const expandHome = (s: string): string => s.replace(/^~(?=$|[\\/])/, () => os.homedir());

function main(): number {
  const ap = new Parser(path.basename(process.argv[1]!), "Feature Wave installer")
    .add("command", { nargs: "?", default: "install", choices: ["install", "upgrade", "check", "doctor", "uninstall", "restore"] })
    .add("stamp", { nargs: "?", help: "restore: backup stamp (default: the last committed run)" })
    .add("--target")
    .add("--dry-run", { action: "true" })
    .add("--force", { action: "true", help: "replace another edition, downgrade, or replace a hand-edited CLAUDE.md block" })
    .add("--adopt", { action: "true", help: "replace your own files at paths the package ships (put back by uninstall)" })
    .add("--keep-legacy", { action: "true", help: "leave 4.x/5.0 leftovers and their hooks in place" })
    .add("--no-claude-md", { action: "true", help: "do not touch CLAUDE.md" })
    .add("--teams", { action: "true", help: "switch Agent Teams on and add two hooks for their members in settings.json (without this flag the installer asks once at a terminal)" })
    .add("--no-teams", { action: "true", help: "leave Agent Teams as they are and do not ask" });
  const v = ap.parse(process.argv.slice(2).filter((x) => x !== "--clean-legacy")); // 5.0.0 flag; now the default
  const a: Options = { stamp: v.stamp, dryRun: v.dry_run, force: v.force, adopt: v.adopt, keepLegacy: v.keep_legacy, noClaudeMd: v.no_claude_md, teams: v.teams ? true : v.no_teams ? false : null };
  if (v.teams && v.no_teams) ap.error("--teams or --no-teams, not both");
  if (a.stamp && v.command !== "restore") ap.error("a stamp is only valid with restore");
  const target = under(process.cwd(), expandHome(expandVars(v.target || process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), ".claude"))));
  try {
    switch (v.command as string) {
      case "check": case "doctor": return cmdCheck(target);
      case "uninstall": return cmdUninstall(target, a);
      case "restore": return cmdRestore(target, a);
      default: return cmdInstall(target, a);
    }
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    eprint(`refused: ${e.message}`);
    return 2;
  }
}

run(main);
