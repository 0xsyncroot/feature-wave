/** A stage: its plan, its files, the reviews and evidence of its build, and whether it may start. */
import * as path from "node:path";
import { cut, escape, finditer, findall, fullmatch, match, posix, print, re, repr, resplit, search, sha256, sorted, splitlines, str, strip, sub } from "../lib/py.js";
import {
  after, auto, before, check, child, digest, EDITION, finished, firstBytes, hashFile, HERE, L, layout, LAYOUT, P, planPrint, PNG, POL, ROOT, RULES, scoped, teamChecks,
  tiered, TRACE, v2,
} from "./base.js";
import { existing, existingMap, onIt, partLines } from "../screens.js";
import { changesRule, ruleProblems } from "./rules.js";
import { fileHash, screenName, unowned } from "./scope.js";
import { qaPhase } from "./qa.js";
import {
  Dict, dict, dumps, eq, everything, glob, groups, isDir, isFile, isInside, isOsError, isRefusalOrOs, last, loads, mtime, nameOf, num, parent, read, rel, sortPaths,
  tidy, truthy, text,
} from "./values.js";

export const stagesOf = (d: Dict): Map<string, Dict> => d.at("stages");
const ownedFiles = (st: Dict): string[] => [...(st.at("owners") as Dict).values()].flat() as string[];

export function snapshot(stage: Dict, env: string, rules = 1): string {
  check(strip(env), "Give a non-secret environment + dataset revision");
  const rows = sorted(new Set([...stage.at("inputs") as string[], ...ownedFiles(stage)])).map((name) => {
    const p = scoped(name);
    check(!isDir(p), `Use concrete files, not a directory: ${name}`);
    return [name, isFile(p) ? hashFile(p) : null];
  });
  // rules 5: what is built, not who builds it, what it waits for or which limit was noted later
  return sha256(dumps([rules >= 5 ? dict({ ac: stage.at("ac"), screens: stage.at("screens") }) : stage, rows, env], { sort: true }));
}

// E3 = the real path on representative data. Representative synthetic data is fine; a mocked or faked part is not.
const NO_MOCK = re(String.raw`\b(?:no|without|not|không(?:\s+(?:có|dùng))?)\s+(?:[\w-]+\s+){0,2}?(?:mock|stub|fake|fixture|dummy)\w*` +
  String.raw`(?:\s*(?:,|or|and|nor|hay|hoặc|và)\s*(?:mock|stub|fake|fixture|dummy)\w*)*`, "i");
const MOCK_DATA = re(String.raw`\b(?:mock(?:ed|s)?|stub(?:bed|s)?|fake[ds]?|fixtures?|dummy)\b|giả\s+lập|dữ\s+liệu\s+giả(?!\s*định)`, "i");
export const FAILURE_CLASSES: Record<string, string> = {
  impl: "Implementation defect: back to the stage owner with the failing check and its output.",
  harness: "Test or harness defect: fix the test, never weaken the AC or the oracle.",
  solution: "Approach does not work: change the plan (Technical decisions, Change log) before the next attempt; reopen dependents if a contract changes.",
  requirement: "Requirement wrong or missing: fix req.md (front.md \"Feedback at Gate 2\": storyboard, prototype, review, a new Gate 2 " +
    "approval) or, without Phase A, the user's decision; compile task.md again, then wave rebrief: it reopens the stages whose criteria changed.",
  infra: "Environment failure (network, quota, port, service down): bounded retry, not a repair. Do not change product code for it. Cannot be repaired here: wave limit, and go on.",
  evidence: "Evidence stale or incomplete: rerun the check on the current build, no code change.",
};

/** The P0 evidence level after checking it against the stage's minimum. */
export function p0Level(p0: string, st: Dict): number {
  const levels = findall(String.raw`^Level:[ \t]*E([0-4])\b`, p0, "m");
  check(levels.length === 1, "P0 evidence needs one 'Level: E0..E4' line (ledger.md, Evidence levels)");
  const level = Number(levels[0]), need = st.get("p0_level", POL().at("evidence").at("p0_min_level"));
  check(level >= need, `P0 evidence is E${level}; this stage needs E${need}. Run the real path, or, when this environment cannot run it, record that: wave limit`);
  const data = findall(String.raw`^Data:[ \t]*(\S.*)$`, p0, "m");
  check(data.length === 1, "P0 evidence needs one 'Data:' line naming the data and environment used");
  check(level < 3 || !search(MOCK_DATA, sub(NO_MOCK, " ", data[0]!)),
    "E3+ needs the real path on representative data; the Data line names mock, stub, fake, fixture or dummy data " +
    "(representative synthetic data through the real app is fine)");
  return level;
}

export const artifacts = (w: string, files: Iterable<string>): Dict => new Dict([...files].map((f) => [f, digest(scoped(f, w))]));

/** The spec rows of some criteria: changing what an AC means makes its verification stale. */
export function specRows(w: string, acs: string[]): string {
  const spec = isFile(P(w, "plan")) ? read(P(w, "plan")) : "";
  const row = String.raw`^\s*(?:[-*|]\s*)?(?:` + (acs.map(escape).join("|") || "$^") + `)${TRACE}` + String.raw`\s*\|`;
  return sha256(splitlines(spec).filter((x) => match(row, x)).map((x) => strip(x)).join("\n"));
}
export const acRows = (w: string, st: Dict): string => specRows(w, st.at("ac"));

export function refs(st: Dict, w: string): Dict {
  const out = new Dict();
  for (const key of st.at("screens") as string[]) {
    const m = fullmatch(String.raw`([a-zA-Z0-9_-]+)-(\d+)`, key);
    check(m, `Screen must be name-width: ${key}`);
    for (const f of [`ref/${key}.png`, `screens/${m[1]}.md`]) {
      const p = path.join(P(w, "design"), f), n = rel(ROOT, p);
      out.set(n, digest(p));
      if (!n.endsWith(".png")) continue;
      const head = firstBytes(p, 24);
      check(head.subarray(0, 8).equals(PNG) && head.length >= 20 && head.readUInt32BE(16) === Number(m[2]), `Invalid PNG or width: ${n}`);
    }
  }
  return out;
}

