/**
 * The review index (layout 2): every check keeps one file per round (fidelity-r1.md, -r2.md …). Generated, so an agent that
 * comes later opens the round that counts and sees why there was another one, instead of reading every round.
 */
import * as path from "node:path";
import { cut, findall, fullmatch, len, match, posix, print, re, sorted, strip, sub, words } from "../lib/py.js";
import { check, intentDir, L, layout, mkdirs, P, ROOT, save, squeeze } from "./base.js";
import { fidelityLine, specState } from "./chain.js";
import { qaSlugs, qaStatus } from "./qa.js";
import { auditFiles, snapsIn, stagesOf } from "./stages.js";
import { type Dict, errText, glob, groups, isDir, isRefusalOrOs, last, nameOf, parent, stem, suffix, text, textOf, truthy } from "./values.js";

export const ROUND_NAMES = new Map([
  ["intent", "Intent (Gate 1)"], ["design", "Prototype design (Gate 2)"], ["concept", "Requirement and prototype (Gate 2)"],
  ["fidelity", "Intent check: spec and plan"], ["plan", "Plan check"], ["critic", "Plan review"], ["review", "Test cases"],
  ["code", "Code review"], ["security", "Security review"], ["perf", "Performance"], ["audit", "Audit"],
]);
export const PASSED = ["PASS", "APPROVE"];
export interface Round { n: number; file: string; verdict: string; text: string }

/** An item of a list that must have it. */
export function item<T>(xs: T[], i: number): T { if (i >= xs.length) throw new Error("list index out of range"); return xs[i]!; }
/** "code" of code-S1, "audit" of `audit S1`. */
const headOf = (kind: string): string => item(words(kind.split("-")[0]!), 0);

export const roundVerdict = (t: string): string => (last(findall(String.raw`^\W*(?:Verdict|Result)\W*:\W*([A-Za-z]+)`, t, "m")) ?? "").toUpperCase();

/**
 * What a round asked to fix, as its author wrote it: drifted rows, blocker rows, open criteria, or the items under
 * `## Blockers` / `## Gaps`. A P2 or minor item never blocks, so it is left out.
 */
export function roundReasons(t: string): string[] {
  const out = groups(String.raw`^\s*\|\s*(A\d+|R-\d+[a-z]?|\+)\s*\|\s*(narrowed|widened|changed|missing|invented)\s*\|[^|\n]*\|\s*([^|\n]*)`, t, "mi")
    .map(([i, v, what]) => `${i} ${v!.toLowerCase()}: ${what}`);
  const rows = [
    ...groups(String.raw`^\s*\|[^|\n]*\|\W*(blocker|major)\W*\|[^|\n]*\|\s*([^|\n]+)`, t, "mi"),
    ...groups(String.raw`^\s*(?:[-*]\s*)?(?:\d+\.\s*)?\**(blocker|major)\**\s*·\s*(.+)$`, t, "mi"),
  ];
  const blockers = rows.filter(([s]) => s!.toLowerCase() === "blocker").map(([, x]) => x!);
  out.push(...(blockers.length || out.length ? blockers : rows.map(([, x]) => x!)));
  out.push(...groups(String.raw`^\s*[-*|]?\s*((?:AC|K)-\d+)\s*[|·]\s*(PARTIAL|MISSING)\s*[|·]\s*([^|\n]+)`, t, "m").map(([i, s, x]) => `${i} ${s}: ${x}`));
  const minor = re(String.raw`\W*(?:none\b|P2\b|minor\b|không có\b|(?:blockers?|majors?|critical|high|medium|low)\W*$)`, "i");
  const items = [String.raw`^#{3,4} (.+)$`, String.raw`^\*\*(?=[A-Z]\d)(.+)$`, String.raw`^\d+\. (.+)$`, String.raw`^[-*] (.+)$`]; // the outermost list is the items
  for (const title of out.length ? [] : ["Blockers?|Gaps?|Chặn|Lỗi chặn", "Findings?|Defects?|Issues?"]) {
    for (const body of findall(`^#{2,3} (?:${title})` + String.raw`\b[^\n]*\n(.*?)(?=^#{1,2} |\Z)`, t, "msi")) {
      out.push(...(items.map((p) => findall(p, body, "m").filter((x) => !match(minor, x))).find((got) => got.length) ?? []));
    }
    if (out.length) break;
  }
  return out.filter((x) => strip(x, " *-.")).map((x) => strip(sub("[*`|]", "", squeeze(x)), " .-"));
}

