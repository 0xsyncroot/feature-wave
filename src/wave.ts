/** Lead-only Feature Wave ledger. No shell evaluation of plan, evidence or project data. */
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { Parser, type Values } from "./lib/args.js";
import { die, Exit, fullmatch, ljust, print, repr, resolve, run } from "./lib/py.js";
import { builders, check, L, layout, LAYOUT, maintenanceNotice, POL, ROLES, ROOT, scoped, setRoot, stray } from "./wave/base.js";
import { ask, guard, PERSON } from "./wave/asks.js";
import { operate } from "./wave/commands.js";
import { uatState } from "./wave/report.js";
import { ledgers } from "./wave/scope.js";
import { FAILURE_CLASSES, recommend, type RouteOptions } from "./wave/stages.js";
import { ChildFailed, ChildTimeout, type Dict, dumps, errText, exists, isDir, isRefusalOrOs, loads, MissingKey, nameOf, parent, parents, read, Refusal, toFloat, truthy } from "./wave/values.js";

export { roundReasons, roundVerdict } from "./wave/rounds.js";
export { missionScreens, planScreens, screenProblems } from "./wave/stages.js";
export { setRoot } from "./wave/base.js";

function parser(): Parser {
  const ap = new Parser("wave", "Lead-only Feature Wave ledger. No shell evaluation of plan, evidence or project data.").subparsers("cmd");
  const add = (name: string, desc: string, stage = false): Parser => { const q = ap.sub(name, desc).add("slug"); return stage ? q.add("stage") : q; };
  const quote = { required: true };
  ap.sub("roles", "list job titles, agent types and responsibilities");
  ap.sub("policy", "print limits and modes");
  const route = ap.sub("route", "recommend execution for one work group, pass confirmed capabilities only").add("--items", { int: true, default: 1 });
  for (const o of ["coupled", "specialist", "dialogue", "interactive", "teams-available", "read-only", "repeated", "workflows-available"]) route.add("--" + o, { action: "true" });
  add("init", "initialize from an approved task.md in .wave/slug")
    .add(["--fast", "--solo"], { dest: "solo", nargs: "+", metavar: "FILE", help: "fast lane: registers S1 with the lead as owner (no UI, samples or unknowns); wave start S1 after test design" })
    .add("--manual", { action: "true", help: "require actual user acceptance per stage" })
    .add("--estimate").add("--budget").add("--release", { action: "true" });
  const plan = add("plan", "define a stage or replace an unstarted stage", true).add("--ac", { nargs: "+", required: true });
  for (const flag of ["inputs", "screens", "after"]) plan.add("--" + flag, { nargs: "+", default: [] });
  plan.add("--because", { help: "with --after: why this stage needs the other one finished, not only its contract" });
  plan.add("--pilot", { action: "true" })
    .add("--design-review", { action: "true", help: "require independent UX review even for one screen" })
    .add("--p0-level", { int: true, metavar: "{0,1,2,3,4}", help: "minimum P0 evidence level E0-E4 (default policy.json evidence.p0_min_level)" })
    .add("--limit", { help: "why a lower P0 level is the best possible here" });
  add("assign", "replace one owner’s concrete path list", true).add("owner")
    .add("--role", { choices: builders(), help: "implementation agent type, defaults to wave-builder" })
    .add("--team", { action: "true", help: "always a named teammate; by default two or more builders form a team when the session has Agent Teams" })
    .add("--no-team", { action: "true", help: "always a plain subagent" })
    .add("files", { nargs: "+" });
  add("mission", "print the registered Agent routing and ownership for a running stage", true).add("owner");
  add("approve", "record actual user sample or design approval", true).add("--quote", quote).add("--sample", { nargs: "+" }).add("--review");
  add("design-check", "record independent review of established design", true).add("--review", quote);
  add("retry", "register a failed attempt before automatic repair", true)
    .add("--failure", { required: true, help: "stable issue ID or failure signature" })
    .add("--progress", { action: "true", help: "measured reduction in outstanding failures" })
    .add("--class", { dest: "kind", choices: Object.keys(FAILURE_CLASSES), default: "impl", help: "where the failure goes back to; infra and evidence use a separate bounded budget" });
  add("limit", "this environment cannot run the real path of a stage: record it once, go on at the level it reaches", true)
    .add("--level", { int: true, required: true, metavar: "{1,2}", help: "the highest evidence level this environment reaches" })
    .add("--tried", { required: true, help: "what you ran against the real path and what it answered" })
    .add("--needs", { required: true, help: "what must be there to run it" })
    .add("--evidence", { required: true, help: "a file that shows the attempt" })
    .add("--quote", { help: "a wave with a destructive step: the person's words" });
  add("unblock", "resume a stage held at the retry limit: --lead once per stage, after that the person decides", true)
    .add("--lead", { help: "the new approach the lead takes, different from the ones that failed" })
    .add("--evidence", { help: "with --lead: a fresh, independent diagnosis saved in the wave" })
    .add("--quote", { help: "the person's words" });
  add("ask", "record a question of the build that belongs to the person; the next question card may then be shown")
    .add("--about", { required: true, choices: Object.keys(PERSON) }).add("--question", quote)
    .add("--tried", { required: true, help: "where you looked first and what it said" })
    .add("--evidence", { help: "the file in the wave with what the sources answered (needed for business)" });
  ap.sub("guard", "hook: refuses a question card without a record and a workflow that writes product code; warns about a mission that seems to forbid tests (reads the hook input)");
  add("next", "JSON actions from current evidence");
  add("build-id", "fingerprint verified build before full QA");
  add("diff", "print the product diff since BASE (tracked + untracked, without .wave/.qa) for reviewers");
  add("released", "record an observed authorized release, never deploy").add("--quote", quote).add("--target", quote).add("--evidence", quote);
  add("consent", "record explicit destructive-action decision").add("--quote", quote);
  add("start", "check dependencies and open stage", true);
  add("check-spec", "check task.md, spec.md and the plan agree; write review/analyze.md");
  add("paths", "print where each file of this wave goes (layout.json) and any stray file");
  add("trace", "show the chain spec → plan → tasks → test cases, or stamp one file with the reason it changed")
    .add("link", { nargs: "?", help: "spec, plan, tasks or testcases" })
    .add("--reason", { help: "what changed and why" })
    .add("--ids", { help: "the IDs it touches, e.g. AC-2,R-3" })
    .add("--no-change", { action: "true", help: "a source changed and this file needs no change: say why" });
  add("snapshot", "print input fingerprint before CI and audit", true).add("--env", quote);
  add("stage-check", "print the call of the stage-check workflow (review, security, audit), or save its result as reports", true)
    .add("--env", { help: "the env of wave snapshot" })
    .add("--run", { help: "how the auditor runs the real thing: command or URL, ports, account name, data; no passwords" })
    .add("--save", { metavar: "FILE", help: "the finished run: writes evidence/review/<check>-<stage>-r<n>.md and says what is missing" });
  const verify = add("verify", "check audit, CI and P0 evidence for this build", true);
  for (const flag of ["env", "snapshot", "ci", "audit", "p0"]) verify.add("--" + flag, quote);
  add("accept", "record a person's acceptance: a stage (manual mode) or `all` (UAT of a closed wave)", true).add("--quote", quote)
    .add("--build", { help: "build ID (or its first 12 chars) the person tested; another build is kept as history only" });
  add("return", "record a person's rejection; after close it reopens the wave", true).add("--quote", quote);
  add("scope", "record why changed files outside the plan are unrelated to this wave").add("files", { nargs: "+" }).add("--reason", quote);
  add("rebrief", "accept a task.md changed by a new approval; reopen the stages whose criteria changed").add("--reason", quote)
    .add("--quote", { help: "the approver's own words, when task.md STATUS does not carry them" });
  add("reopen", "invalidate stage and dependent evidence", true).add("--reason", quote);
  for (const cmd of ["status", "resume", "report"]) add(cmd, "inspect ledger and handoffs");
  add("cost", "update API estimate from complete session set").add("sessions", { nargs: "+" }).add("--remaining");
  add("miss", "record complaint and regression case").add("category").add("--quote", quote).add("--test", quote);
  add("retro", "after-action review: list this wave's events in retro.md and check the lessons drawn from them");
  add("close", "check handover requirements")
    .add("--qa", { help: ".qa/<slug>/report.html: recomputed with qa.mjs status, must pass for this build" })
    .add("--release", { action: "true" })
    .add("--demo", { help: "how a person opens this build for UAT (URL, command, role); no secrets" })
    .add("--uat-none", { help: "why there is nothing for a person to try (internal change)" });
  ap.sub("list", "waves and their UAT state (stdout only)").add("--awaiting-uat", { action: "true" })
    .add("--open", { action: "true", help: "only waves still in work, with the command that shows where each one stands" });
  return ap;
}

