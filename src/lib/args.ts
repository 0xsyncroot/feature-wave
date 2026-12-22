/** The part of Python's argparse the scripts use: same messages on stderr, exit 2 for a wrong call. */
import { die, eprint, Exit, len, print, repr } from "./py.js";

export interface Arg {
  /** "slug" for a positional, or "--name" / ["-n", "--name"] for an option */
  name: string | string[];
  /** default: "store" */
  action?: "store" | "true" | "append";
  /** "?" optional, "*" any, "+" one or more, or a count */
  nargs?: "?" | "*" | "+" | number;
  choices?: readonly string[];
  required?: boolean;
  default?: unknown;
  int?: boolean;
  float?: boolean;
  dest?: string;
  metavar?: string;
  help?: string;
}
export type Values = Record<string, any>;
const optName = (a: Arg): string[] => (Array.isArray(a.name) ? a.name : [a.name]);
const isOpt = (a: Arg): boolean => optName(a)[0]!.startsWith("-");
export const dest = (a: Arg): string => a.dest ?? (optName(a).find((n) => n.startsWith("--")) ?? optName(a)[0]!).replace(/^-+/, "").replace(/-/g, "_");
const mv = (a: Arg): string => a.choices ? `{${a.choices.join(",")}}` : a.metavar ?? (isOpt(a) ? dest(a).toUpperCase() : dest(a));
const shape = (a: Arg): string => { const m = mv(a); return a.nargs === "?" ? `[${m}]` : a.nargs === "*" ? `[${m} ...]` : a.nargs === "+" ? `${m} [${m} ...]` : typeof a.nargs === "number" ? Array(a.nargs).fill(m).join(" ") : m; };

export class Parser {
  readonly args: Arg[] = [];
  readonly subs = new Map<string, Parser>();
  private subDest = "";
  private subRequired = false;
  constructor(readonly prog: string, readonly description = "", readonly help = "") {}
  add(name: string | string[], o: Omit<Arg, "name"> = {}): this { this.args.push({ name, ...o }); return this; }
  /** add_subparsers(dest=…, required=…) */
  subparsers(dest: string, required = true): this { this.subDest = dest; this.subRequired = required; return this; }
  sub(name: string, help = ""): Parser { const p = new Parser(`${this.prog} ${name}`, "", help); this.subs.set(name, p); return p; }

  usage(): string {
    const o = this.args.filter(isOpt).map((a) => { const s = optName(a)[0]! + (a.action === "true" ? "" : " " + shape(a)); return a.required ? s : `[${s}]`; });
    const p = this.args.filter((a) => !isOpt(a)).map(shape);
    if (this.subs.size) p.push(`{${[...this.subs.keys()].join(",")}} ...`);
    return ["usage:", this.prog, "[-h]", ...o, ...p].join(" ");
  }
  private showHelp(): never {
    print(this.usage());
    if (this.description) print("\n" + this.description.trim());
    const rows = (t: string, xs: [string, string][]): void => { if (xs.length) { print(`\n${t}:`); for (const [a, b] of xs) print(`  ${a}${" ".repeat(Math.max(2, 24 - len(a)))}${b}`.trimEnd()); } };
    rows("positional arguments", [...this.args.filter((a) => !isOpt(a)).map((a): [string, string] => [mv(a), a.help ?? ""]), ...[...this.subs].map(([n, p]): [string, string] => [n, p.help])]);
    rows("options", [["-h, --help", "show this help message and exit"], ...this.args.filter(isOpt).map((a): [string, string] => [optName(a).join(", ") + (a.action === "true" ? "" : " " + shape(a)), a.help ?? ""])]);
    die(0);
  }
  error(m: string): never { eprint(this.usage()); eprint(`${this.prog}: error: ${m}`); throw new Exit(2); }

