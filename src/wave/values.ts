/**
 * Values the ledger is made of. wave.json is written and hashed by every release, so numbers keep their form (1.0 stays
 * 1.0), keys keep their order and a missing key is an error with the key's name.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { cmp, finditer, fnmatch, len, posix, re, relTo, repr, resolve, sorted, walk } from "../lib/py.js";

/** A refusal: `wave: <message>`, exit 1. */
export class Refusal extends Error {}
export class MissingKey extends Error { constructor(key: string) { super(repr(key)); } }
/** A child process that ended with a code other than 0. */
export class ChildFailed extends Error {
  constructor(cmd: string[], code: number, readonly stdout: string, readonly stderr: string) {
    super(`Command (${cmd.map(repr).join(", ")}) returned non-zero exit status ${code}.`);
  }
}
export class ChildTimeout extends Error {
  constructor(cmd: string[], seconds: number) { super(`Command '(${cmd.map(repr).join(", ")})' timed out after ${seconds} seconds`); }
}
export const isOsError = (e: unknown): e is NodeJS.ErrnoException => e instanceof Error && typeof (e as NodeJS.ErrnoException).code === "string" && "syscall" in e;
/** What a check, a git call or a file read may refuse with: the caller turns it into a line of its report. */
export const isRefusalOrOs = (e: unknown): boolean => e instanceof Refusal || isOsError(e);
export const isChildError = (e: unknown): boolean => e instanceof ChildFailed || e instanceof ChildTimeout || isOsError(e);

const STRERROR: Record<string, [number, string]> = {
  EPERM: [1, "Operation not permitted"], ENOENT: [2, "No such file or directory"], EACCES: [13, "Permission denied"], EBUSY: [16, "Device or resource busy"],
  EEXIST: [17, "File exists"], ENOTDIR: [20, "Not a directory"], EISDIR: [21, "Is a directory"], EINVAL: [22, "Invalid argument"], ENOSPC: [28, "No space left on device"],
  EROFS: [30, "Read-only file system"], ENAMETOOLONG: [36, "File name too long"], ENOTEMPTY: [39, "Directory not empty"], ELOOP: [40, "Too many levels of symbolic links"],
};
/** The message of an error, with system errors as `[Errno 2] No such file or directory: '<path>'`. */
export function errText(e: unknown): string {
  if (!isOsError(e)) return e instanceof Error ? e.message : String(e);
  const [n, what] = STRERROR[e.code!] ?? [Math.abs(e.errno ?? 0), e.message];
  const to = (e as { dest?: string }).dest;
  return `[Errno ${n}] ${what}` + (e.path === undefined ? "" : `: ${repr(e.path)}`) + (to === undefined ? "" : ` -> ${repr(to)}`);
}

/** An ordered dictionary: integer-like keys keep their place, and at() refuses a missing key. */
export class Dict extends Map<string, any> {
  at(k: string): any { if (!this.has(k)) throw new MissingKey(k); return super.get(k); }
  override get(k: string, dflt: any = null): any { return this.has(k) ? super.get(k) : dflt; }
  /** The value of k, stored first when it is missing. */
  init(k: string, value: any): any { if (!this.has(k)) this.set(k, value); return super.get(k); }
  pop(k: string, dflt: any = null): any { const v = this.get(k, dflt); this.delete(k); return v; }
  update(o: Dict): this { for (const [k, v] of o) this.set(k, v); return this; }
}
export const dict = (o: Record<string, unknown> = {}): Dict => new Dict(Object.entries(o));

/** A number written with a point or an exponent. */
export class Float { constructor(readonly v: number) {} }
export const num = (x: unknown): number => (x instanceof Float ? x.v : Number(x));
export function floatText(v: number): string {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? "nan" : v > 0 ? "inf" : "-inf";
  if (v === 0) return Object.is(v, -0) ? "-0.0" : "0.0";
  const [m, e] = v.toExponential().split("e") as [string, string];
  const x = Number(e);
  if (x < -4 || x >= 16) return `${m}e${x < 0 ? "-" : "+"}${String(Math.abs(x)).padStart(2, "0")}`;
  return Number.isInteger(v) ? v.toFixed(1) : String(v);
}
/** x with three decimals; an exact half goes to the even digit. */
export function fixed3(x: unknown): string {
  const v = num(x);
  if (Number.isInteger(v * 16) && Math.abs(v * 16) % 2 === 1) { // only sixteenths are an exact half at three decimals
    const n = Math.floor(v * 1000);
    return ((n % 2 ? n + 1 : n) / 1000).toFixed(3);
  }
  return v.toFixed(3);
}

