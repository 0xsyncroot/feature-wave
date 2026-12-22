/** Python behaviour the scripts rely on: files written by earlier releases must keep their meaning and their hashes. */
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import { isUtf8 } from "node:buffer";
import * as path from "node:path";
import { spawnSync, type SpawnSyncOptions } from "node:child_process";

/** Ends the run with a code and, for a text, the text on stderr (Python's sys.exit). */
export class Exit extends Error {
  constructor(readonly code: number, message = "") { super(message); }
}
export function die(message: string | number = 0): never {
  if (typeof message === "number") throw new Exit(message);
  throw new Exit(1, message);
}

let out = "";
let err = "";
export const print = (...a: unknown[]): void => { out += a.map(str).join(" ") + "\n"; if (out.length > 1 << 16) flush(); };
export const eprint = (...a: unknown[]): void => { err += a.map(str).join(" ") + "\n"; };
export const write = (s: string): void => { out += s; };
/** Writes what was printed. Call before a child process that shares the terminal. */
export function flush(): void {
  const a = out, b = err;
  out = err = "";
  if (a) writeAll(1, a);
  if (b) writeAll(2, b);
}
function writeAll(fd: number, s: string): void {
  let buf = Buffer.from(s, "utf8");
  while (buf.length) {
    try { buf = buf.subarray(fs.writeSync(fd, buf)); }
    catch (e) {
      const c = (e as NodeJS.ErrnoException).code;
      if (c === "EAGAIN") continue;
      if (c === "EPIPE") return;
      throw e;
    }
  }
}

/** Runs main and leaves with its code; Exit and uncaught errors behave as in Python (1, trace on stderr). */
export function run(main: () => number | void): void {
  let code = 0;
  try { code = main() ?? 0; }
  catch (e) {
    if (e instanceof Exit) { code = e.code; if (e.message) eprint(e.message); }
    else { code = 1; eprint((e as Error).stack ?? String(e)); }
  }
  flush();
  process.exitCode = code;
}

/** str() for the values the scripts print. */
export function str(v: unknown): string {
  if (v === null || v === undefined) return "None";
  if (v === true) return "True";
  if (v === false) return "False";
  if (typeof v === "string" || typeof v === "number") return String(v);
  return repr(v);
}
/** repr() of strings, numbers, booleans, null, arrays, Sets and plain objects or Maps. */
export function repr(v: unknown): string {
  if (typeof v === "string") {
    const q = v.includes("'") && !v.includes('"') ? '"' : "'";
    let s = "";
    for (const c of v) {
      if (c === "\\" || c === q) s += "\\" + c;
      else if (c === "\n") s += "\\n";
      else if (c === "\r") s += "\\r";
      else if (c === "\t") s += "\\t";
      else if (/[\p{Cc}\p{Cf}\p{Cn}\p{Co}\p{Cs}\p{Zl}\p{Zp}]|(?! )\p{Zs}/u.test(c)) {
        const n = c.codePointAt(0)!;
        s += n < 256 ? "\\x" + n.toString(16).padStart(2, "0") : n < 65536 ? "\\u" + n.toString(16).padStart(4, "0") : "\\U" + n.toString(16).padStart(8, "0");
      } else s += c;
    }
    return q + s + q;
  }
  if (Array.isArray(v)) return "[" + v.map(repr).join(", ") + "]";
  if (v instanceof Set) return v.size ? "{" + [...v].map(repr).join(", ") + "}" : "set()";
  if (v instanceof Map) return "{" + [...v].map(([k, x]) => `${repr(k)}: ${repr(x)}`).join(", ") + "}";
  if (v && typeof v === "object") return "{" + Object.entries(v).map(([k, x]) => `${repr(k)}: ${repr(x)}`).join(", ") + "}";
  return str(v);
}

const WORD = "\\p{L}\\p{N}_";
const SPACE = " \\t\\n\\r\\f\\v\\x1c-\\x1f\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000";
const cache = new Map<string, RegExp>();
/**
 * A Python pattern as a RegExp: \w \b \d \s know Vietnamese letters, $ also matches before a last newline, only \n is a
 * line end. Write it with String.raw. Flags: i m s x g y; a leading (?i) (?m) (?s) in the pattern works too.
 */
