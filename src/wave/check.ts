/**
 * `wave stage-check`: every check of a built stage as one call of the stage-check workflow. The script decides who checks and
 * writes each mission, so no checker is forgotten; with --save it turns the result into the reports `wave verify` reads.
 * A later round reads what changed since the last one: the files of every checked build are kept in the wave's scratch folder.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { eprint, fullmatch, print, search, strip } from "../lib/py.js";
import { check, child, hashFile, HERE, L, layout, mkdirs, P, planPrint, ROOT, scoped } from "./base.js";
import { ruleLines } from "./rules.js";
import { acRows, auditVerdict, bound, missionScreens, nobodyDrew, reviewVerdict, risks, snaps, stageFiles, stageAudits } from "./stages.js";
import { testRun } from "./tester.js";
import { Dict, dict, dumps, glob, isFile, loads, nameOf, parent, read, Refusal, rel, size, truthy } from "./values.js";

const TITLES: Record<string, string> = { code: "Code review", security: "Security review" };
/** One line of text, with paths as the project sees them. */
const line = (x: unknown): string => strip(String(x ?? "")).replaceAll(ROOT + path.sep, "").replace(/\s+/g, " ").replaceAll("|", "/");
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

/** The rounds a check of this stage has so far, and the next number. */
const earlier = (w: string, kind: string, sid: string): string[] =>
  (kind === "audit" ? stageAudits(w, sid) : stageFiles(P(w, "review"), kind, sid)).filter((f) => f.endsWith(".md"));
const roundOf = (f: string): number => Number(/-r(\d+)\.md$/.exec(f)?.[1] ?? 1);
const newest = (files: string[]): string | undefined => files.reduce<string | undefined>((a, f) => (a !== undefined && roundOf(a) > roundOf(f) ? a : f), undefined);
const next = (w: string, kind: string, sid: string): number => Math.max(0, ...earlier(w, kind, sid).map(roundOf)) + 1;

/** What a checked build was made of: the hash of each file, of the plan and criteria it was judged by, and the environment it ran in. */
interface Built { snapshot: string; ask: string; env: string; files: Record<string, string | null>; dir: string }
const COPY_MAX = 1024 * 1024;
const PRIVATE = /(^|\/)\.env|\.(pem|key|p12|pfx)$|secret|credential/i; // no copy of these: only their hash is kept
const inFolder = (dir: string, name: string): string => path.join(dir, "files", ...name.split("/"));

function keepBuild(w: string, d: Dict, sid: string, sig: string, dir: string): Built {
  const st: Dict = d.at("stages").at(sid), own = ([...(st.at("owners") as Dict).values()].flat() as string[]), files: Built["files"] = {};
  for (const name of new Set([...own, ...(st.at("inputs") as string[])])) {
    const p = scoped(name);
    files[name] = isFile(p) ? hashFile(p) : null;
    if (!isFile(p) || !own.includes(name) || size(p) > COPY_MAX || PRIVATE.test(name)) continue;
    mkdirs(parent(inFolder(dir, name)));
    fs.copyFileSync(p, inFolder(dir, name));
  }
  const built: Built = { snapshot: sig, ask: planPrint(d, P(w, "plan"), sid) + acRows(w, st), env: String((d.get("env") as Dict | null)?.get("now") ?? ""), files, dir };
  fs.writeFileSync(path.join(dir, "build.json"), JSON.stringify(built));
  return built;
}
function builtAs(w: string, sid: string, sig: string | undefined): Built | null {
  for (const dir of glob(P(w, "scratch"), `check-${sid}-r*`)) {
    try { const b = JSON.parse(read(path.join(dir, "build.json"))) as Built; if (b.snapshot === sig) return { ...b, dir }; } catch { /* checked before 6.12, or stopped half-way */ }
  }
  return null;
}
/** The change between two checked builds, for a reviewer who cannot run git. */
function changeSince(old: Built, cur: Built, names: string[], out: string): string {
  const parts = names.map((name) => {
    const [a, b] = [old, cur].map((x) => (isFile(inFolder(x.dir, name)) ? inFolder(x.dir, name) : "/dev/null")) as [string, string];
    if (a === b) return "";
    let said: string;
    try { said = child("git", ["diff", "--no-index", "--no-color", "--", a, b]).stdout; } catch { return ""; }
    if (!said) return "";
    // the head names the copies, quoted on Windows and for a name like đơn.py: write it for the file they are copies of
    const at = said.search(/^@@ /m), side = (copy: string, as: string): string => (copy === "/dev/null" ? copy : `${as}/${name}`);
    return `diff --git a/${name} b/${name}\n--- ${side(a, "a")}\n+++ ${side(b, "b")}\n` + (at < 0 ? "(no text to compare)\n" : said.slice(at));
  }).filter(Boolean);
  if (!parts.length) return "";
  fs.writeFileSync(out, parts.join("\n"));
  return out;
}

