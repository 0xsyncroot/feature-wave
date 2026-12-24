/** Token cost of a feature-wave by role, from Claude Code transcripts. */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { cut, die, fnmatch, HERE, isDir, isFile, ljust, match, print, resolve as realpath, rjust, round, run, sorted, str } from "./lib/py.js";

const DOC = `Token cost of a feature-wave by role, from Claude Code transcripts.

Usage: wave-cost.mjs [--line | --json] <session-id | transcript.jsonl> [...]
Reads ~/.claude/projects/*/<session-id>.jsonl (lead) and its subagents/*.jsonl + *.meta.json.
Prints, per role: agents, median/p90 turns, median/max peak context, cache-read, cache-write, output.
--line prints one line for a stage update: API-equivalent USD so far, agents, cache-read, output, big contexts.
Cost grows with context x turns; compare waves on cache-read and on the top agents.
USD is an API list-price estimate (policy.json), not the subscription meter; use it to compare runs.
`;

type Rates = [input: number, output: number, cacheRead: number];
const SKILL = path.dirname(HERE);
const load = (file: string): any => JSON.parse(fs.readFileSync(path.join(SKILL, file), "utf8"));
const ROLES: string[] = Object.keys(load("roles.json"));
const NOW = new Map<string, string>(Object.entries<any>(load("roles.json")).flatMap(([role, v]) => (v.was ?? []).map((old: string): [string, string] => [old, role]))); // names up to 6.5.1
// USD per 1M tokens: input, output, cache read. Cache write = 1.25 x input. Unknown model → opus row.
const RATES: Record<string, Rates> = load("policy.json").api_usd_per_million;

const price = (model: string | null | undefined): Rates => Object.entries(RATES).find(([name]) => (model || "").includes(name))?.[1] ?? RATES.opus!;

const MAGIC = /[*?[]/;
/** Files that match a pattern, in the order the folder gives them. */
function glob(pattern: string, dirsOnly = false): string[] {
  const dir = path.dirname(pattern), name = path.basename(pattern);
  const there = (file: string): string[] => (fs.lstatSync(file, { throwIfNoEntry: false }) ? [file] : []);
  if (!MAGIC.test(pattern)) return there(pattern);
  const found: string[] = [];
  for (const d of dir !== pattern && MAGIC.test(dir) ? glob(dir, true) : [dir]) {
    if (!MAGIC.test(name)) { found.push(...there(path.join(d, name))); continue; }
    for (const n of names(d)) if (fnmatch(n, name) && (!n.startsWith(".") || name.startsWith(".")) && (!dirsOnly || isDir(path.join(d, n)))) found.push(path.join(d, n));
  }
  return found;
}
function names(dir: string): string[] {
  let d: fs.Dir;
  try { d = fs.opendirSync(dir); } catch { return []; }
  const out: string[] = [];
  for (let e = d.readSync(); e; e = d.readSync()) out.push(e.name);
  d.closeSync();
  return out;
}

const resolve = (arg: string): string[] => (arg.endsWith(".jsonl") && isFile(arg) ? [arg] : glob(path.join(os.homedir(), ".claude", "projects", "*", `${arg}.jsonl`)));

interface Usage { usd: number; turns: number; write: number; read: number; out: number; peak: number; last: number }
interface Agent extends Usage { name: string }

/** Per assistant message id keep the largest usage seen (streamed lines repeat the id). */
function usage(file: string): Usage {
  const best = new Map<string, { input: number; write: number; read: number; out: number; model: string | null }>();
  for (const line of fs.readFileSync(file, "utf8").split(/\r\n?|\n/)) {
    if (!line.includes('"usage"')) continue;
    let d: any;
    try { d = JSON.parse(line); } catch { continue; }
    if (d.type !== "assistant") continue;
    const m = d.message || {}, u = m.usage || {};
    if (!m.id) continue;
    const row = { input: u.input_tokens || 0, write: u.cache_creation_input_tokens || 0, read: u.cache_read_input_tokens || 0, out: u.output_tokens || 0, model: m.model };
    if (!best.has(m.id) || row.out > best.get(m.id)!.out) best.set(m.id, row);
  }
  const all: Usage = { usd: 0, turns: best.size, write: 0, read: 0, out: 0, peak: 0, last: 0 };
  for (const r of best.values()) {
    const [pin, pout, pread] = price(r.model);
    all.usd += (r.input * pin + r.write * pin * 1.25 + r.read * pread + r.out * pout) / 1e6;
    all.write += r.write;
    all.read += r.read;
    all.out += r.out;
    all.last = r.input + r.write + r.read;
    all.peak = Math.max(all.peak, all.last);
  }
  return all;
}

function roleOf(meta: any): string {
  const said: string = meta.agentType || meta.subagent_type || "?", role = NOW.get(said) ?? said;
  if (ROLES.includes(role)) return role;
  if (role.startsWith("wave-") || role.startsWith("test-") || ["general-purpose", "fork", "Explore", "Plan"].includes(role)) return role;
  const name: string = (meta.name || role).toLowerCase(); // older transcripts stored the name as agentType
  for (const [key, r] of [["critic", "solution-architect"], ["audit", "qa-engineer"], ["qa", "wave-qa"]] as const) if (name.includes(key)) return r;
  if (ROLES.includes(name)) return name;
  if (match("r-|res", name)) return "general-purpose";
  return name.startsWith("b-") ? "software-engineer" : "unclassified";
}

/** Meta file of a subagent; null when it is not valid JSON in UTF-8. */
function readMeta(file: string): { meta: any } | null {
  const bytes = fs.readFileSync(file);
  try { return { meta: JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes)) }; } catch { return null; }
}

