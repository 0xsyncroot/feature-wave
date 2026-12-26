/** What the build was approved from: the plan check, the trace chain and the intent check. */
import * as fs from "node:fs";
import * as path from "node:path";
import { finditer, findall, ljust, match, print, repr, resplit, rstrip, search, sha256, sorted, splitlines, strip, sub } from "../lib/py.js";
import { after, BRIEF, check, child, digest, EDITION, hashFile, L, layout, mkdirs, now, P, planPrint, squeeze, tiered, TRACE } from "./base.js";
import { persist } from "./report.js";
import { casesReady, qaSlugs, qaStatus } from "./qa.js";
import { Dict, dict, glob, groups, isFile, isFilled, isRefusalOrOs, last, loads, MissingKey, nameOf, parent, read, realpath, stem, truthy, under, unique } from "./values.js";

/**
 * Enterprise: no build stage starts before the automatic plan check is recorded in W/GATES.md
 * with an independent solution-architect report that says APPROVE. The record lives outside task.md.
 */
export function gateCheck(w: string): Dict | null {
  if (EDITION !== "enterprise") return null;
  const g = path.join(w, "GATES.md");
  // "Gate 3": waves before 5.1.3. A later plan check replaces an earlier one.
  const row = isFile(g) ? last(finditer(String.raw`^\|\s*(?:Plan check|Gate 3)[^|]*\|\s*approved\s*\|([^|\n]*)\|\s*([^|\n]*?)\s*\|`, read(g), "m")) : undefined;
  const hint = "Enterprise: the automatic plan check is not recorded. Run wave check-spec, then solution-architect on spec + plan, save its report as " +
    `${L(w, "review")}/plan-r<n>.md, then record | Plan check | approved | solution-architect | ${L(w, "review").slice(2)}/plan-r<n>.md | <time> |`;
  check(row, hint);
  const file = row[2]!, rep = realpath(under(w, file));
  check(isFile(rep) && search(String.raw`^##\s*Verdict:\s*APPROVE\s*$`, read(rep), "m"), `${hint} (report ${repr(file)} missing or not APPROVE)`);
  const spec = findall(String.raw`^Spec:\s*([a-f0-9]{64})\s*$`, read(rep), "m");
  return dict({ approver: strip(row[1]!), evidence: file, checked: now(), spec: last(spec) ?? null });
}

function specHistory(w: string): Dict[] {
  const p = path.join(P(w, "review"), "spec-history.jsonl"), out: Dict[] = [];
  for (const line of isFile(p) ? splitlines(read(p)) : []) {
    try { out.push(loads(line)); } catch (e) { if (!isRefusalOrOs(e)) throw e; }
  }
  return out;
}

/**
 * Enterprise: spec.md is the version the plan review approved (its `Spec:` line), or it changed since only
 * with new dated Change log lines. Checked at init, start, verify and close, so --fast is covered too.
 * With the ledger, each change is measured against the last version seen, so one log line covers one change.
 */
export function specGuard(w: string, d: Dict | null = null): Dict | null {
  if (EDITION !== "enterprise") return null;
  const g = gateCheck(w)!;
  check(g.at("spec"), "Enterprise: the plan review report must name the spec it approved: a line `Spec: <sha256>` (wave check-spec prints it)");
  const cur = specState(w);
  const seen = specHistory(w).filter((h) => h.get("spec") === g.at("spec"));
  check(seen, "The plan review cites a spec.md version that wave check-spec never passed. Run check-spec, then the plan review");
  let prev: Dict | null = d?.get("spec_seen") ?? null;
  if (prev && truthy(prev) && prev.get("approved") !== g.at("spec")) prev = null; // a new plan review: measure from the version it approved
  if (cur.at("spec") !== g.at("spec")) {
    const base = prev && truthy(prev) ? prev : dict({ spec: g.at("spec"), log: last(seen)!.get("log", 0) });
    check(cur.at("spec") === base.at("spec") || cur.at("log") > base.at("log"),
      "spec.md changed after the plan check with no new Change log line: log the change (spec-phase.md) or record a new plan review");
  }
  d?.set("spec_seen", dict({ spec: cur.at("spec"), log: cur.at("log"), approved: g.at("spec") }));
  return g;
}

/** What the plan check approved: the spec digest and how many Change log lines it had. */
export function specState(w: string): Dict {
  const spec = isFile(P(w, "plan")) ? read(P(w, "plan")) : "";
  const rest = after(spec, "## Change log");
  const log = rest === null ? "" : resplit("^#{1,6} ", after(rest, "\n") ?? rest, 1, "m")[0]!;
  return dict({
    spec: spec ? digest(P(w, "plan")) : null,
    log: splitlines(log).filter((x) => match(String.raw`^\s*(?:[-*|]\s*)?\d{4}-\d{2}-\d{2}`, x)).length, // dated entries only
  });
}

