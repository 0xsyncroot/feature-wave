/**
 * task-brief CLI: init | lint | concept | seed | show.
 *
 * The same words as DOC below; every check is deterministic and a wave written by an earlier release still lints.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { Parser, type Values } from "./lib/args.js";
import { undrawn } from "./screens.js";
import {
  cut, die, escape, exists, findall, finditer, fullmatch, HERE, isDir, isFile, isoZ, len, match, mkdirs, posix, print, re, relTo, repr, resolve, run,
  resplit, search, sh, sha256, sorted, splitlines, str, strip, sub, words as splitWords, writeText, type Ran,
} from "./lib/py.js";

declare const __EDITION__: string;
const EDITION = __EDITION__;

const DOC = `task-brief CLI: init | lint | seed | show.

  brief.mjs init <slug> [--root DIR]      create .wave/<slug>/{raw.md, task.md, judge/} (never overwrites)
  brief.mjs lint <slug|path> [--final]    deterministic checks; exit 1 on errors
  brief.mjs seed <slug> [--root DIR]      copy asks -> ASKS.md and keep-working -> STATUS.md of the wave
  brief.mjs show <slug|path>              5-line summary for the user
`;

type Row = string[];
type Sections = Map<string, string[]>;
type Layout = Record<string, Record<string, string>>;
type Role = "raw" | "judge" | "req" | "prototype" | "task";

/** Joins path parts as written: an absolute part starts again, "." and doubled slashes go, ".." stays. */
function under(...parts: string[]): string {
  let r = "";
  for (const p of parts) r = path.isAbsolute(p) || !r ? p || r : p ? r + path.sep + p : r;
  const root = path.parse(r).root;
  const rest = r.slice(root.length).split(path.sep === "\\" ? /[\\/]+/ : /\/+/).filter((x) => x && x !== ".").join(path.sep);
  return path.normalize(root || ".").replace(/^\.$/, "") + rest || ".";
}

/** Text of a file with \n line ends. A BOM stays, as a brief that starts with one has always been read; bytes that are not UTF-8 throw. */
function read(p: string): string {
  let data: Buffer;
  try { data = fs.readFileSync(p); } catch (e) { throw Object.assign(e as Error, { path: p }); } // the error for a folder names no path
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(data).replace(/\r\n?/g, "\n");
}
const readSig = (p: string): string => read(p).replace(/^\uFEFF/, "");

const SKILL = path.dirname(HERE);
const TEMPLATE = path.join(SKILL, "templates", "task.md");
const LAYOUT_FILE = path.join(path.dirname(SKILL), "feature-wave", "layout.json");
const LAYOUT: Layout | null = isFile(LAYOUT_FILE) ? JSON.parse(read(LAYOUT_FILE)) as Layout : null;

/** A wave file by its role (feature-wave layout.json): flat before 5.3, in folders when W/LAYOUT holds 2. */
function P(W: string, key: Role): string {
  const f = under(W, "LAYOUT");
  const v = isFile(f) && strip(read(f)) === "2" ? "2" : "1";
  const flat = { raw: "raw.md", judge: "judge", req: "req.md", prototype: "prototype.html", task: "task.md" };
  return under(W, LAYOUT ? LAYOUT[v]![key]! : flat[key]);
}
const rel = (p: string, base: string): string => posix(relTo(p, base)!);

const SLUG_RE = re(String.raw`^[a-z0-9][a-z0-9-]{1,48}$`);
const SECTIONS = ["Goal", "Asks", "Current state", "Acceptance criteria", "Quality bar", "Constraints",
  "Keep working", "Non-goals", "Open decisions", "Assumptions", "Decisions", "Left to the build"];
const ROUTES = ["direct", "feature-wave", "acceptance-testing"]; // 5.3: two build routes and test-only; no S/M/L tiers
const LEGACY_TIERS = ["direct", "S", "M", "L", "-"]; // an old brief may still carry `· Tier: X ·`; it is read and ignored
const BUDGET = new Map([["direct", 60], ["acceptance-testing", 100], ["feature-wave", 160]]);
const ID_RE = re(String.raw`\b(AC|Q|C|K|NG)-\d+\b`);
const PLACEHOLDER_RE = re(String.raw`<(…|\.\.\.|n|slug|root|one sentence[^>]*|observable[^>]*|fact|file:line|command[^>]*|`
  + String.raw`check with[^>]*|constraint|existing behaviour[^>]*|not in this task|reason|`
  + String.raw`assumption[^>]*|decision|verbatim|time|what the build[^>]*|quality word|trigger|`
  + String.raw`system|observable response|how|none \|[^>]*)>`);
