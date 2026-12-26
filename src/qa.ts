/** Test-run CLI for the acceptance-testing skill. Works on <repo>/.qa/<slug>/. */
import * as fs from "node:fs";
import * as path from "node:path";
import {
  cut, die, dumps as libDumps, escape, exists, Exit, finditer, Float, fnmatch, fullmatch, HERE, isDir, isFile, isoZ, len, listdir, ljust,
  lstrip, match, mkdirs, node, now, print, re, repr as libRepr, rjust, rstrip, run, search, sh, sha256, sorted, split, splitlines, strftime,
  strip, sub, writeText,
} from "./lib/py.js";
import { Parser, type Values } from "./lib/args.js";
import { existing } from "./screens.js";

const DOC = `Test-run CLI for the acceptance-testing skill. Works on <repo>/.qa/<slug>/.

  qa.mjs init    <slug> [--wave SLUG] [--base REV]    create .qa/<slug>/ (+ .qa/profile.yml, config, lib once per repo)
  qa.mjs lint    <slug> [--spec PATH] [--impl] [--ready]  validate testcases.yml + coverage gate (exit 1 on errors); writes testcases.md
                                                   a linked wave's plan ACs and behaviour-spec scenarios are checked automatically
  qa.mjs select  <slug> [--since REV] [--bug BUG-n] [--stage Sn]  TCs to re-run (confirmation + regression) + --grep
  qa.mjs start   <slug> --run RUN-ID [--build-id SHA256]  register a run BEFORE executing it (order, build, case versions)
  qa.mjs abort   <slug> --run RUN-ID --reason TEXT    a registered run that produced no results
  qa.mjs collect <slug> --run RUN-ID                  pw.json (+ manual.yml) -> runs/<id>/results.json
  qa.mjs status  <slug> [--json]                      cases, latest results per test point, open defects
  qa.mjs report  <slug> [--plan] [--embed] [--out F]  self-contained HTML test completion report

Options common to all: --root <repo root> (default: git toplevel, else cwd).
`;

const SKILL = path.dirname(path.dirname(path.resolve(process.argv[1]!)));
const TPL = path.join(SKILL, "templates");

/** relpath with "/": backslashes break report links and path matching. */
const rel = (p: string, from = "."): string => (path.relative(from, p) || ".").split(path.sep).join("/");
/** Joins without tidying the parts; an absolute part starts again. */
const join = (...parts: string[]): string =>
  parts.reduce((a, b) => (path.isAbsolute(b) ? b : a === "" || a.endsWith("/") || a.endsWith(path.sep) ? a + b : a + path.sep + b));

const KINDS = ["ac", "ask", "keep", "impact", "rule", "risk", "spec", "quality", "place"];
// rule = a project rule (CLAUDE.md, pack) as PR-n; spec = a business rule R-n of the wave's spec/spec.md (5.3).
// Before 5.3 project rules were R-n: such ids still load, with a warning, so earlier results stay valid.
const KIND_ID: Record<string, string> = {
  ac: String.raw`AC-\d+`, ask: String.raw`A-?\d+`, keep: String.raw`K-?\d+`, impact: String.raw`IMP-\d+`, rule: String.raw`PR-\d+`, risk: String.raw`RISK-\d+`,
  spec: String.raw`R-\d+[a-z]?`, quality: String.raw`Q-\d+`, place: String.raw`P-[a-z0-9][a-z0-9-]*`,
};
const TYPES = ["functional", "business-rule", "ui", "negative", "security", "data", "regression", "a11y", "compat", "exploratory"];
const TECHNIQUES = ["EP", "BVA", "decision-table", "state-transition", "use-case", "error-guessing", "checklist", "exploratory"];
const PRIORITIES = ["P0", "P1", "P2"];
const CASE_STATUS = ["draft", "ready", "obsolete"];
const EXPECT_KINDS = ["ui", "url", "net", "db", "audit", "console", "file", "visual", "exit", "stdout", "log"]; // exit/stdout/log: job and CLI surfaces
const BUG_OPEN = ["new", "open", "fixed", "retest", "reopened"];
const SEVERITIES = ["S1", "S2", "S3", "S4"];
const TC_ID = String.raw`^TC-[A-Z0-9]+-\d{3}$`;
const TC_IN_TEXT = String.raw`TC-[A-Z0-9]+-\d{3}`;
// Vague expected-result words; allowed only when the line also carries a quote or a number.
const VAGUE = re(String.raw`\b(đúng|bình thường|ok|works?|correctly|properly|as expected|đầy đủ|hợp lệ|fine|thành công|successfully|phù hợp|appropriate|tốt|nhanh|fast|quickly)\b`, "i");
const EXACT = re(String.raw`["“”'«»]|\d`);
const CHECK_STEP = re(String.raw`^\s*(check|verify|ensure|test|validate|confirm|kiểm tra|xác nhận|đảm bảo)\b`, "i"); // a step acts; the check goes in expected
const PLACEHOLDER_TC = re(String.raw`\bTBD\b|\?\?\?|\bTODO\b|<[a-z][^<>]*>|\.\.\.$`);
const ANSI = re(String.raw`\x1b\[[0-9;]*m`);

// ---------------------------------------------------------------- YAML
// testcases.yml, profile.yml, manual.yml and defect front matter were written for a YAML 1.1 reader: `yes` is a boolean,
// 010 is 8, 1:30 is 90, 2026-01-02 is a date. js-yaml gives the text of each value; the rules below give its meaning.

/** A date or a time stamp; one object per value, so it works as a key. */
class Moment {
  private static readonly all = new Map<string, Moment>();
  private constructor(readonly text: string, readonly code: string) {}
  static of(text: string, code: string): Moment {
    let m = Moment.all.get(code);
    if (!m) Moment.all.set(code, m = new Moment(text, code));
    return m;
  }
}
/** Bytes of a !!binary value. */
class Bytes { constructor(readonly data: Buffer) {} }
/** A pair of an !!omap or !!pairs value. */
class Two { constructor(readonly key: unknown, readonly value: unknown) {} }

