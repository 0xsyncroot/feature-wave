/**
 * Retro at close: an After Action Review over events fixed in advance (as postmortem triggers are), then lessons that
 * pass the lessons-learned test (significant, valid, applicable) applied as small edits (add, edit, confirm, outdate),
 * never a rewrite of the lessons file.
 */
import * as path from "node:path";
import { cut, findall, fullmatch, len, match, re, resplit, rstrip, search, sorted, splitlines, strip, sub, words } from "../lib/py.js";
import { chained } from "./chain.js";
import { intentDir, P, ROOT, save } from "./base.js";
import { qaFailures } from "./qa.js";
import { PASSED, restOf, reviewRounds, ROUND_NAMES } from "./rounds.js";
import { Dict, exists, glob, isFile, maxBy, mtime, nameOf, Refusal, rel, stem, textOf, under } from "./values.js";

const RETRO_OPS = re(String.raw`^(ADD\s+[^:|]+(?::\s*\S.*)?|EDIT\s+lessons\.md:\d+|CONFIRM\s+lessons\.md:\d+|OUTDATE\s+lessons\.md:\d+|SKILL|NONE)$`);
const WAVE_IDS = re(String.raw`\b(?:S\d+|AC-\d+|[TLCDGKQRU]-\d+|BUG-\d+)\b`);
const retroHead = (slug: string, pack: string, rows: string): string => `# Retro: ${slug}

Pack: ${pack}
Applied: not yet

What happened: one row per event below; the events come from the ledger (\`wave retro\`), not from memory.
Expected and actual are facts; why names the contributing cause, never a person or agent to blame. Evidence is a file.

| # | Event | Expected | Actual | Why | Evidence |
|---|---|---|---|---|---|
${rows}
Lessons: one row per event or more. A lesson must be significant (it cost a repair, a block, a return or a correction),
valid (its source file shows it) and applicable (a next wave on this product can act on it). Otherwise NONE with the reason.
Op: ADD <group>[: <summary for a new group>] · EDIT lessons.md:<n> · CONFIRM lessons.md:<n> · OUTDATE lessons.md:<n> ·
SKILL (a defect of the skill itself, for the maintainer) · NONE.

| # | From | Op | Lesson (situation → what to do) | Source |
|---|---|---|---|---|
`;

/** The report a failure ID names (audit-S1S2-r1-… → audit/S1S2-r1.md, code-S3-… → review/code-S3.md), else the newest for the stage. */
function evidenceFor(w: string, sid: string, failure: string): string {
  const folders = failure.startsWith("audit") ? ["audit", "review"] : ["review", "audit"];
  for (const folder of folders) {
    const named = glob(P(w, folder), "*.md").filter((f) => failure.includes(stem(f)));
    if (named.length) return rel(w, maxBy(named, (f) => stem(f).length));
  }
  for (const folder of folders) {
    const newest = sorted(glob(P(w, folder), `*${sid}*.md`), mtime, true)[0];
    if (newest) return rel(w, newest);
  }
  return "";
}

type Event = [string, string];
/** Counts equal keys, in the order they first appear. */
class Tally {
  private readonly seen = new Map<string, { key: string[]; n: number }>();
  add(...key: string[]): void { const k = JSON.stringify(key), hit = this.seen.get(k); if (hit) hit.n++; else this.seen.set(k, { key, n: 1 }); }
  all(): { key: string[]; n: number }[] { return [...this.seen.values()]; }
}
const listsOf = (d: Dict, key: string): [string, Dict[]][] => [...d.get(key, new Dict()) as Dict];

/**
 * (event, evidence) pairs where what happened differed from the plan: repairs, returns, complaints, blocks,
 * extra Phase A review rounds and decisions a person made. Infra and evidence retries count only when one repeats.
 */