const BANNED = re(String.raw`\b(TBD|TODO|\?\?\?|handle edge cases|appropriate(ly)?|as needed|etc\.?)\b|\?\?\?`, "i");
const VAGUE = re(String.raw`\b(clean|fast|quick|secure|robust|optimal|optimi[sz]ed?|best|good|nice|proper(ly)?|correct(ly)?|`
  + String.raw`scalable|modern|user[- ]friendly|intuitive|efficient|reasonable|`
  + String.raw`tối ưu|sạch|chuẩn|tốt|hợp lý|nhanh|mượt|đẹp|hiện đại|dễ dùng|ổn định|đúng)\b`, "i");
const EARS = re(String.raw`\b(shall|phải|sẽ)\b`, "i");

function repoRoot(argRoot: string | null): string {
  if (argRoot) return resolve(argRoot);
  const out = sh("git", ["rev-parse", "--show-toplevel"], { timeout: 10_000 });
  if (out.code === 0 && strip(out.stdout)) return under(strip(out.stdout));
  return process.cwd();
}

function resolveTarget(target: string, root: string | null): string {
  const p = under(target);
  if (path.extname(p) === ".md" && exists(p)) return resolve(p);
  if (isDir(p) && exists(under(p, "task.md"))) return resolve(under(p, "task.md"));
  return under(repoRoot(root), ".wave", target, "task.md");
}

function norm(s: string): string {
  s = s.replace(/[“”]/g, '"').replace(/[’‘]/g, "'");
  return strip(sub(String.raw`\s+`, " ", s)).toLowerCase();
}

const words = (s: string): Set<string> => new Set(findall(String.raw`\w{2,}`, s.toLowerCase()));

function sections(text: string): Sections {
  const out: Sections = new Map();
  let cur: string[] | null = null;
  for (const line of splitlines(text)) {
    const m = match(String.raw`^##\s+(.+?)\s*(\(.*\))?\s*$`, line);
    if (m) out.set(strip(m[1]!), cur = []);
    else cur?.push(line);
  }
  return out;
}

function tableRows(lines: string[], prefix: string): Row[] {
  const rows: Row[] = [];
  for (const line of lines) {
    const s = strip(line);
    if (s.startsWith("|") && match(String.raw`^\|\s*` + prefix + String.raw`\d+[a-z]?\s*\|`, s)) rows.push(strip(s, "|").split("|").map((c) => strip(c)));
  }
  return rows;
}

const TRACE = String.raw`(?:\s*(?:←|<-)[^|\n]*)?`; // `AC-3 ← R-2 |`: the req.md rule an acceptance criterion comes from

function idRows(lines: string[], prefix: string): Map<string, Row> {
  const rows = new Map<string, Row>();
  for (const line of lines) {
    const m = match(String.raw`^\s*(` + prefix + String.raw`-\d+)` + TRACE + String.raw`\s*\|(.*)$`, line);
    if (m) rows.set(m[1]!, m[2]!.split("|").map((c) => strip(c)));
  }
  return rows;
}

/** `LEAD auto: <route>`; an old brief that still carries a Tier may say `LEAD auto: <tier>`. */
function leadAuto(route: string | null, tier: string | null): string {
  return "(?:" + [escape(route ?? ""), ...(tier ? [escape(tier)] : [])].join("|") + ")";
}

interface Header { status: string | null; route: string | null; tier: string | null; destructive: string | null }
function header(text: string): Header {
  const status = search(String.raw`^STATUS:\s*(.+)$`, text, "m");
  const route = search(String.raw`^Route:\s*([^·\n]+?)\s*·\s*(?:Tier:\s*([^·\n]+?)\s*·\s*)?Destructive:\s*(\S+)`, text, "m");
  const part = (n: number): string | null => { const g = route?.[n]; return g ? strip(g) : null; };
  return { status: status ? strip(status[1]!) : null, route: part(1), tier: part(2), destructive: part(3) };
}

/** An error of a file or program call in the words these warnings have always used. */
function osError(e: unknown): string {
  const x = e as NodeJS.ErrnoException;
  if (!x.errno || !x.code || process.platform === "win32") return x.message ?? String(e);
  const known: Record<string, string> = { EISDIR: "Is a directory", EEXIST: "File exists" };
  const t = /^\w+: (.+?)(?:, |$)/.exec(x.message)?.[1] ?? x.code;
  return `[Errno ${Math.abs(x.errno)}] ${known[x.code] ?? t[0]!.toUpperCase() + t.slice(1)}${x.path ? `: ${repr(x.path)}` : ""}`;
}