export function re(pattern: string, flags = ""): RegExp {
  const key = flags + "/" + pattern;
  const hit = cache.get(key);
  if (hit) { hit.lastIndex = 0; return hit; }
  let p = pattern.replace(/\[\^\\W\\d_\]/g, "[\\p{L}\\p{Nl}\\p{No}]"); // [^\W\d_]: a letter, or a number sign that is no decimal digit
  const lead = /^\(\?([ims]+)\)/.exec(p);
  if (lead) { p = p.slice(lead[0].length); for (const f of lead[1]!) if (!flags.includes(f)) flags += f; }
  const m = flags.includes("m"), s = flags.includes("s"), x = flags.includes("x");
  let r = "";
  let cls = false;
  for (let i = 0; i < p.length; i++) {
    const c = p[i]!;
    if (c === "\\") {
      const n = p[++i]!;
      if (n === "p") { const e = p.indexOf("}", i); r += "\\" + p.slice(i, e + 1); i = e; }
      else if (n === "w") r += cls ? WORD : `[${WORD}]`;
      else if (n === "W") { if (cls) throw Error(`\\W in a class: ${pattern}`); r += `[^${WORD}]`; }
      else if (n === "d") r += "\\p{Nd}";
      else if (n === "D") r += "\\P{Nd}";
      else if (n === "s") r += cls ? SPACE : `[${SPACE}]`;
      else if (n === "S") { if (cls) { if (p[i - 2] === "[" && /^\\s\]/.test(p.slice(i + 1))) { r = r.slice(0, -1) + "[\\s\\S]"; i += 3; cls = false; continue; } throw Error(`\\S in a class: ${pattern}`); } r += `[^${SPACE}]`; }
      else if (n === "b") r += cls ? "\\x08" : `(?:(?<=[${WORD}])(?![${WORD}])|(?<![${WORD}])(?=[${WORD}]))`;
      else if (n === "B") r += `(?:(?<=[${WORD}])(?=[${WORD}])|(?<![${WORD}])(?![${WORD}]))`;
      else if (n === "A") r += "(?<![\\s\\S])";
      else if (n === "Z") r += "(?![\\s\\S])";
      else if (n === "a") r += "\\x07";
      else if (/[0-9nrtfvxuU]/.test(n)) r += "\\" + n;
      else if (/[\^$\\.*+?()[\]{}|/]/.test(n) || (cls && n === "-")) r += "\\" + n;
      else r += n === "-" ? "-" : n;
    } else if (cls) {
      if (c === "]") cls = false;
      r += c === "[" ? "\\[" : c;
    } else if (c === "[") {
      cls = true;
      r += c;
      if (p[i + 1] === "^") { r += "^"; i++; }
      if (p[i + 1] === "]") { r += "\\]"; i++; }
    } else if (c === "(" && p.startsWith("(?P<", i)) { r += "(?<"; i += 3; }
    else if (c === "(" && p.startsWith("(?P=", i)) { const e = p.indexOf(")", i); r += `\\k<${p.slice(i + 4, e)}>`; i = e; }
    else if (c === "^") r += m ? "(?<![^\\n])" : "(?<![\\s\\S])";
    else if (c === "$") r += m ? "(?![^\\n])" : "(?=\\n?(?![\\s\\S]))";
    else if (c === ".") r += s ? "[\\s\\S]" : "[^\\n]";
    else if (c === "{" && !/^\{\d*(,\d*)?\}/.test(p.slice(i))) r += "\\{";
    else if (c === "{" && p[i + 1] === ",") r += "{0";
    else if (c === "}" && !/\{\d*(,\d*)?$/.test(p.slice(0, i))) r += "\\}";
    else if (x && /\s/.test(c)) continue;
    else if (x && c === "#") { while (i < p.length && p[i] !== "\n") i++; }
    else r += c;
  }
  const js = new RegExp(r, "u" + (flags.includes("i") ? "i" : "") + (flags.includes("g") ? "g" : "") + (flags.includes("y") ? "y" : ""));
  cache.set(key, js);
  return js;
}
type Pat = string | RegExp;
/** re.search */
export const search = (p: Pat, s: string, flags = ""): RegExpExecArray | null => { const r = typeof p === "string" ? re(p, flags) : p; r.lastIndex = 0; return r.exec(s); };
/** re.match: at the start of the text. */
export const match = (p: Pat, s: string, flags = ""): RegExpExecArray | null => { const r = typeof p === "string" ? re(p, flags + "y") : new RegExp(p.source, p.flags.replace(/[gy]/g, "") + "y"); r.lastIndex = 0; return r.exec(s); };
/** re.fullmatch */
export const fullmatch = (p: string, s: string, flags = ""): RegExpExecArray | null => {
  const lead = /^\(\?([ims]+)\)/.exec(p);
  return match(`${lead ? lead[0] : ""}(?:${lead ? p.slice(lead[0].length) : p})\\Z`, s, flags);
};
/** re.finditer */
export const finditer = (p: Pat, s: string, flags = ""): RegExpExecArray[] => {
  const r = typeof p === "string" ? re(p, flags) : p;
  return [...s.matchAll(new RegExp(r.source, r.flags.replace(/[gy]/g, "") + "g"))] as RegExpExecArray[];
};
/** re.findall for a pattern with no group or one group; use finditer for more. A group that did not take part is "". */
export const findall = (p: Pat, s: string, flags = ""): string[] => finditer(typeof p === "string" ? re(p, flags) : p, s).map((m) => (m.length > 1 ? m[1] ?? "" : m[0]));
/** re.sub; the replacement text is literal, use a function for groups. */
export const sub = (p: Pat, by: string | ((m: RegExpExecArray) => string), s: string, count = 0, flags = ""): string => {
  let r = "", at = 0, n = 0;
  for (const m of finditer(typeof p === "string" ? re(p, flags) : p, s)) {
    if (count && n++ >= count) break;
    r += s.slice(at, m.index) + (typeof by === "string" ? by : by(m));
    at = m.index + m[0].length;
  }
  return r + s.slice(at);
};
/** re.split, with an optional limit on the number of splits. Groups are returned too, as in Python. */
export const resplit = (p: Pat, s: string, max = 0, flags = ""): string[] => {
  const r: string[] = [];
  let at = 0, n = 0;
  for (const m of finditer(typeof p === "string" ? re(p, flags) : p, s)) {
    if (max && n++ >= max) break;
    r.push(s.slice(at, m.index), ...m.slice(1).map((g) => g ?? ""));
    at = m.index + m[0].length;
  }
  r.push(s.slice(at));
  return r;
};
export const escape = (s: string): string => s.replace(/[\\^$.*+?()[\]{}|\-#&~\s]/g, "\\$&");

/** str.splitlines */
export function splitlines(s: string, keep = false): string[] {
  const r: string[] = [];
  let at = 0;
  for (const m of s.matchAll(/\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/g)) {
    r.push(s.slice(at, keep ? m.index! + m[0].length : m.index));
    at = m.index! + m[0].length;
  }
  if (at < s.length) r.push(s.slice(at));
  return r;
}
/** str.split() with no argument */
export const words = (s: string): string[] => s.split(new RegExp(`[${SPACE}]+`, "u")).filter(Boolean);
const set = (c?: string): string => c === undefined ? `[${SPACE}]` : `[${c.replace(/[\\\]^\-[]/g, "\\$&")}]`;
/** str.strip(chars) */
export const strip = (s: string, c?: string): string => lstrip(rstrip(s, c), c);
export const lstrip = (s: string, c?: string): string => s.replace(new RegExp(`^${set(c)}+`, "u"), "");
export const rstrip = (s: string, c?: string): string => { const r = new RegExp(set(c), "u"); let a = [...s], n = a.length; while (n && r.test(a[n - 1]!)) n--; return n === a.length ? s : a.slice(0, n).join(""); };
/** str.split(sep, max) keeps the rest, unlike String.split */
export function split(s: string, sep: string, max = -1): string[] {
  const r: string[] = [];
  let at = 0;
  while (max < 0 || r.length < max) { const i = s.indexOf(sep, at); if (i < 0) break; r.push(s.slice(at, i)); at = i + sep.length; }
  return [...r, s.slice(at)];
}
/** str.partition */
export const partition = (s: string, sep: string): [string, string, string] => { const i = s.indexOf(sep); return i < 0 ? [s, "", ""] : [s.slice(0, i), sep, s.slice(i + sep.length)]; };
/** s[a:b] by characters, so an emoji is never cut in half */
export const cut = (s: string, a: number, b?: number): string => [...s].slice(a, b).join("");
export const len = (s: string): number => { let n = 0; for (const _ of s) n++; return n; };
export const ljust = (s: string, n: number): string => s + " ".repeat(Math.max(0, n - len(s)));
export const rjust = (s: string, n: number): string => " ".repeat(Math.max(0, n - len(s))) + s;

/** Order of Python's sorted(): numbers by value, text by code point, lists item by item. */
export function cmp(a: unknown, b: unknown): number {
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = cmp(a[i], b[i]); if (c) return c; }
    return a.length - b.length;
  }
  if (typeof a === "string" && typeof b === "string") {
    if (a === b) return 0;
    const x = Buffer.from(a), y = Buffer.from(b);
    return Buffer.compare(x, y);
  }
  return Number(a) - Number(b);
}
export const sorted = <T>(xs: Iterable<T>, key: (x: T) => unknown = (x) => x, reverse = false): T[] =>
  [...xs].map((x) => [key(x), x] as const).sort((a, b) => (reverse ? cmp(b[0], a[0]) : cmp(a[0], b[0]))).map((p) => p[1]);