export function validate(d: Dict): void {
  const seen = new Set<string>(), stages = stagesOf(d);
  for (const [sid, st] of stages) {
    check(fullmatch(String.raw`S[1-9]\d*`, sid), "Stage id must be S1, S2, ...");
    check((st.at("after") as string[]).every((x) => seen.has(x)), "Dependencies must be planned earlier");
    seen.add(sid);
    check(truthy(st.at("ac")) && (st.at("ac") as string[]).every((x) => fullmatch(String.raw`AC-\d+`, x)), "List AC ids");
    const owned: string[] = [];
    for (const [owner, names] of st.at("owners") as Dict) {
      check(fullmatch("[A-Za-z0-9_-]+", owner) && truthy(names), "Invalid owner or empty assignment");
      for (const name of names as string[]) {
        const p = scoped(name);
        check(!isDir(p) && !owned.some((q) => p === q || isInside(q, p) || isInside(p, q)), `Conflicting or non-file ownership: ${name}`);
        owned.push(p);
      }
    }
    for (const name of st.at("inputs") as string[]) scoped(name);
    check(!(truthy(st.at("pilot")) || truthy(st.get("design_review"))) || truthy(st.at("screens")), "Design review needs at least one screen");
    if (truthy(st.at("pilot"))) check(![...seen].some((k) => k !== sid && truthy(stages.get(k)!.at("screens"))), "Plan UI pilot before other screens");
  }
  const ui = [...stages.values()].filter((s) => truthy(s.at("screens")));
  if (ui.length > 1) check(ui[0]!.at("pilot"), "Plan a pilot before UI rollout");
  check([...stages.values()].filter((s) => truthy(s.at("pilot"))).length <= 1, "One representative pilot per wave");
}

export function fingerprint(w: string, d: Dict, st: Dict, env: string): string {
  const base = snapshot(st, env, d.get("rules", 1));
  if (!auto(d)) return v2(d) ? sha256(base + acRows(w, st)) : base;
  digest(P(w, "plan")); // refuses a missing or empty plan
  const sid = [...stagesOf(d)].find(([, s]) => s === st)?.[0] ?? null;
  return sha256(base + planPrint(d, P(w, "plan"), sid) + acRows(w, st));
}

export function dependencies(d: Dict, sid: string): Set<string> {
  const st: Dict = d.at("stages").at(sid), upstream = new Set<string>(st.at("after"));
  if (truthy(st.at("screens")) && !truthy(st.at("pilot"))) for (const [k, s] of stagesOf(d)) if (truthy(s.at("pilot"))) upstream.add(k);
  return upstream;
}

/** The stages that could run now and are not started. */
export function startable(w: string, d: Dict): string[] {
  return [...stagesOf(d).keys()].filter((s) => {
    if (d.at("running").includes(s) || finished(d).has(s) || d.at("verified").has(s)) return false;
    try { ready(w, d, s); return true; } catch (e) { if (isRefusalOrOs(e)) return false; throw e; }
  });
}

/** A stage that waits for a whole other stage (built, reviewed, audited, verified) without sharing a file and without a reason. */
function waitProblems(d: Dict, sids: string[]): string[] {
  const out: string[] = [];
  for (const sid of sids) {
    const st: Dict = d.at("stages").at(sid);
    if (!st.has("because") || truthy(st.at("because"))) continue; // planned before 6.1, or the reason is given
    const mine = new Set(ownedFiles(st).map((x) => scoped(x)));
    const free = (st.at("after") as string[]).filter((up) => !ownedFiles(d.at("stages").at(up)).some((x) => mine.has(scoped(x))));
    if (free.length) {
      out.push(`${sid} waits until ${free.join(", ")} is built, reviewed and verified, but shares no file with it. Lock what they share in plan/contracts/ and drop --after, ` +
        `so they run at the same time; or say why it must wait: wave plan … ${sid} --after ${free.join(" ")} --because "<reason>"`);
    }
  }
  return out;
}

function needsBudget(d: Dict): boolean {
  const cap = d.get("budget");
  return cap !== null && (num(d.get("usd", 0)) >= num(cap) || num(d.get("forecast", d.get("estimate")) ?? 0) > num(cap));
}

/** Agent Teams work in this session: the switch is on and it is not print mode or an SDK script. */
export const teamsHere = (): boolean => /^(?:1|true|yes|on)$/i.test(process.env.CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS ?? "") && !/^sdk/i.test(process.env.CLAUDE_CODE_ENTRYPOINT ?? "");

/** Everyone who builds at the same time as this stage, itself included: [stage, owner, role, files]. */
export function teammates(d: Dict, st: Dict): [string, string, string, string[]][] {
  return [...stagesOf(d)].filter(([sid, s]) => s === st || d.at("running").includes(sid)).flatMap(([sid, s]) => [...s.at("owners") as Dict].filter(([o]) => o !== "lead")
    .map(([o, files]): [string, string, string, string[]] => [sid, o, (s.get("dispatch", new Dict()) as Dict).get(o)?.get("role") ?? "software-engineer", files]));
}
/**
 * Whoever builds is a member of the wave's team when the session has Agent Teams, also a builder alone: the test engineers
 * work beside it and later builders join. `--no-team` keeps one a plain subagent.
 */
export function inTeam(st: Dict, owner: string): boolean {
  const mode = (st.get("dispatch", new Dict()) as Dict).get(owner)?.get("mode");
  return mode === "team" || (mode === "auto" && teamsHere());
}

export function strategy(d: Dict, st: Dict): string {
  const agents = [...st.at("owners").keys()].filter((o) => o !== "lead"), n = agents.length;
  if (agents.some((o) => inTeam(st, o))) return "agent-teams";
  return n > 1 ? "parallel-subagents" : n ? "subagent" : "solo";
}