/**
 * The trace chain (5.3 waves): each file is built from the ones above it. From the first `wave start` on, a file that
 * changes, or whose source changed, needs a stamp with the reason (`wave trace`), so a fix during the build reaches
 * every file below it and the log says why. task.md has its own guard (rebrief), req.md and the prototype theirs (Gate 2).
 */
const CHAIN: [string, string[]][] = [["spec", ["req", "prototype"]], ["plan", ["task", "spec"]], ["tasks", ["plan"]], ["testcases", ["task", "plan", "spec"]]];
type Prints = Map<string, string>;

export const chained = (w: string, d: Dict): boolean => layout(w) === "2" && !tiered(d) && d.get("rules", 1) >= 3;
const linkSlug = (n: string): string => after(n, ":")!;
const traceName = (w: string, n: string): string => (n.startsWith("testcases:") ? `.qa/${linkSlug(n)}/testcases.yml` : L(w, n));
const designOf = (q: string): Dict => { const g = qaStatus(q).get("design"); return truthy(g) ? g : new Dict(); };

/** {link: fingerprint} of the chain files that exist; linked test cases by what they test (the qa design fingerprint). */
function traceNow(w: string, d: Dict): Prints {
  const out: Prints = new Map();
  for (const k of ["task", "req", "prototype", "spec", "plan", "tasks"]) if (isFilled(P(w, k))) out.set(k, k === "plan" ? planPrint(d, P(w, k)) : hashFile(P(w, k)));
  for (const q of qaSlugs(d.at("slug"))) {
    const f = designOf(q).get("fingerprint");
    if (truthy(f)) out.set(`testcases:${q}`, f);
  }
  return out;
}
/** (link, its sources) for every chain file that exists. */
const traceLinks = (cur: Prints): [string, string[]][] => CHAIN.flatMap(([k, ups]) =>
  sorted(cur.keys()).filter((n) => n === k || n.startsWith(k + ":")).map((n): [string, string[]] => [n, ups.filter((u) => cur.has(u))]));

function traceProblems(w: string, d: Dict, cur = traceNow(w, d), only: Set<string> | null = null): [string, string][] {
  const out: [string, string][] = [];
  for (const [n, ups] of traceLinks(cur)) {
    if (only?.size && !only.has(n)) continue;
    const st: Dict | null = d.get("trace")?.get(n) ?? null;
    if (!st || !truthy(st)) continue; // first version, stamped by the next start, verify or close (traceNew)
    if (st.at("self") !== cur.get(n)) {
      out.push([n, `${traceName(w, n)} changed with no logged reason: wave trace ${d.at("slug")} ${n} --reason '<what changed and why>' --ids <IDs>`]);
    }
    const moved = ups.filter((u) => st.at("from").get(u) !== cur.get(u)).map((u) => traceName(w, u));
    if (moved.length) {
      out.push([n, `${moved.join(", ")} changed after ${traceName(w, n)} was built from it: update ${traceName(w, n)} ` +
        `(or confirm it needs no change), then wave trace ${d.at("slug")} ${n} --reason '<why>' [--no-change]`]);
    }
  }
  return out;
}

function traceStamp(d: Dict, n: string, cur: Prints, ups: string[]): void {
  d.init("trace", new Dict()).set(n, dict({ self: cur.get(n)!, from: new Dict(ups.map((u) => [u, cur.get(u)!])), time: now() }));
}
function traceLog(w: string, line: string): void {
  const p = P(w, "trace");
  mkdirs(parent(p));
  if (!isFile(p)) fs.writeFileSync(p, "# Trace log: what changed in the chain spec → plan → tasks → test cases, and why (wave trace)\n\n");
  fs.appendFileSync(p, rstrip(line) + "\n");
}

/** At the first `wave start` what the build starts from is the baseline: stamp every chain file once. */
export function traceBaseline(w: string, d: Dict): void {
  const cur = traceNow(w, d), links = traceLinks(cur);
  for (const [n, ups] of links) traceStamp(d, n, cur, ups);
  traceLog(w, `- ${now()} · baseline at the first wave start · ` + links.map(([n]) => traceName(w, n)).join(", "));
}
/** A chain file that appeared after the baseline (the test cases, designed while the build runs): its first version. */
export function traceNew(w: string, d: Dict): void {
  const cur = traceNow(w, d);
  for (const [n, ups] of traceLinks(cur)) {
    if (n.startsWith("testcases:") && !casesReady(designOf(linkSlug(n)))) continue; // drafts change freely; the chain holds them once the design is finished
    const trace: Dict = d.at("trace");
    if (trace.has(n)) continue;
    // built from the stamped versions above it: a later change there makes it stale
    const seen: Prints = new Map([...cur, ...ups.filter((u) => trace.has(u)).map((u): [string, string] => [u, trace.at(u).at("self")])]);
    traceStamp(d, n, seen, ups);
    traceLog(w, `- ${now()} · ${traceName(w, n)} · first version · from: ${ups.map((u) => traceName(w, u)).join(", ") || "-"}`);
  }
}

