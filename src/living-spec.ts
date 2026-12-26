/**
 * Living spec (5.3, after OpenSpec): how the product behaves today, one file per domain.
 *
 * Where: `<pack>/specs/<domain>/spec.md` when discovery.md names a pack, else `<repo>/docs/specs/<domain>/spec.md`.
 * A wave reads it before code (`show`) and changes it only through deltas in its spec/spec.md (the build spec written
 * after Gate 2 from the approved concept/req.md), merged at wave close (`merge`).
 *
 * In spec/spec.md (layout 2):
 *   Domain: <domain> · base: <fingerprint printed by `show`, or new>
 *   ### R-n · <EARS rule as approved> · nguồn: req.md:<n> [· delta: ADDED | MODIFIED <domain>-<k> | REMOVED <domain>-<k>]
 *   - Kịch bản: Cho …, khi …, thì …
 * A rule with no delta tag is ADDED. Only the rule and its scenarios enter the living spec. The living spec gives each rule a
 * stable id `<domain>-<k>`; ids are never reused.
 *
 *   merge W [--dry-run] [--root R] [--pack P]
 *       ADDED → appended with its scenarios and `source: wave <slug> <date>`; MODIFIED → replaced in place (id and earlier
 *       source lines kept); REMOVED → moved to `## Removed` with the date and wave. Nothing is deleted.
 *       Exit 1, nothing written: an unknown MODIFIED/REMOVED id, or a rule this wave changes was changed by another wave
 *       since this one read it. Other changes made since are listed, to be read against the rules of this wave.
 *       Idempotent: a wave already listed in `## History` adds nothing. Layout 1 waves: message, exit 0.
 *   show <domain> [--root R] [--pack P]
 *       Prints the path, the base fingerprint to copy into spec/spec.md, and the current rules.
 */
import { isUtf8 } from "node:buffer";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { Parser } from "./lib/args.js";
import { locked } from "./lib/lock.js";
import { eprint, escape, HERE, isFile, match, mkdirs, partition, print, re, readText, resolve, rstrip, run, search, sha256, splitlines, strftime, strip, sub, writeAtomic } from "./lib/py.js";

const SKILL = path.dirname(HERE);
const LAYOUT = JSON.parse(readText(path.join(SKILL, "layout.json"))) as Record<string, Record<string, string>>;
const TEMPLATE = path.join(SKILL, "templates", "living-spec.md");
const DOMAIN = re(String.raw`^[a-z0-9][a-z0-9-]*$`);
const RULE = re(String.raw`^\s*(?:[-*]|#{2,4})\s*\**(R-\d+[a-z]?)\**\s*·?\s*(.*)$`);
const SCEN = re(String.raw`^\s*[-*]\s*\**(?:Kịch bản|Scenario)\b`);
const DELTA = re(String.raw`·\s*delta\s*:\s*(ADDED|MODIFIED|REMOVED)\b\s*([a-z0-9][a-z0-9-]*-\d+)?`, "i");
const TAIL = re(String.raw`\s*·\s*(?:nguồn|source|LEAD|delta)\s*:.*$`, "i");
const LIVING = re(String.raw`^- ([a-z0-9][a-z0-9-]*-\d+) · `);

type Result = [code: number, lines: string[]];
type Op = "ADDED" | "MODIFIED" | "REMOVED";
/** A rule and its lines; the id is null for a line that is no rule. */
type Block = [id: string | null, lines: string[]];
interface Rule { rid: string; op: Op; target: string | null; body: string; scenarios: string[] }