export interface RouteOptions {
  items: number; coupled: boolean; specialist: boolean; dialogue: boolean; interactive: boolean; teams_available: boolean; read_only: boolean; review: boolean; repeated: boolean; workflows_available: boolean;
}
export function recommend(a: RouteOptions): void {
  check(a.items >= 1, "Positive item count required");
  const [choice, why] =
    a.coupled ? ["solo", "Sequential or shared edits"]
      : a.repeated && a.workflows_available && a.items > 1 ? ["dynamic-workflow", "Many items of one kind that need no talk: combine and verify the outputs"]
        : (a.items > 1 || (a.specialist && !a.read_only)) && !a.review && ((a.teams_available && a.interactive) || teamsHere())
          ? ["agent-teams", a.read_only ? "Researchers who need what the others find; for questions that do not touch each other send plain subagents" : "Whoever builds is a team member: own files, direct talk with the others and the test engineers"]
          : a.items > 1 ? ["parallel-subagents", a.review ? "Reviewers judge apart from each other" : "Independent tasks, batch within policy limits"]
            : a.specialist ? ["subagent", "Isolated specialist context"] : ["solo", "One bounded task"];
  print(dumps(dict({ strategy: choice, reason: why })));
}

/** W/review/code-S1.md, code-S1-r2.md … but not code-S10.md. */
export const stageFiles = (folder: string, prefix: string, sid: string): string[] =>
  glob(folder, `${prefix}-${sid}*`).filter((f) => fullmatch(`${prefix}-${sid}` + String.raw`(?:[-_.][^/\\]*)?`, nameOf(f)));
/** Audit files named for the stage: W/audit/S1.md, S1-r2.md, S1/notes.md … but not S10. */
export const stageAudits = (w: string, sid: string): string[] =>
  auditFiles(w).filter((f) => search(`(?:^|[-_/])${escape(sid)}(?:[-_./]|$)`, rel(P(w, "audit"), f)));
export const auditFiles = (w: string): string[] => everything(P(w, "audit")).filter(isFile);

/** Review rounds of a stage, its audit files, and every other audit file that cites its build. */
export function reviewNames(w: string, sid: string, sig: string | null = null): string[] {
  const audits = sortPaths(new Set([...stageAudits(w, sid), ...(sig ? bound(auditFiles(w), sig) : [])]));
  return [...stageFiles(P(w, "review"), "code", sid), ...stageFiles(P(w, "review"), "security", sid), ...stageFiles(P(w, "checks"), "perf", sid), ...audits].map((f) => rel(w, f));
}

export const reviewVerdict = (f: string): string | undefined => last(findall(String.raw`^\W*Verdict:\W*(\w+)`, text(f), "m"));
const perfResult = (body: string): string | undefined => last(findall(String.raw`^Result:\s*(\w+)`, body, "m"));
export const auditVerdict = (f: string): string | undefined => last(findall(String.raw`^#+ Verdict:[ \t]*(\w+)`, text(f), "m"));

/** Earlier builds that a review, a measurement or the audit did not pass (several failed checks of one build are one repair round), and the repairs logged with wave retry. */
export function unrepaired(w: string, d: Dict, sid: string, sig: string): [number, number] {
  const old = (f: string): boolean => !bound([f], sig).length && !uncited([f]).length; // a round with no build is refused at verify instead
  const builds = (files: string[]): Set<string> => new Set(files.filter(old).map((f) => snaps(f)[0]!));
  const found = builds([...["code", "security"].flatMap((kind) => stageFiles(P(w, "review"), kind, sid)).filter((f) => (reviewVerdict(f) ?? "PASS") !== "PASS"),
    ...stageFiles(P(w, "checks"), "perf", sid).filter((f) => perfResult(text(f)) !== "PASS")]);
  const ran = [...builds(stageAudits(w, sid).filter((f) => auditVerdict(f) !== "PASS"))].filter((b) => !found.has(b)).length;
  const failed = found.size + ran, count = (k: string): number => d.get(k, new Dict()).get(sid, []).length;
  // an environment failure answers for a run that did not pass, never for a finding of a reviewer
  const logged = count("retries") + (d.get("past_retries", []) as Dict[]).filter((r) => r.get("stage") === sid).length + Math.min(count("env_retries"), ran);
  return [failed, logged];
}

/** Review rounds that cite this build: a line `Snapshot: <sig>` (wave snapshot prints it). */
export const bound = (files: string[], sig: string | null): string[] =>
  files.filter((f) => sig && search(String.raw`^[^\w\n]*Snapshot:[^\w\n]*` + sig + String.raw`[^\w\n]*$`, text(f), "m"));
export const snapsIn = (t: string): string[] => findall(String.raw`^[^\w\n]*Snapshot:[^\w\n]*(.*?)[^\w\n]*$`, t, "m");
export const snaps = (f: string): string[] => snapsIn(text(f));
/** Rules 2: a round must name exactly one build (`Snapshot: <64 hex>`); otherwise it can be neither counted nor ignored. */
export const uncited = (files: string[]): string[] => files.filter((f) => { const s = snaps(f); return s.length !== 1 || !fullmatch("[0-9a-f]{64}", s[0]!); }).map(nameOf);

export function fresh(w: string, d: Dict, sid: string): void {
  const st: Dict = d.at("stages").at(sid), approval: Dict | null = d.at("approved").get(sid);
  if (approval && truthy(approval)) check(eq(approval.at("files"), artifacts(w, approval.at("files").keys())), `${sid}: stale approved samples`);
  const v: Dict | null = d.at("verified").get(sid);
  check(v && truthy(v) && v.at("snapshot") === fingerprint(w, d, st, v.at("env")) && eq(v.at("files"), artifacts(w, v.at("files").keys())) && eq(v.at("refs"), refs(st, w)),
    `${sid}: missing or stale verification`);
  if (truthy(v.get("acs"))) check(v.at("acs") === acRows(w, st), `${sid}: its acceptance criteria changed in spec.md after verification: verify again`);
  if (v.get("reviews") !== null) {
    check(eq(v.at("reviews"), reviewNames(w, sid, truthy(v.get("audits")) ? v.at("snapshot") : null)), `${sid}: review or audit files changed after verification (new round?): verify again`);
  }
}