/** False for null, false, 0, "" and empty lists, sets and dictionaries. */
export const truthy = (x: unknown): boolean =>
  Array.isArray(x) ? x.length > 0 : x instanceof Map || x instanceof Set ? x.size > 0 : x instanceof Float ? x.v !== 0 : Boolean(x);
export function eq(a: any, b: any): boolean {
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => eq(x, b[i]));
  if (a instanceof Map) return b instanceof Map && a.size === b.size && [...a].every(([k, v]) => b.has(k) && eq(v, (b as Dict).get(k)));
  if (typeof a === "number" || a instanceof Float) return (typeof b === "number" || b instanceof Float) && num(a) === num(b);
  return (a ?? null) === (b ?? null);
}

const NUMBER = /-?(?:0|[1-9][0-9]*)(\.[0-9]+)?([eE][-+]?[0-9]+)?/y;
/** Reads JSON: objects as Dict, 1.0 as Float; an error names the line and column. */
export function loads(s: string): any {
  let i = 0;
  const fail = (m: string, at = i): never => {
    const before = s.slice(0, at);
    throw new Refusal(`${m}: line ${before.split("\n").length} column ${len(before.slice(before.lastIndexOf("\n") + 1)) + 1} (char ${len(before)})`);
  };
  const ws = (): void => { while (i < s.length && " \t\n\r".includes(s[i]!)) i++; };
  const text = (): string => {
    const begin = i++;
    let r = "";
    for (;;) {
      const c = s[i];
      if (c === undefined) return fail("Unterminated string starting at", begin);
      if (c === '"') { i++; return r; }
      if (c < " ") return fail("Invalid control character at");
      if (c !== "\\") { r += c; i++; continue; }
      const n = s[++i];
      if (n === undefined) return fail("Unterminated string starting at", begin);
      if (n === "u") {
        const h = s.slice(i + 1, i + 5);
        if (!/^[0-9a-fA-F]{4}$/.test(h)) return fail("Invalid \\uXXXX escape");
        r += String.fromCharCode(parseInt(h, 16));
        i += 5;
        continue;
      }
      const k = '"\\/bfnrt'.indexOf(n);
      if (k < 0) return fail("Invalid \\escape", i - 1);
      r += '"\\/\b\f\n\r\t'[k];
      i++;
    }
  };
  const value = (): any => {
    const c = s[i];
    if (c === '"') return text();
    if (c === "{") {
      const o = new Dict();
      i++; ws();
      if (s[i] === "}") { i++; return o; }
      for (;;) {
        if (s[i] !== '"') return fail("Expecting property name enclosed in double quotes");
        const k = text();
        ws();
        if (s[i] !== ":") return fail("Expecting ':' delimiter");
        i++; ws();
        o.set(k, value());
        ws();
        if (s[i] === "}") { i++; return o; }
        if (s[i] !== ",") return fail("Expecting ',' delimiter");
        i++; ws();
      }
    }
    if (c === "[") {
      const a: any[] = [];
      i++; ws();
      if (s[i] === "]") { i++; return a; }
      for (;;) {
        a.push(value());
        ws();
        if (s[i] === "]") { i++; return a; }
        if (s[i] !== ",") return fail("Expecting ',' delimiter");
        i++; ws();
      }
    }
    for (const [w, v] of [["null", null], ["true", true], ["false", false], ["NaN", new Float(NaN)], ["Infinity", new Float(Infinity)], ["-Infinity", new Float(-Infinity)]] as const) {
      if (s.startsWith(w, i)) { i += w.length; return v; }
    }
    NUMBER.lastIndex = i;
    const m = NUMBER.exec(s);
    if (!m) return fail("Expecting value");
    i += m[0].length;
    if (m[1] !== undefined || m[2] !== undefined) return new Float(Number(m[0]));
    const n = Number(m[0]);
    return Number.isSafeInteger(n) ? n : BigInt(m[0]);
  };
  if (s.startsWith("\uFEFF")) fail("Unexpected UTF-8 BOM (decode using utf-8-sig)", 0);
  ws();
  const v = value();
  ws();
  if (i < s.length) fail("Extra data");
  return v;
}

