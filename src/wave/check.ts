/**
 * `wave stage-check`: every check of a built stage as one call of the stage-check workflow. The script decides who checks and
 * writes each mission, so no checker is forgotten; with --save it turns the result into the reports `wave verify` reads.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { fullmatch, print, search, strip } from "../lib/py.js";
import { check, HERE, L, layout, mkdirs, P, ROOT } from "./base.js";
import { ruleLines } from "./rules.js";
import { auditVerdict, bound, missionScreens, risks, stageFiles, stageAudits } from "./stages.js";
import { Dict, dict, dumps, isFile, loads, nameOf, parent, read, Refusal, rel, truthy } from "./values.js";

const TITLES: Record<string, string> = { code: "Code review", security: "Security review" };
/** One line of text, with paths as the project sees them. */
const line = (x: unknown): string => strip(String(x ?? "")).replaceAll(ROOT + path.sep, "").replace(/\s+/g, " ").replaceAll("|", "/");
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);

/** The rounds a check of this stage has so far, and the next number. */
const earlier = (w: string, kind: string, sid: string): string[] =>
  (kind === "audit" ? stageAudits(w, sid) : stageFiles(P(w, "review"), kind, sid)).filter((f) => f.endsWith(".md"));
const next = (w: string, kind: string, sid: string): number =>
  Math.max(0, ...earlier(w, kind, sid).map((f) => Number(/-r(\d+)\.md$/.exec(f)?.[1] ?? 1))) + 1;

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
  const before = (kind: string): string[] => {
    const old = earlier(w, kind, sid);
    return old.length ? [`Earlier rounds: ${old.join(", ")}. Say for each open item whether it is fixed. Keep its ID when the same defect is still there.`] : [];
  };
  const review = (kind: string, agentType: string, ask: string): Dict => dict({
    kind, agentType, prompt: [...shared, ...before(kind), ask, `Tests run by: qa-engineer → ${p0}`].join("\n"),
  });
  const jobs = [review("code", "code-reviewer", "Review this change. List what you read under looked_at; what you could not judge goes under not_checked, never out of the report.")];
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
    ].join("\n") + missionScreens(w, sid),
  }));
  const challenge = [...shared, "Other reviewers reported the findings below. Try to refute each one from the code: is the triggering state reachable, does another line already handle it, does the approved behaviour ask for it? " +
    "Verdict `refuted` only with the path:line that proves it in the reason; otherwise `stands`. One verdict per key. Add no findings."].join("\n");
  // each mission in its own file: the lead passes on a few paths instead of copying pages of text
  const dir = path.join(P(w, "scratch"), `check-${sid}-r${n}`);
  mkdirs(dir);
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