const PLACEHOLDER = re(String.raw`\bTBD\b|\?\?\?|\[NEEDS CLARIFICATION\]`, "i");
const SENSITIVE = re(String.raw`(auth|login|logout|session|token|passw|secret|credential|crypt|permission|role|acl|polic|` +
  String.raw`payment|billing|invoice|checkout|webhook|upload|migration|\.sql$|\.env)`, "i");
const HEAVY = re(String.raw`(quer(y|ies)|repositor|\.sql$|index|cache|worker|queue|batch|import|export|report)`, "i");
const HEAVY_AC = re(String.raw`(\b\d+\s*ms\b|latency|throughput|\bp9[059]\b|per second|timeout|\b\d[\d,.]*\s*(rows|records)\b)`, "i");

/** `## Risks` lines `security: S1, S2 — why`, `performance: S2 — budget …` or `security: none — <reason>`. */
export function risks(spec: string): { security: Set<string>; performance: Set<string> } {
  const body = resplit(String.raw`^## Risks[^\n]*\n`, spec, 0, "m").slice(1).map((x) => before(x, "\n## ")).join("\n");
  const out = { security: new Set<string>(), performance: new Set<string>() };
  for (const [kind, val] of groups(String.raw`^\s*[-*]?\s*(security|performance)\s*:\s*(.+)$`, body, "mi")) {
    const named = out[kind!.toLowerCase() as keyof typeof out];
    if (match(String.raw`none\s*[—:-]+\s*\S`, val!, "i")) named.add("none");
    for (const s of findall(String.raw`\bS\d+\b`, val!)) named.add(s);
  }
  return out;
}

/** A stage that touches security-sensitive or heavy code must say so in `## Risks` (or say why not). */
function riskProblems(d: Dict, sid: string, spec: string, rows: Map<string, string>): string[] {
  const probs: string[] = [], r = risks(spec), st: Dict = d.at("stages").at(sid);
  const files = [...(st.get("owners", new Dict()) as Dict).values()].flat() as string[];
  const hit = files.find((f) => search(SENSITIVE, f));
  if (hit && !r.security.has(sid) && !r.security.has("none")) {
    probs.push(`${sid} owns ${hit} (auth, permission, payment, upload, migration…): add \`security: ${sid} — <why>\` under ## Risks, ` +
      "or `security: none — <reason>`");
  }
  if (teamChecks(d)) {
    const heavy = files.find((f) => search(HEAVY, f)) || (st.at("ac") as string[]).find((ac) => search(HEAVY_AC, rows.get(ac) ?? ""));
    if (heavy && !r.performance.has(sid) && !r.performance.has("none")) {
      probs.push(`${sid} touches ${heavy} (queries, jobs, imports, a time or volume limit): add \`performance: ${sid} — <budget>\` ` +
        "under ## Risks, or `performance: none — <reason>`");
    }
  }
  return probs;
}

/** Screens and states of the approved prototype (proto-check writes them); [] when the wave has none. */
function screenMap(w: string): Dict[] {
  try { return loads(read(path.join(P(w, "review"), "proto-check.json"))).get("map") ?? []; }
  catch (e) { if (isRefusalOrOs(e)) return []; throw e; }
}
/** The screens of req.md that nobody drew: built from what the product has already (from-existing.md). */
const builtFrom = (w: string): ReturnType<typeof existingMap> => (isFile(P(w, "req")) ? existingMap(read(P(w, "req"))) : []);
/** {stage: [P-ids]} from the `Screens:` line of each `### Sn` section, and the ids the plan says stay as they are. */
export function planScreens(w: string): [Map<string, string[]>, string[]] {
  const plan = read(P(w, "plan")), out = new Map<string, string[]>();
  for (const [sid, body] of groups(String.raw`^###\s+(S\d+)\b(.*?)(?=^##|\Z)`, plan, "ms")) {
    for (const line of findall(String.raw`\bScreens:\s*(.*)`, body!)) {
      out.set(sid!, [...(out.get(sid!) ?? []), ...findall(String.raw`\bP-[a-z0-9-]+(?:/[\w-]+)?`, line)]);
    }
  }
  return [out, findall(String.raw`^\s*[-*|]?\s*Unchanged:\s*(P-[a-z0-9-]+)\s*[·—-]+\s*\S`, plan, "m")];
}
/** Every screen of the approved prototype is built by a stage, or the plan says why it stays as it is. */
export function screenProblems(w: string): string[] {
  const drawn: string[] = screenMap(w).map((x) => x.at("id")), ids = [...drawn, ...builtFrom(w).map((x) => x.id)], probs: string[] = [];
  if (!ids.length) return probs;
  const [byStage, kept] = planScreens(w), named = new Set([...byStage.values()].flat());
  for (const x of sorted(new Set([...named, ...kept]))) if (!ids.includes(x)) probs.push(`Screens: ${x} is not a screen or state of the approved ${drawn.length ? "prototype" : "req.md"}`);
  for (const pid of ids.filter((x) => !x.includes("/"))) {
    if (!named.has(pid) && !kept.includes(pid)) probs.push(`${pid} of the approved ${drawn.includes(pid) ? "prototype" : "req.md"} is in no stage: add it to a stage's \`Screens:\` line, or \`Unchanged: ${pid} — <why>\``);
  }
  return probs;
}
/** The part of from-existing.md between its two marks: the prompt for whoever builds (`builder`) or checks (`checker`) such a screen. */
function promptOf(who: "builder" | "checker"): string {
  const guide = path.join(parent(HERE), "from-existing.md");
  return isFile(guide) ? strip(after(read(guide), `<!-- ${who} -->`)?.split(`<!-- /${who} -->`)[0] ?? "") : "";
}
/** The screens of a stage that are put together from what the product has. */
function putTogether(w: string, want: string[]): ReturnType<typeof existingMap> {
  return builtFrom(w).filter((x) => want.includes(x.id) || want.includes(`P-${x.place}`));
}
const screensOf = (w: string, sid: string): string[] => (isFile(P(w, "plan")) ? planScreens(w)[0].get(sid) ?? [] : []);
export const nobodyDrew = (w: string, sid: string): boolean => putTogether(w, screensOf(w, sid)).length > 0;
/** What the builder of a stage opens: its screens in every state, with the approved words, or the places it is put together from. */
export function missionScreens(w: string, sid: string, who: "builder" | "checker" | null = null): string {
  const want = screensOf(w, sid), built = putTogether(w, want);
  const stageOf = new Map([...planScreens(w)[0]].flatMap(([s, ids]) => ids.map((id): [string, string] => [id.slice(2).split("/")[0]!, s])));
  /** A control that leads to a screen of another stage: the builder leaves the way to it, not the screen. */
  const leads = (cell: string): string => cell.replace(/(?<![\w-])[a-z0-9][a-z0-9-]*(?![\w-])/g, (id) => (stageOf.has(id) && stageOf.get(id) !== sid ? `${id} (built in ${stageOf.get(id)})` : id));
  const places = existing(isFile(P(w, "req")) ? read(P(w, "req")) : "").filter((p) => built.some((x) => x.place === p.id));
  const put = !places.length ? "" : "\nScreens of this stage that nobody drew, because the product has every part of them already. Put them together from these places. " +
    `What stands on them, their words and their rules are in ${rel(ROOT, P(w, "req"))}:\n` +
    places.map((p) => {
      const states = built.filter((x) => x.place === p.id && x.state), on = onIt(p, leads);
      return [`- P-${p.id} · ${p.title}${p.rules.size ? ` · ${[...p.rules].sort().join(", ")}` : ""}`, ...(on ? [`  - trên màn: ${on}`] : []), ...partLines(p.parts),
        ...(states.length ? [`  - chữ của từng trạng thái: ${states.map((x) => `${x.id}: ${x.says}`).join(" · ")}`] : [])].join("\n");
    }).join("\n") + (who ? "\n\n" + promptOf(who) : "");
  const rows = screenMap(w).filter((x) => want.includes(x.at("id")) || want.includes(`P-${x.at("place")}`));
  if (!rows.length) return put;
  const proto = rel(ROOT, P(w, "prototype"));
  const said = (x: Dict): string => (truthy(x.get("text")) && x.at("state") !== "many" ? ` · "${cut(x.at("text"), 0, 120)}"` : "");
  return "\nApproved screens of this stage. Open each one. The build keeps its steps, words and states, " +
    "drawn with the product's own controls; QA walks both side by side. Write a departure you need in the handoff as `Differs: P-<id> · what · why`; you do not approve it (prototype-use.md):\n" +
    rows.map((x) => `- ${x.at("id")}: ${proto}${str(x.at("open"))}${said(x)}` + (truthy(x.get("needs")) ? ` · prepare: ${str(x.at("needs"))}` : "")).join("\n") + put;
}