function cmdInit(a: Values): void {
  const slug = a.slug as string;
  if (!match(SLUG_RE, slug)) die("usage: brief.mjs init <kebab-slug>");
  const root = repoRoot(a.root);
  const W = under(root, ".wave", slug);
  // a new wave gets the 5.3 folders; an old one keeps its files
  const fresh = !exists(under(W, "task.md")) && !exists(under(W, "raw.md")) && LAYOUT !== null;
  if (fresh && !exists(under(W, "LAYOUT"))) {
    mkdirs(W);
    writeText(under(W, "LAYOUT"), "2\n");
  }
  mkdirs(P(W, "judge"));
  mkdirs(path.dirname(P(W, "raw")));
  const gd = under(root, ".wave", ".gdignore");
  if (!exists(gd)) writeText(gd, "");
  try {
    const git = (...args: string[]): Ran => {
      const cmd = ["git", "-C", root, "rev-parse", ...args];
      const r = sh(cmd[0]!, cmd.slice(1), { timeout: 10_000 });
      if (r.missing) throw Error("[Errno 2] No such file or directory: 'git'");
      if (r.timedOut) throw Error(`Command '${repr(cmd)}' timed out after 10 seconds`);
      return r;
    };
    if (git("--git-dir").code === 0) {
      const ex = under(root, strip(git("--git-path", "info/exclude").stdout));
      mkdirs(path.dirname(ex));
      const cur = exists(ex) ? read(ex) : "", add = ["/.wave/", "/.claude/worktrees/"].filter((x) => !splitlines(cur).includes(x));
      if (add.length) writeText(ex, cur + (cur.endsWith("\n") || !cur ? "" : "\n") + add.join("\n") + "\n");
    }
  } catch (e) { print(`warn: git exclude not updated: ${osError(e)}`); }
  const raw = P(W, "raw");
  if (!exists(raw)) writeText(raw, `# Raw request (${slug}) — verbatim, captured ${isoZ()}. Do not paraphrase.\n\n`);
  const task = under(W, "task.md");
  if (!exists(task)) {
    const body = read(TEMPLATE).replaceAll("<slug>", () => slug).replaceAll("<root>", () => root);
    writeText(task, body.replaceAll("Raw request: raw.md · Judge: judge/", () => `Raw request: ${rel(raw, W)} · Judge: ${rel(P(W, "judge"), W)}/`));
  }
  print(`brief dir: ${W}\n  ${rel(raw, W)}  (paste the request verbatim)\n  task.md (fill from the template)\n  ${rel(P(W, "judge"), W)}/`);
}

/** Same as the fingerprint of phase-a: 12 hex of sha256 over the file without its `Status:` lines. */
function fingerprint(p: string): string {
  const lines = isFile(p) ? splitlines(readSig(p)) : [];
  return sha256(lines.filter((l) => !(path.extname(p) === ".md" && match(String.raw`\s*Status\s*:`, l))).join("\n")).slice(0, 12);
}

/**
 * Phase A: task.md names the req.md and prototype.html approved at Gate 2 (the `Concept:` line of `phase-a.mjs stamp I`),
 * they have not changed since, and every req.md rule is an acceptance criterion or a non-goal.
 */
function conceptProblems(file: string, text: string): string[] {
  const m = search(String.raw`^Concept:\s*(.+?)\s*·\s*(?:req|spec)\.md\s+([0-9a-f]{12})\s*·\s*prototype\.html\s+([0-9a-f]{12}|none)\s*$`, text, "m");
  if (!m) return ["Phase A brief needs the `Concept:` line that `phase-a.mjs stamp <intent dir>` prints after Gate 2"];
  const dir = m[1]!, real = resolve(file), waves = path.dirname(path.dirname(real));
  const root = path.basename(waves) === ".wave" ? path.dirname(waves) : process.cwd();
  const I = under(root, dir);
  const req = P(I, "req"), prototype = P(I, "prototype");
  if (!isFile(req)) return [`Concept: ${dir}/${LAYOUT ? rel(req, I) : "None"} not found (the path is relative to the repo root)`];
  const none = m[3] === "none"; // every screen is built from what the product has already (from-existing.md)
  if (none && !undrawn(read(req))) return ["Concept: `prototype.html none` is for a requirement whose table \"Đã có sẵn ở đâu\" leaves no screen to draw; req.md has screens to draw"];
  if (none && isFile(prototype)) return [`Concept: \`prototype.html none\`, but ${rel(prototype, I)} is there: stamp again (phase-a.mjs stamp ${dir})`];
  if (!none && !isFile(prototype)) { // the fingerprint of a missing file is the empty hash: never a proof of review
    return [`Concept: ${dir}/${rel(prototype, I)} not found: Gate 2 approves a prototype `
      + "(prototype.md); a wave without one has no Concept line to give"];
  }
  const errs: string[] = [];
  for (const [name, f, fp] of [[path.basename(req), req, m[2]!], ...(none ? [] : [["prototype.html", prototype, m[3]!] as const])] as const) {
    if (fingerprint(f) !== fp) {
      errs.push(`Concept: ${name} changed after Gate 2 approved it. A requirement change goes through front.md "Feedback at Gate 2" `
        + "(req.md, storyboard, prototype, a review round, a new Gate 2 record); then compile task.md again");
    }
  }
  const rules = findall(String.raw`^\s*[-*]\s*\**(R-\d+[a-z]?)\b`, readSig(req), "m");
  const hasRows = search(String.raw`^\s*\|?\s*((?:AC|NG)-\d+)` + TRACE + String.raw`\s*\|.*$`, text, "m") !== null;
  const lines = splitlines(text).filter((l) => match(String.raw`^\s*\|?\s*(?:AC|NG)-\d+\b`, l));
  const cited = new Set(lines.flatMap((l) => findall(String.raw`\bR-\d+[a-z]?\b`, l)));
  for (const r of rules) if (!cited.has(r)) errs.push(`${r} of req.md has no acceptance criterion: map it \`AC-n ← ${r}\`, or make it a non-goal with why`);
  for (const r of sorted(cited)) if (!rules.includes(r)) errs.push(`task.md cites ${r}, which req.md does not have`);
  return hasRows ? errs : [...errs, "no acceptance criteria"];
}