export function retroTriggers(w: string, d: Dict): Event[] {
  const out: Event[] = [], rounds = new Tally(), env = new Tally();
  for (const [sid, rs] of listsOf(d, "retries")) for (const r of rs) rounds.add(sid, r.get("kind", "impl"), r.at("failure"));
  for (const r of d.get("past_retries", []) as Dict[]) rounds.add(r.get("stage", "?"), r.get("kind", "impl"), r.at("failure"));
  for (const { key: [sid, kind, f], n } of rounds.all()) out.push([`repair ${sid} · ${kind} · ${f} · ${n} round(s)`, evidenceFor(w, sid!, f!)]);
  for (const [sid, rs] of listsOf(d, "env_retries")) for (const r of rs) env.add(sid, r.at("failure"));
  for (const { key: [sid, f], n } of env.all()) if (n >= 2) out.push([`environment repeat ${sid} · ${f} · ${n} times`, ""]);
  for (const [sid, n] of d.get("returns", new Dict()) as Dict) if (n) out.push([`returned by a person ${sid} · ${n} time(s)`, ""]);
  for (const m of d.get("misses", []) as Dict[]) out.push([`complaint ${m.at("category")} · ${m.at("test")}`, ""]);
  for (const [, e] of d.get("events", []) as [string, string][]) if (words(e)[0] === "blocked") out.push([strip(`blocked ${words(e)[1] ?? ""}`), ""]);
  for (const r of d.get("rebriefs", []) as Dict[]) out.push([`requirement changed during the build · ${cut(r.at("reason"), 0, 60)}`, "task.md"]);
  for (const [q, r] of qaFailures(d)) out.push([`QA ${q} run ${r} failed`, `.qa/${q}/`]);
  const I = intentDir(w);
  for (const kind of ["intent", "concept"]) {
    for (const f of glob(P(I, "review"), `${kind}-r*.md`)) {
      const n = search(String.raw`-r(\d+)\.md$`, nameOf(f))?.[1];
      if (n && Number(n) >= 2) out.push([`Phase A ${kind} review round ${n}`, rel(w, f)]);
    }
  }
  if (chained(w, d)) { // 5.3: the other checks, when a round asked for a fix (a round after a pass follows a change trace.md explains)
    for (const [kind, rs] of reviewRounds(w, d)) {
      const head = kind.split("-")[0]!;
      if (!["design", "fidelity", "plan", "critic"].includes(head)) continue;
      rs.slice(1).forEach((b, i) => {
        const a = rs[i]!;
        if (![...PASSED, "NONE"].includes(a.verdict)) out.push([`${ROUND_NAMES.get(head)}${restOf(kind, head)} round ${b.n} after a refusal`, rel(w, a.file)]);
      });
    }
  }
  const decisions = P(I, "decisions");
  for (const line of splitlines(textOf(decisions))) {
    if (search(String.raw`\bUSER \(`, line)) out.push([`person decided: ${cut(strip(sub("[|`]", " ", line)), 0, 80)}`, rel(w, decisions)]);
  }
  return [...new Map(out.map((e) => [JSON.stringify(e), e])).values()];
}

export function retroTables(doc: string): [Map<string, string[]>, string[][]] {
  const events = new Map<string, string[]>(), lessons: string[][] = [];
  for (const line of splitlines(doc)) {
    if (!line.startsWith("|") || match(String.raw`^\|[\s|:-]+\|\s*$`, line)) continue;
    const cells = resplit(String.raw`(?<!\\)\|`, strip(strip(line), "|")).map((c) => strip(c));
    if (fullmatch(String.raw`T-\d+`, cells[0]!)) events.set(cells[0]!, cells);
    else if (fullmatch(String.raw`L-\d+`, cells[0]!)) lessons.push(cells);
  }
  return [events, lessons];
}

/** Creates retro.md, or appends the events it does not list yet. Returns the events. */
export function retroWrite(w: string, d: Dict): Event[] {
  const trig = retroTriggers(w, d), p = path.join(w, "retro.md"), doc = textOf(p);
  const rows = (es: Event[], from: number): string => es.map(([e, ev], i) => `| T-${from + i} | ${e} | | | | ${ev} |\n`).join("");
  if (!doc) {
    const pack = search(String.raw`^Pack:\s*([^·\n]+)`, textOf(path.join(intentDir(w), "discovery.md")), "m");
    save(p, retroHead(d.at("slug"), pack ? strip(pack[1]!) : "<knowledge folder of the product, or none>", rows(trig, 1) || "| T-0 | none: the wave ran as planned | | | | |\n"));
    return trig;
  }
  const [events] = retroTables(doc), known = new Set([...events.values()].map((c) => c[1] ?? ""));
  const fresh = trig.filter(([e]) => !known.has(e));
  if (!fresh.length) return trig;
  const n = Math.max(0, ...[...events.keys()].map((k) => Number(k.slice(2)))), all = splitlines(doc);
  const at = all.findLastIndex((l) => match(String.raw`^\|\s*T-\d+\s*\|`, l));
  if (events.size && at < 0) throw new Refusal("max() iterable argument is empty");
  all.splice(events.size ? at + 1 : all.length, 0, rstrip(rows(fresh, n + 1), "\n"));
  save(p, all.join("\n") + "\n");
  return trig;
}

/** What keeps the retro from being done. No event and no file: nothing to learn by rule. */
export function retroProblems(w: string, d: Dict): string[] {
  const trig = retroTriggers(w, d), p = path.join(w, "retro.md");
  if (!isFile(p)) return trig.length ? [`run \`wave retro ${d.at("slug")}\` and fill retro.md (${trig.length} event(s))`] : [];
  const doc = textOf(p), [events, lessons] = retroTables(doc);
  const listed = new Set([...events.values()].map((c) => c[1] ?? ""));
  const probs = trig.filter(([e]) => !listed.has(e)).map(([e]) => `event not in retro.md: ${e} (run \`wave retro\`)`);
  const real = [...events].filter(([k]) => k !== "T-0");
  for (const [k, c] of real) {
    if (c.length < 6 || c.slice(2, 6).some((x) => !x || x.startsWith("<"))) probs.push(`${k}: fill expected, actual, why and evidence`);
    else if (![w, intentDir(w), ROOT].some((base) => exists(under(base, strip(c[5]!, "`").split(":")[0]!)))) probs.push(`${k}: evidence ${c[5]} is not a file`);
  }
  const covered = new Set(lessons.flatMap((l) => findall(String.raw`T-\d+`, l[1] ?? "")));
  for (const [k] of real) if (!covered.has(k)) probs.push(`${k}: no lesson row (a lesson, SKILL or NONE with the reason)`);
  let product = false;
  for (const l of lessons) {
    const id = l[0]!;
    if (l.length < 5) { probs.push(`${id}: needs From, Op, Lesson and Source`); continue; }
    const [, , op, les, src] = l as [string, string, string, string, string];
    if (!match(RETRO_OPS, op)) { probs.push(`${id}: Op \`${op}\` is not ADD <group>, EDIT/CONFIRM/OUTDATE lessons.md:<n>, SKILL or NONE`); continue; }
    const kind = words(op)[0]!;
    if (kind === "NONE") {
      if (words(les).length < 3) probs.push(`${id}: NONE needs the reason in a few words (one-off, environment, already covered by lessons.md:<n>)`);
      continue;
    }
    if (["ADD", "EDIT", "SKILL"].includes(kind)) {
      if (len(les) > 200 || !(les.includes("→") || les.includes("->"))) probs.push(`${id}: write the lesson as one line \`situation → what to do\`, at most 200 characters`);
      const cited = search(WAVE_IDS, les);
      if (kind !== "SKILL" && cited) probs.push(`${id}: the lesson cites IDs of this wave (${cited[0]}); say it so a later wave can use it`);
    }
    if (kind !== "SKILL" && !src) probs.push(`${id}: needs a source file that shows it`);
    product ||= kind !== "SKILL";
  }
  const pack = search(String.raw`^Pack:\s*(.+)$`, doc, "m"), folder = pack ? strip(pack[1]!) : "";
  if (product && (!pack || folder.startsWith("<") || folder.toLowerCase() === "none")) {
    probs.push("Pack: name the product's knowledge folder (packs.md), for example ~/.claude/packs/<product>");
  }
  if (product && !search(String.raw`^Applied:\s*\d{4}-`, doc, "m")) probs.push("lessons not applied: run `phase-a.mjs lessons apply <wave dir>`");
  return probs;
}