const normal = (p: string): string => { const n = posix(path.normalize(p)); return n.length > 1 ? n.replace(/\/$/, "") : n; };
/**
 * Layout 2 (Spec Kit tasks): plan/tasks.md lists `- [ ] T001 [P] [S1] <action> in `path``. Every stage has tasks, every task
 * names files its stage owns, and a [P] task shares no file with another task of its stage, so [P] groups can run at once.
 */
function tasksProblems(w: string, d: Dict, sids: string[]): string[] {
  const f = P(w, "tasks");
  if (!isFile(f)) return [`no task list ${L(w, "tasks")}: derive it from the plan before the build (spec-phase.md "Tasks")`];
  interface Task { tid: string; par: boolean; files: Set<string>; n: number }
  const probs: string[] = [], seen = new Set<string>(), byStage = new Map<string, Task[]>(), stages = stagesOf(d);
  splitlines(read(f)).forEach((line, i) => {
    const m = match(String.raw`^\s*-\s*\[[ xX]\]\s*(T\d+)\b(.*)$`, line), n = i + 1;
    if (!m) return;
    const tid = m[1]!, rest = m[2]!;
    if (seen.has(tid)) probs.push(`tasks.md:${n}: ${tid} used twice`);
    seen.add(tid);
    const sid = search(String.raw`\[(S\d+)\]`, rest)?.[1];
    if (!sid || !stages.has(sid)) { probs.push(`tasks.md:${n}: ${tid} needs the [Sn] of a registered stage`); return; }
    const files = new Set(findall("`([^`\\s]+)`", rest).filter((x) => x.includes("/") || search(String.raw`\.\w+$`, x)).map(normal));
    if (!files.size) probs.push(`tasks.md:${n}: ${tid} names no file path in backticks`);
    byStage.set(sid, [...(byStage.get(sid) ?? []), { tid, par: rest.includes("[P]"), files, n }]);
  });
  for (const sid of sids) {
    const st: Dict = d.at("stages").at(sid), tasks = byStage.get(sid) ?? [];
    if (!tasks.length) { probs.push(`${sid} has no task in tasks.md`); continue; }
    const owned = ownedFiles(st).map(tidy);
    for (const { tid, par, files, n } of tasks) {
      for (const x of sorted(files)) {
        if (!owned.some((k) => x === k || x.startsWith(k.replace(/\/+$/, "") + "/"))) probs.push(`tasks.md:${n}: ${tid} touches ${x}, which no owner of ${sid} owns (wave plan --owner)`);
      }
      if (!par) continue;
      const shared = sorted(new Set(tasks.filter((t) => t.tid !== tid).flatMap((t) => [...files].filter((x) => t.files.has(x)))));
      if (shared.length) probs.push(`tasks.md:${n}: ${tid} is [P] but shares ${shared.join(", ")} with another ${sid} task: drop [P] or split the file`);
    }
  }
  return probs;
}

export const SEVERITIES = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
/** Spec Kit analyze's four levels, for the reader's order only: every problem still blocks the build. */
export function severity(msg: string): string {
  if (search("the written rule|security:|performance:|security risk|performance risk|missing from|changed at the rebrief|no longer has|does not define|not a rule of the approved req|has no `### |changed after spec\\.md", msg)) return "CRITICAL";
  if (search(String.raw`manual checks|verify|tasks\.md|no task|owns|\[P\]|stage plan`, msg)) return "HIGH";
  return msg.includes("budget is") ? "LOW" : "MEDIUM";
}