/** Enterprise: Phase A needs the PO's Gate 2 merge; Front must be explicit; UI changes of a wave are Phase A (direct work: a hint, below). */
function enterpriseFinal(route: string | null, front: boolean, frontYes: boolean, uiYes: boolean, status: string): string[] {
  const errs: string[] = [];
  if ((route === "feature-wave" || route === "direct") && !front) errs.push("--final (enterprise): add 'Front: yes|no' — Phase A scope must be explicit");
  if (uiYes && !frontYes && route === "feature-wave") errs.push("--final (enterprise): UI: yes is user-visible — Front: yes (Phase A, PO gates)");
  if (frontYes) {
    if (!(fullmatch(String.raw`APPROVED \([^,\n]+, PO [^:\n\"]+ merge (?:https?://\S+|[0-9a-f]{7,40})\)`, status)
        || fullmatch(String.raw`APPROVED \([^,\n]+, PO [^:\n"“]+ in session: ["“].+["”]\)`, status))) {
      errs.push("--final (enterprise): Phase A brief needs 'APPROVED (<time>, PO <name> merge <PR link or sha>)' as read on the Gate 2 PR,"
        + " or 'APPROVED (<time>, PO <name> in session: \"<words>\")' with no intents repo; never LEAD auto");
    }
  } else if (route === "feature-wave" && !fullmatch(String.raw`APPROVED \([^,\n]+, (?:LEAD auto: (?:feature-wave|[SML])|PO [^:\n"“]+ in session: ["“].+["”])\)`, status)) {
    errs.push("--final (enterprise): Front: no feature-wave briefs use 'LEAD auto: feature-wave', or 'PO <name> in session: \"<words>\"' for a changed rule with nothing left to decide; the plan check is recorded in W/GATES.md");
  }
  return errs;
}

/** Characters in the longest run that both texts share. */
function longestShared(a: string, b: string): number {
  const x = [...a], y = [...b];
  let prev = new Uint32Array(y.length + 1), row = new Uint32Array(y.length + 1), best = 0;
  for (const c of x) {
    for (let j = 1; j <= y.length; j++) {
      const n = y[j - 1] === c ? prev[j - 1]! + 1 : 0;
      row[j] = n;
      if (n > best) best = n;
    }
    [prev, row] = [row, prev];
  }
  return best;
}

const USER_APPROVED = String.raw`APPROVED \([^,\n]+, USER: ["“].+["”]\)`;