const FIDELITY = ["task", "req", "prototype", "spec", "plan"]; // what was approved, and what was written from it
const DRIFT = ["same", "narrowed", "widened", "changed", "missing", "invented"];

/** `Chain:` with the fingerprints the intent check reviewed: a later change to any of them needs a new round. */
export const fidelityLine = (w: string, d: Dict): string =>
  "Chain: " + FIDELITY.filter((k) => isFilled(P(w, k))).map((k) => `${nameOf(P(w, k))} ${(k === "plan" ? planPrint(d, P(w, k)) : hashFile(P(w, k))).slice(0, 12)}`).join(" · ");

/** The approved items the spec and plan must keep: each ask (A<n> of task.md) and each rule (R-n of concept/req.md). */
function fidelityItems(w: string): string[] {
  const asks = findall(String.raw`^\s*\|\s*(A\d+)\s*\|`, read(P(w, "task")), "m");
  const rules = isFile(P(w, "req")) ? findall(String.raw`^\s*[-*]\s*\**(R-\d+[a-z]?)\b`, read(P(w, "req")), "m") : [];
  return unique([...asks, ...rules]);
}

/**
 * The newest intent check (business-analyst, mission fidelity) read the files as they are now, has a row per approved
 * item, and passes only with every row `same`, nothing invented and no blocker. Its gaps table is a hint for the test cases.
 */
export function fidelityProblems(w: string, d: Dict): string[] {
  if (!chained(w, d)) return [];
  const rev = last(sorted(glob(P(w, "review"), "fidelity-r*.md"), (f) => Number(sub(String.raw`\D`, "", stem(f)) || 0)));
  if (!rev) {
    return [`no ${L(w, "review")}/fidelity-r<n>.md: a business-analyst (mission fidelity) checks spec.md and plan.md ` +
      "against task.md and the approved req.md, citing the `Chain:` line of wave check-spec"];
  }
  const t = read(rev), name = `${L(w, "review")}/${nameOf(rev)}`, out: string[] = [];
  const cited = last(findall(String.raw`^\W*(Chain\s*:.*)$`, t, "m")), cur = fidelityLine(w, d);
  if (cited === undefined) out.push(`${name}: no \`Chain:\` line (copy the one wave check-spec prints)`);
  else if (strip(squeeze(cited)) !== cur) {
    const prints = (s: string): [string, string][] => groups(String.raw`(\S+\.(?:md|html)) ([0-9a-f]{12})`, s) as [string, string][];
    const old = new Map(prints(cited));
    const moved = prints(cur).filter(([n, fp]) => old.get(n) !== fp).map(([n]) => n);
    out.push(`${name} reviewed another version of ${moved.join(", ") || "the chain"}: run an intent check round on the change`);
  }
  const rows = new Map(groups(String.raw`^\s*\|?\s*(A\d+|R-\d+[a-z]?|\+)\s*\|\s*(` + DRIFT.join("|") + String.raw`)\b`, t, "mi").map(([i, v]): [string, string] => [i!, v!.toLowerCase()]));
  const gone = fidelityItems(w).filter((i) => !rows.has(i));
  if (gone.length) out.push(`${name}: no row for ${gone.join(", ")} (\`| ID | same / narrowed / widened / changed / missing | file:line | … |\`)`);
  const verdict = last(findall(String.raw`^\W*Verdict\s*:\s*(PASS|REVISE)\b`, t, "m")) ?? "none";
  const drift = [...rows].filter(([, v]) => v !== "same").map(([i, v]) => `${i} ${v}`);
  const finds = groups(String.raw`^\s*\|\s*(\d+)\s*\|\s*\**\s*(blocker|major|minor)\b.*$`, t, "mi").map(([n, s]) => [n!, s!.toLowerCase()] as const);
  const major = finds.filter(([, s]) => s === "major").map(([n]) => `#${n}`);
  const heavy = finds.filter(([, s]) => s === "blocker").map(([n]) => `#${n} blocker`);
  if (major.length) {
    out.push(`${name}: finding ${major.join(", ")} is major, which this check does not use: an item with no check aimed at it is a ` +
      "blocker, a check that lets a wrong build pass is a row of the gaps table, anything else is minor");
  }
  if (verdict !== "PASS") {
    const hint = drift.length || heavy.length || verdict === "none"
      ? ": fix the spec or plan (or reopen Gate 2 for a changed rule), then a new round"
      : ": every row is `same` and no finding is a blocker, so the rule gives PASS (gaps are hints for the test cases and do " +
        "not change the verdict); ask the reviewer to correct the verdict";
    out.push(`${name}: Verdict ${verdict}${hint}`);
  } else if (drift.length) out.push(`${name}: PASS with ${drift.join(", ")}: a drift from the approved intent is a finding, not a pass`);
  else if (heavy.length) out.push(`${name}: PASS with finding ${heavy.join(", ")}: fix it in the spec or plan, then a new round`);
  return out;
}