/** Sum that keeps the digits a plain sum of fractions loses (Neumaier). */
function sum(xs: number[]): number {
  let s = 0, c = 0;
  for (const x of xs) {
    const t = s + x;
    c += Math.abs(s) >= Math.abs(x) ? s - t + x : x - t + s;
    s = t;
  }
  return Number.isFinite(c) ? s + c : s;
}
const total = (group: Usage[], key: keyof Usage): number => sum(group.map((a) => a[key]));

const fixed = (n: number, digits: number): string => round(n, digits).toFixed(digits);
const fmt = (n: number): string => (n >= 1e9 ? `${fixed(n / 1e9, 2)}B` : n >= 1e6 ? `${fixed(n / 1e6, 1)}M` : `${fixed(n / 1e3, 0)}k`);
const dollars = (n: number): string => "$" + fixed(n, 0).replace(/\B(?=(\d{3})+$)/g, ",");
function median(xs: number[]): number {
  const s = sorted(xs), i = s.length >> 1;
  return s.length % 2 ? s[i]! : (s[i - 1]! + s[i]!) / 2;
}
/** A fraction in JSON as the earlier releases wrote it: 12.0, 1.5e-05. */
function float(x: number): string {
  const [m, e] = x.toExponential().split("e") as [string, string];
  const s = String(x);
  return x && (Number(e) < -4 || Number(e) >= 16) ? `${m}e${e[0]}${e.slice(1).padStart(2, "0")}` : s.includes(".") ? s : s + ".0";
}