/** Writes JSON. The default form (ascii, one line) with sort is what snapshots and build IDs are hashed from. */
export function dumps(v: unknown, o: { indent?: number; ascii?: boolean; sort?: boolean } = {}): string {
  const text = (s: string): string => { const j = JSON.stringify(s); return o.ascii === false ? j : j.replace(/[\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")); };
  const go = (x: unknown, pad: string): string => {
    if (x === null || x === undefined) return "null";
    if (x instanceof Float) return Number.isFinite(x.v) ? floatText(x.v) : Number.isNaN(x.v) ? "NaN" : x.v > 0 ? "Infinity" : "-Infinity";
    if (typeof x === "string") return text(x);
    if (typeof x !== "object") return String(x);
    const inner = pad + " ".repeat(o.indent ?? 0);
    let parts: string[];
    if (Array.isArray(x)) parts = x.map((y) => go(y, inner));
    else {
      const es = [...(x as Dict)];
      parts = (o.sort ? sorted(es, (e) => e[0]) : es).map(([k, y]) => `${text(k)}: ${go(y, inner)}`);
    }
    const [a, b] = Array.isArray(x) ? "[]" : "{}";
    if (!parts.length) return a! + b!;
    return o.indent ? `${a}\n${inner}${parts.join(",\n" + inner)}\n${pad}${b}` : a + parts.join(", ") + b;
  };
  return go(v, "");
}

/** float() and int() of an option; null when the text is no number. */
export function toFloat(s: string): Float | null {
  const t = s.trim().replace(/(?<=[0-9])_(?=[0-9])/g, "");
  if (/^[+-]?(?:inf|infinity)$/i.test(t)) return new Float(t.startsWith("-") ? -Infinity : Infinity);
  if (/^[+-]?nan$/i.test(t)) return new Float(NaN);
  return /^[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/.test(t) ? new Float(Number(t)) : null;
}

// Files

const osError = (e: unknown, p: string): unknown => { if (isOsError(e) && e.path === undefined) e.path = p; return e; };
/** Stat of a path, null when nothing is there. Any other failure (a name too long, no permission) is an error. */
function statOf(p: string): fs.Stats | null {
  try { return fs.statSync(p); }
  catch (e) {
    const c = (e as NodeJS.ErrnoException).code;
    if (c === "ENOENT" || c === "ENOTDIR" || c === "EBADF" || c === "ELOOP" || c === "ERR_INVALID_ARG_VALUE") return null;
    throw osError(e, p);
  }
}
export const exists = (p: string): boolean => statOf(p) !== null;
export const isFile = (p: string): boolean => statOf(p)?.isFile() ?? false;
export const isDir = (p: string): boolean => statOf(p)?.isDirectory() ?? false;
export const size = (p: string): number => fs.statSync(p).size;
export const mtime = (p: string): number => fs.statSync(p).mtimeMs;
export const isFilled = (p: string): boolean => isFile(p) && size(p) > 0;

/** Text of a UTF-8 file with \n line ends. A BOM (Windows editors) is dropped unless keepBom; bytes that are not UTF-8 are refused. */
export function read(p: string, keepBom = false): string {
  let b: Buffer;
  try { b = fs.readFileSync(p); } catch (e) { throw osError(e, p); }
  if (!keepBom && b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) b = b.subarray(3);
  let s: string;
  try { s = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b); }
  catch { throw new Refusal(notUtf8(b)); }
  return s.replace(/\r\n?/g, "\n");
}
/** The same for a report of an agent: bytes that are not UTF-8 are replaced. */
export const text = (p: string): string => {
  let b: Buffer;
  try { b = fs.readFileSync(p); } catch (e) { throw osError(e, p); }
  return b.toString("utf8").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
};
export const textOf = (p: string): string => (isFile(p) ? read(p) : "");
function notUtf8(b: Buffer): string {
  const say = (at: number, n: number, why: string): string => n === 1
    ? `'utf-8' codec can't decode byte 0x${b[at]!.toString(16).padStart(2, "0")} in position ${at}: ${why}`
    : `'utf-8' codec can't decode bytes in position ${at}-${at + n - 1}: ${why}`;
  for (let i = 0; i < b.length;) {
    const c = b[i]!;
    if (c < 0x80) { i++; continue; }
    const need = c >= 0xc2 && c <= 0xdf ? 1 : c >= 0xe0 && c <= 0xef ? 2 : c >= 0xf0 && c <= 0xf4 ? 3 : 0;
    if (!need) return say(i, 1, "invalid start byte");
    for (let k = 1; k <= need; k++) {
      const x = b[i + k];
      if (x === undefined) return say(i, k, "unexpected end of data");
      const lo = k === 1 && c === 0xe0 ? 0xa0 : k === 1 && c === 0xf0 ? 0x90 : 0x80;
      const hi = k === 1 && c === 0xed ? 0x9f : k === 1 && c === 0xf4 ? 0x8f : 0xbf;
      if (x < lo || x > hi) return say(i, k, "invalid continuation byte");
    }
    i += need + 1;
  }
  return "not UTF-8";
}

// Paths

export const parent = (p: string): string => path.dirname(p);
export const nameOf = (p: string): string => path.basename(p);
export const suffix = (p: string): string => { const n = nameOf(p), i = n.lastIndexOf("."); return i > 0 && i < n.length - 1 ? n.slice(i) : ""; };
export const stem = (p: string): string => { const n = nameOf(p), s = suffix(p); return s ? n.slice(0, -s.length) : n; };
/** Every folder above p, the nearest first. */
export function parents(p: string): string[] {
  const r: string[] = [];
  for (let q = p; path.dirname(q) !== q;) r.push(q = path.dirname(q));
  return r;
}
export const isInside = (p: string, dir: string): boolean => parents(p).includes(dir);
/** The same path with / and without `./`, doubled or trailing slashes; `..` stays, a link may stand before it. */
export function tidy(p: string): string {
  const q = posix(p), parts = q.split("/").filter((x) => x !== "" && x !== ".");
  return (q.startsWith("/") ? "/" : "") + parts.join("/") || ".";
}
/** base/name without folding `..`; an absolute name stands alone. */
export const under = (base: string, name: string): string => (path.isAbsolute(name) ? name : base + path.sep + name);
/** p as seen from base; a path outside it, or a relative one beside an absolute base, stays as it is. */
export const rel = (base: string, p: string): string => {
  const r = path.isAbsolute(p) === path.isAbsolute(base) ? relTo(p, base) : null;
  return r === null ? p : posix(r);
};
/** The absolute path with every link followed in order, also where the last parts do not exist, so nothing leaves a scope unseen. */
export function realpath(p: string): string {
  if (path.sep === "\\") return resolve(p);
  const todo = (path.isAbsolute(p) ? p : process.cwd() + "/" + p).split("/").reverse();
  let at = "/", links = 0;
  while (todo.length) {
    const n = todo.pop()!;
    if (n === "" || n === ".") continue;
    if (n === "..") { at = path.dirname(at); continue; }
    const next = path.join(at, n);
    let to: string | null = null;
    try { to = fs.readlinkSync(next); } catch { /* not a link, or not there */ }
    if (to === null) { at = next; continue; }
    if (++links > 80) throw new Error(`Symlink loop from ${repr(p)}`);
    if (to.startsWith("/")) at = "/";
    todo.push(...to.split("/").reverse());
  }
  return at;
}
/** Paths in order, compared folder by folder. */
export const sortPaths = (ps: Iterable<string>): string[] => sorted(ps, (p) => (path.sep === "\\" ? p.toLowerCase() : p).split(path.sep));
/** Entries of a folder that match a pattern (* and ?), in order; none when the folder is missing. */
export function glob(dir: string, pattern: string): string[] {
  let names: string[];
  try { names = fs.readdirSync(dir); } catch { return []; }
  const low = (s: string): string => (path.sep === "\\" ? s.toLowerCase() : s);
  return sortPaths(names.filter((n) => fnmatch(low(n), low(pattern))).map((n) => path.join(dir, n)));
}
export const everything = (dir: string): string[] => sortPaths(walk(dir));
export const children = (dir: string): string[] => { try { return sortPaths(fs.readdirSync(dir).map((n) => path.join(dir, n))); } catch (e) { throw osError(e, dir); } };

// Text

/** All matches of a pattern with more than one group, each as its groups. */
export const groups = (p: string, s: string, flags = ""): string[][] => finditer(re(p, flags), s).map((m) => m.slice(1).map((g) => g ?? ""));
export const unique = <T>(xs: Iterable<T>): T[] => [...new Set(xs)];
export const last = <T>(xs: T[]): T | undefined => xs[xs.length - 1];
export const has = (a: Set<string>, b: Iterable<string>): boolean => [...b].some((x) => a.has(x));
export const maxBy = <T>(xs: T[], key: (x: T) => number): T => xs.reduce((a, b) => (cmp(key(b), key(a)) > 0 ? b : a));