export function traceGuard(w: string, d: Dict): void {
  if (!chained(w, d) || !truthy(d.get("trace"))) return;
  const probs = traceProblems(w, d);
  check(!probs.length, "Trace chain out of date (spec → plan → tasks → test cases; spec-phase.md \"Changes during the build\"):\n" + probs.map(([, x]) => "- " + x).join("\n"));
}

export interface TraceOptions { link: string | null; reason: string | null; ids: string | null; no_change: boolean }
export function traceCmd(w: string, d: Dict, a: TraceOptions): void {
  check(chained(w, d), "The trace chain is for waves started with 5.3 (layout 2)");
  const cur = traceNow(w, d), links = traceLinks(cur), started = truthy(d.get("trace"));
  if (!a.link) {
    print(`Trace chain of ${d.at("slug")} (log: ${L(w, "trace")})`);
    const probs = new Map(started ? traceProblems(w, d, cur) : []);
    for (const [n, ups] of links) {
      print(`  ${ljust(traceName(w, n), 34)} from ${ups.map((u) => traceName(w, u)).join(", ") || "-"}  ` +
        (!started ? "not stamped: starts at the first wave start"
          : !d.at("trace").has(n) ? "first version: stamped at the next start, verify or close, once the cases are ready" : probs.get(n) ?? "ok"));
    }
    return;
  }
  check(started, "The chain starts at the first wave start; before it, edit the files freely");
  traceNew(w, d);
  const n = cur.has(a.link) ? a.link : a.link === "testcases" ? [...cur.keys()].find((x) => x.startsWith(a.link + ":")) : undefined;
  check(n !== undefined, `Unknown or missing link ${a.link}: one of ` + links.map(([x]) => x).join(", "));
  const reason = strip(a.reason ?? "");
  check([...reason].length >= 10, "--reason: what changed and why, in a sentence");
  const ups = links.find(([x]) => x === n)?.[1];
  if (!ups) throw new MissingKey(n);
  const above = ups.flatMap((u) => traceProblems(w, d, cur, new Set([u, ...[...cur.keys()].filter((y) => y.startsWith(u + ":"))])));
  check(!above.length, "Stamp the files above first, in chain order:\n" + above.map(([, x]) => "- " + x).join("\n"));
  const st: Dict | null = d.at("trace").get(n);
  const changed = !st || st.at("self") !== cur.get(n);
  const moved = ups.filter((u) => !st || st.at("from").get(u) !== cur.get(u)), movedNames = moved.map((u) => traceName(w, u)).join(", ");
  check(changed || moved.length, `Nothing changed in ${traceName(w, n)} or its sources since its stamp`);
  check(!(changed && a.no_change), `${traceName(w, n)} did change: drop --no-change`);
  check(changed || a.no_change, `${movedNames} changed but ${traceName(w, n)} did not: update it, or pass --no-change with the reason it needs none`);
  traceStamp(d, n, cur, ups);
  const what = a.no_change ? "no change needed" : "updated";
  traceLog(w, `- ${now()} · ${traceName(w, n)} · ${what} · after: ${movedNames || "its own edit"} · why: ${reason}` + (a.ids ? ` · IDs: ${a.ids}` : ""));
  persist(w, d, `trace ${n} ${what}`);
  print(`Stamped ${traceName(w, n)} (${what}). Log: ${L(w, "trace")}`);
}

/** What each criterion of task.md says: a rebrief reopens the stages whose criteria changed. */
export function acText(t: string): Dict {
  const rows = new Dict();
  for (const line of splitlines(t)) {
    const m = match(String.raw`^\s*\|?\s*(AC-\d+)` + TRACE + String.raw`\s*\|`, line);
    if (m) rows.set(m[1]!, sha256(squeeze(strip(line))).slice(0, 16));
  }
  return rows;
}

/** Phase A: req.md and prototype.html are still the versions approved at Gate 2 (task.md `Concept:` line). */
export function conceptGuard(w: string): void {
  if (!search("^Concept:", read(P(w, "task")), "m")) return; // Front: no, or a brief compiled before the Concept line
  const r = child(process.execPath, [BRIEF, "concept", P(w, "task")]);
  check(r.code === 0, strip(r.stdout + r.stderr) + `\nThen wave rebrief ${nameOf(w)} --reason "<what changed>" ` +
    "with the new Gate 2 approval in task.md STATUS");
}