function main(): void {
  const args = process.argv.slice(2);
  if (!args.length) die(DOC);
  let paths: string[] = [];
  for (const arg of args) {
    if (arg === "--line" || arg === "--json") continue;
    const matches = resolve(arg);
    if (!matches.length) die(`no transcript found: ${arg}`);
    paths.push(...matches.map(realpath));
  }
  paths = [...new Set(paths)];
  if (!paths.length) die("no transcript found; pass a session id or a .jsonl path");
  const lead: Usage = { usd: 0, turns: 0, write: 0, read: 0, out: 0, peak: 0, last: 0 };
  const agents = new Map<string, Agent[]>();
  for (const p of paths) {
    const u = usage(p);
    for (const k of ["usd", "turns", "write", "read", "out"] as const) lead[k] += u[k];
    lead.peak = Math.max(lead.peak, u.peak);
    lead.last = u.last;
    for (const metaPath of glob(p.slice(0, -".jsonl".length) + "/subagents/*.meta.json")) {
      const read = readMeta(metaPath);
      const jl = metaPath.slice(0, -".meta.json".length) + ".jsonl";
      if (!read || !isFile(jl)) continue;
      const { meta } = read;
      const a: Agent = { ...usage(jl), name: meta.name || cut(meta.description === undefined ? "" : meta.description, 0, 24) };
      const role = roleOf(meta);
      agents.set(role, [...(agents.get(role) ?? []), a]);
    }
  }

  const every = [...agents.values()].flat();
  const over = every.filter((a) => a.peak > 320_000).length; // agents compact at 300k
  const both = (key: keyof Usage): number => lead[key] + total(every, key);
  if (args.includes("--json")) {
    const roles = [...agents].map(([r, g]) => `${JSON.stringify(r)}: {"agents": ${g.length}, "turns": ${total(g, "turns")}, "usd": ${float(total(g, "usd"))}}`);
    print(`{"agents": ${every.length}, "usage_by_role": {${roles.join(", ")}}, "lead_peak": ${lead.peak}, "lead_last": ${lead.last}, ` +
      `"usd": ${float(both("usd"))}, "out": ${both("out")}, "read": ${both("read")}, "write": ${both("write")}, "turns": ${both("turns")}}`);
    return;
  }
  if (args.includes("--line")) {
    print(`cost so far ≈ ${dollars(both("usd"))} (API list price) · agents ${every.length} · cache-read ${fmt(both("read"))} · ` +
      `output ${fmt(both("out"))} · lead peak ${fmt(lead.peak)} · agents > 320k context: ${over}`);
    if (lead.last > 450_000) { // the lead compacts at 400k; above that compaction is not working
      print(`WARNING lead context ${fmt(lead.last)} > 450k: hand the lead to a new session at the next stage boundary (recovery.md)`);
    }
    return;
  }
  const row = (role: string, ...cells: unknown[]): void => print(ljust(role, 26) + cells.map((c, i) => rjust(str(c), [7, 15, 15, 12, 12, 9][i]!)).join(""));
  print(`transcripts: ${paths.length}`);
  row("role", "agents", "turns med/p90", "peak med/max", "cache-read", "cache-write", "output");
  row("lead", 1, lead.turns, fmt(lead.peak), fmt(lead.read), fmt(lead.write), fmt(lead.out));
  for (const role of [...ROLES.filter((r) => agents.has(r)), ...sorted([...agents.keys()].filter((r) => !ROLES.includes(r)))]) {
    const g = agents.get(role)!;
    const turns = sorted(g.map((a) => a.turns)), peaks = g.map((a) => a.peak);
    const p90 = turns[Math.max(0, Math.ceil(turns.length * 0.9) - 1)]; // nearest-rank
    row(role, g.length, `${fixed(median(turns), 0)}/${p90}`, `${fmt(median(peaks))}/${fmt(Math.max(...peaks))}`, fmt(total(g, "read")), fmt(total(g, "write")), fmt(total(g, "out")));
  }
  print(`subagent cache-read total: ${fmt(total(every, "read"))} (lead ${fmt(lead.read)})`);
  const top = sorted([...agents].flatMap(([role, g]) => g.map((a) => ({ role, a }))), (x) => -x.a.read).slice(0, 5);
  if (top.length) print("top agents by cache-read (name · role · turns · peak):");
  for (const { role, a } of top) print(`  ${rjust(fmt(a.read), 8)}  ${str(a.name)} · ${role} · ${a.turns} · ${fmt(a.peak)}`);
  print(`agents with peak context > 320k (compaction not working): ${over}`);
  print(`API-equivalent cost ≈ ${dollars(both("usd"))} (list price, not the subscription meter)`);
}

run(main);