/** Pre-build consistency of task.md, spec.md and the registered plan (Spec Kit's analyze, as a script). */
export function specCheck(w: string, d: Dict, sids: string[] | null = null): string[] {
  const spec = read(P(w, "plan")), all = splitlines(spec), rows = new Map<string, string>(), stages = stagesOf(d);
  for (const line of all) {
    const m = match(String.raw`^\s*(?:[-*|]\s*)?(AC-\d+)` + TRACE + String.raw`\s*\|(.*)$`, line);
    if (m && !rows.has(m[1]!)) rows.set(m[1]!, m[2]!);
  }
  const log = after(spec, "## Change log") ?? "", required: string[] = d.at("required");
  let probs: string[] = [];
  for (const ac of required) {
    if (!rows.has(ac) && !search(String.raw`\b${ac}\b`, log)) probs.push(`${ac} of task.md is missing from spec.md and has no Change log line`);
  }
  for (const k of d.get("keep", []) as string[]) { // keep-working items carry into the spec (spec-phase.md) and the audit
    const row = findall(String.raw`^\s*(?:[-*|]\s*)?${k}\s*\|(.*)$`, spec, "m");
    if (row.length && !row.some((x) => search(String.raw`verify:\s*[^\s|]`, x))) { // 5.3 rows carry the ID only; older ones the behaviour too
      probs.push(`${k} row in spec.md needs a check: \`${k} | verify: <check> | <stage>\``);
    }
    if (!row.length) { // a Change log line cannot drop it: dropping a keep-working item is a brief change
      probs.push(`${k} (keep working) of task.md is missing from spec.md: add a Verification row \`${k} | verify: <check> | <stage>\`` +
        " (to drop it, change the brief and record the decision)");
    }
  }
  for (const [ac, rest] of rows) {
    if (!rest.includes("verify:")) probs.push(`${ac} has no 'verify:' command or steps`);
    if (!search(String.raw`\bP[0-2]\b`, rest)) probs.push(`${ac} has no priority P0/P1/P2`);
  }
  for (const [ac, h] of d.get("spec_stale", new Dict()) as Dict) {
    if (required.includes(ac) && specRows(w, [ac]) === h && !strip(rows.get(ac) ?? "").startsWith("verify:")) { // an ID-only row has no sentence to update
      probs.push(`${ac} changed at the rebrief but its spec.md row did not: update it and log the change`);
    }
  }
  for (const sid of sids ?? [...stages.keys()]) {
    const acs: string[] = d.at("stages").at(sid).at("ac");
    for (const ac of acs) {
      if (!rows.has(ac)) probs.push(`${sid} plans ${ac}, which spec.md does not define`);
      if (truthy(d.get("rebriefs")) && !required.includes(ac)) probs.push(`${sid} plans ${ac}, which task.md no longer has: drop it from the stage (wave plan)`);
    }
    probs.push(...riskProblems(d, sid, spec, rows));
    const known = acs.filter((ac) => rows.has(ac)).map((ac) => rows.get(ac)!);
    if (known.length && known.every((r) => search(String.raw`verify:\s*manual`, r, "i"))) probs.push(`${sid} has only manual checks; give at least one AC an automated verify`);
  }
  const two = layout(w) === "2";
  probs.push(...waitProblems(d, (sids?.length ? sids : [...stages.keys()]).filter((s) => stages.has(s))));
  if (two && stages.size) probs.push(...tasksProblems(w, d, (sids?.length ? sids : [...stages.keys()]).filter((s) => stages.has(s))), ...screenProblems(w));
  const marks = all.flatMap((line, i) => (search(PLACEHOLDER, line) ? [i + 1] : []));
  if (marks.length) probs.push("placeholders (TBD, ???, [NEEDS CLARIFICATION]) at spec.md lines " + marks.slice(0, 8).join(", "));
  const limit = tiered(d) ? POL().at("modes").at(d.at("tier")).at("spec_lines") : 0; // since 5.3 a note of wave check-spec
  if (limit && all.length > limit) probs.push(`spec.md has ${all.length} lines; the budget is ${limit}: split the wave or cut repetition`);
  if (teamChecks(d) && isFile(path.join(ROOT, "CLAUDE.md"))) {
    const part = after(spec, spec.includes("## Project rules check") ? "## Project rules check" : "## Project rules applied"); // 5.3 name, then the older one
    const body = before(after(part ?? "", "\n") ?? "", "\n## ");
    if (!search(String.raw`^\s*\|?\s*[^|#\s-][^|]*\|`, body, "m")) probs.push("project CLAUDE.md exists but spec.md has no '## Project rules check' rows");
  }
  probs.push(...ruleProblems(w, spec));
  if (!two) return probs;
  probs = probs.map((x) => sub(String.raw`\bspec\.md\b`, "plan/plan.md", x));
  if (isFile(P(w, "req"))) { // Phase A ran: the behaviour spec details every approved rule (spec-phase.md "Behaviour spec")
    const r = child(process.execPath, [path.join(HERE, "phase-a.mjs"), "lint", "spec", w], 0);
    const found = splitlines(r.stdout).filter((x) => x.startsWith("- ") && !x.startsWith("- warning:")).map((x) => x.slice(2));
    if (r.code !== 0 && !found.length) found.push("the check of spec/spec.md could not run: " + (search(String.raw`^\w*Error\b.*$`, r.stderr, "m")?.[0] ?? `exit ${r.code}`));
    probs.push(...found);
  }
  return probs;
}

/** IDs at the start of the rows of task.md, once each, in order. */
export const rowIds = (t: string, id: string): string[] => sorted(new Set(findall(String.raw`^\s*(${id})\s*\|`, t, "m")));
export const criteriaOf = (t: string): string[] => sorted(new Set(findall(String.raw`^\s*(AC-\d+)` + TRACE + String.raw`\s*\|`, t, "m")));
export const keepOf = (t: string): string[] => rowIds(t, String.raw`K-\d+`);