/** round(x, digits): half to even */
export function round(x: number, digits = 0): number {
  if (digits) return Number(x.toFixed(digits));
  const f = Math.floor(x), d = x - f;
  return d < 0.5 ? f : d > 0.5 ? f + 1 : f % 2 ? f + 1 : f;
}

/** Text of a file: \r\n becomes \n, a BOM is dropped (utf-8-sig). A missing file throws ENOENT. */
/** UTF-8 text without BOM, \n line ends. A file in another encoding stops the run: writing its text back would damage it. */
export function readText(p: string): string {
  const b = fs.readFileSync(p);
  if (!isUtf8(b)) throw Error(`${p} is not UTF-8 text`);
  return b.toString("utf8").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
}
export const writeText = (p: string, s: string): void => fs.writeFileSync(p, s, "utf8");
/** Writes beside the file and renames, so a stopped run never leaves half a file. */
export function writeAtomic(p: string, s: string | Buffer): void {
  const t = path.join(path.dirname(p), `.${path.basename(p)}.${process.pid}.tmp`);
  fs.writeFileSync(t, s);
  fs.renameSync(t, p);
}
export const exists = (p: string): boolean => fs.existsSync(p);
const stat = (p: string): fs.Stats | null => { try { return fs.statSync(p); } catch { return null; } };
export const isFile = (p: string): boolean => stat(p)?.isFile() ?? false;
export const isDir = (p: string): boolean => stat(p)?.isDirectory() ?? false;
export const isLink = (p: string): boolean => { try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; } };
export const mkdirs = (p: string): void => { fs.mkdirSync(p, { recursive: true }); };
export const listdir = (p: string): string[] => fs.readdirSync(p);
/** Path.rglob("*"): everything below a folder, links to folders not followed. Sort it when order matters. */
export function walk(dir: string): string[] {
  const r: string[] = [];
  let es: fs.Dirent[];
  try { es = fs.readdirSync(dir, { withFileTypes: true }); } catch { return r; }
  for (const e of es) { const p = path.join(dir, e.name); r.push(p); if (e.isDirectory()) r.push(...walk(p)); }
  return r;
}
/** Path.resolve(): absolute, links followed as far as the path exists. */
export function resolve(p: string): string {
  let a = path.resolve(p), rest = "";
  for (;;) {
    try { return path.join(fs.realpathSync.native(a), rest); } catch { /* go up */ }
    const up = path.dirname(a);
    if (up === a) return path.resolve(p);
    rest = path.join(path.basename(a), rest);
    a = up;
  }
}
/** Path.as_posix() */
export const posix = (p: string): string => (path.sep === "\\" ? p.replace(/\\/g, "/") : p);
/** Path.relative_to(): null when p is not inside base */
export function relTo(p: string, base: string): string | null {
  const r = path.relative(base, p);
  return r === "" ? "." : r === ".." || r.startsWith(".." + path.sep) || path.isAbsolute(r) ? null : r;
}
export const stem = (p: string): string => path.basename(p, path.extname(p));
/** fnmatch.fnmatchcase */
export function fnmatch(name: string, pat: string): boolean {
  let r = "";
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i]!;
    if (c === "*") r += "[\\s\\S]*";
    else if (c === "?") r += "[\\s\\S]";
    else if (c === "[") {
      let j = i + 1;
      if (pat[j] === "!") j++;
      if (pat[j] === "]") j++;
      while (j < pat.length && pat[j] !== "]") j++;
      if (j >= pat.length) r += "\\[";
      else { let b = pat.slice(i + 1, j).replace(/\\/g, "\\\\").replace(/\[/g, "\\["); if (b[0] === "!") b = "^" + b.slice(1); else if (b[0] === "^") b = "\\" + b; r += `[${b}]`; i = j; }
    } else r += c.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
  }
  return new RegExp(`^(?:${r})$`, "u").test(name);
}

