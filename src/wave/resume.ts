/**
 * Who stands where in the stages at work, read from what each builder left on disk: its task list, its handoff, its files and the
 * latest reviews. A closed session ends its team; this is what a replacement starts from.
 */
import * as path from "node:path";
import { cut, escape, findall, match, search, sorted, splitlines, strip } from "../lib/py.js";
import { L, P, ROLES, ROOT } from "./base.js";
import { auditVerdict, reviewVerdict, stageAudits, stageFiles, stagesOf } from "./stages.js";
import { testLine } from "./tester.js";
import { Dict, glob, isFile, mtime, nameOf, read, rel } from "./values.js";

interface OpenReport { file: string; verdict: string; when: number; rows: string[] }
export interface Seat { owner: string; role: string; state: "not started" | "unfinished" | "waiting" | "to repair" | "repaired" | "done"; facts: string[]; reports: string[] }

const idOf = (row: string): string => /\b[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+\b/.exec(row)?.[0] ?? cut(strip(row), 0, 60);

/** The latest round of each check of this stage that did not pass, with its blocking findings. */
export function openReports(w: string, sid: string): OpenReport[] {
  const latest = (files: string[]): string[] => sorted(files.filter((f) => f.endsWith(".md")), mtime).slice(-1);
  const found: [string, string | undefined][] = [
    ...["code", "security"].flatMap((kind) => latest(stageFiles(P(w, "review"), kind, sid))).map((f): [string, string | undefined] => [f, reviewVerdict(f)]),
    ...latest(stageAudits(w, sid)).map((f): [string, string | undefined] => [f, auditVerdict(f)]),
  ];
  return found.filter(([, v]) => v && v !== "PASS").map(([f, v]) => {
    const body = read(f).split(/^## (?:Refuted|Suggestions)/m)[0]!;
    return { file: f, verdict: v!, when: mtime(f), rows: splitlines(body).filter((l) => match(String.raw`^[\s|*-]*P[01]\b`, l)) };
  });
}

/** Whose finding a row is: the owner it names, else the one whose file it names first (later paths are evidence). */
function ownerOf(row: string, owners: Dict): string | undefined {
  const named = [...owners.keys()].find((o) => search(String.raw`·\s*` + escape(o) + String.raw`\s*·`, row));
  if (named !== undefined) return named;
  const at = [...owners].map(([o, files]): [number, string] => [Math.min(...(files as string[]).map((f) => row.indexOf(f)).filter((i) => i >= 0)), o]);
  return at.filter(([i]) => Number.isFinite(i)).sort((a, b) => a[0] - b[0])[0]?.[1];
}

/** Task boxes of one builder in one stage: how many are done and the first that is not. */
function tasksOf(f: string): { done: number; all: number; first: string } {
  const rows = isFile(f) ? splitlines(read(f)).filter((l) => match(String.raw`^\s*- \[[ xX]\]`, l)) : [];
  const left = rows.filter((l) => match(String.raw`^\s*- \[ \]`, l) && !l.includes("skipped:"));
  return { done: rows.length - left.length, all: rows.length, first: left.length ? cut(strip(left[0]!.replace(/^\s*- \[ \]\s*/, "")), 0, 110) : "" };
}

/** Every builder of a stage and where its own files say it stopped. */
export function seats(w: string, d: Dict, sid: string, open = openReports(w, sid)): Seat[] {
  const st: Dict = d.at("stages").at(sid), out: Seat[] = [];
  const began = Date.parse(((d.get("events", []) as [string, string][]).filter(([, e]) => e === `start ${sid}`).at(-1) ?? [""])[0]) || 0;
  for (const [owner, files] of st.at("owners") as Dict) {
    if (owner === "lead") continue;
    const role: string = (st.get("dispatch", new Dict()) as Dict).get(owner)?.get("role") ?? "software-engineer";
    const list = path.join(P(w, "progress"), `${sid}-${owner}.md`), note = path.join(P(w, "handoff"), `${owner}.md`);
    // a handoff file serves every stage of its owner: one written before this stage began says nothing about it
    const noted = isFile(note) && mtime(note) >= began - 1000, said = noted ? search(String.raw`^STATUS:\s*(.*)$`, read(note), "m")?.[1] ?? "" : "";
    const t = tasksOf(list), last = Math.max(0, ...[list, ...(noted ? [note] : [])].filter(isFile).map(mtime)), facts: string[] = [];
    if (t.all) facts.push(`${t.done}/${t.all} tasks`);
    const own = (r: OpenReport): string[] => r.rows.filter((l) => ownerOf(l, st.at("owners")) === owner), mine = open.filter((r) => own(r).length);
    const ids = [...new Set(mine.flatMap((r) => own(r).map(idOf)))];
    let state: Seat["state"];
    if (match("(?:WAITING|BLOCKED)", said)) { state = "waiting"; facts.push(cut(said, 0, 160)); }
    else if (t.first || (last && !match("DONE", said))) state = "unfinished";
    else if (!last) state = "not started";
    else if (mine.length) state = noted && mtime(note) > Math.max(...mine.map((r) => r.when)) ? "repaired" : "to repair";
    else state = "done";
    if (ids.length) facts.push(`findings: ${ids.join(", ")}`);
    if (t.first) facts.push(`next: ${t.first}`);
    else if (state === "unfinished") facts.push(said ? `handoff says ${cut(said, 0, 80)}` : "no handoff for this stage");
    // work the notes do not cover yet: the part a closed session loses sight of
    const loose = last ? (files as string[]).filter((f) => { const p = path.join(ROOT, f); return isFile(p) && mtime(p) > last + 2000; }) : [];
    if (loose.length) facts.push(`changed after its last note: ${loose.slice(0, 4).join(", ")}${loose.length > 4 ? ` (+${loose.length - 4})` : ""}`);
    out.push({ owner, role, state, facts, reports: state === "repaired" ? [] : mine.map((r) => r.file) });
  }
  return out;
}

/** What members agreed by message, from their handoffs, when no contract file was written since. */
function agreements(w: string): string[] {
  const contract = Math.max(0, ...glob(P(w, "contracts"), "*").filter(isFile).map(mtime));
  return glob(P(w, "handoff"), "*.md").filter((f) => mtime(f) > contract)
    .flatMap((f) => findall(String.raw`^\W*Agreed\b.*$`, read(f), "m").map((l) => `${nameOf(f)}: ${cut(strip(l), 0, 200)}`));
}

const WORDS: Record<Seat["state"], string> = { "not started": "not started", unfinished: "unfinished", waiting: "waiting", "to repair": "to repair", repaired: "repaired, not checked again", done: "done" };

/** The lines `wave resume`, `wave status` and STATUS.md show for the stages at work. */
export function standing(w: string, d: Dict): string[] {
  const out: string[] = [], slug: string = d.at("slug"), running: string[] = d.at("running");
  for (const sid of running.filter((s) => stagesOf(d).has(s) && !d.at("verified").has(s))) {
    const open = openReports(w, sid), all = seats(w, d, sid, open), of = (...s: Seat["state"][]): Seat[] => all.filter((x) => s.includes(x.state));
    out.push(`${sid}, from what each builder left on disk:`);
    for (const s of all) out.push(`- ${s.owner} · ${ROLES().at(s.role).at("title")} · ${WORDS[s.state]}${s.facts.length ? " · " + s.facts.join(" · ") : ""}`);
    for (const r of open) out.push(`- open: W/${rel(w, r.file)} says ${r.verdict}${r.rows.length ? ": " + [...new Set(r.rows.map(idOf))].join(", ") : ""}`);
    const go = of("not started", "unfinished"), fix = of("to repair");
    if (go.length) out.push(`  → without a live agent: ${go.map((s) => `wave mission ${slug} ${sid} ${s.owner}`).join(" ; ")}`);
    if (of("waiting").length) out.push(`  → settle what ${of("waiting").map((s) => s.owner).join(", ")} waits for, then wave mission`);
    if (fix.length) out.push(`  → wave retry ${slug} ${sid} --failure <ids> when this round is not logged yet, then ${fix.map((s) => `wave mission ${slug} ${sid} ${s.owner}`).join(" ; ")}`);
    if (all.length && of("done", "repaired").length === all.length) out.push(open.length && !of("repaired").length ? "  → no builder owns the open findings: read the report and decide who repairs them" : `  → everyone handed over: wave stage-check ${slug} ${sid}`);
  }
  if (out.length) out.push(...testLine(w, d));
  if (out.length) for (const a of agreements(w)) out.push(`- agreed by message, is it in ${L(w, "contracts")}/? ${a}`);
  return out;
}

/** For the mission of somebody who takes over work that has begun. */
export function takeOver(w: string, d: Dict, sid: string, owner: string): string {
  const s = seats(w, d, sid).find((x) => x.owner === owner);
  if (!s || s.state === "not started") return "";
  return `\nThis work has begun: ${WORDS[s.state]}${s.facts.length ? " · " + s.facts.join(" · ") : ""}.\n` +
    `Read ${path.join(P(w, "progress"), `${sid}-${owner}.md`)}, ${path.join(P(w, "handoff"), `${owner}.md`)} and ${path.join(P(w, "inbox"), `${owner}.md`)} (those that exist), then your assigned files as they are now. ` +
    "Keep what is there, run its checks first, tick what they prove, and go on from the first open task." +
    (s.reports.length ? `\nRepair the findings about your files in ${s.reports.join(" and ")}: a check that fails because of the finding first, then the fix.` : "");
}