function options(): Values {
  const ap = parser(), a = ap.parse(), p = ap.subs.get(a.cmd)!;
  for (const key of ["estimate", "budget", "remaining"]) {
    if (typeof a[key] === "string") a[key] = toFloat(a[key]) ?? p.error(`argument --${key}: invalid float value: ${repr(a[key])}`);
  }
  if (typeof a.p0_level === "number" && !(a.p0_level >= 0 && a.p0_level <= 4)) p.error(`argument --p0-level: invalid choice: ${a.p0_level} (choose from 0, 1, 2, 3, 4)`);
  return a;
}

/** The nearest folder, from here up, that holds a path. */
const findRoot = (sub: string): void => setRoot([ROOT, ...parents(ROOT)].find((p) => isDir(path.join(p, sub))) ?? ROOT);

function list(awaiting: boolean, open: boolean): void {
  findRoot(".wave");
  for (const j of ledgers()) {
    const name = nameOf(parent(j));
    let d: Dict, state: string;
    try { d = loads(read(j)); state = uatState(d, parent(j)); }
    catch (e) {
      if (!(isRefusalOrOs(e) || e instanceof MissingKey || e instanceof TypeError)) throw e;
      print(`${name} · unreadable ledger: ${errText(e)}`);
      continue;
    }
    if (open) {
      const at = (d.get("running", []) as string[]).join(", ");
      if (!truthy(d.get("closed"))) print(`${d.at("slug")} · open${at ? ` · ${at} in work` : ""} · wave resume ${d.at("slug")}`);
      continue;
    }
    if (awaiting && (/^(?:OPEN|ACCEPTED|STALE)/.test(state) || truthy((d.get("uat") ?? new Map()).get("none")))) continue;
    print(`${d.at("slug")} · ${state}` + (truthy(d.get("closed")) ? ` · closed ${d.at("closed")} · build ${(d.get("build_id", "") as string).slice(0, 12)}` : ""));
  }
}