/** Prints the call of the stage-check workflow for this build. `patch` is the wave's diff, or null without git. */
export function stageCheck(w: string, d: Dict, sid: string, sig: string, run: string, patch: string | null): void {
  check(run, '--run "<how the auditor runs the app: command or URL, ports, account name, data>" is required (no passwords)');
  const st: Dict = d.at("stages").at(sid), n = next(w, "code", sid), root = path.join(P(w, "review"), `diff-${sid}-r${n}.patch`);
  const files = [...(st.at("owners") as Dict).values()].flat() as string[], acs = (st.at("ac") as string[]).join(", ");
  if (patch !== null) { mkdirs(parent(root)); fs.writeFileSync(root, patch); }
  const auditFile = path.join(P(w, "audit"), `${sid}-r${next(w, "audit", sid)}.md`), p0 = path.join(P(w, "checks"), `p0-${sid}.md`);
  const spec = layout(w) === "2" ? P(w, "spec") : "", shared = [
    `Wave ${nameOf(w)}, stage ${sid}. Snapshot: ${sig}`,
    patch !== null ? `Change: ${root} (the whole wave since its start). Judge the files of this stage; the rest is context.` : "No git baseline: read the files of the stage.",
    `Files of the stage: ${files.join(", ")}`,
    `What it must do: ${acs} in ${P(w, "task")}` + (spec && isFile(spec) ? `, the scenarios in ${spec}` : "") + `; the stage in ${P(w, "plan")}.`,
    ...ruleLines(w, d, sid, read(P(w, "plan"))),
  ];
  // each mission in its own file: the lead passes on a few paths instead of copying pages of text
  const dir = path.join(P(w, "scratch"), `check-${sid}-r${Math.max(n, ...glob(P(w, "scratch"), `check-${sid}-r*`).map((x) => Number(/-r(\d+)$/.exec(x)?.[1] ?? 0) + 1))}`);
  mkdirs(dir);
  const cur = keepBuild(w, d, sid, sig, dir);
  /** The newest round of a check, the build it read, and what changed since. */
  const since = (kind: string): { last: string; passed: boolean; changed: string[]; old: Built } | null => {
    const last = newest(earlier(w, kind, sid)), old = last === undefined ? null : builtAs(w, sid, snaps(last)[0]);
    if (last === undefined || !old) return null;
    return { last, old, passed: (kind === "audit" ? auditVerdict(last) : reviewVerdict(last)) === "PASS", changed: Object.keys({ ...old.files, ...cur.files }).filter((f) => old.files[f] !== cur.files[f]) };
  };
  const before = (kind: string): string[] => {
    const all = earlier(w, kind, sid), s = since(kind);
    if (!all.length) return [];
    const out = [`Earlier rounds: ${all.join(", ")}. Say for each open item whether it is fixed. Keep its ID when the same defect is still there.`];
    if (!s) return out;
    const patchFile = changeSince(s.old, cur, s.changed, path.join(dir, `since-${kind}.patch`));
    out.push(`Since ${nameOf(s.last)} (${s.passed ? "it passed" : "it did not pass"}) only this changed: ${s.changed.join(", ") || "no file"}${s.old.ask === cur.ask ? "" : "; the plan or the criteria of this stage"}${patchFile ? `. The change: ${patchFile}` : ""}. ` +
      (kind === "audit" && s.old.env !== cur.env
        ? `And the environment is another one: ${s.old.env || "not noted"} then, ${cur.env} now. Run every criterion, screen and keep-working item again; no earlier row stands.`
        : kind === "audit"
        ? "Run the P0 cases again, and every criterion, screen and keep-working item the change can reach. For the others keep the row and name the earlier report as its evidence."
        : "Read the change and what it reaches (callers, shared state, tests). What that round read and nothing touched since stands: do not read it again."));
    return out;
  };
  const review = (kind: string, agentType: string, ask: string): Dict => dict({
    kind, agentType, prompt: [...shared, ...before(kind), ask, `Tests run by: qa-engineer → ${p0}`].join("\n"),
  });
  const jobs = [review("code", "code-reviewer", "Review this change. List what you read under looked_at; what you could not judge goes under not_checked, never out of the report." +
    (nobodyDrew(w, sid) ? " Its screens were not drawn: they are put together from what the product has. A component, copied markup, a colour or a size made new where the product has one is a finding, with the one it should use." : ""))];
  if (risks(read(P(w, "plan"))).security.has(sid)) {
    jobs.push(review("security", "security-engineer", "Review the trust boundaries of this change: who may call it, with which tenant, input, secrets and failure defaults. The plan's Risks section says why this stage needs it."));
  }
  jobs.push(dict({
    kind: "audit", agentType: "qa-engineer",
    prompt: [...shared, ...before("audit"),
      `Run the real thing: ${run}`,
      `First the stage's P0 test cases: qa.mjs select ${nameOf(w)} --stage ${sid}, then start, run and collect them (${L(w, "qa")}/tests). A P0 flow no case covers gets a throwaway probe in ${P(w, "probes")}/verify-${sid}/.`,
      `Builders' evidence: ${P(w, "handoff")}/ and ${P(w, "progress")}/${sid}-*.md. A P0 criterion with an automated check and no RED: line, or an unticked task, is a gap.`,
      ...(list(d.get("keep")).length ? [`Keep working (one row each, MET or not, for those this stage can affect): ${list(d.get("keep")).join(", ")}`] : []),
      ...(truthy(st.at("screens")) ? [`Screens to compare with their approved picture: ${(st.at("screens") as string[]).join(", ")}. Sheets: ${P(w, "compare")}/${sid}/<screen>.png`] : []),
      `Write ${auditFile} and ${p0} as your instructions say, each with the line Snapshot: ${sig}. Minimum P0 level: E${st.get("p0_level", 3)}.`,
      ...(truthy(st.get("limit")) ? [`Recorded limit of this environment: ${st.at("limit")}. Try the real path once yourself first: if it runs, that is a P1 gap. ` +
        "If it does not, judge every criterion at the level this environment reaches and write in its row what was not run; that alone is no gap."] : []),
    ].join("\n") + missionScreens(w, sid, "checker"),
  }));
  const challenge = [...shared, "Other reviewers reported the findings below. Try to refute each one from the code: is the triggering state reachable, does another line already handle it, does the approved behaviour ask for it? " +
    "Verdict `refuted` only with the path:line that proves it in the reason; otherwise `stands`. One verdict per key. Add no findings."].join("\n");
  const filed = (name: string, body: string): string => {
    const f = path.join(dir, `${name}.md`);
    fs.writeFileSync(f, body + "\n");
    return `Your mission is in ${f}. Read it first and do exactly that.`;
  };
  for (const j of jobs) j.set("prompt", filed(j.at("kind"), j.at("prompt")));
  print(dumps(dict({
    scriptPath: path.join(parent(HERE), "workflows", "stage-check.js"),
    args: dict({ stage: sid, snapshot: sig, jobs, challenge: filed("challenge", challenge) }),
  }), { ascii: false, indent: 2 }));
  const test = testRun(d, sid, run, n > 1); // apart from the call, which is made as it is
  if (test) eprint(test);
}