/** Enough of a ledger for check-spec before init (enterprise: before the plan check). */
export function ledgerless(w: string): Dict {
  const t = read(P(w, "task"));
  check(search(String.raw`^Route:\s*feature-wave\b`, t, "m"), "task.md is not a feature-wave brief (Route: feature-wave)");
  return dict({ slug: nameOf(w), required: criteriaOf(t), rules: RULES, keep: keepOf(t), stages: new Dict(), running: [], verified: new Dict(), accepted: new Dict() });
}

/**
 * Tasks and test-first, read from files (prompts.md): what `wave verify` needs besides the spec.
 * Rules 2: a review counts only for the build it cites (`Snapshot:`), and every round that cites it must pass.
 */
export function buildCheck(w: string, d: Dict, sid: string, sig: string): string[] {
  const probs: string[] = [], tasks = glob(P(w, "progress"), `${sid}-*.md`), strict = v2(d);
  if (!tasks.length) probs.push(`no task list ${L(w, "progress")}/${sid}-<owner>.md`);
  for (const t of tasks) {
    splitlines(read(t)).forEach((line, i) => {
      if (!match(String.raw`^\s*- \[ \]`, line)) return;
      if (!line.includes("skipped:")) probs.push(`${nameOf(t)}:${i + 1} is not done and not \`skipped: <reason>\``);
      else if (!tiered(d) && d.get("rules", 1) >= 3 && /\btests?\b|\.(?:test|spec)\.|e2e|playwright|kiểm thử/i.test(line) && !/skipped:\s*USER\s*"[^"]+"/.test(line)) {
        probs.push(`${nameOf(t)}:${i + 1} leaves a test out: write it, or \`skipped: USER "<their words>"\` (ask the person)`);
      }
    });
  }
  const said = (f: string): string => reviewVerdict(f) ?? "none";
  const allPass = (files: string[]): boolean => files.every((f) => said(f) === "PASS");
  const cite = strict ? ` citing \`Snapshot: ${sig}\` (wave snapshot)` : "";
  if (strict) { // a round on this build that did not pass blocks, whatever the tier or the Risks lines say
    for (const f of ["code", "security"].flatMap((kind) => bound(stageFiles(P(w, "review"), kind, sid), sig))) {
      if (said(f) !== "PASS") probs.push(`W/${rel(w, f)} cites this build and says ${said(f)}: fix, then review again on the new build`);
    }
  }
  // every round on this build must pass; 5.1: the latest round decides
  const rounds = (files: string[]): string[] => (strict ? bound(files, sig) : sorted(files, mtime).slice(-1));
  if (strict) {
    for (const [kind, folder] of [["code", "review"], ["security", "review"], ["perf", "checks"]] as const) {
      for (const name of uncited(stageFiles(P(w, folder), kind, sid))) {
        probs.push(`W/${LAYOUT().at(layout(w)).at(folder)}/${name} needs exactly one \`Snapshot: <sig>\` line naming the build it reviewed (wave snapshot)`);
      }
    }
  }
  if (teamChecks(d)) { // code review by code-reviewer, never the author: every 5.3 wave (older ledgers: tier M/L)
    const got = rounds(stageFiles(P(w, "review"), "code", sid));
    if (!got.length) probs.push(`no code review${cite} in ${L(w, "review")}/code-${sid}*.md (code-reviewer)`);
    else if (!allPass(got) && !strict) probs.push(`no code review with \`Verdict: PASS\` in ${L(w, "review")}/code-${sid}.md (code-reviewer)`);
  }
  const spec = read(P(w, "plan")), r = risks(spec);
  if (r.security.has(sid)) {
    const got = rounds(stageFiles(P(w, "review"), "security", sid));
    if (!got.length || (!allPass(got) && !strict)) probs.push(`${sid} is a security risk in spec.md: need security-engineer \`Verdict: PASS\`${cite} in ${L(w, "review")}/security-${sid}.md`);
  }
  const perfFiles = stageFiles(P(w, "checks"), "perf", sid);
  if (r.performance.has(sid) || (strict && bound(perfFiles, sig).length)) {
    const perf = rounds(perfFiles);
    const ok = (body: string): boolean => Boolean(search(String.raw`^Budget:\s*\S`, body, "m") && search(String.raw`^Measured:\s*\S`, body, "m")) && perfResult(body) === "PASS";
    if (!perf.length || !perf.every((f) => ok(text(f)))) {
      probs.push(`${sid} is a performance risk in spec.md: need ${L(w, "checks")}/perf-${sid}.md with Budget:, Measured: and Result: PASS${cite}`);
    }
  }
  const notes = [...tasks, ...glob(P(w, "handoff"), "*.md")].map((x) => read(x)).join("\n");
  for (const ac of d.at("stages").at(sid).at("ac") as string[]) {
    const row = search(String.raw`^\s*(?:[-*|]\s*)?${ac}\s*\|(.*)$`, spec, "m")?.[1];
    if (row === undefined || !search(String.raw`\bP0\b`, row) || search(String.raw`verify:\s*manual`, row, "i")) continue;
    if (!search(String.raw`^.*RED:\s*${ac}\b.*(?:exit\s*[1-9]|n/a:\s*\S)`, notes, "m")) {
      probs.push(`${ac} is P0 with an automated check but has no \`RED: ${ac} <cmd> → exit <n>\` (or \`RED: ${ac} n/a: <reason>\`)`);
    }
  }
  return probs;
}

/** One line with the Spec Kit names, so the user sees where the wave is. */
export function phases(w: string, d: Dict): string {
  const ids = [...stagesOf(d).keys()];
  let analyze: string;
  try { const n = specCheck(w, d).length; analyze = n ? `✗ ${n}` : "✓"; }
  catch (e) { if (!isOsError(e)) throw e; analyze = "–"; }
  const done = ids.filter((s) => d.at("verified").has(s) || d.at("accepted").has(s)).length;
  return `Phases: Spec (task.md) ✓ · Plan (${L(w, "plan").slice(2)}) ${ids.length} stage(s) · Analyze ${analyze} · ` +
    `Tasks (${layout(w) === "2" ? L(w, "tasks").slice(2) : "wave.json missions"}) · Tests ${qaPhase(d)} · ` +
    `Build ${d.at("running").length} running · Verify ${done}/${ids.length}`;
}