/** A path as it is printed: no doubled or trailing separator, no `.` part; `..` stays, because a link may stand before it. */
function pure(p: string): string {
  const win = path.sep === "\\", q = win ? p.replace(/\//g, "\\") : p;
  const root = win ? path.win32.parse(q).root : /^\/\/(?!\/)/.test(q) ? "//" : q.startsWith("/") ? "/" : "";
  return root + q.slice(root.length).split(path.sep).filter((x) => x && x !== ".").join(path.sep) || ".";
}
const at = (base: string, ...rest: string[]): string => rest.reduce((a, b) => pure(path.isAbsolute(b) ? b : a.endsWith(path.sep) ? a + b : a + path.sep + b), pure(base));

/** Text of a file, "" when there is none. A file that is not UTF-8 stops the run: merge would write its text back damaged. */
function text(p: string): string {
  if (!isFile(p)) return "";
  if (!isUtf8(fs.readFileSync(p))) throw new Error(`${p} is not UTF-8`);
  return readText(p);
}

/** 12 hex of sha256 over the file, like the fingerprint of phase-a; `new` when the file does not exist. */
const fingerprint = (p: string): string => (isFile(p) ? sha256(text(p)).slice(0, 12) : "new");

function layout(W: string): "1" | "2" {
  const f = at(W, "LAYOUT");
  return isFile(f) && strip(fs.readFileSync(f, "utf8")) === "2" ? "2" : "1";
}

const P = (W: string, key: string): string => at(W, LAYOUT[layout(W)]![key]!);

function home(p: string): string {
  p = strip(strip(p), "`");
  return pure(p.startsWith("~") ? pure(os.homedir()) + p.slice(1) : p);
}

/** Pack named on discovery.md's `Pack:` line (the intent folder named by raw.md's `See:` line, if any), or null. */
function packOf(W: string): string | null {
  const see = search(String.raw`^See:\s*(\S+)/raw\.md`, text(P(W, "raw")), "m");
  const m = search(String.raw`^Pack:\s*([^·\n]+)`, text(P(see ? see[1]! : W, "discovery")), "m");
  const p = m ? strip(strip(m[1]!), "`") : "";
  return !p || p.startsWith("<") || p.toLowerCase() === "none" ? null : home(p);
}

function where(domain: string, root: string | null, pack: string | null): string {
  const base = pack ? at(home(pack), "specs") : at(resolve(root || "."), "docs", "specs");
  return at(base, domain, "spec.md");
}

const indented = (line: string): boolean => line.startsWith(" ") || line.startsWith("\t");

/** Section name → blocks of a living spec; a block is a `- <id> · ` line and its indented lines. */
function blocks(doc: string): Map<string, Block[]> {
  const out = new Map<string, Block[]>();
  let sec: Block[] | null = null;
  for (const line of splitlines(doc)) {
    if (line.startsWith("## ")) {
      const name = strip(line.slice(3));
      sec = out.get(name) ?? [];
      out.set(name, sec);
      continue;
    }
    if (!sec) continue;
    const m = match(LIVING, line);
    if (m) sec.push([m[1]!, [line]]);
    else if (indented(line) && strip(line) && sec.at(-1)?.[0]) sec.at(-1)![1].push(line);
    else if (strip(line)) sec.push([null, [line]]);
  }
  return out;
}

/**
 * The rules of spec/spec.md: one `### R-n · …` section per rule, its `- Kịch bản:` lines the scenarios (other lines of the
 * section stay in the wave). `- R-n · …` items with indented scenarios are read the same way when the file has no R-n heading.
 */
function waveRules(doc: string): Rule[] {
  const lines = splitlines(doc);
  const heads = lines.some((l) => l.startsWith("#") && match(RULE, l));
  const out: Rule[] = [];
  let cur: Rule | null = null;
  for (const line of lines) {
    const m = match(RULE, line);
    if (m && (heads ? line.startsWith("#") : !indented(line) && !line.startsWith("#"))) {
      const body = m[2]!, d = search(DELTA, body);
      cur = { rid: m[1]!, op: d ? (d[1]!.toUpperCase() as Op) : "ADDED", target: d?.[2] ?? null, body: strip(sub(TAIL, "", body)), scenarios: [] };
      out.push(cur);
    } else if (heads) {
      if (line.startsWith("#")) cur = null;
      else if (cur && match(SCEN, line)) cur.scenarios.push("  - " + strip(strip(line).slice(1)));
    } else if (cur && indented(line) && strip(line)) cur.scenarios.push("  " + strip(line));
    else if (strip(line)) cur = null;
  }
  return out;
}

function render(secs: Map<string, Block[]>, head: string[]): string {
  const lines = [...head];
  for (const [sec, items] of secs) {
    lines.push("", `## ${sec}`);
    if (items.length) lines.push("");
    for (const [, ls] of items) lines.push(...ls);
  }
  return rstrip(lines.join("\n")) + "\n";
}

/** 12 hex over the rules, with their history: every merge notes them before and after, so that an edit made by hand in between shows. */
const rulesPrint = (doc: string): string => { const b = blocks(doc); return sha256(JSON.stringify([b.get("Requirements") ?? [], b.get("Removed") ?? []])).slice(0, 12); };

/**
 * What other waves changed since the version with fingerprint `base`: rule → `added by wave x`. Null when History does not know that version,
 * or when a rule was changed since by anything but a merge.
 */
function changedSince(living: string, base: string): Map<string, string> | null {
  const secs = blocks(living), rows = (secs.get("History") ?? []).map(([, ls]) => match(String.raw`- \S+ · wave (\S+) · base (\S+) · `, ls[0]!));
  const first = rows.findIndex((m) => m?.[2] === base);
  if (first < 0) return null;
  const steps = (secs.get("History") ?? []).slice(first).map(([, ls]) => search(String.raw` · rules (\w+)→(\w+)$`, ls[0]!));
  if (steps.some((m, i) => !m || m[2] !== (i + 1 < steps.length ? steps[i + 1]?.[1] : rulesPrint(living)))) return null;
  const waves = new Set(rows.slice(first).map((m) => m?.[1])), out = new Map<string, string>();
  for (const [id, ls] of [...secs.get("Requirements") ?? [], ...secs.get("Removed") ?? []])
    for (const l of ls) {
      const m = match(String.raw`\s+-\s*(source|modified|removed): wave (\S+) `, l);
      if (id && m && waves.has(m[2])) out.set(id, `${m[1] === "source" ? "added" : m[1]} by wave ${m[2]}`);
    }
  return out;
}

function merge(W: string, dry: boolean, root: string | null, pack: string | null): Result {
  W = resolve(W);
  if (layout(W) !== "2") return [0, ["layout 1 waves have no living-spec merge"]];
  const spec = P(W, "spec"), doc = text(spec);
  if (!doc) return [1, [`${spec} is missing`]];
  const slug = path.basename(W), today = strftime("%Y-%m-%d");
  const m = search(String.raw`^Domain:\s*([^\s·]+)`, doc, "m");
  const domain = m ? strip(m[1]!, "`") : slug;
  if (!match(DOMAIN, domain)) return [1, [`Domain \`${domain}\`: use lower-case letters, digits and hyphens`]];
  const base = search("^Domain:.*\\bbase:\\s*`?([0-9a-f]{12}|new)\\b", doc, "m")?.[1];
  if (root === null) root = path.basename(path.dirname(W)) === ".wave" ? path.dirname(path.dirname(W)) : process.cwd();
  const file = where(domain, root, pack || packOf(W));
  const work = (): Result => mergeInto(file, W, doc, domain, base, slug, today, dry), dir = path.dirname(file);
  if (dry) return work();
  mkdirs(dir);
  return locked(path.join(dir, ".merge-lock"), "merge", "living-spec.mjs", work); // two sessions may close their waves in the same moment
}

function mergeInto(file: string, W: string, doc: string, domain: string, base: string | undefined, slug: string, today: string, dry: boolean): Result {
  const spec = P(W, "spec"), living = text(file);
  if (search(String.raw`^- \S+ · wave ${escape(slug)} · `, living, "m")) return [0, [`${file}: wave ${slug} already merged; nothing to add`]];
  const now = fingerprint(file);
  if (!base && now !== "new")
    return [1, [`${file} exists (${now}) but spec/spec.md has no \`Domain: ${domain} · base: <fingerprint>\` line; read it `
      + `with \`living-spec.mjs show ${domain}\`, reconcile the rules, then record the base`]];
  const since = base && base !== now ? changedSince(living, base) : new Map<string, string>();
  if (!since)
    return [1, [`${file} changed since this wave read it (base ${base}, now ${now}), and not through a wave; read it again with `
      + `\`living-spec.mjs show ${domain}\`, reconcile the rules, then update the base`]];
  const rules = waveRules(doc);
  if (!rules.length) return [1, [`${spec}: no \`- R-n · …\` rule`]];
  const start = living || text(TEMPLATE).replaceAll("<domain>", domain);
  const head = splitlines(rstrip(partition(start, "\n## ")[0], "\n"));
  const found = living ? blocks(living) : new Map<string, Block[]>();
  const secs = new Map<string, Block[]>(["Requirements", "Removed", "History"].map((s) => [s, found.get(s) ?? []]));
  for (const [s, items] of found) if (!secs.has(s)) secs.set(s, items);
  const req = secs.get("Requirements")!, gone = secs.get("Removed")!;
  const index = new Map<string, number>();
  req.forEach(([rid], i) => { if (rid) index.set(rid, i); });
  const probs: string[] = [], seen = new Set<string>();
  for (const { rid, op, target } of rules) {
    if (target && seen.has(target)) probs.push(`${rid}: ${target} is the target of another rule of this wave; one delta per living rule`);
    if (target) seen.add(target);
    if (target && since.has(target)) {
      probs.push(`${rid}: ${op} ${target}, but that rule was ${since.get(target)} after this wave read it (base ${base}, now ${now}); read it with `
        + `\`living-spec.mjs show ${domain}\`, reconcile the two, then update the base`);
      continue;
    }
    if (op !== "ADDED" && !target) probs.push(`${rid}: \`delta: ${op}\` needs the living rule id, e.g. \`delta: ${op} ${domain}-1\``);
    else if (op !== "ADDED" && !index.has(target!))
      probs.push(`${rid}: ${op} ${target}: no such rule in ${file}` + (gone.some(([r]) => r === target) ? " (it was removed earlier)" : ""));
  }
  if (probs.length) return [1, probs];
  let next = 1;
  for (const [r] of [...req, ...gone]) if (r?.startsWith(domain + "-")) next = Math.max(next, Number(r.slice(r.lastIndexOf("-") + 1)) + 1);
  const stamp = `wave ${slug} ${today}`;
  const report: string[] = [], counts: Record<Op, number> = { ADDED: 0, MODIFIED: 0, REMOVED: 0 }, removed = new Set<string | null>();
  for (const { rid, op, target, body, scenarios } of rules) {
    counts[op]++;
    if (op === "ADDED") {
      const id = `${domain}-${next++}`;
      req.push([id, [`- ${id} · ${body}`, ...scenarios, `  - source: ${stamp} (${rid})`]]);
      report.push(`added ${id} ← ${rid}`);
      continue;
    }
    const i = index.get(target!)!, old = req[i]![1];
    if (op === "MODIFIED") {
      const kept = old.slice(1).filter((l) => match(String.raw`\s+-\s*(source|modified):`, l));
      req[i] = [target, [`- ${target} · ${body}`, ...scenarios, ...kept, `  - modified: ${stamp} (${rid})`]];
      report.push(`modified ${target} ← ${rid}`);
    } else {
      removed.add(target);
      gone.push([target, [...old, `  - removed: ${stamp} (${rid}): ${body}`]]);
      report.push(`removed ${target} ← ${rid} (moved to ## Removed)`);
    }
  }
  secs.set("Requirements", req.filter(([r]) => !removed.has(r)));
  secs.get("History")!.push([null, [`- ${today} · wave ${slug} · base ${now} · added ${counts.ADDED}, modified ${counts.MODIFIED}, removed ${counts.REMOVED} · rules ${rulesPrint(living)}→${rulesPrint(render(secs, head))}`]]);
  if (!dry) {
    mkdirs(path.dirname(file));
    writeAtomic(file, render(secs, head));
  }
  return [0, [`${dry ? "would write" : "wrote"} ${file} (${report.length} change(s), fingerprint ${dry ? "unchanged" : fingerprint(file)})`, ...report,
    ...(since.size ? [`other waves changed this domain since this wave read it; read these against the rules of this wave: ${[...since].map(([id, how]) => `${id} (${how})`).join(", ")}`] : [])]];
}

function show(domain: string, root: string | null, pack: string | null): Result {
  if (!match(DOMAIN, domain)) return [1, [`Domain \`${domain}\`: use lower-case letters, digits and hyphens`]];
  const file = where(domain, root, pack), fp = fingerprint(file);
  const out = [`Living spec: ${file}`, `Write in spec/spec.md: Domain: ${domain} · base: ${fp}`];
  if (fp === "new") return [0, [...out, "(none yet: every rule of this wave is ADDED)"]];
  const req = blocks(text(file)).get("Requirements") ?? [];
  out.push(`Rules (${req.filter(([r]) => r).length}); MODIFIED/REMOVED in spec/spec.md cite these ids:`);
  for (const [, ls] of req) out.push(...ls);
  return [0, out];
}

function main(): number {
  const ap = new Parser("living-spec.mjs", "Living spec (5.3, after OpenSpec): how the product behaves today, one file per domain.").subparsers("cmd");
  const m = ap.sub("merge", "merge the deltas of wave W into the living spec (wave close)").add("W").add("--dry-run", { action: "true" });
  const s = ap.sub("show", "print a domain's living spec for Phase A to read before code").add("domain");
  for (const p of [m, s]) {
    p.add("--root", { help: "repository root (default: the folder holding .wave/, else the current folder)" });
    p.add("--pack", { help: "pack folder (default for merge: discovery.md's `Pack:` line)" });
  }
  const a = ap.parse();
  const [code, lines] = a.cmd === "merge" ? merge(a.W, a.dry_run, a.root, a.pack) : show(a.domain, a.root, a.pack);
  (code ? eprint : print)(lines.join("\n"));
  return code;
}

run(main);