/** The workflow's return value, alone or inside the file Claude Code keeps of the run. */
function resultOf(f: string): Dict {
  check(isFile(f), `No such file: ${f}`);
  let x: unknown = loads(read(f));
  for (let i = 0; i < 3 && x instanceof Dict && !x.has("checks"); i++) x = x.get("result");
  if (typeof x === "string") x = loads(x);
  check(x instanceof Dict && Array.isArray(x.get("checks")) && x.get("snapshot"), `${f} is not a result of the stage-check workflow`);
  return x as Dict;
}

/**
 * Writes one report per reviewer, with the verdict worked out here: a P0 or P1 blocks unless the second look refuted it with
 * a place in the code. The auditor writes its own files; they are only compared with what it returned.
 */
export function stageCheckSave(w: string, sid: string, file: string, now: string): void {
  const r = resultOf(path.resolve(file)), sig: string = r.at("snapshot"), missing: string[] = [], open: string[] = [];
  check(r.get("stage") === sid && fullmatch("[0-9a-f]{64}", sig), `This result is about ${r.get("stage")}, not ${sid}`);
  const said = new Map(list(r.get("verdicts")).map((v) => [(v as Dict).get("key"), v as Dict]));
  for (const c of r.at("checks") as Dict[]) {
    const kind: string = c.at("kind"), got = c.get("result") as Dict | null;
    if (!got) { missing.push(`${kind}: no result (${c.get("agentType")}); run it again`); continue; }
    for (const x of list(got.get("not_checked"))) print(`Not checked by ${c.get("agentType")}: ${line(x)}`);
    if (kind === "audit") {
      const mine = bound(stageAudits(w, sid), sig), gaps = list(got.get("gaps")) as Dict[];
      if (!mine.length) missing.push(`audit: no report in ${L(w, "audit")}/ cites this build`);
      else if (mine.some((f) => auditVerdict(f) !== got.get("verdict"))) missing.push(`audit: the file and the answer give different verdicts (${mine.map((f) => rel(w, f)).join(", ")})`);
      if (got.get("verdict") !== "PASS") open.push(...gaps.filter((g) => g.get("severity") !== "P2").map((g) => line(g.get("id"))));
      print(`audit: ${got.get("verdict")}${gaps.length ? `, ${gaps.length} gap(s)` : ""}`);
      continue;
    }
    check(TITLES[kind], `Unknown check: ${kind}`);
    if (bound(earlier(w, kind, sid), sig).length) { print(`${kind}: this build already has a report, kept as it is`); continue; }
    if (!list(got.get("looked_at")).length) { missing.push(`${kind}: the reviewer names nothing it read; run it again`); continue; }
    const all = list(got.get("findings")) as Dict[], blocks = all.filter((f) => f.get("severity") !== "P2");
    const no = blocks.map((_, i) => { const v = said.get(`${kind}-${i + 1}`); return v?.get("verdict") === "refuted" && search(String.raw`[\w)\]]:\d+`, String(v.get("reason"))) ? line(v.get("reason")) : ""; });
    const row = (f: Dict): string => `- ${line(f.get("severity"))} · ${line(f.get("id"))} · ${line(f.get("where"))} · ${line(f.get("problem"))} · evidence: ${line(f.get("evidence"))} · fix: ${line(f.get("fix"))}`;
    const section = (t: string, rows: string[]): string => (rows.length ? `\n## ${t}\n${rows.join("\n")}\n` : "");
    const stands = blocks.filter((_, i) => !no[i]), n = next(w, kind, sid), out = path.join(P(w, "review"), `${kind}-${sid}-r${n}.md`);
    mkdirs(parent(out));
    fs.writeFileSync(out, `# ${TITLES[kind]} ${sid}, round ${n}\nSnapshot: ${sig}\nBy: ${c.get("agentType")} in the stage-check workflow, saved ${now}\nSummary: ${line(got.get("summary"))}\n` +
      `Read: ${list(got.get("looked_at")).map(line).join(" · ")}\n` +
      section("Findings", stands.map(row)) + section("Refuted on the second look", blocks.flatMap((f, i) => (no[i] ? [`${row(f)} · refuted: ${no[i]}`] : []))) +
      section("Suggestions", all.filter((f) => f.get("severity") === "P2").map(row)) + section("Not checked", list(got.get("not_checked")).map((x) => `- ${line(x)}`)) +
      `\nVerdict: ${stands.length ? "REVISE" : "PASS"}\n`);
    open.push(...stands.map((f) => line(f.get("id"))));
    print(`${rel(w, out)}: ${stands.length ? "REVISE" : "PASS"}` + (no.some(Boolean) ? `, ${no.filter(Boolean).length} finding(s) refuted: read why` : ""));
  }
  if (open.length) print(`One repair round for this build: wave retry ${nameOf(w)} ${sid} --failure ${[...new Set(open)].join(",")} --class <class>`);
  if (missing.length) throw new Refusal("Not every check is done:\n" + missing.map((x) => `- ${x}`).join("\n"));
}