/** Every check that keeps rounds with its rounds, in the order of the flow. */
export function reviewRounds(w: string, d: Dict): [string, Round[]][] {
  const I = intentDir(w);
  const files: [string, string][] = [
    ...glob(P(w, "review"), "*.md").map((f): [string, string] => ["", f]),
    ...auditFiles(w).filter((f) => suffix(f) === ".md" || suffix(f) === "").map((f): [string, string] => ["audit ", f]),
    ...glob(P(w, "checks"), "perf-*.md").map((f): [string, string] => ["", f]),
    ...(I !== w ? ["intent", "design", "concept"].flatMap((k) => glob(P(I, "review"), `${k}-r*.md`)) : []).map((f): [string, string] => ["", f]),
    ...qaSlugs(d.at("slug")).flatMap((q) => glob(path.join(ROOT, ".qa", q, "reviews"), "review-r*.md")).map((f): [string, string] => ["", f]),
  ];
  const kinds = new Map<string, Round[]>();
  for (const [lead, f] of files) {
    const name = lead ? posix(path.join(path.relative(P(w, "audit"), parent(f)), stem(f))) : stem(f);
    const m = fullmatch(String.raw`(.+?)(?:-r(\d+))?`, name);
    check(m, `Unreadable review file name: ${f}`);
    const t = text(f), kind = lead + m[1], verdict = roundVerdict(t);
    if (!ROUND_NAMES.has(headOf(kind)) || !(verdict || m[2])) continue; // notes have no verdict and no round
    kinds.set(kind, [...(kinds.get(kind) ?? []), { n: Number(m[2] ?? 1), file: f, verdict: verdict || "NONE", text: t }]);
  }
  const order = [...ROUND_NAMES.keys()];
  return sorted(kinds, ([k]) => [order.indexOf(headOf(k)), k]).map(([k, rs]) => [k, sorted(rs, (r) => [r.n, nameOf(r.file)])]);
}

/**
 * Did the newest round read what is there now? Only where the report cites a fingerprint; `wave start`, `verify`
 * and `close` stay the check that refuses.
 */
function roundCovers(w: string, d: Dict, kind: string, t: string): string {
  const base = kind.split("-")[0]!;
  if (base === "fidelity") {
    const cited = last(findall(String.raw`^\W*(Chain\s*:.*)$`, t, "m"));
    return cited !== undefined && strip(squeeze(cited)) === fidelityLine(w, d) ? "yes" : "no: spec, plan or an approved file changed since";
  }
  if (base === "review") {
    const current = qaSlugs(d.at("slug")).map((q) => (qaStatus(q).get("design")?.get("fingerprint") ?? "").slice(0, 12)).filter(Boolean);
    const cited = last(findall(String.raw`^\W*Cases:\W*([0-9a-f]{12})`, t, "m"));
    return cited !== undefined && current.includes(cited) ? "yes" : "no: the cases changed since";
  }
  if (["code", "security", "perf"].includes(base) || kind.startsWith("audit ")) {
    const cited = snapsIn(t), builds = [...(d.at("verified") as Dict).values()].map((v: Dict) => v.get("snapshot"));
    return cited.some((s) => builds.includes(s)) ? "yes: the verified build" : "no verified stage has this build";
  }
  if (base === "plan" || base === "critic") {
    const cited = last(findall(String.raw`^\W*Spec:\W*([0-9a-f]{64})`, t, "m"));
    return cited === undefined ? "not recorded" : cited === specState(w).at("spec") ? "yes" : "an earlier plan: see its Change log";
  }
  return ["intent", "design", "concept"].includes(kind) ? "approved at its gate" : "not recorded";
}

/** "code-S1" → " S1" after the name of the check. */
export const restOf = (kind: string, head: string): string => kind.slice(head.length).replace("-", " ");

export function indexWrite(w: string, d: Dict): void {
  if (layout(w) !== "2" || (!(truthy(d.get("stages")) && stagesOf(d).size) && !isDir(P(w, "review")))) return;
  const index = P(w, "index"), rows: string[] = [];
  const link = (f: string): string => `[${nameOf(f)}](${posix(path.relative(parent(index), f))})`;
  try {
    for (const [kind, rs] of reviewRounds(w, d)) {
      const newest = last(rs)!, why: string[] = [], again: string[] = []; // again: rounds that passed and still got a later one (the report does not say why)
      for (const r of rs) {
        const open = r === newest;
        if (PASSED.includes(r.verdict)) { if (!open) again.push(`r${r.n}`); continue; }
        const reasons = roundReasons(r.text), first = reasons[0];
        const said = first === undefined ? "see the file"
          : cut(first, 0, 140) + (len(first) > 140 ? "…" : "") + (reasons.length > 1 ? ` (+${reasons.length - 1} more)` : "");
        why.push(`${open ? "open in " : ""}r${r.n}: ${said}` + (open ? "" : ` (${link(r.file)})`));
      }
      if (again.length) why.push(`${again.join(", ")} passed; checked again later`);
      const head = headOf(kind);
      const label = (head === "design" && kind !== head ? "Screen design" : ROUND_NAMES.get(head)!) + restOf(kind, head);
      rows.push(`| ${label.replace(/ +/g, " ")} | ${rs.length} | ${link(newest.file)} | ${newest.verdict} | ${roundCovers(w, d, kind, newest.text)} | ${why.join("<br>") || "-"} |`);
    }
  } catch (e) { // an index never stops the wave: the checks themselves report what is wrong
    if (!isRefusalOrOs(e)) throw e;
    print(`NOTE: ${L(w, "index")} not updated: ${errText(e)}`);
    return;
  }
  if (!rows.length) return;
  const body = `# Reviews of ${d.at("slug")}: which round counts\n\n` +
    "Generated by `wave` from the reports; do not edit. Open the file in \"Read this\" and skip the earlier rounds: they are " +
    "history, and the last column says what each one asked to fix.\n\n" +
    "| Check | Rounds | Read this | Verdict | Covers the files as they are now | Why there was another round |\n" +
    "|---|---|---|---|---|---|\n" + rows.join("\n") + "\n";
  if (textOf(index) !== body) { mkdirs(parent(index)); save(index, body); }
}