  parse(argv: string[] = process.argv.slice(2)): Values {
    const v: Values = {};
    const extra = this.into(v, argv);
    if (extra.length) this.error(`unrecognized arguments: ${extra.join(" ")}`);
    return v;
  }
  private into(v: Values, argv: string[]): string[] {
    for (const a of this.args) v[dest(a)] = a.default !== undefined ? a.default : a.action === "true" ? false : null;
    const seen = new Set<Arg>(), extra: string[] = [], pos: string[] = [];
    const label = (a: Arg): string => (isOpt(a) ? optName(a).join("/") : a.metavar ?? dest(a));
    const conv = (a: Arg, s: string): unknown => {
      if (a.int && !/^\s*[+-]?\d+\s*$/.test(s)) this.error(`argument ${label(a)}: invalid int value: ${repr(s)}`);
      if (a.float && !(s.trim() && Number.isFinite(Number(s)))) this.error(`argument ${label(a)}: invalid float value: ${repr(s)}`);
      if (a.choices && !a.choices.includes(s)) this.error(`argument ${label(a)}: invalid choice: ${repr(s)} (choose from ${a.choices.map(repr).join(", ")})`);
      return a.int || a.float ? Number(s) : s;
    };
    const flag = (s: string): boolean => s.startsWith("-") && s !== "-" && !/^-\d+(\.\d+)?$/.test(s) && !s.includes(" ");
    const positional = this.args.filter((a) => !isOpt(a));
    let subAt = -1, i = 0;
    for (; i < argv.length; i++) {
      const s = argv[i]!;
      if (s === "--") { pos.push(...argv.slice(i + 1)); i = argv.length; break; }
      if (!flag(s)) {
        pos.push(s);
        if (this.subs.size && pos.length > positional.length) { subAt = i; break; }
        continue;
      }
      if (s === "-h" || s === "--help") this.showHelp();
      const eq = s.startsWith("--") ? s.indexOf("=") : -1;
      const name = eq > 0 ? s.slice(0, eq) : s;
      let hit = this.args.filter((a) => isOpt(a) && optName(a).includes(name));
      if (!hit.length && name.startsWith("--")) hit = this.args.filter((a) => isOpt(a) && optName(a).some((n) => n.startsWith(name)));
      if (hit.length > 1) this.error(`ambiguous option: ${name} could match ${hit.flatMap(optName).filter((n) => n.startsWith(name)).join(", ")}`);
      const a = hit[0];
      if (!a) { extra.push(s); continue; }
      seen.add(a);
      if (a.action === "true") { if (eq > 0) this.error(`argument ${label(a)}: ignored explicit argument ${repr(s.slice(eq + 1))}`); v[dest(a)] = true; continue; }
      const got: string[] = eq > 0 ? [s.slice(eq + 1)] : [];
      const max = a.nargs === undefined || a.nargs === "?" ? 1 : typeof a.nargs === "number" ? a.nargs : Infinity;
      while (eq < 0 && got.length < max && i + 1 < argv.length && !flag(argv[i + 1]!)) got.push(argv[++i]!);
      if (a.nargs === undefined && !got.length) this.error(`argument ${label(a)}: expected one argument`);
      if (a.nargs === "+" && !got.length) this.error(`argument ${label(a)}: expected at least one argument`);
      if (typeof a.nargs === "number" && got.length !== a.nargs) this.error(`argument ${label(a)}: expected ${a.nargs} arguments`);
      const val = a.nargs === undefined ? conv(a, got[0]!) : a.nargs === "?" ? (got.length ? conv(a, got[0]!) : null) : got.map((x) => conv(a, x));
      v[dest(a)] = a.action === "append" ? [...(v[dest(a)] ?? []), val] : val;
    }
    if (subAt >= 0) pos.pop();
    const min = (a: Arg): number => (a.nargs === undefined || a.nargs === "+" ? 1 : typeof a.nargs === "number" ? a.nargs : 0);
    const missing: string[] = [];
    positional.forEach((a, k) => {
      const later = positional.slice(k + 1).reduce((n, b) => n + min(b), 0);
      const room = Math.max(0, pos.length - later);
      const take = a.nargs === undefined ? 1 : a.nargs === "?" ? Math.min(1, room) : typeof a.nargs === "number" ? a.nargs : room;
      const got = pos.splice(0, take);
      if (got.length < min(a)) { missing.push(mv(a)); return; }
      if (a.nargs === undefined) v[dest(a)] = conv(a, got[0]!);
      else if (a.nargs === "?") { if (got.length) v[dest(a)] = conv(a, got[0]!); }
      else if (got.length || a.default === undefined) v[dest(a)] = got.map((x) => conv(a, x));
    });
    for (const a of this.args) if (isOpt(a) && a.required && !seen.has(a)) missing.push(label(a));
    if (this.subs.size) {
      v[this.subDest] = null;
      if (subAt >= 0) {
        const n = argv[subAt]!, p = this.subs.get(n);
        if (!p) this.error(`argument ${this.subDest}: invalid choice: ${repr(n)} (choose from ${[...this.subs.keys()].map(repr).join(", ")})`);
        if (missing.length) this.error(`the following arguments are required: ${missing.join(", ")}`);
        v[this.subDest] = n;
        return [...extra, ...p.into(v, argv.slice(subAt + 1))];
      }
      if (this.subRequired) missing.push(this.subDest);
    }
    if (missing.length) this.error(`the following arguments are required: ${missing.join(", ")}`);
    return [...extra, ...pos];
  }
}