export function ready(w: string, d: Dict, sid: string): void {
  const st: Dict = d.at("stages").at(sid), stages = stagesOf(d);
  check(st.at("owners"), "Assign files first");
  check(!truthy(d.get("blocked", new Dict()).get(sid)), "Fix limit hit, resolve blocker before continuing");
  check(!needsBudget(d), "Budget reached or forecast over cap, reconcile before more work");
  const pending = [...dependencies(d, sid)], seen = new Set<string>();
  while (pending.length) {
    const up = pending.pop()!;
    if (seen.has(up)) continue;
    seen.add(up);
    check(finished(d).has(up), `Waiting for ${up}`);
    fresh(w, d, up);
    pending.push(...dependencies(d, up));
  }
  const some = (key: string): boolean => [...stages.values()].some((s) => truthy(s.at(key)));
  check(!truthy(d.at("ui")) || some("screens"), "Plan UI screens before starting");
  check(new Set((st.at("screens") as string[]).map(screenName)).size <= 1 || some("pilot"), "Plan a representative UI pilot before multi-screen rollout");
  check(!d.at("accepted").has(sid), "Stage already accepted");
  for (const [other, prev] of stages) {
    if (other === sid || !d.at("running").includes(other)) continue;
    const mine = new Set(ownedFiles(st).map((x) => scoped(x)));
    const overlap = sortPaths(new Set(ownedFiles(prev).map((x) => scoped(x)).filter((x) => mine.has(x))));
    check(!overlap.length, `Files busy in ${other}: {${overlap.map((x) => `${path.sep === "\\" ? "Windows" : "Posix"}Path(${repr(posix(x))})`).join(", ")}}`);
  }
  if (truthy(st.at("screens")) || truthy(d.at("sample"))) {
    const a: Dict | null = d.at("approved").get(sid);
    check(a && truthy(a) && eq(a.at("refs"), refs(st, w)) && eq(a.at("files"), artifacts(w, a.at("files").keys())), "Need current sample/design approval");
  }
  if (truthy(d.at("destructive"))) {
    check(truthy(d.get("consent")) && d.at("consent").at("spec") === digest(P(w, "plan")), "Need explicit destructive consent for current spec");
  }
  // 5.3: the test cases are designed alongside the build; verify needs them. Enterprise: the plan check is gateCheck's, for every wave.
  if (!tiered(d) && d.get("rules", 1) >= 3 && EDITION !== "enterprise") {
    const need = planCheckNeeded(w, d);
    if (!need) return;
    const got = glob(P(w, "review"), "*.md").filter((f) => match(String.raw`(?:plan|critic-[\w-]+)-r\d+\.md$`, nameOf(f)));
    check(got.some((f) => search(String.raw`^\W*Verdict:\W*APPROVE\b`, read(f), "m")),
      `Plan check needed (${need}): solution-architect review with \`Verdict: APPROVE\` in ${L(w, "review")}/plan-r<n>.md (prompts.md "Solution Architect")`);
  }
}

/** Solo runs solution-architect only when the plan has a reason for it; that reason, or null. */
function planCheckNeeded(w: string, d: Dict): string | null {
  const plans = [...stagesOf(d).values()].map((st): Dict => st.get("owners", new Dict()));
  const owners = new Set(plans.flatMap((o) => [...o.keys()])), files = plans.flatMap((o) => [...o.values()].flat() as string[]);
  const plan = sub("<!--.*?-->", "", isFile(P(w, "plan")) ? read(P(w, "plan")) : "", 0, "s");
  const contracts = finditer(String.raw`^## Contracts[^\n]*\n(.*?)(?=^## |\Z)`, plan, "ms").map((m) => m[1]).join("\n");
  if (truthy(d.get("destructive"))) return "destructive";
  const looser = changesRule(plan);
  if (looser) return `a written rule changes: ${looser.source}`;
  if (owners.size > 1) return `${owners.size} owners`;
  const mig = files.find((f) => search(String.raw`migrat|schema|\.sql$`, f, "i"));
  if (mig) return `data model change: ${mig}`;
  if (search(String.raw`^\s*(?:[-*|]|\d+\.)\s*\S`, contracts, "m") && !search(String.raw`^\s*[-*]?\s*none\b`, strip(contracts), "i")) return "shared contracts in the plan";
  return null;
}

/**
 * What a test result depends on besides its test, each with its hash: every file the stages own or read, what this wave changed
 * without declaring it, and how often the environment became another one. Whoever verified what: also before `wave verify`.
 */
export function product(d: Dict): [string, string][] {
  const names = new Set([...stagesOf(d).values()].flatMap((st) => [...ownedFiles(st), ...(st.at("inputs") as string[])]));
  const at = (f: string): string => (isFile(scoped(f)) ? hashFile(scoped(f)).slice(0, 16) : "none"), env: Dict | null = d.get("env") ?? null;
  return [...sorted(names).map((f): [string, string] => [f, at(f)]), ...unowned(d).own.map((f): [string, string] => [`${f} (no stage owns it)`, fileHash(f)?.slice(0, 16) ?? "none"]),
    ["the environment (--env)", str(env ? env.at("moves") : 0)]];
}

export function buildId(w: string, d: Dict): string {
  const stages = stagesOf(d), left = sorted([...stages.keys()].filter((s) => !finished(d).has(s))), blocked: Dict | null = d.get("blocked");
  check(stages.size && !left.length, "Unverified or missing stages" + (left.length
    ? `: ${left.join(", ")} (running: ${d.at("running").join(", ") || "none"}` +
      (blocked && truthy(blocked) ? `; blocked at the fix limit: ${sorted(blocked.keys()).join(", ")}` : "") + "). Verify them (SKILL.md §4), then close"
    : ""));
  for (const sid of stages.keys()) fresh(w, d, sid);
  return sha256(dumps([d.at("slug"), d.at("task"), planPrint(d, P(w, "plan")), d.at("verified")], { sort: true }));
}