function lint(file: string, final = false): [errs: string[], warns: string[]] {
  const errs: string[] = [], warns: string[] = [];
  if (!exists(file)) return [[`${file} not found`], []];
  const text = read(file);
  const rawPath = P(path.dirname(file), "raw");
  let raw = exists(rawPath) ? read(rawPath) : "";
  const ptr = match(String.raw`\s*See:\s*(\S+)\s*$`, raw);
  if (ptr) { // one-line pointer to the committed request (enterprise: I/raw.md), never two copies
    const home = ptr[1]!.replace(/^~(?=$|[\\/])/, () => process.env[path.sep === "\\" ? "USERPROFILE" : "HOME"] ?? "~");
    const tgt = path.isAbsolute(home) ? under(home) : resolve(under(path.dirname(file), home));
    raw = isFile(tgt) ? read(tgt) : "";
  }
  const rawUser = resplit(String.raw`^##\s+Lead notes\b.*$`, raw, 1, "m")[0]!; // lead annotations are not the user's words
  const rawBody = splitlines(rawUser).filter((l) => !l.startsWith("# Raw request")).join("\n");
  if (!strip(rawBody)) errs.push("raw.md is missing or empty — capture the request verbatim first");
  const { status, route, tier, destructive } = header(text);
  if (!status) errs.push("missing 'STATUS:' line");
  if (!route) errs.push("missing 'Route: … · Destructive: …' line");
  else {
    if (!ROUTES.includes(route)) errs.push(`Route '${route}' not one of ${repr(sorted(ROUTES))}`);
    else if (tier !== null && !LEGACY_TIERS.includes(tier)) errs.push(`Tier '${tier}' is not a known old tier; drop the Tier field (5.3 has routes only)`);
    if (destructive !== "yes" && destructive !== "no") errs.push(`Destructive must be yes|no, got '${str(destructive)}'`);
  }
  // Origin / Need / Run: a lead-proposed task must cite evidence that the work is wanted; demos run throwaway.
  const leadNotes = raw.slice(rawUser.length);
  const proposed = search(String.raw`lead proposal:\s*yes|\bproposal\b|đề xuất của lead`, leadNotes, "i") !== null;
  const trial = search(String.raw`\b(demo|trial)\b|chạy thử|thử nghiệm`, rawUser, "i") !== null; // the user's words only
  const org = search(String.raw`^Origin:\s*(.+)$`, text, "m");
  if (!org) {
    if (proposed) errs.push("raw.md Lead notes say the lead proposed this work: add 'Origin: lead proposal · Need: <file:line | USER (<time>): \"<words>\"> · Run: real|throwaway'");
    else warns.push("missing 'Origin: user · Run: real|throwaway' line");
  } else {
    const o = org[1]!;
    const run = search(String.raw`Run:\s*(\S+)`, o)?.[1];
    if (run !== "real" && run !== "throwaway") errs.push("Origin line needs 'Run: real' or 'Run: throwaway'");
    else if (trial && run !== "throwaway") warns.push("the request mentions demo/trial: confirm 'Run: real' is meant (a throwaway trial runs in a detached worktree)");
    if (o.startsWith("lead proposal")) {
      const nv = strip(search(String.raw`Need:\s*(.+?)(?:\s*·\s*Run:|$)`, o)?.[1] ?? "");
      if (!nv || ["none", "n/a", "-"].some((x) => nv.toLowerCase().startsWith(x))) {
        errs.push("lead proposal without evidence of need: cite file:line, an issue/URL or the user's words — or tell the user no real work was found");
      } else if (!search(String.raw`\S+:\d+|https?://|USER \([^)]*\):\s*\"[^\"]+\"`, nv)) {
        errs.push(`Need must cite file:line, a URL or USER (<time>): "<words>", got '${cut(nv, 0, 60)}'`);
      }
    } else if (proposed) errs.push("raw.md Lead notes say the lead proposed this work, but Origin is not 'lead proposal'");
  }
  const sec = sections(text);
  const part = (k: string): string[] => sec.get(k) ?? [];
  const ui = search(String.raw`^UI:\s*(\S+)\s*·\s*Design:\s*(.+)$`, text, "m");
  if (!ui) errs.push("missing 'UI: yes|no · Design: n/a | provided <ref> | system <path> | needed' line");
  else {
    const uiv = ui[1]!, design = strip(ui[2]!);
    const kind = splitWords(design)[0] ?? "";
    if (uiv !== "yes" && uiv !== "no") errs.push(`UI must be yes|no, got '${uiv}'`);
    if (design.includes("|") || !["n/a", "provided", "system", "needed"].includes(kind)) {
      errs.push(`Design must be one of n/a | provided <ref> | system <path> | needed, got '${cut(design, 0, 60)}'`);
    } else if (uiv === "yes" && kind === "n/a") errs.push("UI: yes needs a design source (provided / system / needed) — see feature-wave design-gate.md");
    else if ((kind === "provided" || kind === "system") && splitWords(design).length < 2) errs.push(`Design: ${kind} needs a reference (url, file or path)`);
    else if (uiv === "no" && kind !== "n/a") warns.push("Design source given but UI: no — is this UI work?");
    if (uiv === "yes" && !search(String.raw`(visual|screen|màn hình|viewport|390|1440|design|thiết kế|giao diện)`,
      [...part("Acceptance criteria"), ...part("Quality bar")].join("\n"), "i")) warns.push("UI: yes but no AC/Q names screens, viewports or the design");
  }
  for (const s of route === "direct" ? SECTIONS.slice(0, 4) : SECTIONS) if (!sec.has(s)) errs.push(`missing section '## ${s}'`);
  const defined = new Set<string>();
  for (const [key, pre] of [["Acceptance criteria", "AC"], ["Quality bar", "Q"], ["Constraints", "C"], ["Keep working", "K"], ["Non-goals", "NG"]] as const) {
    for (const id of idRows(part(key), pre).keys()) defined.add(id);
  }
  // Goal
  const goal = part("Goal").filter((l) => strip(l));
  if (!goal.length) errs.push("Goal is empty");
  else if (goal.length > 3) warns.push("Goal should be one sentence");
  // Asks
  const asks = tableRows(part("Asks"), "A");
  if (!asks.length) errs.push('no ask rows (| A1 | "verbatim" | … | AC-1 |)');
  const nraw = norm(rawBody);
  const verbTexts: string[] = [];
  for (const cells of asks) {
    if (cells.length < 4) {
      errs.push(`${cells[0]}: ask row needs 4 cells (ID | Verbatim | Done looks like | Covered by)`);
      continue;
    }
    const [aid, verb, done, cov] = cells as [string, string, string, string];
    const v = strip(strip(strip(verb), '"“”'));
    if (!v || search(PLACEHOLDER_RE, verb)) errs.push(`${aid}: verbatim cell is empty or a placeholder`);
    else {
      const pieces = resplit(String.raw`\s*(?:…|\.\.\.)\s*`, v);
      for (const piece of pieces) if (len(piece) >= 3 && !nraw.includes(norm(piece))) errs.push(`${aid}: verbatim fragment not found in raw.md: "${cut(piece, 0, 70)}"`);
      verbTexts.push(...pieces.filter(Boolean).map(norm));
    }
    const ids = new Set(finditer(ID_RE, cov).map((m) => m[0]));
    const isOpen = search(String.raw`\bOPEN\b`, cov) !== null;
    if (isOpen && !text.includes("[NEEDS CLARIFICATION")) errs.push(`${aid}: covered by OPEN but no [NEEDS CLARIFICATION] open decision exists`);
    if (isOpen && final) errs.push(`${aid}: --final: still OPEN — map it to AC/Q/C/K/NG after the answer`);
    if (!ids.size && !isOpen) errs.push(`${aid}: 'Covered by' has no AC-/Q-/C-/K-/NG- id (or OPEN while its meaning is an open decision)`);
    for (const i of sorted(ids)) if (!defined.has(i)) errs.push(`${aid}: covered by ${i}, which is not defined`);
    if (!done || search(PLACEHOLDER_RE, done)) errs.push(`${aid}: 'Done looks like' is empty`);
  }
  // raw clauses no ask or quote covers (heuristic for ask fidelity; quote context clauses under Current state)
  if (rawBody && verbTexts.length) {
    const sources = [...verbTexts, ...findall(String.raw`["\u201c]([^"\u201d\n]{3,})["\u201d]`, text).map(norm)];
    const covered = (c: string): boolean => {
      const nc = norm(c);
      return sources.some((src) => src.includes(nc) || nc.includes(src) || longestShared(nc, src) >= 0.6 * len(nc));
    };
    const missed = resplit(String.raw`[\n.;!?,]|->|→|\s-\s|•`, rawBody)
      .filter((c) => words(c).size >= 3 && !fullmatch(String.raw`\S+`, strip(c))).map((c) => strip(c)).filter((c) => !covered(c));
    for (const c of missed.slice(0, 8)) warns.push(`raw clause not quoted by any ask or Current state line: "${cut(c, 0, 90)}"`);
    if (missed.length > 8) warns.push(`… and ${missed.length - 8} more uncovered raw clauses`);
  }
  // ACs
  const acs = idRows(part("Acceptance criteria"), "AC");
  if (route && route !== "acceptance-testing" && !acs.size) errs.push("no acceptance criteria (AC-1 | EARS | verify: … | P0)");
  let hasP0 = false;
  for (const [aid, cells] of acs) {
    const body = cells[0]!, rest = cells.slice(1).join(" | ");
    if (!rest.includes("verify:") || search(String.raw`verify:\s*(<|$|\|)`, rest)) errs.push(`${aid}: needs 'verify: <command or manual steps>'`);
    const pr = search(String.raw`\bP([0-2])\b`, rest);
    if (!pr) errs.push(`${aid}: needs a priority P0|P1|P2`);
    else if (pr[1] === "0") hasP0 = true;
    if (!search(EARS, body)) warns.push(`${aid}: not EARS-shaped (When/While/If …, the <system> shall …)`);
    const vm = search(VAGUE, body);
    if (vm && !search(String.raw`\d`, body)) warns.push(`${aid}: vague word '${vm[0]}' without a number`);
    if (search(String.raw`verify:\s*(check|review|read) (the )?code`, rest, "i")) errs.push(`${aid}: 'check the code' is not a runtime verify step`);
  }
  if (acs.size && !hasP0) warns.push("no P0 acceptance criterion — which AC is the user's main scenario?");
  for (const [qid, cells] of idRows(part("Quality bar"), "Q")) {
    const line = cells.join(" | ");
    if (!/→|->/.test(line)) errs.push(`${qid}: needs '"word" → measurable check'`);
    if (!search(String.raw`verify:|assumption`, line, "i")) errs.push(`${qid}: needs 'verify:' or an explicit assumption`);
  }
  for (const [kid, cells] of idRows(part("Keep working"), "K")) if (!cells.join(" | ").includes("verify:")) warns.push(`${kid}: keep-working item without 'verify:'`);
  for (const [nid, cells] of idRows(part("Non-goals"), "NG")) if (!cells.join(" | ").includes("why:")) warns.push(`${nid}: non-goal without 'why:'`);
  // placeholders, banned words, provenance (verbatim cells excluded)
  const asksLines = new Set(part("Asks"));
  splitlines(text).forEach((line, i) => {
    if (asksLines.has(line) || line.startsWith("Route:") || line.startsWith("UI:")) return;
    if (search(PLACEHOLDER_RE, line)) errs.push(`line ${i + 1}: template placeholder left: ${cut(strip(line), 0, 80)}`);
    const m = search(BANNED, line);
    if (m && !line.includes("NEEDS CLARIFICATION")) errs.push(`line ${i + 1}: placeholder word '${m[0]}': ${cut(strip(line), 0, 80)}`);
  });
  for (const [did, cells] of idRows(part("Decisions"), "D")) {
    const line = cells.join(" | ");
    if (line.includes("USER") && !search(String.raw`USER[^|]*[\"“].+[\"”]`, line)) errs.push(`${did}: USER decision without the user's verbatim words in quotes`);
  }
  const openMarks = text.split("[NEEDS CLARIFICATION").length - 1;
  if (openMarks > 4) warns.push(`${openMarks} open questions (>4): split the request or decide some as LEAD assumptions`);
  const lines = splitlines(text).filter((l) => strip(l)).length;
  const budget = BUDGET.get(route ?? "");
  if (budget && lines > budget) warns.push(`${lines} non-empty lines > budget ${budget} for route ${route}`);
  if (search("^```", text, "m")) warns.push("code block in the brief — altitude: WHAT/WHY only, move HOW to the build");
  if (final) {
    if ((route === "direct" || route === "feature-wave") && !search("^Size:[ \\t]*[^<\\s][^<\\n]*$", text, "m")) warns.push("no 'Size:' line: count what the feature adds, changes and reaches and who loses what when it is wrong; it decides how deep each step goes (feature-wave SKILL.md \"Routes\")");
    if (route === "direct" && !sec.has("Plan")) warns.push("no '## Plan': where the change goes, the way chosen and why, what stays as it is, how it will be tried; write it before the first line of code (direct.md)");
    if (EDITION === "enterprise" && route === "direct" && !/\bPO \S/.test(status ?? "")) {
      warns.push("direct work without a PO's yes: right for a fault or a wrong word; something new or a changed rule needs one yes to what was understood and its picture (gates.md)");
    }
    const front = search(String.raw`^\s*front:\s*(\S+)`, text, "mi");
    const frontYes = front !== null && front[1]!.toLowerCase().startsWith("yes");
    const uiYes = search(String.raw`^\s*UI:\s*yes`, text, "mi") !== null;
    if (!status || !status.startsWith("APPROVED")) errs.push("--final: STATUS must start with 'APPROVED ('");
    else if (findall("^STATUS:", text, "m").length !== 1 || findall("^Route:", text, "m").length !== 1) errs.push("--final: use a single STATUS and Route");
    else if (EDITION === "enterprise") errs.push(...enterpriseFinal(route, front !== null, frontYes, uiYes, status));
    else if (frontYes && destructive === "yes") {
      if (!fullmatch(USER_APPROVED, status)) {
        errs.push("--final: destructive work needs the user's own words: 'APPROVED (<time>, USER: \"<reply>\")'; "
          + "the Phase A self-check does not approve destructive steps");
      }
    } else if (frontYes) {
      if (!(fullmatch(USER_APPROVED, status) || fullmatch(String.raw`APPROVED \([^,\n]+, LEAD self-check: [^\n)]+\)`, status))) {
        errs.push("--final: Phase A brief needs USER: \"<reply>\" or 'LEAD self-check: <evidence>', never LEAD auto");
      }
    } else if (!fullmatch(USER_APPROVED, status)) {
      if (destructive === "yes" || search("^Review: manual$", text, "m")
        || !fullmatch(String.raw`APPROVED \([^,\n]+, LEAD auto: ` + leadAuto(route, tier) + String.raw`\)`, status)) {
        errs.push(`--final: need a real USER quote or 'LEAD auto: ${str(route)}' for non-destructive work`);
      }
    }
    if (openMarks) errs.push(`--final: ${openMarks} [NEEDS CLARIFICATION] marker(s) left`);
    if (frontYes && route === "feature-wave") errs.push(...conceptProblems(file, text).map((x) => `--final: ${x}`));
  }
  const nAsks = findall(String.raw`^\|\s*A\d+\s*\|`, text, "m").length;
  if (nAsks > 8) warns.push(`${nAsks} asks in one brief (>8): run the split check — ≥3 deliverables become separate briefs`);
  return [errs, warns];
}