function command(): void {
  const a = options(), cmd: string = a.cmd, slug: string = a.slug;
  if (cmd === "guard") {
    const said = guard(fs.readFileSync(0, "utf8"));
    if (said && "refuse" in said) throw new Exit(2, said.refuse); // exit 2 stops the call and Claude reads the reason
    // exit 0 without a decision: the usual permission rules apply, and Claude reads the text beside the result
    if (said) print(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: said.warn } }));
    return;
  }
  if (cmd === "route") return recommend(a as RouteOptions);
  if (cmd === "roles") {
    print("Engineering Manager / Tech Lead · main conversation");
    for (const [role, info] of ROLES()) print(`${info.at("title")} · ${role} · ${info.at("kind")} · ${info.at("scope")}`);
    return;
  }
  if (cmd === "policy") return print(dumps(POL(), { indent: 2 }));
  if (cmd === "list") return list(a.awaiting_uat, a.open);
  check(fullmatch("[a-z0-9][a-z0-9-]{1,48}", slug), "Invalid slug");
  findRoot(path.join(".wave", slug));
  if (cmd === "init" || cmd === "resume") maintenanceNotice(print);
  const w = scoped(".wave/" + slug);
  check(w === path.join(ROOT, ".wave", slug), "Use the original wave directory, not a symlink");
  check(isDir(w), "Missing wave directory");
  if (["resume", "status", "report"].includes(cmd) && !exists(path.join(w, "wave.json"))) return print("Legacy wave: use recovery.md and existing STATUS.md.");
  if (cmd === "paths") {
    const v = layout(w);
    print(`Layout ${v}` + (v === "1" ? " (before 5.3: flat files)" : ""));
    for (const k of (LAYOUT().at(v) as Dict).keys()) print(`  ${ljust(k, 14)} ${L(w, k)}`);
    for (const x of stray(w)) print(`  stray          W/${x}`);
    return;
  }
  if (cmd === "ask") return ask(w, a);
  if (["mission", "next", "build-id", "check-spec", "diff"].includes(cmd)) return operate(w, a);
  locked(path.join(w, ".wave-lock"), () => operate(w, a));
}

/** One writer at a time. Ctrl-C stops the running child, and the lock still goes. */
function locked(lock: string, work: () => void): void {
  try { fs.mkdirSync(lock); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") throw new Refusal("Another writer or stale .wave-lock. Reconcile before retry.");
    throw e;
  }
  const wait = (): void => { /* the work ends first, then the lock goes */ };
  process.on("SIGINT", wait);
  try { work(); }
  finally { fs.rmdirSync(lock); process.off("SIGINT", wait); }
}

function main(): void {
  try { command(); }
  catch (e) {
    if (e instanceof ChildFailed) die(e.stdout || e.stderr || e.message);
    if (isRefusalOrOs(e) || e instanceof MissingKey || e instanceof ChildTimeout || e instanceof TypeError) die("wave: " + errText(e));
    throw e;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) run(main);