interface Node { kind: "scalar" | "seq" | "map"; tag: string; /** where it starts */ at: number; text: string; items: Node[]; pairs: [Node, Node][]; done?: { value: unknown } }
const T = "tag:yaml.org,2002:";
const IMPLICIT: [string, RegExp][] = [
  ["bool", /^(?:yes|Yes|YES|no|No|NO|true|True|TRUE|false|False|FALSE|on|On|ON|off|Off|OFF)$/],
  ["float", /^(?:[-+]?(?:[0-9][0-9_]*)\.[0-9_]*(?:[eE][-+][0-9]+)?|\.[0-9][0-9_]*(?:[eE][-+][0-9]+)?|[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*|[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/],
  ["int", /^(?:[-+]?0b[0-1_]+|[-+]?0[0-7_]+|[-+]?(?:0|[1-9][0-9_]*)|[-+]?0x[0-9a-fA-F_]+|[-+]?[1-9][0-9_]*(?::[0-5]?[0-9])+)$/],
  ["merge", /^<<$/],
  ["null", /^(?:~|null|Null|NULL|)$/],
  ["timestamp", /^(?:[0-9]{4}-[0-9][0-9]-[0-9][0-9]|[0-9]{4}-[0-9][0-9]?-[0-9][0-9]?(?:[Tt]|[ \t]+)[0-9][0-9]?:[0-9][0-9]:[0-9][0-9](?:\.[0-9]*)?(?:[ \t]*(?:Z|[-+][0-9][0-9]?(?::[0-9][0-9])?))?)$/],
  ["value", /^=$/],
];
class YamlError extends Error { constructor(message: string, readonly at: number) { super(message); } }
const bad = (m: string, at = -1): never => { throw new YamlError(m, at); };

/** The parts of js-yaml used here. It splits the text into nodes; the listener sees each node when it ends. */
interface YamlState { kind: "scalar" | "sequence" | "mapping" | null; tag: string | null; anchor: string | null; result: unknown; position: number; anchorMap: Record<string, unknown> }
interface YamlLib {
  loadAll(text: string, each: (doc: unknown) => void, o: { schema: unknown; json: boolean; listener: (event: "open" | "close", s: YamlState) => void }): void;
  Schema: new (o: { explicit: unknown[] }) => unknown;
  Type: new (tag: string, o: { kind: string; construct: (v: unknown) => unknown }) => unknown;
}
const yaml = require("js-yaml") as YamlLib;
const TAGS = ["str", "int", "float", "bool", "null", "timestamp", "binary", "seq", "map", "set", "omap", "pairs", "merge", "value"];
const SCHEMA = new yaml.Schema({ explicit: ["scalar", "sequence", "mapping"].flatMap((kind) => TAGS.map((t) => new yaml.Type(T + t, { kind, construct: (v) => v }))) });

const WIDE = 100;
/** The value of a YAML text. An error ends the run and names the file and the line; `skipped` = lines of the file before the text. */
function yamlLoad(text: string, file: string, skipped = 0): unknown {
  const stop = (at: number, why: string): never => die(`${file}: not valid YAML at line ${text.slice(0, at).split("\n").length + skipped}: ${why}`);
  const odd = /[^\t\n\r\x20-\x7e\x85\xa0-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u.exec(text);
  if (odd) stop(odd.index, `special characters are not allowed: #x${odd[0].codePointAt(0)!.toString(16).padStart(4, "0")}`);
  try {
    const node = parseYaml(text);
    return node ? construct(node) : null;
  } catch (e) {
    if (e instanceof YamlError) return stop(e.at, e.message);
    const x = e as { name?: string; reason?: string; mark?: { position: number } };
    if (x.name !== "YAMLException") throw e;
    const at = x.mark?.position ?? 0;
    // A lone "-" as a value in brackets, [-] or {a: -}, is text.
    if (text[at] === "-" && /^-[,\]}]/.test(text.slice(at, at + 2))) return yamlLoad(`${text.slice(0, at)}'-'${text.slice(at + 1)}`, file, skipped);
    // Text in brackets that goes on in the next line may start at any column.
    const line = text.lastIndexOf("\n", at - 1) + 1;
    if (x.reason?.startsWith("missed comma") && line && at - line < WIDE && !text.slice(line, at).trim()) return yamlLoad(text.slice(0, line) + " ".repeat(WIDE) + text.slice(line), file, skipped);
    return stop(at, x.reason ?? String(e));
  }
}

const MARK = "\0node ";
/** The nodes of the one document in the text. js-yaml keeps maps in objects, which would turn keys into text and reorder
 * numbers, so every node goes in under a number of its own and the maps are read back from these. */
function parseYaml(text: string): Node | null {
  const nodes: Node[] = [];
  const opened: number[] = [];
  const start = (from: number): number => { const r = /(?:\s|#[^\n]*)*/y; r.lastIndex = from; r.exec(text); return r.lastIndex; };
  const leaf = (value: string, plain: boolean, tag: string | null, at: number): Node =>
    ({ kind: "scalar", text: value, items: [], pairs: [], at, tag: plain ? T + (IMPLICIT.find(([, r]) => r.test(value))?.[0] ?? "str") : tag ?? T + "str" });
  const of = (v: unknown, at: number): Node => {
    if (v === null || v === undefined || v === "null") return leaf("", true, null, at);
    if (typeof v === "string") return nodes[Number(v.slice(MARK.length))]!;
    if (Array.isArray(v)) return { kind: "seq", tag: T + "seq", text: "", items: v.map((x) => of(x, at)), pairs: [], at };
    return { kind: "map", tag: T + "map", text: "", items: [], pairs: Object.entries(v as object).map(([k, x]) => [of(k, at), of(x, at)]), at };
  };
  const listener = (event: "open" | "close", s: YamlState): void => {
    if (event === "open") { opened.push(s.position); return; }
    const from = opened.pop()!;
    if (typeof s.result === "string" && s.result.startsWith(MARK)) return; // a node seen before, or an alias
    const tag = s.tag === "?" || s.tag === "!" ? null : s.tag;
    let node: Node;
    if (s.kind === "scalar") {
      let value = s.result as string;
      // A | or > block whose last line is the end of the text has no line end there.
      if (s.position >= text.length && value.endsWith("\n") && /[^\n ][^\n]*$/.test(text) && /^(?:\s|#[^\n]*\n|[!&]\S*\s)*[|>]/.test(text.slice(from))) value = value.slice(0, -1);
      node = leaf(value, s.tag === "?" || s.tag === "!", tag, start(from));
    } else if (s.kind === null) {
      if (tag === null || s.result !== null) return;
      node = leaf("", false, tag, start(from));
    } else {
      node = of(s.result, start(from));
      if (tag) node.tag = tag;
    }
    nodes.push(node);
    s.result = MARK + (nodes.length - 1);
    if (s.anchor !== null) s.anchorMap[s.anchor] = s.result;
  };
  const docs: unknown[] = [];
  yaml.loadAll(text, (d) => docs.push(d), { schema: SCHEMA, json: true, listener });
  if (docs.length > 1) throw new YamlError("expected a single document", text.length);
  return docs.length ? of(docs[0], 0) : null;
}

/** Merge keys: the pairs of the merged maps come first, so the own pairs win. */
function flatten(n: Node): void {
  const merge: [Node, Node][] = [];
  const own: [Node, Node][] = [];
  for (const [k, v] of n.pairs) {
    if (k.tag === T + "merge") {
      if (v.kind === "scalar") bad("expected a mapping or list of mappings for merging, but found scalar");
      const from = v.kind === "map" ? [v] : [...v.items].reverse();
      for (const m of v.items) if (m.kind !== "map") bad(`expected a mapping for merging, but found ${m.kind === "seq" ? "sequence" : "scalar"}`);
      for (const m of from) { flatten(m); merge.push(...m.pairs); }
      continue;
    }
    if (k.tag === T + "value") k.tag = T + "str";
    own.push([k, v]);
  }
  n.pairs = [...merge, ...own];
}

function construct(n: Node): unknown {
  try { return build(n); }
  catch (e) { if (e instanceof YamlError && e.at < 0) throw new YamlError(e.message, n.at); throw e; }
}
function build(n: Node): unknown {
  if (n.done) return n.done.value;
  const set = <X>(value: X): X => { n.done = { value }; return value; };
  const text = (): string => {
    if (n.kind === "map") for (const [k, v] of n.pairs) if (k.tag === T + "value" && v.kind === "scalar") return v.text;
    return n.kind === "scalar" ? n.text : bad(`expected a scalar node, but found ${n.kind === "map" ? "mapping" : "sequence"}`);
  };
  const pairs = (): [unknown, unknown][] => {
    if (n.kind !== "map") bad(`expected a mapping node, but found ${n.kind === "seq" ? "sequence" : "scalar"}`);
    flatten(n);
    return n.pairs.map(([k, v]) => {
      const key = construct(k);
      if (Array.isArray(key) || key instanceof Map || key instanceof Set) bad("found unhashable key");
      return [key, construct(v)];
    });
  };
  switch (n.tag.startsWith(T) ? n.tag.slice(T.length) : "") {
    case "str": return set(text());
    case "null": text(); return set(null);
    case "bool": { const v = text().toLowerCase(); return set(/^(yes|true|on)$/.test(v) ? true : /^(no|false|off)$/.test(v) ? false : bad(`not a boolean: ${v}`)); }
    case "int": return set(yamlInt(text()));
    case "float": return set(yamlFloat(text()));
    case "timestamp": return set(yamlTime(text()));
    case "binary": return set(new Bytes(Buffer.from(text(), "base64")));
    case "seq": {
      if (n.kind !== "seq") bad("expected a sequence node");
      const out = set<unknown[]>([]);
      for (const x of n.items) out.push(construct(x));
      return out;
    }
    case "map": {
      const out = set(new Map<unknown, unknown>());
      for (const [k, v] of pairs()) out.set(k, v);
      return out;
    }
    case "set": return set(new Set(pairs().map(([k]) => k)));
    case "omap": case "pairs":
      if (n.kind !== "seq" || n.items.some((x) => x.kind !== "map" || x.pairs.length !== 1)) bad("expected a list of single pairs");
      return set(n.items.map((x) => new Two(construct(x.pairs[0]![0]), construct(x.pairs[0]![1]))));
    default: return bad(`could not determine a constructor for the tag '${n.tag}'`);
  }
}
const whole = (n: bigint): number | bigint => (Number.isSafeInteger(Number(n)) ? Number(n) : n);
function yamlInt(source: string): number | bigint {
  let v = source.replace(/_/g, "");
  const minus = v[0] === "-";
  if (/^[-+]/.test(v)) v = v.slice(1);
  let n: bigint;
  if (/^0b[01]+$/.test(v) || /^0x[0-9a-f]+$/i.test(v)) n = BigInt(v);
  else if (/^0[0-7]+$/.test(v)) n = BigInt("0o" + v);
  else if (/^\d+(:\d+)*$/.test(v) && !/^0\d/.test(v)) n = v.split(":").reduce((a, d) => a * 60n + BigInt(d), 0n);
  else return bad(`not an integer: ${source}`);
  return whole(minus ? -n : n);
}
function yamlFloat(source: string): Float {
  let v = source.replace(/_/g, "").toLowerCase();
  const sign = v[0] === "-" ? -1 : 1;
  if (/^[-+]/.test(v)) v = v.slice(1);
  if (v === ".inf") return new Float(sign * Infinity);
  if (v === ".nan") return new Float(NaN);
  let n = 0;
  if (v.includes(":")) v.split(":").reverse().forEach((d, i) => { n += Number(d) * 60 ** i; });
  else n = Number(v);
  if (!v || Number.isNaN(n)) bad(`not a number: ${source}`);
  return new Float(sign * n);
}
function yamlTime(s: string): Moment {
  const m = /^(\d{4})-(\d\d?)-(\d\d?)(?:(?:[Tt]|[ \t]+)(\d\d?):(\d\d):(\d\d)(?:\.(\d*))?(?:[ \t]*(Z|([-+])(\d\d?)(?::(\d\d))?))?)?$/.exec(s) ?? bad(`not a date: ${s}`);
  const [y, mo, d, h, mi, sec] = m.slice(1, 7).map(Number) as [number, number, number, number, number, number];
  const p = (n: number, w = 2): string => String(n).padStart(w, "0");
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(2000 + (y % 400), mo, 0)).getUTCDate()) bad(`day is out of range for month: ${s}`);
  const date = `${p(y, 4)}-${p(mo)}-${p(d)}`;
  if (m[4] === undefined) return Moment.of(date, `datetime.date(${y}, ${mo}, ${d})`);
  if (h > 23 || mi > 59 || sec > 59) bad(`hour must be in 0..23, minute and second in 0..59: ${s}`);
  const us = Number((m[7] ?? "").slice(0, 6).padEnd(6, "0"));
  let zone = "", code = "";
  if (m[8]) {
    const min = m[9] ? (m[9] === "-" ? -1 : 1) * (Number(m[10]) * 60 + Number(m[11] ?? 0)) : 0;
    if (Math.abs(min) >= 1440) bad(`offset must be less than a day: ${s}`);
    const a = Math.abs(min);
    zone = `${min < 0 ? "-" : "+"}${p(Math.floor(a / 60))}:${p(a % 60)}`;
    const days = Math.floor(min / 1440), rest = (min - days * 1440) * 60;
    code = `, tzinfo=datetime.timezone${min === 0 ? ".utc" : `(datetime.timedelta(${[days ? `days=${days}` : "", rest ? `seconds=${rest}` : ""].filter(Boolean).join(", ")}))`}`;
  }
  return Moment.of(`${date} ${p(h)}:${p(mi)}:${p(sec)}${us ? "." + p(us, 6) : ""}${zone}`,
    `datetime.datetime(${[y, mo, d, h, mi, ...(sec || us ? [sec] : []), ...(us ? [us] : [])].join(", ")}${code})`);
}

// ---------------------------------------------------------------- values
// Test cases are written by people, so a field may hold any type. These helpers give every type one meaning and stop on
// a value that has none, instead of letting JavaScript turn it into text.

/** A map from YAML or JSON; keys keep their order and their type. */
type Dict = Map<unknown, any>;
/** An error a caller may expect: a bad value, a missing key, a wrong type, a value without fields. */
class Fault extends Error { constructor(readonly kind: "value" | "key" | "type" | "attr", message: string) { super(message); } }
const isFault = (e: unknown, ...kinds: Fault["kind"][]): e is Fault => e instanceof Fault && kinds.includes(e.kind);
const isOs = (e: unknown): boolean => e instanceof Error && typeof (e as NodeJS.ErrnoException).errno === "number";
const typeName = (v: unknown): string => v === null || v === undefined ? "NoneType" : typeof v === "string" ? "str" : typeof v === "boolean" ? "bool"
  : typeof v === "number" || typeof v === "bigint" ? "int" : v instanceof Float ? "float" : Array.isArray(v) ? "list" : v instanceof Map ? "dict" : v instanceof Set ? "set"
  : v instanceof Moment ? (v.code.startsWith("datetime.datetime") ? "datetime" : "date") : v instanceof Bytes ? "bytes" : v instanceof Two ? "tuple" : typeof v;

/** Empty text, 0, an empty list or map, false and null count as "no". */
function yes(v: unknown): boolean {
  if (Array.isArray(v)) return v.length > 0;
  if (v instanceof Map || v instanceof Set) return v.size > 0;
  if (v instanceof Float) return v.v !== 0;
  if (v instanceof Bytes) return v.data.length > 0;
  return Boolean(v);
}
/** The first value that is not empty, else the last one. */
const or = (...vs: unknown[]): any => vs.find(yes) ?? vs[vs.length - 1];
/** The value, or `other` when the key is absent (a null value stays null). */
const get = (d: Dict, key: unknown, other: unknown = null): any => (dict(d).has(key) ? d.get(key) ?? null : other);
/** The value of a key that must be there. */
function item(d: unknown, key: string): any {
  if (d instanceof Map) { if (d.has(key)) return d.get(key); throw new Fault("key", libRepr(key)); }
  if (Array.isArray(d)) throw new Fault("type", "list indices must be integers or slices, not str");
  if (typeof d === "string") throw new Fault("type", "string indices must be integers, not 'str'");
  throw new Fault("type", `'${typeName(d)}' object is not subscriptable`);
}
function dict(v: unknown): Dict {
  if (v instanceof Map) return v;
  throw new Fault("attr", `'${typeName(v)}' object has no attribute 'get'`);
}
/** The items of a list, the keys of a map, the characters of a text. */
function each(v: unknown): any[] {
  if (Array.isArray(v)) return v;
  if (v instanceof Map) return [...v.keys()];
  if (typeof v === "string" || v instanceof Set) return [...v];
  throw new Fault("type", `'${typeName(v)}' object is not iterable`);
}
const list = (d: Dict, key: unknown): any[] => each(or(get(d, key), []));
/** A field that holds a list, a map or a text contains x. */
function has(all: unknown, x: unknown): boolean {
  if (typeof all === "string") return all.includes(str(x));
  return all instanceof Map ? all.has(hash(x)) : each(all).includes(x);
}
const covers = (c: Dict, id: unknown): boolean => has(or(get(c, "covers"), []), id);
function str(v: unknown): string {
  if (typeof v === "string") return v;
  throw new Fault("type", `expected a text, not ${typeName(v)}`);
}
/** A value that may be a key or a member of a set. */
function hash<X>(v: X): X {
  if (Array.isArray(v) || v instanceof Map || v instanceof Set) throw new Fault("type", `unhashable type: '${typeName(v)}'`);
  return v;
}
const setOf = (vs: Iterable<unknown>): Set<any> => new Set([...vs].map((v) => hash(v ?? null)));
const joined = (sep: string, vs: Iterable<unknown>): string => [...vs].map(str).join(sep);
/** Sorted; values of different kinds stand apart, so a missing or mistyped value never stops the run. */
function order(vs: Iterable<any>): any[] {
  const kind = (v: unknown): string => (["int", "float", "bool"].includes(typeName(v)) ? "number" : typeName(v));
  const groups = new Map<string, any[]>();
  for (const v of vs) groups.set(kind(v), [...(groups.get(kind(v)) ?? []), v]);
  return [...groups.keys()].sort().flatMap((k) => (["NoneType", "dict"].includes(k) ? groups.get(k)! : sorted(groups.get(k)!, (v) => (v instanceof Float ? v.v : v instanceof Moment ? v.text : v))));
}
const isInt = (v: unknown): boolean => typeof v === "number" || typeof v === "bigint" || typeof v === "boolean";
function num(v: unknown): number {
  if (v instanceof Float) return v.v;
  if (isInt(v)) return Number(v);
  throw new Fault("type", `expected a number, not ${typeName(v)}`);
}
const plus = (a: unknown, b: unknown): number | Float => (a instanceof Float || b instanceof Float ? new Float(num(a) + num(b)) : num(a) + num(b));
const div = (a: unknown, b: number): number | Float => (a instanceof Float ? new Float(Math.floor(a.v / b)) : Math.floor(num(a) / b));

function float(x: number): string {
  if (Number.isNaN(x)) return "nan";
  if (!Number.isFinite(x)) return x < 0 ? "-inf" : "inf";
  if (Object.is(x, -0)) return "-0.0";
  const [m, e] = x.toExponential().split("e") as [string, string];
  const n = Number(e);
  if (n < -4 || n >= 16) return `${m}e${n < 0 ? "-" : "+"}${String(Math.abs(n)).padStart(2, "0")}`;
  const s = String(x);
  return s.includes(".") ? s : s + ".0";
}
/** A value inside a list or map. */
function repr(v: unknown): string {
  if (v instanceof Float) return float(v.v);
  if (v instanceof Moment) return v.code;
  if (v instanceof Two) return `(${repr(v.key)}, ${repr(v.value)})`;
  if (v instanceof Bytes) return "b" + libRepr(v.data.toString("latin1")).replace(/[\x80-\xff]/g, (c) => "\\x" + c.charCodeAt(0).toString(16));
  if (typeof v === "bigint") return String(v);
  if (Array.isArray(v)) return `[${v.map(repr).join(", ")}]`;
  if (v instanceof Set) return v.size ? `{${[...v].map(repr).join(", ")}}` : "set()";
  if (v instanceof Map) return `{${[...v].map(([k, x]) => `${repr(k)}: ${repr(x)}`).join(", ")}}`;
  return libRepr(v);
}
/** A value as text. */
const txt = (v: unknown): string => (typeof v === "string" ? v : v instanceof Moment ? v.text : repr(v));
const choices = (vs: readonly string[]): string => `(${vs.map(libRepr).join(", ")})`;
/** Padded to n: numbers to the right, text to the left; a date reads n as its own format. */
const pad = (v: unknown, n: number): string => (v instanceof Moment ? String(n) : v instanceof Float || isInt(v) ? rjust(typeof v === "boolean" ? String(Number(v)) : txt(v), n) : ljust(str(v), n));

// ---------------------------------------------------------------- JSON and files

interface JsonStyle { indent?: number; ascii?: boolean; sort?: boolean; /** write a date as its text instead of stopping */ dates?: boolean }
/** JSON as earlier releases wrote it: results and hashes made by them must stay valid. */
function encode(v: unknown, o: JsonStyle, out: string[], indent = "\n"): void {
  const text = (s: string): string => libDumps(s, { ascii: o.ascii ?? true });
  const inner = indent + " ".repeat(o.indent ?? 0);
  const block = (open: string, close: string, parts: (() => void)[]): void => {
    out.push(open);
    parts.forEach((p, i) => { out.push(i ? (o.indent ? "," : ", ") : "", o.indent ? inner : ""); p(); });
    out.push(o.indent && parts.length ? indent : "", close);
  };
  if (v === null || v === undefined) out.push("null");
  else if (typeof v === "string") out.push(text(v));
  else if (isInt(v)) out.push(String(v));
  else if (v instanceof Float) out.push(Number.isFinite(v.v) ? float(v.v) : Number.isNaN(v.v) ? "NaN" : v.v < 0 ? "-Infinity" : "Infinity");
  else if (Array.isArray(v)) block("[", "]", v.map((x) => () => encode(x, o, out, inner)));
  else if (v instanceof Two) encode([v.key, v.value], o, out, indent);
  else if (v instanceof Map) {
    const keys = o.sort ? order(v.keys()) : [...v.keys()];
    block("{", "}", keys.map((k) => () => {
      if (k !== null && typeof k !== "string" && !isInt(k) && !(k instanceof Float)) throw new Fault("type", `keys must be str, int, float, bool or None, not ${typeName(k)}`);
      const name: string[] = [];
      encode(k, o, name);
      out.push(typeof k === "string" ? name[0]! : `"${name[0]}"`, ": ");
      encode(v.get(k), o, out, inner);
    }));
  } else if (o.dates) out.push(text(txt(v)));
  else throw new Fault("type", `Object of type ${typeName(v)} is not JSON serializable`);
}
function dumps(v: unknown, o: JsonStyle = {}): string {
  const out: string[] = [];
  encode(v, o, out);
  return out.join("");
}

/** JSON text to values; whole numbers and fractions stay apart. */
function parseJson(s: string): any {
  let i = 0;
  const fail = (m: string, at: number): never => {
    const before = s.slice(0, at);
    throw new Fault("value", `${m}: line ${before.split("\n").length} column ${len(before.slice(before.lastIndexOf("\n") + 1)) + 1} (char ${len(before)})`);
  };
  const space = (): void => { while (i < s.length && " \t\n\r".includes(s[i]!)) i++; };
  const text = (): string => {
    const open = i++;
    let out = "";
    for (;;) {
      if (i >= s.length) fail("Unterminated string starting at", open);
      const c = s[i]!;
      if (c === '"') { i++; return out; }
      if (c < " ") fail("Invalid control character at", i);
      if (c !== "\\") { out += c; i++; continue; }
      const e = s[i + 1];
      if (e === undefined) fail("Unterminated string starting at", open);
      if (e === "u") {
        const hex = s.slice(i + 2, i + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hex) || i + 6 >= s.length) fail("Invalid \\uXXXX escape", i + 1);
        out += String.fromCharCode(parseInt(hex, 16));
        i += 6;
        continue;
      }
      const k = '"\\/bfnrt'.indexOf(e!);
      if (k < 0) fail("Invalid \\escape: ", i);
      out += '"\\/\b\f\n\r\t'[k];
      i += 2;
    }
  };
  const value = (): any => {
    const c = s[i];
    if (c === '"') return text();
    if (c === "{") {
      const out: Dict = new Map();
      i++; space();
      if (s[i] === "}") { i++; return out; }
      for (;;) {
        if (s[i] !== '"') fail("Expecting property name enclosed in double quotes", i);
        const k = text();
        space();
        if (s[i] !== ":") fail("Expecting ':' delimiter", i);
        i++; space();
        out.set(k, value());
        space();
        if (s[i] === "}") { i++; return out; }
        if (s[i] !== ",") fail("Expecting ',' delimiter", i);
        i++; space();
      }
    }
    if (c === "[") {
      const out: any[] = [];
      i++; space();
      if (s[i] === "]") { i++; return out; }
      for (;;) {
        out.push(value());
        space();
        if (s[i] === "]") { i++; return out; }
        if (s[i] !== ",") fail("Expecting ',' delimiter", i);
        i++; space();
      }
    }
    const word = /(?:null|true|false|NaN|-?Infinity)|(-?(?:0|[1-9][0-9]*))(\.[0-9]+)?([eE][-+]?[0-9]+)?/y;
    word.lastIndex = i;
    const m = word.exec(s) ?? fail("Expecting value", i);
    i += m[0].length;
    if (m[1] !== undefined) return m[2] || m[3] ? new Float(Number(m[0])) : whole(BigInt(m[0]));
    return m[0] === "null" ? null : m[0] === "true" ? true : m[0] === "false" ? false : new Float(Number(m[0]));
  };
  if (s.startsWith("\ufeff")) fail("Unexpected UTF-8 BOM (decode using utf-8-sig)", 0);
  space();
  const out = value();
  space();
  if (i < s.length) fail("Extra data", i);
  return out;
}

/** Text of a file with "\n" line ends. With `bom` a byte order mark is dropped, else it stays in the text. */
function read(file: string, bom = false): string {
  const raw = fs.readFileSync(file);
  let s: string;
  try { s = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(raw); }
  catch {
    let n = 0; // the first byte that does not belong
    for (const c of raw.toString("utf8")) {
      if (c === "\ufffd" && !raw.subarray(n, n + 3).equals(Buffer.from("\ufffd"))) break;
      n += Buffer.byteLength(c);
    }
    const b = raw[n] ?? 0, want = b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : 2;
    const why = b < 0xc2 || b > 0xf4 ? "invalid start byte" : n + want > raw.length && raw.subarray(n + 1).every((x) => x >> 6 === 2) ? "unexpected end of data" : "invalid continuation byte";
    throw new Fault("value", `'utf-8' codec can't decode byte 0x${b.toString(16).padStart(2, "0")} in position ${n}: ${why}`);
  }
  if (bom) s = s.replace(/^\ufeff/, "");
  return s.replace(/\r\n?/g, "\n");
}
/** Lines with their "\n". */
const linesOf = (file: string): string[] => read(file).match(/[^\n]*\n|[^\n]+$/g) ?? [];

// ---------------------------------------------------------------- helpers

function git(root: string, ...args: string[]): string {
  const r = sh("git", ["-C", root, ...args]);
  if (r.missing) throw new Error("git is not installed or not on PATH");
  return r.code === 0 ? strip(r.stdout) : "";
}

const repoRoot = (arg: string | null): string => (arg ? path.resolve(arg) : git(process.cwd(), "rev-parse", "--show-toplevel") || process.cwd());

const stamp = (): string => strftime("%Y-%m-%dT%H:%M:%S.%fZ", now(), true);

/** Seconds since 1970 of an ISO time; without a zone it is local time. null when it is not a time. */
function parseTime(s: unknown): number | null {
  const m = /^(\d{4})(-?)(\d\d)\2(\d\d)(?:[^](\d\d)(?::?(\d\d)(?::?(\d\d)(?:[.,](\d+))?)?)?(?:([-+])(\d\d):?(\d\d)?(?::?(\d\d))?(?:\.\d+)?)?)?$/u.exec(txt(s).replaceAll("Z", "+00:00"));
  if (!m) return null;
  const [y, mo, d, h, mi, sec] = [1, 3, 4, 5, 6, 7].map((i) => Number(m[i] ?? 0)) as [number, number, number, number, number, number];
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(2000 + (y % 400), mo, 0)).getUTCDate() || h > 23 || mi > 59 || sec > 59) return null;
  const at = m[9] ? Date.UTC(y, mo - 1, d, h, mi, sec) / 1000 - (m[9] === "-" ? -1 : 1) * (Number(m[10]) * 3600 + Number(m[11] ?? 0) * 60 + Number(m[12] ?? 0))
    : new Date(y, mo - 1, d, h, mi, sec).getTime() / 1000;
  return (at * 1e6 + Number((m[8] ?? "").slice(0, 6).padEnd(6, "0"))) / 1e6;
}

const sha256File = (file: string): string => sha256(fs.readFileSync(file));
/** Time of the last change, in seconds. */
function mtime(file: string): number {
  const ns = fs.statSync(file, { bigint: true }).mtimeNs;
  return Number(ns / 1_000_000_000n) + 1e-9 * Number(ns % 1_000_000_000n);
}

/** The version of a test case a result was produced for: steps, oracle, scope and what it claims to cover. Changing steps, expected
 * results, viewports, data, role or surface makes earlier results stale (no healing of expected results after the run). */
function caseSig(c: Dict): string {
  const keys = ["steps", "expected", "viewports", "data", "role", "surface", "covers", "type", "priority"];
  return sha256(dumps(new Map(keys.map((k) => [k, get(c, k)])), { sort: true, ascii: false, dates: true })).slice(0, 16);
}

function loadJson(file: string): any {
  try { return or(parseJson(read(file, true)), new Map()); }
  catch (e) { if (isOs(e) || isFault(e, "value")) return new Map(); throw e; }
}

function loadYaml(file: string, other: unknown): any {
  if (!isFile(file)) return other;
  let text: string;
  try { text = read(file, true); } catch (e) { if (isFault(e, "value")) die(`${file}: ${e.message}`); throw e; }
  return or(yamlLoad(text, file), other);
}

/** Paths of one test run (.qa/<slug>). */
class Run {
  readonly qa: string;
  readonly dir: string;
  readonly casesPath: string;
  upto: string | null = null; // status --upto RUN: the verdict as of that run (later runs ignored)

  constructor(readonly root: string, readonly slug: string) {
    if (!match(String.raw`^[a-z0-9][a-z0-9-]{1,48}$`, slug)) die(`bad slug "${slug}": use kebab-case, 2-49 chars`);
    this.qa = join(root, ".qa");
    this.dir = join(this.qa, slug);
    this.casesPath = join(this.dir, "testcases.yml");
  }

  need(): this {
    if (!isFile(this.casesPath)) die(`${this.casesPath} missing — run: qa.mjs init ${this.slug}`);
    return this;
  }

  doc(): Dict {
    const d = dict(loadYaml(this.casesPath, new Map()));
    for (const k of ["basis", "cases"]) if (!d.has(k)) d.set(k, []);
    return d;
  }

  profile(): Dict { return dict(loadYaml(join(this.qa, "profile.yml"), new Map())); }

  /** Everything in runs/. */
  entries(): string[] { const rd = join(this.dir, "runs"); return isDir(rd) ? listdir(rd) : []; }

  runIds(): string[] {
    const rd = join(this.dir, "runs");
    if (!isDir(rd)) return [];
    // Registration order (qa.mjs start, before the run executes), not collection order: collecting an
    // older run late must not hide a newer failure. Unregistered (pre-5.2) runs come first, by collection time.
    const key = (r: string): unknown => {
      const seq = get(this.meta(r), "seq", get(loadJson(join(rd, r, "results.json")), "seq"));
      return isInt(seq) ? [1, Number(seq), r] : [0, mtime(join(rd, r, "results.json")), r];
    };
    const runs = sorted(this.entries().filter((r) => isFile(join(rd, r, "results.json"))), key);
    if (!this.upto) return runs;
    if (!runs.includes(this.upto)) die(`--upto ${this.upto}: no collected run with that id`);
    return runs.slice(0, runs.indexOf(this.upto) + 1);
  }

  /** Registered runs never collected (and not aborted): a failing run cannot be dropped by not collecting it. */
  pending(): string[] {
    const rd = join(this.dir, "runs");
    return sorted(this.entries().filter((r) => isFile(join(rd, r, "run.json")) && !isFile(join(rd, r, "results.json")) && !yes(get(this.meta(r), "aborted"))));
  }

  meta(runId: string): any { return loadJson(join(this.dir, "runs", runId, "run.json")); }

  results(runId: string): any { return parseJson(read(join(this.dir, "runs", runId, "results.json"))); }

  bugs(): Dict[] {
    const out: Dict[] = [];
    const dd = join(this.dir, "defects");
    if (!isDir(dd)) return out;
    for (const name of sorted(listdir(dd))) {
      if (!match(String.raw`^BUG-\d+\.md$`, name)) continue;
      const file = join(dd, name);
      const text = read(file, true);
      const m = match(String.raw`^---\n(.*?)\n---\n?(.*)$`, text, "s");
      const meta = dict(or(m ? yamlLoad(m[1]!, file, 1) : null, new Map()));
      if (!SEVERITIES.includes(get(meta, "severity")) || !yes(get(meta, "status"))) die(`${name}: front matter needs severity S1-S4 and a status (templates/defect.md)`);
      if (!meta.has("id")) meta.set("id", name.slice(0, -3));
      meta.set("_body", m ? m[2] : text);
      meta.set("_path", rel(file, this.dir));
      out.push(meta);
    }
    return out;
  }
}

const isReady = (c: Dict): boolean => get(c, "status") === "ready";
const casesOf = (doc: Dict): any[] => each(item(doc, "cases"));
const basisOf = (doc: Dict): any[] => each(item(doc, "basis"));
const liveCases = (doc: Dict): Dict[] => casesOf(doc).filter((c) => get(c, "status") !== "obsolete");
/** Case ID → version, for the live cases that have an ID. */
const signatures = (doc: Dict): Dict => new Map(liveCases(doc).filter((c) => yes(get(c, "id"))).map((c) => [hash(item(c, "id")), caseSig(c)]));

/** Latest rows per test point (TC × viewport), as TC → viewport → rows, across runs in registration order. A row produced for an
 * older version of the case (caseSig) is marked stale. */
function points(run: Run, doc: Dict): Map<unknown, Map<unknown, Dict[]>> {
  const cur: Dict = new Map(casesOf(doc).map((c) => [hash(get(c, "id")), caseSig(c)]));
  const pts = new Map<unknown, Map<unknown, Dict[]>>();
  for (const rid of run.runIds()) {
    const res = run.results(rid);
    const sigs = or(get(res, "cases"), new Map());
    const seen = new Set<Dict[]>();
    for (const row of each(get(res, "results", []))) {
      const r: Dict = new Map(dict(row));
      r.set("run", rid);
      const tc = hash(item(r, "tc")), vp = hash(or(get(r, "viewport"), "default"));
      if (yes(sigs) && get(sigs, tc) !== get(cur, tc)) r.set("stale", true);
      if (!pts.has(tc)) pts.set(tc, new Map());
      const byVp = pts.get(tc)!;
      if (!byVp.has(vp) || !seen.has(byVp.get(vp)!)) { byVp.set(vp, []); seen.add(byVp.get(vp)!); }
      byVp.get(vp)!.push(r);
    }
  }
  return pts;
}

function combinePoints(sts: string[]): string {
  for (const k of ["fail", "flaky", "blocked", "stale", "none", "skipped"]) if (sts.includes(k)) return k;
  return sts.length ? "pass" : "none";
}

interface Effective { status: string; run: string | null; rows: Dict[]; missing: unknown[] }
type Results = Map<unknown, Effective>;
const statusOf = (eff: Results, id: unknown): string | null => eff.get(hash(id))?.status ?? null;
const rowsOf = (eff: Results, id: unknown): Dict[] => eff.get(hash(id))?.rows ?? [];

/** Result per TC from its test points. A TC that lists viewports passes
 * only when every listed viewport passed in the latest run that covered it (Azure Test Plans: test points). */
function effective(run: Run, doc: Dict): Results {
  const want = new Map<unknown, unknown[]>(casesOf(doc).map((c) => [hash(get(c, "id")), list(c, "viewports")]));
  const by = points(run, doc);
  const place = new Map<unknown, number>(run.runIds().map((r, i) => [r, i]));
  const last = (rows: Dict[]): string | null => rows.reduce<string | null>((a, r) => (a === null || place.get(r.get("run"))! > place.get(a)! ? r.get("run") : a), null);
  const eff: Results = new Map();
  for (const [tc, vps] of by) {
    const latest = last([...vps.values()].flat());
    const listed = want.get(tc) ?? [];
    // no listed viewports: the points of the latest run that covered this TC (5.1 rule)
    const need = listed.length ? listed : [...vps].filter(([, rs]) => rs.some((r) => r.get("run") === latest)).map(([vp]) => vp);
    let sts: string[] = [];
    const rows: Dict[] = [], missing: unknown[] = [];
    for (const vp of need) {
      const rs = vps.get(hash(vp));
      if (!rs?.length) { sts.push("none"); missing.push(vp); continue; }
      rows.push(...rs);
      const st = combine(rs.map((r) => item(r, "status")));
      sts.push(rs.some((r) => yes(get(r, "stale"))) && st === "pass" ? "stale" : st);
    }
    if (!listed.length && sts.length > 1 && sts.includes("pass")) sts = sts.filter((x) => x !== "skipped"); // undeclared viewports: a project that skipped the TC is not a result
    for (const [vp, rs] of vps) { // a failure seen in the latest run is a failure, listed viewport or not
      if (!need.includes(vp) && rs.some((r) => r.get("run") === latest && ["fail", "flaky"].includes(item(r, "status")))) { sts.push("fail"); rows.push(...rs); }
    }
    eff.set(tc, { status: combinePoints(sts), run: last(rows), rows, missing });
  }
  return eff;
}

/** A blocked row that says what was tried (actual), what is missing (needs) and shows the attempt (an evidence file). */
function cannotRunRow(run: Run, r: Dict): boolean {
  const said = (k: string): boolean => Boolean(strip(txt(get(r, k, ""))));
  return item(r, "status") === "blocked" && said("needs") && (said("actual") || said("error")) && list(r, "evidence").some((e) => isFile(join(run.dir, str(e))));
}
/** Cases this environment cannot run. A case that failed the last time it did run is not one: the failure stays open. */
function cannotRun(run: Run, doc: Dict, eff: Results): Dict[] {
  const ran = new Map<unknown, string>(), out: Dict[] = [];
  for (const rid of run.runIds()) for (const r of each(get(run.results(rid), "results", []))) if (["pass", "fail", "flaky"].includes(item(r, "status"))) ran.set(hash(item(r, "tc")), item(r, "status"));
  for (const c of casesOf(doc).filter(isReady)) {
    const id = item(c, "id"), held = rowsOf(eff, id).filter((r) => item(r, "status") === "blocked");
    if (statusOf(eff, id) !== "blocked" || !held.length || !held.every((r) => cannotRunRow(run, r)) || ["fail", "flaky"].includes(ran.get(hash(id)) ?? "")) continue;
    const r = held[0]!;
    out.push(new Map<string, unknown>([["tc", id], ["title", get(c, "title", "")], ["priority", get(c, "priority")], ["stage", get(c, "stage") ?? null],
      ["tried", or(get(r, "actual"), get(r, "error"))], ["needs", get(r, "needs")], ["evidence", list(r, "evidence")]]));
  }
  return out;
}

function combine(statuses: string[]): string {
  const s = setOf(statuses);
  if (s.has("fail") || s.has("flaky")) return s.has("flaky") && !s.has("fail") ? "flaky" : "fail";
  return s.has("blocked") ? "blocked" : s.has("pass") ? "pass" : "skipped";
}

function matchPath(pattern: string, file: string): boolean {
  pattern = strip(str(pattern));
  if (/[*?[]/.test(pattern)) return path.sep === "\\" ? fnmatch(file.toLowerCase().replace(/\//g, "\\"), pattern.toLowerCase().replace(/\//g, "\\")) : fnmatch(file, pattern);
  const p = rstrip(pattern, "/");
  return file === p || file.startsWith(p + "/");
}

// TC ids are [A-Z0-9-] only (TC_ID), so no regex escaping; the lookahead stops @TC-W-001 matching @TC-W-0010.
const grepFor = (ids: string[]): string => (ids.length ? `(${order(ids).map((i) => "@" + str(i)).join("|")})(?![\\w-])` : "");

// ---------------------------------------------------------------- init

const statusTpl = (v: { slug: string; now: string; mode: string; wave: string; base: string }): string => `# Test status: ${v.slug} — test-lead ledger (read first after compaction / new session)
Started: ${v.now} · Mode: ${v.mode} · Wave: ${v.wave} · BASE: ${v.base}
Surfaces: · Roles: · Viewports: · Profile: .qa/profile.yml

## Exit criteria (defaults from the skill; edit only with a reason)
1. Every basis item covered by >=1 ready TC (qa.mjs lint coverage 100%)
2. 100% of P0 TCs PASS on every listed viewport (test point) in the latest registered run of the final build; >=95% of P1 PASS
3. 0 open S1/S2 defects; S3/S4 open only as deferred with the user's verbatim OK
4. No unexplained console errors / HTTP 5xx in P0 flows
5. Every PASS has evidence from the reported run
6. Final run of all ready TCs after the last fix, on the hand-over build

## Workflow
- [ ] T0 Init  - [ ] T1 Design  - [ ] T2 Review (only when asked for)  - [ ] T3 Implement  - [ ] T4 Execute  - [ ] T5 Fix loop  - [ ] T6 Complete

## Log (ISO · phase · event · evidence)
- ${v.now} · T0 · test run dir created

## Roster (name · role · state · handoff)

## Open questions (to the lead / user)

## Deviations from plan
none

## Blocking factors
none

## Residual risks
none

## Lessons learned
none

## Fact / Assumption / Unknown
- Fact:
- Assumption:
- Unknown:
`;

function cmdInit(a: Values): void {
  const root = repoRoot(a.root);
  const run = new Run(root, a.slug);
  mkdirs(run.qa);
  const made: string[] = [];
  for (const [src, dst] of [["profile.yml", "profile.yml"], ["playwright.config.ts", "playwright.config.ts"], ["evidence.ts", join("lib", "evidence.ts")]] as const) {
    const d = join(run.qa, dst);
    if (exists(d)) continue;
    mkdirs(path.dirname(d));
    fs.copyFileSync(join(TPL, src), d);
    made.push(rel(d, root));
  }
  for (const name of ["tests", "runs", "defects", "reviews", "handoff", "baseline"]) mkdirs(join(run.dir, name));
  const base: string = a.base || git(root, "rev-parse", "HEAD") || "(no git)";
  if (!a.wave && isFile(join(root, ".wave", a.slug, "task.md"))) a.wave = a.slug; // the wave of the same name: without the link its spec and prototype would go untested in silence
  const mode = a.wave ? "wave" : "standalone";
  if (!exists(run.casesPath)) {
    writeText(run.casesPath, read(join(TPL, "testcases.yml")).replaceAll("slug: <slug>", () => `slug: ${a.slug}`).replaceAll("base: <BASE sha>", () => `base: ${base}`)
      .replaceAll("mode: wave            # wave | standalone", () => `mode: ${mode}            # wave | standalone\nwave: ${a.wave || "null"}`));
    made.push(rel(run.casesPath, root));
  }
  const st = join(run.dir, "STATUS.md");
  if (!exists(st)) {
    writeText(st, statusTpl({ slug: a.slug, now: isoZ(), mode, wave: a.wave || "-", base }));
    made.push(rel(st, root));
  }
  if (git(root, "rev-parse", "--git-dir")) {
    const ex = join(root, git(root, "rev-parse", "--git-path", "info/exclude"));
    mkdirs(path.dirname(ex));
    const had = exists(ex) ? read(ex) : "";
    if (!splitlines(had).includes("/.qa/")) {
      fs.appendFileSync(ex, (had && !had.endsWith("\n") ? "\n" : "") + "/.qa/\n");
      made.push(".git/info/exclude += /.qa/");
    }
  }
  if (!exists(join(run.dir, "testcases.md"))) {
    writeMap(run);
    made.push(rel(join(run.dir, "testcases.md"), root));
  }
  print(`test run: ${run.dir}`);
  print(`BASE: ${base} · mode: ${mode}${a.wave ? ` · wave: .wave/${a.wave}` : ""}`);
  for (const m of made) print(`  created ${m}`);
  if (!isDir(join(run.qa, "node_modules", "@playwright"))) print(`next: fill .qa/profile.yml, then: bash ${SKILL}/scripts/pw-setup.sh ${root}`);
}

// ---------------------------------------------------------------- lint

/** Basis item, its kind and priority, number of ready cases and of all cases, their types. */
interface Row { id: unknown; kind: unknown; prio: unknown; ready: number; all: number; types: unknown[] }
interface Lint { errors: string[]; warns: string[]; rows: Row[]; doc: Dict; size: string }

/** What shows the thing a P0 criterion must refuse, from its basis row: `negative: "TC-3 row 2"` names cases, `"n/a: <why>"` says there is
 * nothing to refuse, anything else leaves it to the negative and security cases that cover the criterion (named: null). */
function refusal(b: Dict): { asks: boolean; named: string[] | null } {
  const says = strip(txt(get(b, "negative", "")));
  if (get(b, "kind") !== "ac" || get(b, "priority") !== "P0" || /^n\/a\b/i.test(says)) return { asks: false, named: null };
  const ids = [...finditer(TC_IN_TEXT, says)].map((m) => m[0]);
  return { asks: true, named: ids.length ? ids : null };
}
/** The rows of a case's data table: its variants. A case without one is a single row. */
const variants = (c: Dict): number => { const d = get(c, "data"); return Array.isArray(d) && d.every((r) => r instanceof Map) ? Math.max(d.length, 1) : 1; };
/** What a case expects, line by line: its `expected`, the rows of its data table (also when it is only one), and of single
 * data the values that an expected line names as `{name}`. */
function oracle(c: Dict): string[] {
  const lines = list(c, "expected"), data = get(c, "data");
  const named = data instanceof Map ? [...data].filter(([k]) => lines.some((x) => txt(x).includes(`{${k}}`))).map((pair) => new Map([pair])) : Array.isArray(data) ? data : [];
  return [...lines, ...named].map((x) => dumps(x, { sort: true, ascii: false, dates: true }));
}
/** The first registered run since which an expected value changed or went away and `changes:` got no new line, else null. */
function bentSince(run: Run, c: Dict): string | null {
  const now = new Set(oracle(c));
  return run.entries().find((r) => {
    const then = dict(or(get(run.meta(r), "expects"), new Map())).get(str(get(c, "id")));
    return then instanceof Map && list(c, "changes").length <= Number(get(then, "changes")) && list(then, "lines").some((x) => !now.has(str(x)));
  }) ?? null;
}
/** Above these two figures lint asks why this change needs so many cases (test-design.md §7). */
const MANY = 12, P0_SHARE = 0.4;
const isNegative = (c: Dict): boolean => ["negative", "security"].includes(get(c, "type"));

function lint(run: Run, spec: string | null = null, impl = false, ready = false): Lint {
  const doc = run.doc();
  const errors: string[] = [], warns: string[] = [];
  const cases = casesOf(doc);
  const bids: Dict = new Map();
  for (const b of basisOf(doc)) {
    const bid = get(b, "id");
    if (!yes(bid)) { errors.push(`basis item without id: ${txt(b)}`); continue; }
    const name = txt(bid);
    if (bids.has(hash(bid))) errors.push(`duplicate basis id ${name}`);
    bids.set(bid, b);
    const k = get(b, "kind");
    if (!KINDS.includes(k)) errors.push(`${name}: kind "${txt(k)}" not in ${choices(KINDS)}`);
    else if (!fullmatch(KIND_ID[k]!, str(bid))) warns.push(`${name}: id does not follow the ${k} pattern ${KIND_ID[k]}`);
    if (!yes(get(b, "text"))) errors.push(`${name}: text missing`);
    if (!PRIORITIES.includes(get(b, "priority"))) errors.push(`${name}: priority must be one of ${choices(PRIORITIES)}`);
    if (k !== "impact") continue;
    if (!yes(get(b, "changed"))) errors.push(`${name}: impact item needs changed: [paths] (qa.mjs select uses them)`);
    const ev = txt(or(get(b, "evidence"), ""));
    if (!ev) errors.push(`${name}: impact item needs evidence (codegraph/grep caller chain)`);
    else if (ev.toUpperCase().startsWith("ASSUMPTION")) warns.push(`${name}: impact evidence is an ASSUMPTION — confirm it on the running app`);
  }

  const profileVps = setOf(dict(or(get(run.profile(), "viewports"), new Map())).keys());
  const cids = new Set<string>();
  const sigs = new Map<string, string>();
  const vague = (s: string): boolean => Boolean(search(VAGUE, s) && !search(EXACT, s));
  for (const c of cases) {
    const cid = str(get(c, "id", "?"));
    if (cids.has(cid)) errors.push(`duplicate case id ${cid}`);
    cids.add(cid);
    if (!match(TC_ID, cid)) errors.push(`${cid}: id must look like TC-W-001 (TC-<SURFACE>-<3 digits>)`);
    for (const field of ["title", "covers", "type", "priority", "surface", "steps", "expected", "automation", "status"]) if (!yes(get(c, field))) errors.push(`${cid}: ${field} missing`);
    const known = (field: string, all: string[], to: string[]): void => { const v = get(c, field); if (yes(v) && !all.includes(v)) to.push(`${cid}: ${field} "${txt(v)}" not in ${choices(all)}`); };
    known("status", CASE_STATUS, errors);
    known("type", TYPES, errors);
    known("priority", PRIORITIES, errors);
    known("technique", TECHNIQUES, warns);
    for (const ref of list(c, "covers")) if (!bids.has(hash(ref))) errors.push(`${cid}: covers unknown basis id ${txt(ref)}`);
    if (get(c, "status") === "obsolete") continue;
    const steps = or(get(c, "steps"), []);
    // clear and checkable (29119-3 / IEEE 829 test case fields; ISTQB: known input, expected result decided before the run)
    if (vague(txt(get(c, "title", "")))) errors.push(`${cid}: vague title "${txt(get(c, "title"))}" — name the one behaviour and its outcome`);
    for (const x of each(steps)) if (match(CHECK_STEP, txt(x))) errors.push(`${cid}: step "${txt(x)}" is a check, not an action — act in steps, assert in expected`);
    for (const field of ["title", "steps", "expected", "preconditions"]) {
      const v = get(c, field);
      for (const x of Array.isArray(v) ? v : [v]) if (yes(x) && search(PLACEHOLDER_TC, txt(x))) errors.push(`${cid}: placeholder in ${field}: "${txt(x)}" — give the real value`);
    }
    if (isReady(c) && get(c, "priority") === "P0" && !yes(get(c, "preconditions")) && !yes(get(c, "data"))) {
      errors.push(`${cid}: ready P0 case needs preconditions or data (who, which records, which state) so anyone gets the same result`);
    }
    const kinds = new Set<string>();
    for (const e of list(c, "expected")) {
      const m = match(String.raw`^(\w+):\s*(\S.*)$`, txt(e));
      if (!m || !EXPECT_KINDS.includes(m[1]!)) { errors.push(`${cid}: expected "${txt(e)}" must start with one of ${EXPECT_KINDS.map((k) => k + ":").join(", ")}`); continue; }
      kinds.add(m[1]!);
      if (vague(m[2]!)) errors.push(`${cid}: vague expected "${txt(e)}" — quote the exact text or give a number/predicate`);
    }
    if (get(c, "priority") === "P0" && !["ui", "db", "net", "audit", "url", "visual", "exit", "stdout", "log"].some((k) => kinds.has(k))) {
      warns.push(`${cid}: P0 case asserts only ${repr(sorted(kinds))} — add a ui/db/net (or exit/stdout/log for a job) check`);
    }
    const bent = bentSince(run, c);
    if (bent) errors.push(`${cid}: an expected value changed after run ${bent} and changes: does not say why — add "<ISO> <who>: <what> — <the requirement line that asks for it>", or put it back`);
    for (const vp of list(c, "viewports")) if (profileVps.size && !profileVps.has(hash(vp))) errors.push(`${cid}: viewport "${txt(vp)}" not in .qa/profile.yml viewports ${repr(order(profileVps))}`);
    const sig = dumps([steps, get(c, "expected"), get(c, "role"), get(c, "data")], { sort: true, ascii: false, dates: true });
    if (sigs.has(sig)) warns.push(`${cid}: same steps/expected/role/data as ${sigs.get(sig)} — duplicate?`);
    sigs.set(sig, cid);
    const auto = txt(or(get(c, "automation"), ""));
    if (auto.startsWith("manual") && !match(String.raw`^manual:\s*\S`, auto)) errors.push(`${cid}: manual automation needs a reason ("manual: <why>")`);
    if (impl && isReady(c) && auto && !auto.startsWith("manual")) {
      const file = join(run.dir, auto.split("#")[0]!);
      if (!isFile(file)) errors.push(`${cid}: automation file ${auto} not found`);
      else if (!search("@" + escape(cid) + String.raw`(?![\w-])`, read(file))) errors.push(`${cid}: tag @${cid} not found in ${auto}`);
    }
  }

  // coverage gate
  const live = liveCases(doc);
  const rows: Row[] = [];
  for (const [bid, b] of bids) {
    const cov = live.filter((c) => covers(c, bid));
    const rcov = cov.filter(isReady);
    const name = txt(bid);
    rows.push({ id: bid, kind: get(b, "kind"), prio: get(b, "priority"), ready: rcov.length, all: cov.length, types: order(setOf(cov.map((c) => get(c, "type")))) });
    if (!cov.length) errors.push(`${name}: not covered by any case`);
    else if (ready && !rcov.length) errors.push(`${name}: no ready case covers it`);
    const no = refusal(b);
    for (const tc of no.named ?? []) if (!live.some((c) => get(c, "id") === tc)) errors.push(`${name}: negative: names ${tc}, which is no live case`);
    if (no.asks && !no.named && !(ready ? rcov : cov).some(isNegative)) {
      warns.push(`${name}: what must this P0 criterion refuse, and which ${ready ? "ready " : ""}negative or security case or row shows it? Say so in its basis row: negative: "TC-… row 3" or "n/a: <why>"`);
    }
  }
  const acs = [...bids.values()].filter((b) => get(b, "kind") === "ac").length, p0 = live.filter((c) => get(c, "priority") === "P0").length;
  const each1 = acs ? live.length / acs : 0, share = live.length ? p0 / live.length : 0, why = join(run.dir, "test-basis.md");
  const size = `${live.length} cases for ${acs} criteria (${each1.toFixed(1)} each), ${p0} of them P0 (${Math.round(share * 100)}%)`;
  if ((live.length > MANY || live.length > 8 && share > P0_SHARE) && !(isFile(why) && search(String.raw`^\W*Size:\s*\S`, read(why), "m"))) {
    warns.push(`${size}: more than one feature mostly needs. Were they cut by item, by screen or by expected line? Put them together as flows, rule tables and old flows, P0 only where a failure stops the hand-over; several features at once → say so in test-basis.md, one line \`Size: …\` (test-design.md §4, §7)`);
  }
  for (const [key, field] of [["surfaces", "surface"], ["roles", "role"]] as const) {
    const used = setOf(live.flatMap((c) => [get(c, field), ...(variants(c) > 1 ? list(c, "data").map((r) => get(r, field)) : [])]));
    for (const v of list(doc, key)) if (!used.has(hash(v))) warns.push(`${key.slice(0, -1)} "${txt(v)}" is listed but no case uses it`);
  }
  const usedVp = setOf(live.flatMap((c) => list(c, "viewports")));
  for (const v of list(doc, "viewports")) if (!usedVp.has(hash(v))) warns.push(`viewport "${txt(v)}" is listed but no case runs on it`);

  if (txt(or(get(doc, "wave"), "null")) === "null" && isFile(join(run.root, ".wave", run.slug, "concept", "storyboard.json"))) {
    errors.push(`wave: the wave ${run.slug} has an approved prototype and this run is not linked to it: set \`mode: wave\` and \`wave: ${run.slug}\``);
  }
  const more = waveDocs(run, doc, bids, live, ready, spec);
  errors.push(...more.errors);
  warns.push(...more.warns);
  return { errors, warns, rows, doc, size };
}

const SPEC_HEAD = re(String.raw`^#{2,4}\s*\**(R-\d+[a-z]?)\b`); // the same as phase-a.mjs (behaviour spec sections)
const SCENARIO = re(String.raw`^\s*[-*]\s*\**(?:Kịch bản|Scenario)\b[^:]*:`, "i");
const AC_ROW = re(String.raw`^\s*\|?\s*(AC-\d+)(?:\s*(?:←|<-)[^|\n]*)?\s*\|\s*([^|]+?)\s*\|`); // `AC-3 ← R-2 |` traces req.md

/** The linked wave's plan (its AC table) and behaviour spec, from the wave's own layout (feature-wave layout.json). */
function wavePaths(run: Run, doc: Dict): { plan: string | null; behaviour: string | null } {
  const wave = get(doc, "wave");
  const W = join(run.root, ".wave", txt(wave));
  if (!yes(wave) || wave === "null" || !isDir(W)) return { plan: null, behaviour: null };
  const file = (p: string): string | null => (isFile(p) ? p : null);
  const layout = isFile(join(W, "LAYOUT")) ? strip(read(join(W, "LAYOUT"))) : "1";
  if (layout === "2") return { plan: file(join(W, "plan", "plan.md")), behaviour: file(join(W, "spec", "spec.md")) };
  return { plan: file(join(W, "spec.md")), behaviour: null }; // before 5.3 the plan was spec.md and there was no behaviour spec
}

interface Rule { scenarios: number; line: number }
/** Rule R-n → number of scenarios and line, from the behaviour spec's `### R-n` sections. */
function specRules(spec: string): Map<string, Rule> {
  const out = new Map<string, Rule>();
  let cur: Rule | null = null;
  let n = 0;
  for (const line of linesOf(spec)) {
    n++;
    const m = match(SPEC_HEAD, line);
    if (m) out.set(m[1]!, cur = { scenarios: 0, line: n });
    else if (match(String.raw`^#{1,3}\s`, line)) cur = null;
    else if (cur && match(SCENARIO, line)) cur.scenarios++;
  }
  return out;
}

/** AC-n → text, from the table rows of a file. */
function acRows(file: string): Map<unknown, string> {
  const out = new Map<unknown, string>();
  for (const line of linesOf(file)) { const m = match(AC_ROW, line); if (m) out.set(m[1]!, m[2]!); }
  return out;
}

interface Found { errors: string[]; warns: string[] }
/** Test basis against the linked wave: every plan AC is a basis item with the same text, and every rule of the
 * behaviour spec is a `spec` item covered by at least as many cases as it has scenarios. `--spec` = an explicit AC file. */
function waveDocs(run: Run, doc: Dict, bids: Dict, live: Dict[], ready: boolean, spec: string | null): Found {
  const errors: string[] = [], warns: string[] = [];
  const { plan, behaviour } = spec ? { plan: spec, behaviour: null } : wavePaths(run, doc);
  if (plan) {
    const acs = acRows(plan);
    const task = join(run.root, ".wave", txt(get(doc, "wave")), "task.md");
    if ([...acs.values()].some((t) => t.startsWith("verify:")) && isFile(task)) { // 5.3 plans cite AC IDs only: the sentence lives in task.md
      const said = acRows(task);
      for (const [ac, t] of acs) if (t.startsWith("verify:")) acs.set(ac, said.get(ac) ?? "");
    }
    const norm = (x: unknown): string => strip(sub(String.raw`\W+`, " ", txt(x))).toLowerCase();
    for (const [ac, text] of acs) {
      if (!bids.has(ac)) errors.push(`${ac} is in the plan but not in basis (plan changed?)`);
      else if (text && norm(get(bids.get(ac), "text")) !== norm(text)) warns.push(`${ac}: text differs from task.md or the plan — reworded? update basis + affected cases`);
    }
    for (const [bid, b] of bids) if (get(b, "kind") === "ac" && !acs.has(bid)) warns.push(`${txt(bid)}: not in the plan any more — mark its cases obsolete?`);
  }
  if (behaviour) {
    const file = rel(behaviour, run.root);
    const rules: Map<unknown, Rule> = specRules(behaviour);
    for (const [rid, { scenarios, line }] of rules) {
      if (!bids.has(rid)) { errors.push(`${rid} (${file}:${line}) is a rule of the behaviour spec but not a basis item (kind: spec)`); continue; }
      if (get(bids.get(rid), "kind") !== "spec") errors.push(`${rid}: kind must be spec (a rule of ${file}); project rules are PR-n`);
      const n = live.filter((c) => covers(c, rid) && (isReady(c) || !ready)).reduce((s, c) => s + Math.max(variants(c), list(c, "expected").length), 0); // a flow shows a scenario in a check, a table in a row
      if (n < scenarios) warns.push(`${rid}: ${scenarios} scenarios in ${file}:${line} but ${n} ${ready ? "ready " : ""}data rows or checks in the cases that cover it: is every scenario shown by one?`);
    }
    for (const [bid, b] of bids) if (get(b, "kind") === "spec" && !rules.has(bid)) errors.push(`${txt(bid)}: kind spec but ${file} has no \`### ${txt(bid)}\` section`);
    const p = wavePlaces(run, doc, bids, live, ready);
    errors.push(...p.errors);
    warns.push(...p.warns);
  }
  return { errors, warns };
}

/** Screens and states of the approved prototype, as proto-check found them. */
function protoMap(run: Run, doc: Dict): any {
  try { return or(get(parseJson(read(join(run.root, ".wave", txt(get(doc, "wave")), "evidence", "review", "proto-check.json"))), "map"), []); }
  catch (e) { if (isOs(e) || isFault(e, "value", "attr")) return []; throw e; }
}

/** The approved prototype is a test reference: every place of its storyboard is a `place` item P-<id> with a case, and
 * walks.json has a walk that compares it with the build (feature-wave scripts/proto-walk.mjs). A screen built from what the
 * product has already is a `place` item with a case too, without a walk: there is no drawing to compare it with. */
function wavePlaces(run: Run, doc: Dict, bids: Dict, live: Dict[], ready: boolean): Found {
  const errors: string[] = [], warns: string[] = [], concept = join(run.root, ".wave", txt(get(doc, "wave")), "concept");
  const story = join(concept, "storyboard.json"), req = join(concept, "req.md"), built = isFile(req) ? existing(read(req)).map((p) => p.id) : [];
  const covered = (p: string): boolean => live.some((c) => covers(c, `P-${p}`) && (isReady(c) || !ready));
  for (const p of built) {
    if (!yes(bids.get(`P-${p}`))) errors.push(`P-${p}: screen "${p}" of req.md (built from what exists, not drawn) is not a basis item (kind: place)`);
    else if (!covered(p)) errors.push(`P-${p}: no ${ready ? "ready " : ""}case covers it`);
  }
  if (!isFile(story)) {
    if (built.length) for (const [bid, b] of bids) if (get(b, "kind") === "place" && !built.includes(cut(str(bid), 2))) errors.push(`${bid}: req.md has no screen "${cut(str(bid), 2)}"`);
    return { errors, warns };
  }
  let places: any[];
  try { places = each(item(parseJson(read(story)), "places")).map((p) => item(p, "id")); }
  catch (e) { if (isFault(e, "value", "key", "type")) return { errors: [`${rel(story, run.root)}: cannot read the places (${e.message})`], warns }; throw e; }
  const file = join(run.dir, "walks.json");
  let walks: any = [];
  let walked = new Set<any>();
  if (isFile(file)) {
    try {
      walks = or(get(parseJson(read(file)), "walks"), []);
      walked = setOf(each(walks).filter((w) => !yes(get(w, "state"))).map((w) => get(w, "place")));
    } catch (e) { if (!isFault(e, "value", "attr")) throw e; errors.push(`walks.json: ${e.message}`); }
  }
  const field = (w: any, k: string): string => txt(or(get(w, k), ""));
  const map = protoMap(run, doc);
  if (!yes(map)) warns.push("evidence/review/proto-check.json has no `map`, so the states of the prototype are not checked here: run proto-check.mjs again");
  const states = each(map).filter((x) => yes(get(x, "state")));
  const todo = each(walks).filter((w) => field(w, "open").includes("TODO") && !yes(get(w, "skip"))).map((w) => get(w, "id"));
  // known once the build runs; the exit criteria need it
  if (todo.length) warns.push(`walks.json: \`open\` is still TODO in ${todo.slice(0, 6).map(txt).join(", ")}: the address that shows this screen in the build`);
  for (const x of states) { // each state the prototype draws, not only each screen
    if (txt(get(or(bids.get(`P-${txt(item(x, "place"))}`), new Map()), "walk", "")).startsWith("n/a:")) continue;
    const hit = each(walks).filter((w) => get(w, "place") === item(x, "place") && field(w, "state") === item(x, "state"));
    if (!hit.length) errors.push(`${txt(item(x, "id"))}: this state of the approved prototype has no walk (proto-walk.mjs --init adds a draft; \`skip: "<why>"\` when the build cannot be brought there)`);
    else if (hit.every((w) => yes(get(w, "skip"))) && !hit.some((w) => len(field(w, "skip")) > 8)) errors.push(`${txt(item(x, "id"))}: skip needs its reason`);
  }
  for (const place of places) {
    const p = txt(place);
    const b = bids.get(`P-${p}`);
    if (!yes(b)) { errors.push(`P-${p}: place "${p}" of the approved prototype is not a basis item (kind: place)`); continue; }
    const walk = txt(get(b, "walk", ""));
    if (walk.startsWith("n/a:") && len(walk) > 8) continue; // a place the build cannot be opened at, with its reason
    if (!walked.has(hash(place))) errors.push(`P-${p}: no walk in walks.json compares this place with the build (or set walk: "n/a: <why>")`);
    if (!covered(p)) errors.push(`P-${p}: no ${ready ? "ready " : ""}case covers it`);
  }
  for (const [bid, b] of bids) if (get(b, "kind") === "place" && ![...places, ...built].includes(cut(str(bid), 2))) errors.push(`${bid}: the approved prototype has no place "${cut(str(bid), 2)}"`);
  for (const w of order([...walked].filter((x) => !places.includes(x)))) errors.push(`walks.json: the approved prototype has no place "${txt(w)}"`);
  return { errors, warns };
}

const mapHead = (body: string, source: string): string =>
  `<!-- TỰ SINH bởi qa.mjs từ testcases.yml. KHÔNG SỬA TAY: sửa testcases.yml rồi chạy qa.mjs lint. body:${body} source:${source} -->`;

/** testcases.md: the human map of testcases.yml (Vietnamese, like report.html). Written by init, lint, collect and report;
 * never by status, which wave close calls and which must not write. */
function writeMap(run: Run, doc = run.doc(), errors: string[] = [], warns: string[] = []): void {
  const out = join(run.dir, "testcases.md");
  if (isFile(out)) {
    const [head, body = ""] = split(read(out), "\n", 1) as [string, string?];
    const m = search("body:([0-9a-f]{12})", head);
    if (m && sha256(body).slice(0, 12) !== m[1]) print("WARN testcases.md was edited by hand; the edit is discarded (change testcases.yml instead)");
  }
  const cases = liveCases(doc);
  let eff: Results;
  try { eff = effective(run, doc); } catch (e) { if (e instanceof Exit) throw e; eff = new Map(); }
  const kinds: Dict = new Map([["ac", "tiêu chí"], ["ask", "yêu cầu nguyên văn"], ["keep", "giữ nguyên"], ["impact", "vùng ảnh hưởng"],
    ["rule", "quy tắc dự án"], ["risk", "rủi ro"], ["spec", "luật (spec.md)"], ["quality", "chất lượng"], ["place", "màn của prototype"]]);
  const { behaviour } = wavePaths(run, doc);
  const scen: Map<unknown, Rule> = behaviour ? specRules(behaviour) : new Map();
  const f = (c: Dict, key: string, other: string): string => txt(get(c, key, other));
  const L = [`# Ca test: ${txt(or(get(doc, "feature"), run.slug))}`, "",
    `Wave: ${txt(or(get(doc, "wave"), "-"))} · mục cần test: ${basisOf(doc).length} · ca: ${cases.length} (ready ${cases.filter(isReady).length}) · lint: ${errors.length} lỗi, ${warns.length} cảnh báo`, "",
    "## Bao phủ theo mục", ""];
  for (const b of basisOf(doc)) {
    const bid = get(b, "id");
    const cov = cases.filter((c) => covers(c, bid));
    const rule = scen.get(hash(bid));
    L.push(`### ${txt(bid)} · ${txt(get(kinds, hash(get(b, "kind")), get(b, "kind")))} · ${f(b, "priority", "")}${rule ? ` · kịch bản: ${rule.scenarios}` : ""}`);
    L.push(f(b, "text", "") + (yes(get(b, "source")) ? ` (nguồn: ${txt(get(b, "source"))})` : ""), "");
    if (!cov.length) { L.push("**Chưa có ca nào.**", ""); continue; }
    L.push("| Ca | Tiêu đề | Loại | Ưu tiên | Bề mặt | Giai đoạn | Trạng thái | Kết quả mới nhất |", "|---|---|---|---|---|---|---|---|");
    for (const c of cov) {
      const e = eff.get(hash(get(c, "id")));
      L.push(`| ${txt(get(c, "id"))} | ${f(c, "title", "")} | ${f(c, "type", "")} | ${f(c, "priority", "")} | ${f(c, "surface", "")} | ${f(c, "stage", "-")} | ${f(c, "status", "")} | ${e ? `${e.status} (${txt(e.run)})` : "chưa chạy"} |`);
    }
    L.push("");
  }
  if (errors.length || warns.length) L.push("## Lỗi và cảnh báo của lint", "", ...errors.map((x) => `- lỗi: ${x}`), ...warns.map((x) => `- cảnh báo: ${x}`), "");
  L.push("## Chi tiết ca", "");
  for (const c of cases) {
    L.push(`### ${txt(get(c, "id"))} — ${f(c, "title", "")}`);
    L.push(`Kiểm: ${joined(", ", list(c, "covers"))} · ${f(c, "type", "")} · ${f(c, "priority", "")} · giai đoạn ${f(c, "stage", "-")} · ${f(c, "surface", "")} · ${f(c, "status", "")}`, "");
    const p = get(c, "preconditions");
    const pre = Array.isArray(p) ? p : p === null || p === "" || (p instanceof Map && !p.size) ? [] : [p];
    if (pre.length) L.push("**Trước khi chạy**", "", ...pre.map((x) => `- ${txt(x)}`), "");
    const data = get(c, "data");
    if (yes(data)) {
      L.push("**Dữ liệu**", "");
      const rows: any[] = Array.isArray(data) ? data : [data];
      if (rows.every((r) => r instanceof Map)) {
        const keys = [...new Set(rows.flatMap((r: Dict) => [...r.keys()]))];
        L.push(`| ${keys.map(txt).join(" | ")} |`, "|" + "---|".repeat(keys.length), ...rows.map((r) => `| ${keys.map((k) => txt(get(r, k, ""))).join(" | ")} |`));
      } else L.push(...rows.map((x) => `- ${txt(x)}`));
      L.push("");
    }
    L.push("**Các bước**", "", ...list(c, "steps").map((s, i) => `${i + 1}. ${txt(s)}`), "");
    L.push("**Kết quả phải thấy**", "", ...list(c, "expected").map((x) => `- ${txt(x)}`), "");
    L.push(`Tự động: ${f(c, "automation", "-")}`, "");
  }
  const body = L.join("\n") + "\n";
  writeText(out, mapHead(sha256(body).slice(0, 12), designFp(doc).slice(0, 12)) + "\n" + body);
}

function cmdLint(a: Values): number {
  const run = new Run(repoRoot(a.root), a.slug).need();
  const { errors, warns, rows, doc, size } = lint(run, a.spec, a.impl, a.ready);
  const live = liveCases(doc);
  print(`testcases: ${live.length} live (${live.filter(isReady).length} ready) · basis: ${rows.length}`);
  print(`size: ${size}`);
  print(`${ljust("basis", 9)} ${ljust("kind", 7)} ${ljust("prio", 4)} ${rjust("ready/all", 9)}  types`);
  for (const r of rows) print(`${pad(r.id, 9)} ${pad(or(r.kind, "?"), 7)} ${pad(or(r.prio, "?"), 4)} ${rjust(`${r.ready}/${r.all}`, 9)}  ${joined(", ", r.types.filter(yes))}`);
  for (const w of warns) print(`WARN  ${w}`);
  for (const e of errors) print(`ERROR ${e}`);
  print(`coverage: ${rows.filter((r) => r.all > 0).length}/${rows.length} basis items · errors: ${errors.length} · warnings: ${warns.length}`);
  writeMap(run, doc, errors, warns);
  print(`map: ${rel(join(run.dir, "testcases.md"), run.root)} (generated; read it, edit testcases.yml)`);
  print(`Cases: ${designFp(doc).slice(0, 12)}  (a review of the cases cites this line; it counts for this set of cases only)`);
  return errors.length ? 1 : 0;
}

// ---------------------------------------------------------------- select

function changedFiles(root: string, since: string): string[] {
  const files = new Set([...splitlines(git(root, "diff", "--name-only", since)), ...splitlines(git(root, "ls-files", "--others", "--exclude-standard"))].filter(Boolean));
  return sorted([...files].filter((f) => ![".qa/", ".wave/", ".claude/worktrees/"].some((x) => f.startsWith(x))));
}

function cmdSelect(a: Values): void {
  const run = new Run(repoRoot(a.root), a.slug).need();
  const doc = run.doc();
  const cases: Dict[] = casesOf(doc).filter(isReady);
  const byId = new Map<any, Dict>(cases.map((c) => [hash(item(c, "id")), c]));
  const bids = new Map<unknown, Dict>(basisOf(doc).filter((b) => yes(get(b, "id"))).map((b) => [hash(item(b, "id")), b]));
  const pick = new Map<any, string[]>();
  const add = (cid: unknown, why: string): void => { if (byId.has(hash(cid))) pick.set(cid, [...(pick.get(cid) ?? []), why]); };

  let bugs = run.bugs();
  if (a.bug) {
    bugs = bugs.filter((b) => get(b, "id") === a.bug);
    if (!bugs.length) die(`${a.bug} not found in defects/`);
  } else bugs = a.stage ? [] : bugs.filter((b) => ["fixed", "retest", "reopened"].includes(get(b, "status")));
  const confBasis = new Set<unknown>();
  for (const b of bugs) {
    for (const cid of list(b, "tcs")) {
      add(cid, `confirmation ${txt(item(b, "id"))}`);
      if (byId.has(cid)) for (const x of list(byId.get(cid)!, "covers")) confBasis.add(hash(x));
    }
    for (const x of list(b, "covers")) confBasis.add(hash(x));
  }
  for (const c of cases) {
    const shared = [...setOf(list(c, "covers"))].filter((x) => confBasis.has(x));
    if (shared.length && !pick.has(item(c, "id"))) add(item(c, "id"), "regression: same basis " + joined(",", order(shared)));
  }

  if (a.stage) for (const c of cases) if (get(c, "stage") === a.stage && get(c, "priority") === "P0") add(item(c, "id"), `stage ${a.stage} smoke (P0)`);

  if (a.since && !a.bug) {
    const files = changedFiles(run.root, a.since);
    const hitAny = new Set<string>();
    for (const b of bids.values()) {
      if (get(b, "kind") !== "impact") continue;
      const hits = files.filter((f) => list(b, "changed").some((p) => matchPath(p, f)));
      if (!hits.length) continue;
      for (const f of hits) hitAny.add(f);
      for (const c of cases) if (covers(c, item(b, "id"))) add(item(c, "id"), `regression: ${txt(item(b, "id"))} ← ${hits[0]}${hits.length > 1 ? ` (+${hits.length - 1})` : ""}`);
    }
    const uncovered = files.filter((f) => !hitAny.has(f));
    print(`changed since ${a.since}: ${files.length} files, ${uncovered.length} not covered by any IMP item`);
    for (const f of uncovered.slice(0, 30)) print(`  WARN no IMP covers ${f}`);
    if (uncovered.length > 30) print(`  … ${uncovered.length - 30} more`);
  }

  if (!a.bug && !a.stage) {
    for (const [cid, e] of effective(run, doc)) if (["fail", "flaky", "blocked"].includes(e.status)) add(cid, `${e.status} in ${txt(e.run)}`);
  }

  const auto = order([...pick.keys()].filter((c) => !txt(get(byId.get(c)!, "automation", "")).startsWith("manual")));
  const manual = order([...pick.keys()].filter((c) => !auto.includes(c)));
  print(`selected: ${pick.size} TCs (${auto.length} automated, ${manual.length} manual) of ${cases.length} ready`);
  for (const cid of order(pick.keys())) print(`  ${txt(cid)}  ${txt(get(byId.get(cid)!, "priority"))}  ${[...new Set(pick.get(cid))].join("; ")}`);
  if (auto.length) {
    print(`--grep "${grepFor(auto)}"`);
    print(`run: cd ${run.qa} && QA_SLUG=${run.slug} QA_RUN=<run-id> npx playwright test --grep "${grepFor(auto)}"`);
  }
  if (manual.length) print("manual (record in runs/<run-id>/manual.yml): " + joined(" ", manual));
}

// ---------------------------------------------------------------- collect

const specsOf = (suite: Dict): Dict[] => [...list(suite, "specs"), ...list(suite, "suites").flatMap(specsOf)];

/** The wave's current build ID (`--files`: of its product files alone); null when the wave cannot tell it. */
function waveBuildId(run: Run, wave: unknown, ...flags: string[]): string | null {
  const res = node(path.join(HERE, "..", "..", "feature-wave", "scripts", "wave.mjs"), ["build-id", txt(wave), ...flags], { cwd: run.root, timeout: 90_000 });
  if (res.timedOut) throw new Error("wave build-id did not answer in 90 s");
  return res.code ? null : strip(res.stdout);
}

/** The linked wave's current build ID must equal bid (the build the run is for). */
function waveBuild(run: Run, bid: unknown): void {
  const wave = get(run.doc(), "wave");
  if (!yes(wave) || wave === "null" || !fullmatch("[a-f0-9]{64}", str(or(bid, "")))) die("--build-id requires a linked wave (qa.mjs init --wave) and a SHA-256 build ID");
  if (waveBuildId(run, wave) !== bid) die("Wave build changed or unverified. Recheck the build, then register a new run (qa.mjs start).");
}

/** True only when the wave the run was registered for now has a different, valid build ID. */
function buildMoved(run: Run, meta: Dict): boolean {
  const wave = or(get(meta, "wave"), get(run.doc(), "wave")), bid = get(meta, "wave_build");
  if (!yes(wave) || wave === "null" || !yes(bid)) return false;
  const cur = waveBuildId(run, wave);
  return cur !== null && Boolean(fullmatch("[a-f0-9]{64}", cur)) && cur !== bid;
}

/**
 * What a result depends on besides its case and its test, each with its hash: the wave's files (`wave build-id --files`) and whatever the
 * tests can load from .qa/, wherever an agent put it: all but what runs and people write there, and the folders of other features. Null without a wave.
 */
function productOf(run: Run): Dict | null {
  const wave = get(run.doc(), "wave");
  if (!yes(wave) || wave === "null") return null;
  const lines = splitlines(waveBuildId(run, wave, "--files") ?? "").map((l) => /^([0-9a-f]{16}|none|\d+) {2}(.+)$/.exec(l)).filter((m) => m !== null);
  if (!lines.length) return null;
  const names = (d: string): string[] => (isDir(d) ? listdir(d).filter((n) => !n.startsWith(".") && !WRITTEN.has(n)) : []);
  const below = (d: string): string[] => names(d).flatMap((n) => (isDir(join(d, n)) ? below(join(d, n)) : [join(d, n)]));
  const feature = (d: string): boolean => ["testcases.yml", "testcases.md", "checks.md", "runs"].some((n) => exists(join(d, n)));
  const shared = [run.qa, run.dir].flatMap((d) => names(d).map((n) => join(d, n)).flatMap((f) => (isDir(f) ? (feature(f) ? [] : below(f)) : LOADED.test(f) ? [f] : []))).filter((f) => !SPEC.test(f));
  return new Map([...lines.map((m): [string, unknown] => [m[2]!, m[1]!]), ...sorted([...new Set(shared)]).map((f): [string, unknown] => [txt(rel(f, run.root)), sha256File(f).slice(0, 16)])]);
}
/** Written by a run or by people who look at it: no test loads them. */
const WRITTEN = new Set(["node_modules", "runs", "probes", "scratch", "evidence", "defects", "reviews", "handoff", "audit", "test-results", "playwright-report", "testcases.yml", "walks.json"]);
/** Of the files beside those folders, the ones a test can load. */
const LOADED = /\.(?:[cm]?[jt]sx?|json|ya?ml|py|sh|sql|csv)$/;
const SPEC = /\.(?:spec|test)\.[cm]?[jt]sx?$/;
/** What differs between two of them. */
const movedIn = (a: Dict, b: Dict): string[] => sorted([...new Set([...a.keys(), ...b.keys()])].filter((k) => get(a, k) !== get(b, k)).map(txt));

/** Case ID → fingerprint of its test: the whole spec file without the tests that carry only other cases. A helper, a hook or a tag on a group counts; in a file whose tests run in series every test does. A case tried by hand has none. */
function testPrints(run: Run, doc: Dict): Dict {
  const out: Dict = new Map(), files = new Map<string, string>(), ids = new Set(liveCases(doc).map((c) => txt(get(c, "id"))));
  for (const c of liveCases(doc)) {
    const auto = txt(or(get(c, "automation"), "")), file = join(run.dir, auto.split("#")[0]!), id = txt(get(c, "id"));
    if (!auto || auto.startsWith("manual") || !isFile(file)) continue;
    if (!files.has(file)) files.set(file, read(file));
    const whole = files.get(file)!, mine = /\bserial\b/.test(whole) ? whole : whole.replace(/^([ \t]*)test(?:\.(?:only|skip|fixme|slow|fail))?\((?:[^\n]*\}\);?[ \t]*$|[\s\S]*?^\1\}?\);?[ \t]*$)/gm, (test) => {
      const tags = [...test.matchAll(/@([\w-]+)/g)].map((m) => m[1]!).filter((t) => ids.has(t));
      return tags.length && !tags.includes(id) ? "" : test;
    });
    out.set(id, sha256(mine).slice(0, 16));
  }
  return out;
}

/**
 * Passes of earlier runs that still hold for this one: nothing they depend on has changed, same case, same test, and no other result
 * on these files. Only for a run of the wave's build, and never for a P0 case: those run on the delivered build, whatever another
 * session, a restart or new data did to it meanwhile.
 */
function standing(run: Run, meta: Dict): { kept: Dict[]; last: Dict | null } {
  const now = get(meta, "product"), doc = run.doc(), cases = dict(or(get(meta, "cases"), new Map()));
  if (!yes(now) || !yes(get(meta, "wave_build"))) return { kept: [], last: null };
  const tests = testPrints(run, doc);
  const held = new Map<string, Dict[]>(), spoilt = new Set<string>(), ready = setOf(casesOf(doc).filter((c) => isReady(c) && get(c, "priority") !== "P0").map((c) => txt(item(c, "id"))));
  let last: Dict | null = null;
  for (const rid of run.runIds()) {
    const res = run.results(rid), then = get(res, "product");
    if (rid === get(meta, "run") || !yes(then)) continue;
    last = res;
    if (movedIn(dict(then), dict(now)).length) continue;
    const found = new Map<string, Dict[]>();
    for (const row of each(get(res, "results", []))) {
      const id = txt(item(row, "tc")), key = repr([id, get(row, "viewport")]);
      const same = get(get(res, "cases"), id) === get(cases, id) && (get(get(res, "tests"), id) ?? null) === (get(tests, id) ?? null);
      if (item(row, "status") !== "pass") spoilt.add(key);
      else if (ready.has(id) && same && !yes(get(row, "rows"))) found.set(key, [...(found.get(key) ?? []), new Map([...dict(row), ["from", or(get(row, "from"), rid)]])]);
    }
    for (const [k, rows] of found) held.set(k, rows);
  }
  return { kept: [...held].filter(([k]) => !spoilt.has(k)).flatMap(([, rows]) => rows), last };
}
const named = (xs: string[]): string => xs.slice(0, 6).join(", ") + (xs.length > 6 ? ` and ${xs.length - 6} more` : "");

/** Register a run before it executes: its order, the build it tests and the case versions it runs. */
function cmdStart(a: Values): void {
  const run = new Run(repoRoot(a.root), a.slug).need();
  if (!fullmatch("[A-Za-z0-9][A-Za-z0-9._-]{0,40}", a.run)) die("run id: letters, digits, . _ - (max 41 chars)");
  const rdir = join(run.dir, "runs", a.run);
  if (exists(join(rdir, "run.json"))) die(`${a.run} is already registered: a new execution needs a new run id`);
  if (isDir(rdir) && listdir(rdir).some((f) => ["pw.json", "manual.yml", "results.json"].includes(f))) die(`${rdir} already holds results from before registration: use a new run id`);
  if (a.build_id) waveBuild(run, a.build_id);
  const seqs = run.entries().map((r) => get(run.meta(r), "seq")).filter(isInt).map(Number);
  const seq = (seqs.length ? Math.max(...seqs) : 0) + 1;
  mkdirs(rdir);
  const doc = run.doc();
  const wave = get(doc, "wave");
  const meta: Dict = new Map<string, unknown>([["run", a.run], ["seq", seq], ["started", stamp()], ["wave", wave !== "null" ? wave : null], ["cases", signatures(doc)],
    ["expects", new Map(liveCases(doc).map((c): [string, Dict] => [str(get(c, "id")), new Map<string, unknown>([["lines", oracle(c)], ["changes", list(c, "changes").length]])]))]]);
  if (a.build_id) meta.set("wave_build", a.build_id);
  const product = productOf(run);
  if (product) meta.set("product", product).set("tests", testPrints(run, doc));
  writeText(join(rdir, "run.json"), dumps(meta, { indent: 1 }));
  print(`${a.run}: registered as run #${seq}${a.build_id ? ` for build ${a.build_id.slice(0, 12)}` : ""}`);
  const { kept, last } = standing(run, meta);
  const moved = last ? movedIn(dict(get(last, "product")), dict(get(meta, "product"))) : [];
  if (last && moved.length && !kept.length) print(`No result is taken over: changed since ${txt(get(last, "run"))}: ${named(moved)}`);
  if (kept.length) {
    const points = new Set(kept.map((r) => repr([txt(item(r, "tc")), get(r, "viewport")]))), left = casesOf(doc).filter(isReady).filter((c) => {
      const vps = list(c, "viewports"), id = txt(item(c, "id"));
      return vps.length ? !vps.every((vp) => points.has(repr([id, vp]))) : !kept.some((r) => txt(item(r, "tc")) === id);
    }).map((c) => item(c, "id"));
    print(`${order(setOf(kept.map((r) => r.get("tc")))).length} case(s) already passed on these files (${order(setOf(kept.map((r) => r.get("from")))).map(txt).join(", ")}): collect takes those results over. ` +
      (left.length ? `Left to run, the P0 cases always: --grep "${grepFor(order(left))}"` : "Nothing is left to run: collect now"));
  }
  print(`next: run the tests with QA_RUN=${a.run} (manual results in runs/${a.run}/manual.yml), then qa.mjs collect ${a.slug} --run ${a.run}`);
}

/** A registered run that never produced results (setup broke, run cancelled): say why instead of leaving it. */
function cmdAbort(a: Values): void {
  const run = new Run(repoRoot(a.root), a.slug).need();
  const meta = run.meta(a.run);
  if (!yes(meta)) die(`${a.run} is not registered`);
  const files = listdir(join(run.dir, "runs", a.run)).filter((f) => ["results.json", "pw.json", "manual.yml"].includes(f));
  if (files.includes("results.json") || (files.length && !buildMoved(run, meta))) {
    die(`${a.run} produced results: collect it (a failing run stays in the history); run again under a new id. ` +
      "Only a run of a build that is no longer current, or one with no result files, can be aborted");
  }
  const reason = strip(a.reason);
  if (!reason) die("--reason: why the run produced no results");
  dict(meta).set("aborted", new Map([["time", stamp()], ["reason", reason]]));
  writeText(join(run.dir, "runs", a.run, "run.json"), dumps(meta, { indent: 1 }));
  print(`${a.run}: aborted (${reason})`);
}

/** Text of a base64 attachment. */
function decode64(s: string): string {
  const n = s.replace(/[^A-Za-z0-9+/]/g, "").length % 4, fill = s.split("=").length - 1;
  if (n === 1 || (n > 1 && fill < 4 - n)) throw new Fault("value", "Incorrect padding");
  return Buffer.from(s.replace(/[^A-Za-z0-9+/]/g, ""), "base64").toString("utf8");
}

/** The rows of a Playwright report: one per test case and project. Tries of one test belong together (red, then green: flaky);
 * several tests of one case are its checks or the rows of its table, and one that fails fails the case. */
function playwrightRows(run: Run, file: string, unknown: string[]): Dict[] {
  let data: any;
  try { data = parseJson(read(file, true)); } catch (e) { if (isFault(e, "value")) die(`${file}: not valid JSON (${e.message})`); throw e; }
  const acc = new Map<string, { row: Dict; tries: Map<string, string[]>; errors: Map<string, string>; ran: Set<number> }>();
  const table = new Map(casesOf(run.doc()).map((c) => [hash(get(c, "id")), variants(c)]));
  const titlesIn = (x: Dict): string[] => list(x, "steps").flatMap((s) => [txt(get(s, "title", "")), ...titlesIn(s)]);
  // named, as a test of its own or as a step, so that what a row does inside is no row
  const rowsIn = (title: string, x: Dict): number[] => [/\brow (\d+)\b/i.exec(title), ...titlesIn(x).map((s) => /^row (\d+)\b/i.exec(s))].flatMap((m) => (m ? [Number(m[1])] : []));
  for (const sp of list(data, "suites").flatMap(specsOf)) {
    const tc = list(sp, "tags").map((t) => lstrip(str(t), "@")).find((t) => match(TC_ID, t)) || search(TC_IN_TEXT, str(get(sp, "title", "")))?.[0];
    if (!tc) { unknown.push(txt(get(sp, "title", "?"))); continue; }
    for (const t of list(sp, "tests")) {
      const viewport = hash(or(get(t, "projectName"), "default"));
      const key = repr([tc, viewport]);
      if (!acc.has(key)) {
        acc.set(key, { tries: new Map(), errors: new Map(), ran: new Set(), row: new Map<string, unknown>([["tc", tc], ["title", get(sp, "title")], ["viewport", viewport], ["duration_ms", 0], ["error", ""], ["evidence", []], ["source", "playwright"]]) });
      }
      const { row, tries, errors, ran } = acc.get(key)!, title = txt(get(sp, "title", ""));
      const mine = tries.get(title) ?? tries.set(title, []).get(title)!;
      for (const res of list(t, "results")) {
        const st = get(res, "status");
        mine.push(st === "passed" ? "pass" : st === "skipped" ? "skipped" : "fail");
        if (st === "passed") for (const n of rowsIn(title, res)) if (n >= 1 && n <= (table.get(tc) ?? 1)) ran.add(n);
        row.set("duration_ms", plus(row.get("duration_ms"), or(get(res, "duration"), 0)));
        let errs = list(res, "errors").map((e) => get(e, "message", ""));
        if (!errs.length && yes(get(res, "error"))) errs = [get(res.get("error"), "message", "")];
        if (errs.length && !errors.has(title)) errors.set(title, sub(ANSI, "", joined("\n", errs)));
        for (const att of list(res, "attachments")) {
          const p = get(att, "path");
          if (yes(p) && isFile(str(p)) && (str(get(att, "contentType", "")).startsWith("image/") || p.endsWith(".zip"))) row.get("evidence").push(rel(p, run.dir));
          else if (yes(get(att, "body")) && yes(get(att, "name"))) row.set("notes", [...get(row, "notes", []), `${txt(get(att, "name"))}: ${cut(decode64(str(get(att, "body"))), 0, 800)}`]);
        }
      }
    }
  }
  return [...acc.values()].map(({ row, tries, errors, ran }) => {
    const want = table.get(row.get("tc")) ?? 1, failed = (s: string[]): number => s.filter((x) => x === "fail").length;
    const status = combine([...tries.values()].map((s) => (failed(s) && failed(s) < s.length ? "flaky" : combine(s))));
    row.set("status", status);
    if (status === "flaky") row.set("flaky", [...tries.values()].filter(failed).map((s) => `${failed(s)}/${s.length} failed`).join(", "));
    if (status === "pass" && want > 1 && ran.size < want) row.set("rows", `${ran.size}/${want}`);
    const [first = ""] = errors.values();
    row.set("error", errors.size > 1 ? [...errors].map(([t, e]) => `${t}: ${cut(e, 0, 500)}`).join("\n") : cut(first, 0, 1500));
    return row;
  });
}

function cmdCollect(a: Values): void {
  const run = new Run(repoRoot(a.root), a.slug).need();
  const rdir = join(run.dir, "runs", a.run);
  if (!isDir(rdir)) die(`${rdir} missing — qa.mjs start ${a.slug} --run ${a.run}, then run playwright with QA_RUN=${a.run}`);
  const meta = run.meta(a.run);
  const registered = yes(meta);
  const began = registered ? parseTime(get(meta, "started")) : null;
  if (yes(get(meta, "aborted"))) die(`${a.run} was aborted (${txt(item(get(meta, "aborted"), "reason"))}): results go to a new run`);
  const wave = get(run.doc(), "wave");
  if (!registered && yes(wave) && wave !== "null") die(`${a.slug} is linked to wave ${txt(wave)}: register the run before executing it (qa.mjs start ${a.slug} --run <new id>)`);
  if (a.build_id && !registered) die(`Register the run before executing it: qa.mjs start ${a.slug} --run <new id> --build-id ${cut(a.build_id, 0, 12)}…`);
  if (a.build_id && get(meta, "wave_build") !== a.build_id) die("--build-id differs from the build this run was registered for");
  const sources: Dict = new Map(["pw.json", "manual.yml"].filter((n) => isFile(join(rdir, n))).map((n) => [n, sha256File(join(rdir, n))]));
  const before = get(loadJson(join(rdir, "results.json")), "sources");
  if (before !== null && dumps(before, { sort: true }) !== dumps(sources, { sort: true })) {
    die(`run ${a.run} was already collected from other result files: a run is not re-written. Register a new run (qa.mjs start ${a.slug} --run <new id>) and run it again`);
  }
  for (const name of ["pw.json", "manual.yml"]) {
    const f = join(rdir, name);
    if (!began || !isFile(f)) continue;
    const t = (name === "pw.json" ? parseTime(get(or(get(loadJson(f), "stats"), new Map()), "startTime")) : null) ?? mtime(f);
    if (t < began - 2) die(`${name} was produced before run ${a.run} was registered: results belong to the run that produced them`);
  }
  const unknown: string[] = [];
  const pw = join(rdir, "pw.json");
  let rows = isFile(pw) ? playwrightRows(run, pw, unknown) : [];
  // A TC limited to some viewports skips itself on the others; those rows are not results.
  const vps = new Map<unknown, Set<any>>(casesOf(run.doc()).map((c) => [hash(get(c, "id")), setOf(list(c, "viewports"))]));
  const listed = (tc: unknown): Set<any> | null => { const v = vps.get(hash(tc)); return v?.size ? v : null; };
  rows = rows.filter((r) => { const v = listed(r.get("tc")); return !(r.get("status") === "skipped" && v && !v.has(r.get("viewport"))); });
  for (const m of each(loadYaml(join(rdir, "manual.yml"), []))) {
    if (!["pass", "fail", "blocked", "skipped"].includes(get(m, "status"))) die(`manual.yml: ${txt(get(m, "tc"))} status must be pass|fail|blocked|skipped`);
    const v = listed(get(m, "tc"));
    if (v && !v.has(hash(get(m, "viewport")))) die(`manual.yml: ${txt(get(m, "tc"))} lists viewports ${repr(order(v))}: give each row one of them as viewport:`);
    rows.push(new Map<string, unknown>([["tc", item(m, "tc")], ["title", get(m, "title", "")], ["viewport", get(m, "viewport", "manual")], ["status", item(m, "status")],
      ["duration_ms", 0], ["error", get(m, "error", "")], ["actual", get(m, "actual", "")],
      ["evidence", list(m, "evidence").map((e) => (path.isAbsolute(str(e)) ? rel(e, run.dir) : e))], ["source", "manual"],
      ...(yes(get(m, "needs")) ? [["needs", get(m, "needs")] as [string, unknown]] : [])]));
    if (item(m, "status") === "blocked" && !cannotRunRow(run, rows[rows.length - 1]!)) {
      print(`  WARN ${txt(item(m, "tc"))} is blocked without needs:, actual: and an evidence file: it counts as a failure (test-execution.md "When the environment cannot run a case")`);
    }
  }
  const product = yes(get(meta, "product")) ? productOf(run) : null, ran = setOf(rows.map((r) => txt(r.get("tc"))));
  const during = product ? movedIn(dict(get(meta, "product")), product) : [], steady = product !== null && !during.length; // still what the run was registered on
  const kept = steady ? standing(run, meta).kept.filter((r) => !ran.has(txt(item(r, "tc")))) : [];
  rows.push(...kept);
  if (!rows.length) die(`no results in ${rdir} (pw.json / manual.yml)`);
  const ready = setOf(casesOf(run.doc()).filter(isReady).map((c) => item(c, "id")));
  const out: Dict = new Map<string, unknown>([["run", a.run], ["collected", isoZ()], ["build", git(run.root, "rev-parse", "--short", "HEAD")],
    ["dirty_files", splitlines(git(run.root, "status", "--porcelain")).length], ["results", rows],
    ["registered", registered], ["seq", get(meta, "seq")], ["started", get(meta, "started")], ["cases", or(get(meta, "cases"), signatures(run.doc()))]]);
  if (yes(get(meta, "wave_build"))) {
    waveBuild(run, meta.get("wave_build")); // the build must still be the one the run was registered for
    out.set("wave_build", meta.get("wave_build"));
  }
  if (steady) { // a test edited while it ran: nobody knows which version gave the result
    const then = dict(or(get(meta, "tests"), new Map()));
    out.set("product", product).set("tests", new Map([...testPrints(run, run.doc())].map(([k, v]) => [k, get(then, k) === v ? v : "edited during the run"])));
  }
  out.set("sources", sources);
  writeText(join(rdir, "results.json"), dumps(out, { ascii: false, indent: 1 }));
  print(`${a.run}: ${rows.length} results · ${sorted(count(rows.map((r) => r.get("status"))), (e) => e[0]).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
  const spared = kept.reduce((n, r) => n + Number(or(get(r, "duration_ms"), 0)), 0);
  if (kept.length) print(`  ${kept.length} of them taken over from ${order(setOf(kept.map((r) => r.get("from")))).map(txt).join(", ")}: same product files, same case, same test${spared >= 60_000 ? `. They took ${Math.round(spared / 60_000)} min there` : ""}`);
  if (during.length) print(`  Changed during this run: ${named(during)}. Nothing is taken over into it, and no later run takes over from it`);
  for (const r of rows) {
    if (r.get("status") === "pass") continue;
    const why = or(get(r, "error"), get(r, "actual"), "");
    print(`  ${ljust(r.get("status").toUpperCase(), 7)} ${txt(r.get("tc"))} [${txt(r.get("viewport"))}] ${yes(why) ? cut(splitlines(str(why))[0]!, 0, 120) : ""}`);
  }
  for (const r of rows) if (r.get("status") === "pass" && !yes(r.get("evidence")) && !yes(get(r, "notes"))) print(`  WARN pass without evidence: ${txt(r.get("tc"))} [${txt(r.get("viewport"))}]`);
  for (const r of rows) if (r.get("status") === "pass" && yes(get(r, "rows"))) print(`  WARN ${txt(r.get("tc"))} [${txt(r.get("viewport"))}]: ${txt(r.get("rows"))} data rows ran: a row nobody ran is no pass. Loop over the rows of testcases.yml, one test.step('row 1: …') each`);
  const stray = order([...setOf(rows.map((r) => r.get("tc")))].filter((t) => !ready.has(t)));
  if (stray.length) print("  WARN results for TCs not ready in testcases.yml: " + joined(" ", stray));
  for (const t of unknown) print(`  WARN test without a TC id tag: ${t}`);
  if (!registered) {
    print("  WARN unregistered run: ordered by collection time. Register runs with qa.mjs start before executing them;" +
      " wave close accepts only a registered final run.");
  }
  writeMap(run);
}

// ---------------------------------------------------------------- status / exit criteria

const count = <X>(xs: Iterable<X>): Map<X, number> => { const n = new Map<X, number>(); for (const x of xs) n.set(hash(x), (n.get(x) ?? 0) + 1); return n; };

interface Criterion { name: string; ok: boolean; value: string }
interface Verdict { crit: Criterion[]; eff: Results; bugs: Dict[]; runs: string[]; notRun: Dict[] }

function evaluate(run: Run, doc: Dict): Verdict {
  const { errors, rows } = lint(run, null, false, true);
  const live: Dict[] = casesOf(doc).filter(isReady);
  const eff = effective(run, doc);
  const bugs = run.bugs();
  const runs = run.runIds();
  const id = (c: Dict): any => item(c, "id");
  const rate = (prio: string): [number, number] => {
    const cs = live.filter((c) => get(c, "priority") === prio);
    return [cs.filter((c) => statusOf(eff, id(c)) === "pass").length, cs.length];
  };
  const [p0, p0n] = rate("P0"), [p1, p1n] = rate("P1");
  const notRun = cannotRun(run, doc, eff), off = setOf(notRun.map((x) => x.get("tc")));
  const [o0, o1] = ["P0", "P1"].map((p) => notRun.filter((x) => x.get("priority") === p).length) as [number, number];
  const here = (n: number): string => (n ? ` · ${n} ca môi trường này không chạy được` : "");
  const covered = rows.filter((r) => r.ready > 0).length;
  const blocking = bugs.filter((b) => ["S1", "S2"].includes(get(b, "severity")) && !["closed", "rejected"].includes(get(b, "status")));
  const userOk = (b: Dict): boolean => typeof get(b, "user_ok") === "string" && Boolean(strip(get(b, "user_ok"))); // deferral needs the user's verbatim OK
  const loose = bugs.filter((b) => ["S3", "S4"].includes(get(b, "severity")) && (BUG_OPEN.includes(get(b, "status")) || (get(b, "status") === "deferred" && !userOk(b))));
  const noisy = live.filter((c) => get(c, "priority") === "P0" && rowsOf(eff, id(c)).some((r) => has(or(get(r, "error"), ""), "console errors / 5xx"))).map(id);
  const passes = live.flatMap((c) => rowsOf(eff, id(c)).filter((r) => item(r, "status") === "pass").map((r) => [id(c), r] as const));
  const noEv = order(setOf(passes.filter(([, r]) => !yes(get(r, "evidence")) && !yes(get(r, "notes"))).map(([cid]) => cid)));
  const gone = order(setOf(passes.flatMap(([cid, r]) => list(r, "evidence").filter((e) => !isFile(join(run.dir, str(e)))).map((e) => `${txt(cid)}:${e}`))));
  const stale = order(live.map(id).filter((c) => statusOf(eff, c) === "stale"));
  const negOpen: string[] = []; // the negative/security case a P0 criterion requires must pass, whatever its own priority
  for (const b of basisOf(doc)) {
    const no = refusal(b), done = (n: unknown): boolean => statusOf(eff, n) === "pass" || off.has(n);
    if (!no.asks) continue;
    const negs = no.named ?? live.filter((c) => covers(c, get(b, "id")) && isNegative(c)).map(id);
    if (negs.length && !(no.named ? negs.every(done) : negs.some(done))) negOpen.push(`${txt(item(b, "id"))}: ${joined(", ", negs)}`);
  }
  const p0ac = basisOf(doc).filter((b) => get(b, "kind") === "ac" && get(b, "priority") === "P0").map((b) => get(b, "id"));
  const below = live.filter((c) => get(c, "priority") !== "P0" && p0ac.some((ac) => covers(c, ac)) && statusOf(eff, id(c)) !== "pass" && !off.has(id(c))).map(id);
  const short = passes.filter(([, r]) => yes(get(r, "rows"))).map(([cid, r]) => `${txt(cid)}[${txt(get(r, "viewport"))}] ${txt(get(r, "rows"))}`);
  const last = runs[runs.length - 1];
  const pending = run.pending();
  const lastRows: Dict[] = last ? each(item(run.results(last), "results")) : [];
  const taken = lastRows.filter((r) => yes(get(r, "from")));
  const have = new Set(lastRows.map((r) => repr([item(r, "tc"), get(r, "viewport")]))), haveTc = setOf(lastRows.map((r) => item(r, "tc")));
  const missingLast = order(live.flatMap((c) => each(or(get(c, "viewports"), [null])).filter((vp) => (yes(vp) ? !have.has(repr([id(c), vp])) : !haveTc.has(id(c)))).map((vp) => (yes(vp) ? `${txt(id(c))}[${txt(vp)}]` : id(c)))));
  const crit: Criterion[] = [
    { name: "Bao phủ test basis (mọi mục có TC ready)", ok: covered === rows.length && !errors.length, value: `${covered}/${rows.length} mục; lint lỗi ${errors.length}` },
    { name: "P0 PASS 100%", ok: p0 > 0 && p0 + o0 === p0n && !below.length, value: `${p0}/${p0n}${here(o0)}${below.length ? ` · ca khác của tiêu chí P0 chưa đạt: ${joined(", ", below)}` : ""}` },
    { name: "Mọi dòng dữ liệu của ca đạt đều đã chạy", ok: !short.length, value: short.join(", ") || "đủ" },
    { name: "P1 PASS ≥ 95%", ok: p1n === o1 || p1 / (p1n - o1) >= 0.95, value: `${p1}/${p1n}${here(o1)}` },
    { name: "0 lỗi S1/S2 còn mở; S3/S4 mở phải được hoãn có đồng ý", ok: !blocking.length && !loose.length, value: `S1/S2 mở ${blocking.length} · S3/S4 chưa xử lý ${loose.length}` },
    { name: "Không lỗi console / 5xx trong luồng P0", ok: !noisy.length, value: joined(", ", noisy) || "0" },
    { name: "Mọi PASS có bằng chứng", ok: !noEv.length && !gone.length, value: joined(", ", [...noEv, ...gone.slice(0, 5).map((x) => `không thấy tệp ${x}`)]) || "đủ" },
    { name: "Kết quả khớp phiên bản test case hiện tại", ok: !stale.length, value: joined(", ", stale) || "khớp" },
    { name: "Ca âm/bảo mật bắt buộc của AC P0 đạt", ok: !negOpen.length, value: negOpen.join("; ") || "đạt" },
    { name: "Mọi run đã đăng ký đều đã collect (hoặc abort có lý do)", ok: !pending.length, value: pending.join(", ") || "đủ" },
    { name: "Lần chạy cuối chứa toàn bộ test point ready (TC × viewport)", ok: Boolean(last) && !missingLast.length,
      value: (last ?? "chưa chạy") + (taken.length ? ` (${taken.length} kết quả lấy lại từ ${order(setOf(taken.map((r) => get(r, "from")))).map(txt).join(", ")}: cùng bản code, cùng ca, cùng bài test)` : "") + (missingLast.length ? ` thiếu ${missingLast.length}: ${joined(", ", missingLast.slice(0, 6))}` : "") },
  ];
  const kept = walkState(run);
  if (kept) crit.push({ name: "Bản build giữ điều đã duyệt trên prototype", ...kept });
  return { crit, eff, bugs, runs, notRun };
}

/** Does the build keep what was approved on the prototype? Whether it does and what is left; null without walks.
 * A must difference is a defect; every other one needs a judgement (`accept` with its reason) before hand-over. */
function walkState(run: Run): { ok: boolean; value: string } | null {
  let cfg: any;
  try { cfg = parseJson(read(join(run.dir, "walks.json"))); } catch (e) { if (isOs(e) || isFault(e, "value")) return null; throw e; }
  let res = new Map<unknown, Dict>();
  try { res = new Map(list(parseJson(read(join(run.dir, "evidence", "walks", "walks.json"))), "results").map((r) => [hash(get(r, "id")), r])); }
  catch (e) { if (!isOs(e) && !isFault(e, "value")) throw e; }
  const want = list(cfg, "walks").filter((w) => !yes(get(w, "skip"))).map((w) => hash(get(w, "id")));
  const never = want.filter((w) => !res.has(w));
  const off = want.filter((w) => res.has(w) && !yes(get(res.get(w)!, "same")));
  const judge = new Map(want.map((w) => [w, res.has(w) ? list(res.get(w)!, "review").length : 0]));
  const open = [...judge.values()].reduce((a, n) => a + n, 0);
  const left: string[] = [];
  if (never.length) left.push(`chưa so ${never.length}: ${never.slice(0, 6).map(txt).join(", ")}`);
  if (off.length) left.push(`khác điều đã duyệt: ${off.slice(0, 6).map(txt).join(", ")}`);
  if (open) left.push(`${open} chỗ khác chưa xét: ${[...judge].filter(([, n]) => n).map(([k]) => txt(k)).join(", ")}`);
  return { ok: !left.length, value: left.join("; ") || `${want.length} màn/trạng thái` };
}

/** What the cases test (basis + each case's content and status), not how they are automated or what the last run said:
 * a review cites it, testcases.md carries it, feature-wave's trace chain compares it. */
function designFp(doc: Dict): string {
  const keep = ["id", "title", "covers", "type", "priority", "surface", "role", "preconditions", "data", "steps", "expected", "stage", "viewports"];
  // draft → ready is not a change
  const cases = casesOf(doc).map((c) => new Map<string, unknown>([...keep.map((k): [string, unknown] => [k, get(c, k)]), ["obsolete", get(c, "status") === "obsolete"]]));
  return sha256(dumps(new Map<string, unknown>([["basis", or(get(doc, "basis"), [])], ["cases", cases]]), { sort: true, ascii: false, dates: true }));
}

/** testcases.md is the map of this testcases.yml (its `source:` stamp) and nobody edited it by hand. */
function mapState(run: Run, fp: string): string {
  const out = join(run.dir, "testcases.md");
  if (!isFile(out)) return "missing";
  const [head, body = ""] = split(read(out), "\n", 1) as [string, string?];
  const m = search("body:([0-9a-f]{12})", head), src = search("source:([0-9a-f]{12})", head);
  if (!m || sha256(body).slice(0, 12) !== m[1]) return "edited by hand";
  return src?.[1] === fp.slice(0, 12) ? "current" : "older than testcases.yml";
}

/** Is the test design done (feature-wave `wave verify` reads it)? Ready cases and lint clean with --ready. The newest review in
 * reviews/review-r<n>.md, when somebody asked for one: `review_open` when it does not approve the cases as they are now. */
function designState(run: Run, doc: Dict): Dict {
  const { errors } = lint(run, null, false, true);
  const rdir = join(run.dir, "reviews");
  const revs = isDir(rdir) ? sorted(listdir(rdir).filter((f) => fullmatch(String.raw`review-r\d+\.md`, f)), (f) => Number(search(String.raw`\d+`, f)![0])) : [];
  const review = revs[revs.length - 1];
  const last = review ? read(join(rdir, review)) : "";
  const final = (pattern: string): string | undefined => finditer(pattern, last, "m").pop()?.[1];
  const approved = final(String.raw`^\W*Verdict:\W*(\w+)`) === "APPROVE";
  const fp = designFp(doc);
  const cited = final(String.raw`^\W*Cases:\W*([0-9a-f]{12})`), current = cited === fp.slice(0, 12);
  const open = review !== undefined && !approved && (cited === undefined || current);
  return new Map<string, unknown>([["ready_cases", casesOf(doc).filter(isReady).length], ["lint_errors", errors.length], ["approved", approved], ["review_current", current],
    ["reviewed", approved && current], ["review_open", open], ["review", review ?? null], ["map", mapState(run, fp)], ["fingerprint", fp]]);
}

/** Per wave stage: its ready P0 cases and those whose latest result passed (the stage smoke). */
function stageState(doc: Dict, eff: Results, notRun: Dict[]): Dict {
  const out: Dict = new Map();
  for (const c of casesOf(doc)) {
    if (!isReady(c) || get(c, "priority") !== "P0" || !yes(get(c, "stage"))) continue;
    const key = txt(get(c, "stage")), id = item(c, "id");
    if (!out.has(key)) out.set(key, new Map([["p0", []], ["pass", []], ["cannot_run", []]]));
    out.get(key).get("p0").push(id);
    if (statusOf(eff, id) === "pass") out.get(key).get("pass").push(id);
    if (notRun.some((x) => x.get("tc") === id)) out.get(key).get("cannot_run").push(id);
  }
  return out;
}

function cmdStatus(a: Values): void {
  const run = new Run(repoRoot(a.root), a.slug).need();
  run.upto = a.upto;
  const doc = run.doc();
  const cs = casesOf(doc);
  const by = count(cs.map((c) => get(c, "status")));
  const { crit, eff, bugs, runs, notRun } = evaluate(run, doc);
  const allOk = crit.every((c) => c.ok);
  if (a.json) {
    const results = runs.map((r) => run.results(r));
    const last: Dict = results[results.length - 1] ?? new Map();
    const metas = run.entries().map((r) => run.meta(r));
    print(dumps(new Map<string, unknown>([["ready", allOk], ["wave", get(doc, "wave")], ["runs", runs],
      ["last_run", runs[runs.length - 1] ?? null], ["last_build", get(last, "wave_build")],
      ["last_registered", yes(get(last, "registered"))],
      ["builds", order(setOf(results.map((r) => get(r, "wave_build")).filter(yes)))],
      ["pending", run.pending()],
      ["linked_waves", order(setOf([get(doc, "wave"), ...metas.map((m) => get(m, "wave"))].filter((w) => yes(w) && w !== "null")))],
      ["run_info", results.map((r, i) => new Map<string, unknown>([["run", runs[i]], ["build", get(r, "wave_build")], ["registered", yes(get(r, "registered"))],
        ["fail", each(item(r, "results")).filter((x) => ["fail", "flaky", "blocked"].includes(item(x, "status")) && !cannotRunRow(run, x)).length]]))],
      ["registered_builds", order(setOf(metas.map((m) => get(m, "wave_build")).filter(yes)))],
      ["design", designState(run, doc)],
      ["stages", stageState(doc, eff, notRun)],
      ["cannot_run", notRun],
      ["criteria", crit.map((c) => new Map<string, unknown>([["name", c.name], ["ok", c.ok], ["value", c.value]]))]]), { ascii: false }));
    return;
  }
  print(`cases: ${cs.length} · ${[...by].map(([k, v]) => `${txt(k)} ${v}`).join(" · ")}`);
  print(`runs: ${runs.join(", ") || "none"}`);
  print("latest result per TC: " + (sorted(count([...eff.values()].map((e) => e.status)), (e) => e[0]).map(([k, v]) => `${k} ${v}`).join(" · ") || "none"));
  const open = bugs.filter((b) => BUG_OPEN.includes(get(b, "status")));
  print(`defects: ${bugs.length} · open ${open.length}`);
  for (const b of open) print(`  ${txt(item(b, "id"))} ${get(b, "severity")} ${get(b, "status")} owner=${txt(get(b, "owner"))} ${txt(get(b, "title"))}`);
  print("exit criteria:");
  for (const c of crit) print(`  [${c.ok ? "x" : " "}] ${c.name} — ${c.value}`);
  for (const x of notRun) print(`  NOT RUN HERE ${txt(x.get("tc"))} ${txt(x.get("priority"))} · tried: ${txt(x.get("tried"))} · needs: ${txt(x.get("needs"))}`);
  print("VERDICT: " + (!allOk ? "NOT READY" : notRun.length ? `READY TO HAND OVER, ${notRun.length} CASE(S) NOT RUN HERE` : "READY TO HAND OVER"));
}

// ---------------------------------------------------------------- report

const CSS = `
:root{--bg:#f7f7f5;--card:#fff;--ink:#1d1d1b;--mute:#62625d;--line:#deded8;--pass:#1f7a3a;--fail:#b3261e;--warn:#8a5a00;--info:#2457a6;--chip:#efefea}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#141413;--card:#1f1f1d;--ink:#ececE8;--mute:#a3a39c;--line:#363633;--pass:#5cc27a;--fail:#ff8a80;--warn:#e0b252;--info:#8fb4ff;--chip:#2a2a27}}
:root[data-theme=dark]{--bg:#141413;--card:#1f1f1d;--ink:#ececE8;--mute:#a3a39c;--line:#363633;--pass:#5cc27a;--fail:#ff8a80;--warn:#e0b252;--info:#8fb4ff;--chip:#2a2a27}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:1100px;margin:0 auto;padding:16px}h1{font-size:24px;margin:8px 0}h2{font-size:18px;margin:28px 0 8px;border-bottom:1px solid var(--line);padding-bottom:4px}
h3{font-size:15px;margin:0 0 6px}.mute{color:var(--mute)}.card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:12px;margin:8px 0}
.verdict{font-size:18px;font-weight:700;padding:10px 14px;border-radius:10px;border:2px solid}.ok{color:var(--pass);border-color:var(--pass)}.bad{color:var(--fail);border-color:var(--fail)}
.b{display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:600;border:1px solid currentColor;white-space:nowrap}
.pass{color:var(--pass)}.fail,.flaky{color:var(--fail)}.blocked,.skipped,.none,.stale{color:var(--warn)}.chip{background:var(--chip);border-radius:6px;padding:0 6px;font-size:12px;margin-right:4px;display:inline-block}
table{border-collapse:collapse;width:100%;font-size:14px}th,td{border-bottom:1px solid var(--line);padding:6px;text-align:left;vertical-align:top}th{color:var(--mute);font-weight:600}
.scroll{overflow-x:auto}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}.stat{font-size:22px;font-weight:700}
.shots{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}.shots a{display:block;width:180px}.shots img{width:100%;border:1px solid var(--line);border-radius:6px;background:#fff}
.shots figcaption{font-size:12px;color:var(--mute);word-break:break-all}pre{white-space:pre-wrap;word-break:break-word;background:var(--chip);padding:8px;border-radius:6px;font-size:12px;max-height:260px;overflow:auto}
.filters{display:flex;flex-wrap:wrap;gap:8px;align-items:center;position:sticky;top:0;background:var(--bg);padding:8px 0;z-index:2}
select,input{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:6px;padding:4px 8px}
button{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:6px;padding:4px 10px;cursor:pointer}
details>summary{cursor:pointer}svg text{fill:var(--ink);font-size:12px}svg .box{fill:var(--card);stroke:var(--line)}svg .arr{stroke:var(--mute);fill:none;marker-end:url(#ah)}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:8px}@media (max-width:640px){.pair{grid-template-columns:1fr}.shots a{width:46%}}
`;

const JS = `
const q=s=>document.querySelector(s);function f(){const st=q('#fs').value,pr=q('#fp').value,ty=q('#ft').value,su=q('#fu').value,tx=q('#fx').value.toLowerCase();let n=0;
document.querySelectorAll('.tc').forEach(e=>{const ok=(!st||e.dataset.st===st)&&(!pr||e.dataset.pr===pr)&&(!ty||e.dataset.ty===ty)&&(!su||e.dataset.su===su)&&(!tx||e.textContent.toLowerCase().includes(tx));e.style.display=ok?'':'none';n+=ok});q('#fn').textContent=n+' TC';}
document.querySelectorAll('.filters select,.filters input').forEach(e=>e.addEventListener('input',f));
q('#theme').onclick=()=>{const r=document.documentElement;r.dataset.theme=r.dataset.theme==='dark'?'light':'dark'};
`;

const SYM = new Map([["pass", "✓ PASS"], ["fail", "✗ FAIL"], ["flaky", "≈ FLAKY"], ["blocked", "⦸ BLOCKED"], ["skipped", "– SKIPPED"],
  ["stale", "↻ TEST CASE ĐÃ ĐỔI"], ["none", "· CHƯA CHẠY"]]);

const ENTITY: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#x27;" };
const esc = (s: unknown): string => txt(s ?? "").replace(/[&<>"']/g, (c) => ENTITY[c]!);
const escList = (d: Dict, key: string): string => esc(joined(", ", list(d, key)));
const badge = (st: string): string => `<span class="b ${esc(st)}">${SYM.get(st) ?? esc(st)}</span>`;

/** Heading → text for the "## heading" sections of a markdown file that start with one of the names. */
function mdSections(file: string, names: string[]): Map<string, string> {
  const out = new Map<string, string>();
  if (!isFile(file)) return out;
  for (const m of finditer(String.raw`^## (.+?)\n(.*?)(?=^## |\Z)`, read(file), "sm")) {
    for (const n of names) if (strip(m[1]!).toLowerCase().startsWith(n.toLowerCase())) out.set(n, strip(m[2]!));
  }
  return out;
}

function img(run: Run, file: string, embed: boolean): string {
  const full = join(run.dir, str(file)), low = file.toLowerCase();
  const name = esc(file.split(path.sep === "\\" ? /[\\/]/ : "/").pop());
  if (![".png", ".jpg", ".jpeg", ".webp"].some((x) => low.endsWith(x))) return `<a href="${esc(file)}">${name}</a>`;
  const src = embed && isFile(full) && low.endsWith(".png") ? "data:image/png;base64," + fs.readFileSync(full).toString("base64") : esc(file);
  return `<a href="${esc(file)}" target="_blank"><img loading="lazy" src="${src}" alt="${name}"><figcaption>${name}</figcaption></a>`;
}

function flowSvg(n: { basis: number; cases: number; ready: number; runs: number; bugs: number; open: number }, verdict: string): string {
  const boxes = [["Test basis", `${n.basis} mục`], ["Test case", `${n.ready}/${n.cases} ready`], ["Lần chạy", `${n.runs}`], ["Lỗi", `${n.bugs} · mở ${n.open}`], ["Kết luận", verdict]] as const;
  const labels = ["thiết kế", "tự động hoá", "FAIL → BUG", "đóng hết S1/S2"];
  const w = 150, step = 190;
  const parts = [`<svg viewBox="0 0 ${boxes.length * step} 110" width="100%" role="img" aria-label="Quy trình kiểm thử">`,
    '<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>'];
  boxes.forEach(([t, v], i) => {
    const x = i * step, x2 = x + w;
    parts.push(`<rect class="box" x="${x}" y="30" width="${w}" height="56" rx="8"/><text x="${x + 10}" y="52" font-weight="600">${esc(t)}</text><text x="${x + 10}" y="72">${esc(v)}</text>`);
    if (i < labels.length) parts.push(`<path class="arr" d="M${x2 + 2} 58 L${x + step - 4} 58"/><text x="${x2 - 10}" y="20">${esc(labels[i])}</text>`);
  });
  // from "Lỗi" back to "Lần chạy"
  parts.push('<path class="arr" d="M645.0 88 Q645.0 104 570 104 L530 104 Q455.0 104 455.0 88" stroke-dasharray="4 3"/>', '<text x="536" y="100">sửa → test lại</text></svg>');
  return parts.join("");
}

function cmdReport(a: Values): void {
  const run = new Run(repoRoot(a.root), a.slug).need();
  const doc = run.doc();
  const { crit, eff, bugs, runs, notRun } = evaluate(run, doc);
  const { warns, rows } = lint(run);
  const live = liveCases(doc);
  const ready = live.filter(isReady);
  const id = (c: Dict): any => item(c, "id");
  const st = (c: Dict): string => statusOf(eff, id(c)) ?? "none";
  const plan: boolean = a.plan;
  const ok = crit.every((c) => c.ok) && !plan;
  const verdict = plan ? "KẾ HOẠCH — CHƯA CHẠY" : !ok ? "CHƯA ĐẠT" : notRun.length ? `SẴN SÀNG BÀN GIAO, CÒN ${notRun.length} CA CHƯA CHẠY ĐƯỢC` : "SẴN SÀNG BÀN GIAO";
  const open = bugs.filter((b) => BUG_OPEN.includes(get(b, "status")));
  const notes = mdSections(join(run.dir, "STATUS.md"), ["Deviations", "Blocking factors", "Residual risks", "Lessons learned", "Fact / Assumption / Unknown"]);
  const wave = get(doc, "wave");
  const waveStatus = yes(wave) && wave !== "null" ? join(run.root, ".wave", txt(wave), "STATUS.md") : null;
  const build = waveStatus ? mdSections(waveStatus, ["Stage log", "AC board"]) : new Map<string, string>();
  const base = or(get(doc, "base"), "");
  const diffstat = yes(base) && !str(base).startsWith("<") ? git(run.root, "diff", "--shortstat", base) : "";
  const last = runs[runs.length - 1];
  const title = esc(or(get(doc, "feature"), run.slug));
  const o = ['<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'];
  if (last && !plan) {
    const bound = str(get(run.results(last), "wave_build", ""));
    o.push(`<meta name="qa-slug" content="${esc(run.slug)}">`, `<meta name="qa-run" content="${esc(last)}">`);
    if (fullmatch("[a-f0-9]{64}", bound)) o.push(`<meta name="wave-build" content="${bound}">`);
  }
  o.push(`<title>Kiểm thử ${title}</title><style>${CSS}</style></head><body><main>`,
    `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span class="mute">Báo cáo hoàn thành kiểm thử · ${esc(run.slug)} · ${isoZ()}</span><button id="theme" type="button">Sáng/Tối</button></div>`,
    `<h1>${title}</h1>`);
  o.push(`<p class="verdict ${ok ? "ok" : "bad"}">${ok ? "✓" : "✗"} ${verdict}</p>`);
  const p0 = crit.find((c) => c.name.startsWith("P0"))!.value;
  const summary = `${ready.length} test case ready / ${rows.length} mục test basis. ` + (!last ? "Chưa có lần chạy."
    : `P0 PASS ${p0}; lỗi mở ${open.length} (${open.filter((b) => ["S1", "S2"].includes(get(b, "severity"))).length} nghiêm trọng S1/S2). Lần chạy cuối: ${last}.`);
  o.push(`<p>${esc(summary)} Chế độ: ${esc(get(doc, "mode"))}${waveStatus ? " · wave " + esc(wave) : ""} · BASE ${esc(cut(txt(base), 0, 10))}.</p>`);
  if (notRun.length && !plan) {
    o.push('<h2>Chưa chạy được ở môi trường này</h2><div class="card scroll"><table><tr><th>Ca</th><th>Đã thử</th><th>Cần có để chạy</th></tr>');
    for (const x of notRun) o.push(`<tr><td>${esc(txt(x.get("tc")))} ${esc(txt(x.get("title")))}</td><td>${esc(txt(x.get("tried")))}</td><td>${esc(txt(x.get("needs")))}</td></tr>`);
    o.push("</table></div>");
  }
  o.push('<h2>Quy trình</h2><div class="card scroll"><div style="min-width:760px">' +
    flowSvg({ basis: rows.length, cases: live.length, ready: ready.length, runs: runs.length, bugs: bugs.length, open: open.length }, verdict) + "</div></div>");
  if (!plan) {
    o.push('<h2>Tiêu chí kết thúc</h2><div class="card scroll"><table><tr><th>Tiêu chí</th><th>Đạt?</th><th>Giá trị đo</th></tr>');
    for (const c of crit) o.push(`<tr><td>${esc(c.name)}</td><td>${badge(c.ok ? "pass" : "fail")}</td><td>${esc(c.value)}</td></tr>`);
    o.push("</table></div>");
  }
  // measures
  const cnt = count(ready.map(st));
  o.push('<h2>Số liệu</h2><div class="grid">');
  for (const s of ["pass", "fail", "flaky", "blocked", "stale", "skipped", "none"]) {
    if (cnt.get(s) || s === "pass" || s === "fail") o.push(`<div class="card"><div class="stat ${s}">${cnt.get(s) ?? 0}</div>${SYM.get(s)}</div>`);
  }
  o.push("</div>");
  /** Table cells: passed, failed or flaky, other. */
  const tally = (sts: string[]): string => {
    const pass = sts.filter((s) => s === "pass").length, fail = sts.filter((s) => s === "fail" || s === "flaky").length;
    return `<td>${pass}</td><td>${fail}</td><td>${sts.length - pass - fail}</td>`;
  };
  for (const [key, label] of [["priority", "Theo mức ưu tiên"], ["type", "Theo loại test"], ["surface", "Theo bề mặt"]] as const) {
    o.push(`<details class="card"><summary>${label}</summary><div class="scroll"><table><tr><th>${key}</th><th>TC</th><th>PASS</th><th>FAIL/FLAKY</th><th>Chưa chạy/khác</th></tr>`);
    for (const v of sorted(new Set(ready.map((c) => txt(get(c, key)))))) {
      const cs = ready.filter((c) => txt(get(c, key)) === v);
      o.push(`<tr><td>${esc(v)}</td><td>${cs.length}</td>${tally(cs.map(st))}</tr>`);
    }
    o.push("</table></div></details>");
  }
  // coverage matrix
  o.push('<h2>Ma trận bao phủ (test basis → test case)</h2><div class="card scroll"><table><tr><th>Mục</th><th>Loại</th><th>Ưu tiên</th><th>Nội dung</th><th>Test case (kết quả mới nhất)</th></tr>');
  for (const [bid, b] of new Map<unknown, Dict>(basisOf(doc).filter((b) => yes(get(b, "id"))).map((b) => [hash(get(b, "id")), b]))) {
    const cells = live.filter((c) => covers(c, bid)).map((c) => `<span class="chip">${esc(id(c))} ${cut(SYM.get(st(c)) ?? "", 0, 1)}</span>`).join(" ") || '<span class="b fail">✗ chưa có</span>';
    const extra = get(b, "kind") === "impact" ? `<div class="mute">đổi: ${escList(b, "changed")} → ${escList(b, "reaches")}<br>căn cứ: ${esc(get(b, "evidence"))}</div>` : "";
    o.push(`<tr><td>${esc(bid)}</td><td>${esc(get(b, "kind"))}</td><td>${esc(get(b, "priority"))}</td><td>${esc(get(b, "text"))}${extra}</td><td>${cells}</td></tr>`);
  }
  o.push("</table></div>");
  if (warns.length) o.push(`<details class="card"><summary>Cảnh báo lint (${warns.length})</summary><pre>${esc(warns.join("\n"))}</pre></details>`);
  // defects
  if (!plan) {
    o.push(`<h2>Lỗi (${bugs.length} · đang mở ${open.length})</h2>`);
    if (open.length) {
      o.push('<div class="card"><h3>Gửi team thi công — lỗi đang mở</h3><div class="scroll"><table><tr><th>ID</th><th>Mức</th><th>Trạng thái</th><th>Owner</th><th>TC</th><th>Mô tả</th></tr>');
      for (const b of open) {
        o.push(`<tr><td><a href="${esc(b.get("_path"))}">${esc(id(b))}</a></td><td>${esc(get(b, "severity"))}/${esc(get(b, "priority"))}</td><td>${esc(get(b, "status"))}</td><td>${esc(get(b, "owner"))}</td><td>${escList(b, "tcs")}</td><td>${esc(get(b, "title"))}</td></tr>`);
      }
      o.push("</table></div></div>");
    }
    for (const b of bugs) {
      o.push(`<details class="card"><summary><b>${esc(id(b))}</b> ${esc(get(b, "severity"))} · ${esc(get(b, "status"))} · mở lại ${esc(get(b, "reopen_count", 0))} lần — ${esc(get(b, "title"))}</summary>` +
        `<p class="mute">owner ${esc(get(b, "owner"))} · TC ${escList(b, "tcs")} · basis ${escList(b, "covers")} · build ${esc(get(b, "build"))} · fix ${esc(or(get(b, "fix_commit"), "-"))}</p>` +
        `<pre>${esc(list(b, "history").map(txt).join("\n"))}</pre><pre>${esc(strip(b.get("_body")))}</pre></details>`);
    }
  }
  // run history + before/after
  if (runs.length) {
    o.push('<h2>Lịch sử chạy</h2><div class="card scroll"><table><tr><th>Lần chạy</th><th>Build</th><th>Kết quả</th><th>PASS</th><th>FAIL</th><th>Khác</th></tr>');
    const hist: { run: string; status: Map<unknown, string>; rows: Map<unknown, Dict[]> }[] = [];
    for (const rid of runs) {
      const res = run.results(rid);
      const by = new Map<unknown, Dict[]>();
      for (const r of each(item(res, "results"))) by.set(hash(item(r, "tc")), [...(by.get(item(r, "tc")) ?? []), r]);
      const status = new Map([...by].map(([tc, rs]) => [tc, combine(rs.map((r) => item(r, "status")))]));
      hist.push({ run: rid, status, rows: by });
      const dirty = yes(get(res, "dirty_files")) ? ` (+${txt(get(res, "dirty_files"))} file chưa commit)` : "";
      o.push(`<tr><td>${esc(rid)}</td><td>${esc(get(res, "build"))}${esc(dirty)}</td><td>${status.size} TC</td>${tally([...status.values()])}</tr>`);
    }
    o.push("</table></div>");
    const pairs = ready.flatMap((c) => {
      const seq = hist.filter((h) => h.status.has(id(c)));
      const fail = seq.filter((h) => ["fail", "flaky"].includes(h.status.get(id(c))!)).pop(), pass = seq[seq.length - 1];
      return fail && pass!.status.get(id(c)) === "pass" ? [{ c, fail, pass: pass! }] : [];
    });
    if (pairs.length) o.push(`<h2>Trước / sau khi sửa (${pairs.length} TC)</h2>`);
    for (const { c, fail, pass } of pairs) {
      const shots = (h: typeof fail): string => h.rows.get(id(c))!.flatMap((r) => list(r, "evidence")).slice(0, 3).map((e) => img(run, e, a.embed)).join("") || '<span class="mute">không có ảnh</span>';
      o.push(`<div class="card"><h3>${esc(id(c))} ${esc(get(c, "title"))}</h3><div class="pair"><div>${badge("fail")} ${esc(fail.run)}<div class="shots">${shots(fail)}</div></div>` +
        `<div>${badge("pass")} ${esc(pass.run)}<div class="shots">${shots(pass)}</div></div></div></div>`);
    }
  }
  // build section
  if (build.size || diffstat) {
    o.push('<h2>Thi công</h2><div class="card">');
    if (diffstat) o.push(`<p>Thay đổi so với BASE: ${esc(diffstat)}</p>`);
    for (const [k, v] of build) o.push(`<details><summary>${esc(k)}</summary><pre>${esc(v)}</pre></details>`);
    o.push("</div>");
  }
  // cases
  const options = (vs: Iterable<string>): string => [...vs].map((v) => `<option>${esc(v)}</option>`).join("");
  o.push('<h2>Chi tiết test case</h2><div class="filters">' +
    '<select id="fs" aria-label="Trạng thái"><option value="">Mọi trạng thái</option>' + [...SYM].map(([k, v]) => `<option value="${k}">${v}</option>`).join("") + "</select>" +
    '<select id="fp" aria-label="Ưu tiên"><option value="">Mọi ưu tiên</option>' + options(PRIORITIES) + "</select>" +
    '<select id="ft" aria-label="Loại"><option value="">Mọi loại</option>' + options(sorted(new Set(live.map((c) => txt(get(c, "type")))))) + "</select>" +
    '<select id="fu" aria-label="Bề mặt"><option value="">Mọi bề mặt</option>' + options(sorted(new Set(live.map((c) => txt(get(c, "surface")))))) + "</select>" +
    `<input id="fx" type="search" placeholder="Tìm…" aria-label="Tìm"><span id="fn" class="mute">${live.length} TC</span></div>`);
  const items = (vs: unknown[]): string => vs.map((x) => `<li>${esc(x)}</li>`).join("");
  for (const c of live) {
    const e = eff.get(hash(id(c)));
    const s = plan ? "none" : st(c);
    o.push(`<div class="card tc" data-st="${esc(s)}" data-pr="${esc(get(c, "priority"))}" data-ty="${esc(get(c, "type"))}" data-su="${esc(get(c, "surface"))}">` +
      `<h3>${badge(s)} ${esc(id(c))} · ${esc(get(c, "title"))}</h3>` +
      `<div><span class="chip">${esc(get(c, "priority"))}</span><span class="chip">${esc(get(c, "type"))}</span><span class="chip">${esc(or(get(c, "technique"), "-"))}</span>` +
      `<span class="chip">${esc(get(c, "surface"))}</span><span class="chip">vai trò ${esc(or(get(c, "role"), "-"))}</span><span class="chip">${escList(c, "viewports")}</span>` +
      `<span class="chip">covers ${escList(c, "covers")}</span>${yes(get(c, "stage")) ? "<span class=chip>" + esc(get(c, "stage")) + "</span>" : ""}<span class="chip">${esc(get(c, "status"))}</span></div>`);
    o.push("<details><summary>Bước & kết quả mong đợi</summary>");
    if (yes(get(c, "preconditions"))) o.push(`<p class="mute">Tiền điều kiện:</p><ul>${items(list(c, "preconditions"))}</ul>`);
    o.push(`<ol>${items(list(c, "steps"))}</ol><p class="mute">Mong đợi:</p><ul>${items(list(c, "expected"))}</ul><p class="mute">Tự động hoá: ${esc(get(c, "automation"))}</p></details>`);
    if (!plan) {
      for (const r of e?.rows ?? []) {
        o.push(`<div style="margin-top:6px">${badge(item(r, "status"))} <b>${esc(item(r, "viewport"))}</b> <span class="mute">${esc(e!.run)} · ${txt(div(get(r, "duration_ms", 0), 1000))}s ${esc(get(r, "flaky", ""))}</span>`);
        if (yes(get(r, "actual"))) o.push(`<div>Thực tế: ${esc(r.get("actual"))}</div>`);
        if (yes(get(r, "error"))) o.push(`<pre>${esc(r.get("error"))}</pre>`);
        if (yes(get(r, "notes"))) o.push(`<pre>${esc(joined("\n", each(r.get("notes"))))}</pre>`);
        const ev = list(r, "evidence");
        if (ev.length) o.push(`<div class="shots">${ev.map((x) => img(run, x, a.embed)).join("")}</div>`);
        o.push("</div>");
      }
      const mine = bugs.filter((b) => has(or(get(b, "tcs"), []), id(c))).map(id);
      if (mine.length) o.push(`<p class="mute">Lỗi liên quan: ${esc(joined(", ", mine))}</p>`);
    }
    o.push("</div>");
  }
  // completion notes
  o.push('<h2>Sai lệch · Cản trở · Rủi ro còn lại · Bài học</h2><div class="card">');
  for (const [k, label] of [["Deviations", "Sai lệch so với kế hoạch"], ["Blocking factors", "Yếu tố cản trở"], ["Residual risks", "Rủi ro còn lại"], ["Lessons learned", "Bài học"]] as const) {
    o.push(`<h3>${label}</h3><pre>${esc(notes.get(k) ?? "chưa ghi")}</pre>`);
  }
  o.push(`</div><h2>Fact / Assumption / Unknown</h2><div class="card"><pre>${esc(notes.get("Fact / Assumption / Unknown") ?? "chưa ghi")}</pre></div>`);
  const srcs = ["testcases.yml", "STATUS.md", ...runs.map((r) => `runs/${r}/results.json`), ...bugs.map((b) => txt(b.get("_path")))].map((s) => `.qa/${run.slug}/${s}`);
  if (waveStatus && isFile(waveStatus)) srcs.push(rel(waveStatus, run.root));
  o.push('<h2>Nguồn</h2><div class="card"><ul>' + srcs.map((s) => `<li><code>${esc(s)}</code></li>`).join("") + "</ul>" +
    '<p class="mute">Số liệu tính bởi qa.mjs từ các file trên; trạng thái từng TC = kết quả của lần chạy gần nhất có TC đó.</p></div>');
  o.push(`</main><script>${JS}</script></body></html>`);
  const out: string = a.out || join(run.dir, plan ? "plan.html" : "report.html");
  writeText(out, o.join("\n"));
  writeMap(run, doc, [], warns);
  print(`${out} · ${verdict} · ${live.length} TC · ${runs.length} runs · ${bugs.length} defects (${open.length} open)`);
}

// ---------------------------------------------------------------- main

function main(): number | void {
  const helping = process.argv.slice(2).some((x) => x === "-h" || x === "--help");
  const p = new Parser("qa.mjs", DOC);
  p.add("--root", { help: "repo root (default: git toplevel or cwd)" });
  p.subparsers("cmd");
  const cmd = (name: string, help: string): Parser => p.sub(name, help).add("slug");
  cmd("init", "create .qa/<slug>/").add("--wave").add("--base");
  cmd("lint", "validate testcases.yml + coverage gate")
    .add("--spec", { help: "an AC table file to compare with basis instead of the linked wave plan (legacy)" })
    .add("--impl", { action: "true", help: "ready TCs must have their @tag in the automation file" })
    .add("--ready", { action: "true", help: "coverage counts ready cases only" });
  cmd("select", "TCs to re-run after a fix")
    .add("--since", { help: "git rev; files changed since it drive impact regression" })
    .add("--bug", { help: "only this defect: confirmation + same-basis regression (builder self-check)" })
    .add("--stage", { help: "P0 TCs of this stage (per-stage smoke)" });
  cmd("start", "register a run before executing it").add("--run", { required: true })
    .add("--build-id", { help: "wave build-id of the build this run tests (wave-linked final QA)" });
  cmd("abort", "close a registered run that produced no results, with the reason").add("--run", { required: true }).add("--reason", { required: true });
  cmd("collect", "normalize a run into results.json").add("--run", { required: true })
    .add("--build-id", { help: "optional: must equal the build the run was registered for" });
  cmd("status", "summary + exit criteria")
    .add("--json", { action: "true", help: "machine-readable verdict (wave close)" })
    .add("--upto", { help: "verdict as of this collected run (wave close: the build's own run)" });
  cmd("report", "HTML test completion report")
    .add("--plan", { action: "true", help: "design only, before execution" })
    .add("--embed", { action: "true", help: "inline PNG evidence (bigger file, shareable alone)" })
    .add("--out");
  // --root is also taken after the command, where the usage line and the help do not repeat it.
  if (!helping) for (const s of p.subs.values()) { const usage = s.usage(); s.usage = () => usage; s.add("--root", { dest: "sub_root" }); }
  const a = p.parse();
  a.root = a.sub_root ?? a.root;
  const run: Record<string, (a: Values) => number | void> =
    { init: cmdInit, lint: cmdLint, select: cmdSelect, start: cmdStart, abort: cmdAbort, collect: cmdCollect, status: cmdStatus, report: cmdReport };
  return run[a.cmd]!(a);
}

run(main);