function cmdLint(a: Values): number {
  const file = resolveTarget(a.target, a.root);
  const [errs, warns] = lint(file, a.final);
  for (const e of errs) print(`ERROR ${e}`);
  for (const w of warns) print(`warn  ${w}`);
  print(`${file}: ${errs.length} error(s), ${warns.length} warning(s)`);
  return errs.length ? 1 : 0;
}

function cmdShow(a: Values): void {
  const text = read(resolveTarget(a.target, a.root));
  const sec = sections(text);
  const { status, route, destructive } = header(text);
  const goal = (sec.get("Goal") ?? []).map((l) => strip(l)).filter(Boolean).join(" ");
  const asks = tableRows(sec.get("Asks") ?? [], "A");
  const counts = [["AC", "Acceptance criteria"], ["Q", "Quality bar"], ["C", "Constraints"], ["K", "Keep working"], ["NG", "Non-goals"]] as const;
  print(`Goal: ${goal}`);
  print(`Route: ${str(route)} · Destructive: ${str(destructive)} · STATUS: ${str(status)}`);
  print(`Asks: ${asks.length} → ` + asks.filter((c) => c.length >= 4).map((c) => `${c[0]}→${c[3]}`).join(", "));
  print("Counts: " + counts.map(([k, s]) => `${k} ${idRows(sec.get(s) ?? [], k).size}`).join(" · "));
  print(`Open decisions: ${text.split("[NEEDS CLARIFICATION").length - 1} · Assumptions: ${(sec.get("Assumptions") ?? []).filter((l) => strip(l).startsWith("-")).length}`);
}