export const sha256 = (b: string | Buffer): string => createHash("sha256").update(b).digest("hex");

/** json.dumps. Python writes 1.0 for a float; wrap such a value in Float. */
export class Float { constructor(readonly v: number) {} toJSON(): number { return this.v; } }
export function dumps(v: unknown, o: { indent?: number; ascii?: boolean; sort?: boolean; compact?: boolean } = {}): string {
  const ascii = o.ascii ?? true;
  const text = (s: string): string => { const j = JSON.stringify(s); return ascii ? j.replace(/[\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) : j; };
  const go = (x: unknown, pad: string): string => {
    if (x === null || x === undefined) return "null";
    if (x instanceof Float) return Number.isInteger(x.v) ? x.v.toFixed(1) : String(x.v);
    if (typeof x === "number" || typeof x === "boolean") return String(x);
    if (typeof x === "string") return text(x);
    const arr = Array.isArray(x);
    let es = arr ? [] : x instanceof Map ? [...x] as [string, unknown][] : Object.entries(x as object);
    es = es.filter(([, y]) => y !== undefined);
    if (o.sort) es = sorted(es, (e) => e[0]);
    const inner = pad + " ".repeat(o.indent ?? 0);
    const parts = arr ? x.map((y) => go(y, inner)) : es.map(([k, y]) => text(k) + (o.compact ? ":" : ": ") + go(y, inner));
    const [a, b] = arr ? "[]" : "{}";
    if (!parts.length) return a! + b!;
    return o.indent ? `${a}\n${inner}${parts.join(",\n" + inner)}\n${pad}${b}` : a + parts.join(o.compact ? "," : ", ") + b;
  };
  return go(v, "");
}

/** datetime.now(timezone.utc) as 2026-12-22T08:00:00Z, or +00:00 with isoformat(timespec="seconds"). FW_NOW fixes it in tests. */
export const now = (): Date => new Date(process.env.FW_NOW ? Date.parse(process.env.FW_NOW) : Date.now());
export const isoZ = (d = now()): string => d.toISOString().slice(0, 19) + "Z";
/** time.strftime / datetime.strftime in local time or, with utc, in UTC: %Y %m %d %H %M %S %f */
export function strftime(f: string, d = now(), utc = false): string {
  const p = (n: number, w = 2): string => String(n).padStart(w, "0");
  const g = utc
    ? { Y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), H: d.getUTCHours(), M: d.getUTCMinutes(), S: d.getUTCSeconds() }
    : { Y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), H: d.getHours(), M: d.getMinutes(), S: d.getSeconds() };
  return f.replace(/%([YmdHMSf%])/g, (_, c: string) => c === "%" ? "%" : c === "f" ? p(d.getMilliseconds(), 3) + "000" : p(g[c as keyof typeof g], c === "Y" ? 4 : 2));
}

export interface Ran { code: number; stdout: string; stderr: string; missing: boolean; timedOut: boolean }
/** subprocess.run(..., capture_output=True, text=True). A missing program gives missing: true, code 127. */
export function sh(cmd: string, args: string[], o: SpawnSyncOptions & { input?: string } = {}): Ran {
  const r = spawnSync(cmd, args, { maxBuffer: 1 << 30, windowsHide: true, ...o, encoding: "utf8" });
  const e = r.error as NodeJS.ErrnoException | undefined;
  return {
    code: r.status ?? (e?.code === "ENOENT" ? 127 : 1), missing: e?.code === "ENOENT", timedOut: e?.code === "ETIMEDOUT",
    stdout: (r.stdout as string | null ?? "").replace(/\r\n/g, "\n"), stderr: (r.stderr as string | null ?? "").replace(/\r\n/g, "\n"),
  };
}
/** Runs a sibling script with this Node. */
export const node = (script: string, args: string[], o: SpawnSyncOptions & { input?: string } = {}): Ran => sh(process.execPath, [script, ...args], o);
/** Folder of the running script (bundled, so one file). */
export const HERE = path.dirname(resolve(process.argv[1] ?? "."));