function cmdSeed(a: Values): void {
  const file = resolveTarget(a.target, a.root);
  const W = path.dirname(file);
  const sec = sections(read(file));
  const t = isoZ();
  const asks = tableRows(sec.get("Asks") ?? [], "A");
  const asksMd = under(W, "ASKS.md");
  if (exists(asksMd)) {
    const cur = read(asksMd);
    if (cur.includes("<the user's ask, verbatim>")) {
      const rows = asks.filter((c) => c.length >= 4).map((c) => `- ${c[0]} · ${t} · ${c[1]} · open · brief: ${c[3]}`).join("\n");
      writeText(asksMd, sub("^- A1 · .*<the user's ask, verbatim>.*$", rows, cur, 0, "m"));
      print(`ASKS.md seeded with ${asks.length} asks`);
    } else print("ASKS.md already has asks — not touched");
  } else print("ASKS.md not found (run wave-init.sh first) — skipped");
  const st = under(W, "STATUS.md");
  const keeps = idRows(sec.get("Keep working") ?? [], "K");
  if (exists(st) && keeps.size) {
    const cur = read(st);
    if (search("^- K1 …$", cur, "m")) {
      const rows = [...keeps].map(([k, v]) => `- ${k} · ` + v.join(" · ")).join("\n");
      writeText(st, sub("^- K1 …$", rows, cur, 0, "m"));
      print(`STATUS.md keep-working seeded with ${keeps.size} items`);
    } else print("STATUS.md keep-working list already filled — not touched");
  }
}

function cmdConcept(a: Values): number {
  const file = resolveTarget(a.target, a.root);
  const errs = conceptProblems(file, read(file));
  print(errs.map((x) => `- ${x}`).join("\n") || "concept: PASS");
  return errs.length ? 1 : 0;
}

function main(): number | void {
  const p = new Parser("brief.mjs", DOC).subparsers("cmd");
  p.sub("init").add("slug").add("--root");
  p.sub("lint").add("target").add("--final", { action: "true" }).add("--root");
  p.sub("concept", "the approved req.md and prototype.html are unchanged and every rule is covered").add("target").add("--root");
  p.sub("seed").add("target").add("--root");
  p.sub("show").add("target").add("--root");
  const a = p.parse();
  return ({ init: cmdInit, lint: cmdLint, concept: cmdConcept, seed: cmdSeed, show: cmdShow } as Record<string, (a: Values) => number | void>)[a.cmd as string]!(a);
}

run(main);
