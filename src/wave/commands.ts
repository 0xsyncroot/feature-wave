/** The commands that change the ledger. */
import * as fs from "node:fs";
import * as path from "node:path";
import { eprint, escape, findall, fullmatch, match, posix, print, search, sorted, splitlines, str, strip, sub, words, write } from "../lib/py.js";
import type { Values } from "../lib/args.js";
import {
  auto, bash, BRIEF, check, child, countFiles, digest, EDITION, firstBytes, HERE, jobOf, L, layout, LAYOUT, layoutGuard, mkdirs, now, P, PNG, POL, removeFolder, ROLES, ROOT, RULES,
  run, save, scoped, script, tiered, TRACE, v2,
} from "./base.js";
import { acText, conceptGuard, fidelityLine, fidelityProblems, gateCheck, specGuard, specState, traceCmd, traceGuard, type TraceOptions } from "./chain.js";
import { notRunHere, stillNotRun, qaFailedSince, qaFailures, qaSlugs, qaStatus, smokeCheck } from "./qa.js";
import { budget, movedSince, nextActions, persist, report, summary } from "./report.js";
import { stageCheck, stageCheckSave } from "./check.js";
import { learned, retroProblems, retroWrite, unexplained } from "./retro.js";
import { seats, takeOver } from "./resume.js";
import { testDesign } from "./tester.js";
import { indexWrite } from "./rounds.js";
import { ruleNote } from "./rules.js";
import { copyHome } from "./trees.js";
import { changedFiles, childRepos, declared, fileHash, gitState, hashes, isCommit, newFiles, othersFiles, ownChanges, repoOf, scopeProblem, sharedFiles, undeclared, unowned } from "./scope.js";
import {
  acRows, artifacts, auditFiles, auditVerdict, bound, buildCheck, buildId, criteriaOf, dependencies, FAILURE_CLASSES, fingerprint, fresh, inTeam, keepOf, ledgerless, product, missionScreens,
  p0Level, phases, ready, refs, reviewNames, SEVERITIES, severity, snaps, specCheck, specRows, stageAudits, stagesOf, startable, teammates, uncited, unrepaired, validate,
} from "./stages.js";
import {
  children, Dict, dict, dumps, exists, Float, glob, isDir, isFile, isFilled, isRefusalOrOs, loads, nameOf, num, parent, read, Refusal, rel, sortPaths, suffix, textOf, tidy, truthy, unique,
} from "./values.js";

const isYes = (p: string, t: string, flags = "m"): boolean => search(p, t, flags) !== null;
const onlyPass = (found: string[]): boolean => found.length === 1 && found[0] === "PASS";
const bullets = (xs: string[]): string => xs.map((x) => `- ${x}`).join("\n");
const drop = (xs: string[], x: string): void => { const i = xs.indexOf(x); if (i >= 0) xs.splice(i, 1); };
const merged = (...ds: (Dict | null | undefined)[]): Dict => ds.reduce((a: Dict, b) => (b ? a.update(b) : a), new Dict());
const ROUTE = String.raw`^Route:\s*feature-wave\s*·\s*(?:Tier:\s*([SML])\s*·\s*)?Destructive:\s*(yes|no)`;

function initialize(w: string, a: Values): Dict {
  const task = P(w, "task"), solo: string[] | null = a.solo;
  check(isFile(task), "Run task-brief first");
  script(BRIEF, "lint", task, "--final");
  const text = read(task), route = search(ROUTE, text, "m");
  check(route, "Only feature-wave briefs enter the ledger. The direct route runs without a wave.");
  const destructive = route[2]!; // an old brief's Tier is read and ignored: 5.3 has no tiers
  // Enterprise: the plan check reviews the registered stage plan, so it comes after init; start refuses without it.
  const record = path.join(w, "GATES.md");
  const gates = isFile(record) && isYes(String.raw`^\|\s*(?:Plan check|Gate 3)[^|]*\|\s*approved`, read(record)) ? specGuard(w) ?? gateCheck(w) : null;
  const estimate: Float | null = a.estimate, cap: Float | null = a.budget;
  if (solo) {
    check(!cap || !estimate || estimate.v <= cap.v, "Estimate exceeds budget, narrow scope before solo initialization");
    check(!isYes(String.raw`^(?:UI|Sample gate):\s*yes`, text, "mi"), "The fast lane is for one lead-owned stage without UI or samples");
    for (const n of solo) check(!isDir(scoped(n)), "Use concrete files");
    check(new Set(solo.map((n) => scoped(n))).size === solo.length, "Duplicate solo files");
  }
  const manual = isYes("^Review: manual$", text);
  // Enterprise destructive steps are authorized per step (wave consent after the plan check), not by the brief.
  if (a.manual || (destructive === "yes" && EDITION !== "enterprise") || manual) {
    check(isYes(String.raw`^STATUS:.*APPROVED.*(?:USER|PO )[^\n]*(?:["“].+["”]|merge (?:https?://\S+|[0-9a-f]{7,40}))`, text), "Manual or destructive work needs verbatim user or PO approval");
  }
  check(findall("^UI:", text, "m").length === 1, "Use a single UI declaration");
  for (const n of [estimate, cap]) check(!n || (Number.isFinite(n.v) && n.v > 0), "Use positive USD estimates");
  check(!exists(path.join(w, "wave.json")), "Already initialized, use resume");
  const status = path.join(w, "STATUS.md");
  if (exists(status)) check(!isYes(String.raw`^Tier [SML]\b(?!/)`, read(status)), "Use legacy recovery for an active pre-upgrade wave");
  print(strip(run(bash(), posix(path.join(HERE, "wave-init.sh")), a.slug, posix(ROOT)))); // Git Bash eats backslashes
  script(BRIEF, "seed", task);
  save(status, sub("^Route: feature-wave — fast lane: yes/no .*$", `Route: feature-wave — fast lane: ${solo ? "yes" : "no"} · destructive: ${destructive} ` +
    "· plan check, researchers and reviews run on their own conditions (SKILL.md \"Routes\")", read(status), 0, "m"));
  const d = dict({
    slug: a.slug, started: now(), review_mode: a.manual || manual ? "manual" : POL().at("autonomy").at("default"),
    design_auto: isYes(String.raw`^UI: yes · Design: (?:system|provided) +\S`, text),
    retries: new Dict(), blocked: new Dict(), mode: solo ? "Fast lane" : "Feature wave", fast: Boolean(solo), task: digest(task), destructive: destructive === "yes",
    sample: isYes("^Sample gate: *yes", text, "mi"), ui: isYes("^UI: *yes", text), required: criteriaOf(text), status: search("^STATUS:.*$", text, "m")![0],
    front: isYes(String.raw`^\s*front:\s*yes`, text, "mi"), ac_text: acText(text), keep: keepOf(text), rules: RULES, release: a.release, estimate, budget: cap,
    repos: childRepos(ROOT), stages: new Dict(), running: [], verified: new Dict(), accepted: new Dict(), approved: new Dict(), events: [], returns: new Dict(), misses: [],
  });
  if (gates) {
    d.set("gates", merged(gates, specState(w)));
    if (EDITION === "enterprise") specGuard(w, d); // the baseline starts at init, on the --fast lane too
  }
  if (!truthy(d.at("repos"))) {
    const base = gitState(ROOT).get("base");
    if (isCommit(base)) d.set("base", base);
  }
  const begun = findall("`([^`]+)`", search(String.raw`Changed so far:(.*)$`, text, "m")?.[1] ?? ""); // direct work that became this wave
  d.set("preexisting", hashes([...(changedFiles(d) ?? [])].filter((f) => !begun.includes(f)))); // dirty before the wave: not its change
  return d;
}

/** The stages and everything that waits for them lose their evidence. */
function reopen(d: Dict, affected: Iterable<string>): void {
  for (const key of affected) {
    for (const field of ["accepted", "verified"]) d.at(field).delete(key);
    drop(d.at("running"), key);
  }
}

/**
 * A requirement repair during the build: task.md was compiled again after a new approval (a new Gate 2 record,
 * or the user's words). Same route and risk; criteria may change. Stages whose criteria changed are reopened.
 */
function rebrief(w: string, d: Dict, a: Values): void {
  const task = P(w, "task"), reason = strip(a.reason);
  check(digest(task) !== d.at("task"), "task.md has not changed: nothing to rebrief");
  check(reason, "Say what changed and why");
  script(BRIEF, "lint", task, "--final");
  const text = read(task), status = search("^STATUS:.*$", text, "m")![0], was: string = d.get("status") ?? "";
  check(status !== d.get("status"), "task.md changed but its STATUS is the old approval: record the new approval " +
    "(solo: a new G-2 line in decisions.md; enterprise: the PO; without Phase A: the user's words)");
  const route = search(ROUTE, text, "m");
  check(route && (route[2] === "yes") === d.at("destructive") && (!tiered(d) || route[1] === undefined || route[1] === d.at("tier")),
    "Route or Destructive changed: that is a new wave, not a repair (close or stop this one, brief the new scope)");
  const front = isYes(String.raw`^\s*front:\s*yes`, text, "mi"), concept = search(String.raw`^Concept:\s*(.+?)\s*·`, text, "m");
  check(front === d.get("front", front) && (concept !== null) === front && isYes("^UI: *yes", text) === d.at("ui") && isYes("^Sample gate: *yes", text, "mi") === d.at("sample"),
    "Front, UI or the sample gate changed, or the Concept line is missing: that is a new wave, not a repair");
  const quote = strip(a.quote ?? "");
  // a person's approval in STATUS, in the form the final brief lint checked, needs nothing more
  if (!search(String.raw`(?:USER|PO [^:\n]*?)(?::| in session:)\s*["“].+["”]|PO \S.* merge \S+`, status)) {
    if (front && EDITION !== "enterprise") {
      const g = search(String.raw`LEAD self-check:.*?\b(G-2[\w.-]*)`, status)?.[1];
      const I = path.isAbsolute(concept![1]!) ? concept![1]! : path.join(ROOT, concept![1]!);
      check(g && !was.includes(g) && isYes(String.raw`^\W*${escape(g)}\b`, textOf(P(I, "decisions"))),
        "A Phase A repair needs a new Gate 2 record: a new `G-2…` line in decisions.md (front.md \"Feedback at Gate 2\") " +
        "named in STATUS `LEAD self-check: <I>/decisions.md G-2b`");
    } else check(quote, "Without Phase A a requirement change is the person's decision: give their words with --quote");
  }
  conceptGuard(w);
  const old: Dict | null = d.get("ac_text"), fresh_ = acText(text);
  const changed = old === null ? null : sorted(new Set([...old.keys(), ...fresh_.keys()])).filter((k) => old.get(k) !== fresh_.get(k));
  const affected = new Set([...stagesOf(d)].filter(([, st]) => changed === null || (st.at("ac") as string[]).some((x) => changed.includes(x))).map(([sid]) => sid));
  for (let before = -1; before !== affected.size;) {
    before = affected.size;
    for (const [k, s] of stagesOf(d)) if ((s.at("after") as string[]).some((x) => affected.has(x))) affected.add(k);
  }
  reopen(d, affected);
  for (const ac of changed?.length ? changed : sorted(fresh_.keys())) { // the spec row must follow the changed criterion before its stage starts again
    d.init("spec_stale", new Dict()).set(ac, specRows(w, [ac]));
  }
  d.update(dict({ task: digest(task), status, ac_text: fresh_, front, required: criteriaOf(text), keep: keepOf(text) }));
  d.init("rebriefs", []).push(dict({ time: now(), reason, quote: quote || null, changed: changed ?? [], reopened: sorted(affected) }));
  persist(w, d, `rebrief ${reason}`);
  print(`Criteria changed: ${changed ? changed.join(", ") : "unknown (ledger before rebrief)"}`);
  print(`Reopened: ${sorted(affected).join(", ") || "none"}. Update the spec rows of the changed criteria (Change log), ` +
    "plan new criteria, drop removed ones from their stages.");
  if (truthy(d.get("blocked"))) print(`Still blocked at the fix limit: ${sorted(d.at("blocked").keys()).join(", ")} (wave unblock)`);
}

function checkSpec(w: string, d: Dict): void {
  let probs = specCheck(w, d);
  // before init: the fast lane's one stage
  if (EDITION === "enterprise" && !stagesOf(d).size && exists(path.join(w, "wave.json"))) probs.push("no stage plan registered: wave plan per stage, so the plan check reviews it");
  const dir = P(w, "review");
  mkdirs(dir);
  probs = sorted(probs, (x) => SEVERITIES.indexOf(severity(x)));
  const body = probs.map((x) => `- ${severity(x)} · ${x}`).join("\n") || "- none", cur = specState(w), spec = str(cur.at("spec"));
  fs.writeFileSync(path.join(dir, "analyze.md"), `# Analyze: task.md ↔ spec.md ↔ plan (${now()})\n\nSpec: ${spec}\nProblems: ${probs.length}\n${body}\n`);
  if (cur.at("spec") && !probs.length) { // append-only: which spec versions passed, with their Change log count
    fs.appendFileSync(path.join(dir, "spec-history.jsonl"), dumps(merged(dict({ time: now() }), cur)) + "\n");
  }
  print(phases(w, d));
  print(`Spec: ${spec}  (the plan review cites this line)`);
  if (layout(w) === "2" && isFile(P(w, "task"))) print(fidelityLine(w, d) + "  (the intent check cites this line)");
  check(!probs.length, "Spec check failed:\n" + body);
  const lines = splitlines(textOf(P(w, "plan"))).length, most: number = POL().at("plan").at("spec_lines");
  if (!tiered(d) && lines > most) print(`Note: ${nameOf(P(w, "plan"))} has ${lines} lines, more than the usual ${most}: cut repetition, or split the wave.`);
  const note = ruleNote(d, read(P(w, "plan")));
  if (note) print(note);
  print("Spec check: PASS");
}

function diffText(d: Dict): string {
  const repos = [...d.get("repos", new Dict()) as Dict].map(([k, v]): [string, string] => [k, v.at("base")]);
  const bases: [string, string][] = repos.length ? repos : [[".", d.at("base")]];
  const nothing = process.platform === "win32" ? "nul" : "/dev/null", others = othersFiles(d);
  const met = sorted([...(changedFiles(d) ?? [])].filter((f) => others.has(f)));
  const out: string[] = met.length ? ["# Not in this diff: also changed in this folder since the wave began, by others. Open one when this change depends on it.\n",
    ...met.map((f) => `#   ${f} (${others.get(f)})\n`)] : [];
  for (const [name, base] of bases) {
    if (bases.length > 1) out.push(`# repo ${name}\n`);
    const theirs = met.filter((f) => name === "." || f.startsWith(name + "/")).map((f) => (name === "." ? f : f.slice(name.length + 1)));
    out.push(run("git", "-C", repoOf(name), "diff", base, "--", ".", ":(exclude).wave", ":(exclude).qa", ...theirs.map((f) => `:(exclude,literal)${f}`)));
    for (const f of newFiles(name).filter((x) => !theirs.includes(x))) out.push(child("git", ["-C", repoOf(name), "diff", "--no-index", "--", nothing, f]).stdout);
  }
  return out.join("");
}
function diff(d: Dict): void {
  const changed = changedFiles(d);
  check(changed !== null, "No git base was recorded at init: give reviewers the changed files by hand");
  const theirs = othersFiles(d), left = [...changed].filter((f) => theirs.has(f));
  write(diffText(d));
  eprint(`# wave diff ${d.at("slug")}: ${changed.size - left.length} changed file(s) since BASE${left.length ? `; ${left.length} more changed by others in this folder` : ""}`);
}
/**
 * The wave's own changes, one path per line, as `git add` and `git commit` take them with --pathspec-from-file. An empty
 * list is an error: git would take it for "no list given" and commit whatever is staged, another session's files too.
 */
function files(w: string, d: Dict, repo: string | null): void {
  const own = ownChanges(d), repos = [...(d.get("repos", new Dict()) as Dict).keys()] as string[];
  check(own !== null, "No git base was recorded at init: name the files by hand");
  check(!repos.length || (repo !== null && repos.includes(repo)), `Name the repo: --repo ${repos.join(" | --repo ")}`);
  const list = repos.length ? own.filter((x) => x.startsWith(repo + "/")).map((x) => x.slice(repo!.length + 1)) : own;
  check(list.length, `Nothing to commit${repos.length ? ` in ${repo}` : ""}: this wave changed none of its files there. Leave the commit out`);
  const delivered = (): boolean => {
    try { return d.get("build_id") === buildId(w, d); } catch (e) { if (isRefusalOrOs(e)) return false; throw e; }
  };
  if (truthy(d.get("closed")) && !delivered()) {
    eprint("# Note: files of this wave changed after it was closed. Look at `git diff` before you commit: another session may have work in them");
  }
  for (const f of list) print(f);
}
/** A file two open waves of this folder both own: a hint while it is still cheap to plan around. */
function meeting(d: Dict): void {
  const both = [...sharedFiles(d)];
  if (both.length) print(`Note: also owned by another open wave in this folder: ${both.slice(0, 8).map(([f, o]) => `${f} (${o})`).join(", ")}${both.length > 8 ? " …" : ""}. Do these one after the other, or give one wave a worktree (side-by-side.md).`);
}

function planStage(d: Dict, sid: string, a: Values): void {
  const st = dict({ ac: a.ac, inputs: a.inputs, screens: a.screens, after: a.after, because: strip(a.because ?? "") || null, pilot: a.pilot, design_review: a.design_review, owners: new Dict() });
  stagesOf(d).set(sid, st);
  const floor = POL().at("evidence").at("p0_min_level"), limit = strip(a.limit ?? "");
  if (a.p0_level !== null) {
    check(a.p0_level >= floor || limit, `P0 level below E${floor} needs --limit: why the real path cannot run`);
    st.update(dict({ p0_level: a.p0_level, limit: limit || null }));
  }
  d.at("approved").delete(sid);
}
function assign(st: Dict, a: Values): void {
  check(a.owner !== "lead" || !(a.role || a.team || a.no_team), "Lead executes directly without --role or --team");
  check(!(a.team && a.no_team), "--team or --no-team, not both");
  st.at("owners").set(a.owner, a.files);
  if (a.owner !== "lead") st.init("dispatch", new Dict()).set(a.owner, dict({ role: a.role ?? "software-engineer", mode: a.team ? "team" : a.no_team ? "subagent" : "auto" }));
}

/** What a builder in a team needs to know about the others: who owns what, how an interface changes, and who tests beside it. */
function teamLines(w: string, d: Dict, peers: [string, string, string, string[]][]): string {
  const over = new Set([...new Set(peers.map(([sid]) => sid))].flatMap((sid) => seats(w, d, sid).filter((s) => s.state === "done" || s.state === "repaired").map((s) => `${sid} ${s.owner}`)));
  const testers = "The test engineers of this wave are in the team when the lead named them (`td-…` designs and runs the cases, `tx-…` runs a further surface): answer what they ask about data, accounts and how to reach a screen, " +
    "and repair a defect they send you as you would a finding. What a case expects comes from the requirement, never from you. ";
  const files = "Name every file you changed under `Files:` in your handoff, by its path from the project folder and also when it is outside your list: nothing else records what a team member writes. An agent of your own runs in the foreground: a team member cannot start one in the background.";
  if (!peers.length) return "\nYou are a member of this wave's team and the only builder at work now. Write to a member directly with SendMessage (load it with ToolSearch when it is not listed). " + testers + files;
  return "\nYour team. They work at the same time; write to them directly with SendMessage (load it with ToolSearch when it is not listed):\n" +
    peers.map(([sid, name, role, files]) => `- ${name} · ${ROLES().at(role).at("title")} · ${sid} · ${files.slice(0, 6).join(", ")}${files.length > 6 ? ` (+${files.length - 6})` : ""}${over.has(`${sid} ${name}`) ? ` · handed over, may be gone: read ${path.join(P(w, "handoff"), `${name}.md`)}, ask the lead` : ""}`).join("\n") +
    `\nBuild against ${P(w, "contracts")}/. An interface has to change: agree the exact text with the teammates it touches. The one whose files serve the interface sends it to the lead, who edits the contract; then all of you follow it. ` +
    "Write what you agree into your own handoff at once, one line `Agreed with <name>: <exact text>`: messages are gone when the session closes. " +
    "Tell a teammate as soon as something it waits for works, with the file or command that shows it. Never edit a teammate's file. " + testers + files;
}

/** A builder may start agents of its own (Claude Code allows three levels). No hook and no handoff covers what such an agent writes. */
const LOOKUPS = "\nAn agent you start yourself only looks things up and writes no file: you are the one writer of your files.";

/** Who gets the prompt for putting a screen together; the others of the stage see only which screens it has. */
const SCREEN_BUILDERS = new Set(["frontend-engineer", "mobile-engineer", "software-engineer"]);

function mission(w: string, d: Dict, sid: string, st: Dict, owner: string): void {
  check(d.at("running").includes(sid), "Start stage first");
  ready(w, d, sid);
  check(st.at("owners").has(owner) && owner !== "lead", "Expected an assigned agent owner");
  const job: Dict = st.get("dispatch", new Dict()).get(owner, dict({ role: "software-engineer", mode: "legacy" })), role: string = job.at("role");
  const team = inTeam(st, owner), peers = teammates(d, st).filter(([, name]) => name !== owner);
  const call = dict({
    subagent_type: role, run_in_background: true, description: ROLES().at(role).at("title") + " · " + sid + " · " + owner,
    prompt: `Wave ${w}/BRIEF.md stage ${sid}\nOwner: ${owner}\nAssigned files: ` + dumps(st.at("owners").at(owner), { ascii: false }) + LOOKUPS + (team ? teamLines(w, d, peers) : "") + takeOver(w, d, sid, owner) + learned(w) + missionScreens(w, sid, SCREEN_BUILDERS.has(role) ? "builder" : null),
  });
  if (team || job.at("mode") === "legacy") call.set("name", owner);
  else if (job.at("mode") === "auto") eprint("Agent Teams are not on in this session (CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1 in the settings' env, not print mode): a plain subagent, the lead passes messages on.");
  if (team && !truthy(d.get("team"))) { d.set("team", true); persist(w, d, `mission ${sid} ${owner} (agent team)`); } // scope.ts hasTeam
  print(dumps(call, { ascii: false, indent: 2 }));
}

function approve(w: string, d: Dict, sid: string, st: Dict, a: Values, independent: boolean): void {
  check(!d.at("running").includes(sid) && !d.at("verified").has(sid), "Reopen before changing approvals");
  const screens = truthy(st.at("screens")), sample = truthy(d.at("sample"));
  if (independent) check(auto(d) && truthy(d.get("design_auto")) && screens && !sample, "New direction, explicit sample or manual mode requires user approval");
  const files: string[] = independent ? [] : [...(a.sample ?? [])];
  check(!sample || files.length || (!auto(d) && screens), "Missing required sample");
  check(files.length || screens, "Provide sample evidence");
  if (truthy(st.at("pilot")) || truthy(st.get("design_review")) || a.review) {
    const ok = (t: string): boolean => onlyPass(findall(String.raw`^Verdict:[ \t]*(.*)$`, t, "m")) && strip(t).endsWith("Verdict: PASS");
    check(a.review && ok(read(scoped(a.review, w))), "Need UX designer PASS");
    files.push(a.review);
  }
  d.at("approved").set(sid, dict({ source: independent ? "review" : "user", quote: a.quote ?? null, time: now(), refs: refs(st, w), files: artifacts(w, files) }));
}

function start(w: string, d: Dict, sid: string): void {
  if (EDITION === "enterprise") {
    const prev: Dict = d.get("gates") ?? new Dict();
    if (v2(d)) d.set("gates", merged(prev, specGuard(w, d)));
    else {
      const g = gateCheck(w)!, cur = specState(w);
      check(!truthy(prev.get("spec")) || cur.at("spec") === prev.at("spec") || cur.at("log") > prev.get("log", 0) || g.at("evidence") !== prev.get("evidence"),
        "spec.md changed after the plan check with no Change log line: log the change (spec-phase.md) or record a new plan review");
      const kept = new Dict(["spec", "log"].filter((k) => prev.has(k)).map((k) => [k, prev.at(k)]));
      d.set("gates", merged(g, cur.at("spec") !== prev.get("spec") ? cur : kept));
    }
  }
  ready(w, d, sid);
  const probs = specCheck(w, d, [sid]), open_ = unexplained(w, d);
  check(!probs.length, "Spec check failed (wave check-spec SLUG for the report):\n" + bullets(probs));
  check(!open_.length, "Before the build, write down what already went differently, while it is known:\n" + bullets(open_));
  check(!d.at("running").includes(sid) && !d.at("verified").has(sid), "Already started or verified, use reopen");
  d.at("running").push(sid);
  const mine = (d.at("stages") as Dict).at(sid).at("owners").has("lead") ? missionScreens(w, sid, "builder") : ""; // the lead gets no mission
  if (mine) print(strip(mine));
  const test = testDesign(w, d);
  if (test?.begun) print(`The test engineer has work beside the builders, from now: ${test.why}. No live agent: wave next ${d.at("slug")} prints its call`);
  else if (test) print("Send this in the same message as the builders' calls, also when you build the stage yourself: the test cases are written while it is built, " +
    `and wave verify needs them.\n${dumps(test.call, { ascii: false, indent: 2 })}`);
  const others = startable(w, d);
  if (others.length) print(`Can start now too, nothing holds them: ${others.join(", ")} (wave start each, one builder per owner at the same time)`);
}

/** One repair round may fix several findings: `--failure ITEM-ORDER,NULL-NAME`. */
const idsOf = (r: Dict): string[] => (r.at("failure") as string).split(",").map((x) => strip(x)).filter(Boolean);

/** Registers a failed attempt; true when the caller has nothing left to save. */
function retry(w: string, d: Dict, sid: string, a: Values): boolean {
  const failure = strip(a.failure), kind: string = a.kind;
  check(d.at("running").includes(sid) && !d.at("verified").has(sid) && failure, "Need failed running stage");
  ready(w, d, sid);
  const pol: Dict = POL().at("autonomy");
  const block = (why: string): never => {
    d.init("blocked", new Dict()).set(sid, a.failure);
    persist(w, d, "blocked " + sid);
    throw new Refusal(why);
  };
  print(`${kind}: ${FAILURE_CLASSES[kind]}`);
  if (kind === "infra" || kind === "evidence") {
    const env: Dict[] = d.init("env_retries", new Dict()).init(sid, []);
    env.push(dict({ time: now(), failure, kind }));
    if (env.length > pol.at("env_retries")) block(kind === "infra"
      ? `The environment failed ${env.length} times. Stop retrying: this is not a reason to stop the wave. Record what it cannot run and go on:\n` +
        `wave limit ${a.slug} ${sid} --level 2 --tried "<what you tried and saw>" --needs "<what is missing>" --evidence <log>`
      : `The proof went stale ${env.length} times: something changes the build while it is checked. Find what, then wave unblock ${a.slug} ${sid} --lead "<how the build stays still>" --evidence <diagnosis file>`);
    persist(w, d, `retry ${sid} ${kind} ${failure}`);
    return true;
  }
  const attempts: Dict[] = d.init("retries", new Dict()).init(sid, []);
  attempts.push(dict({ time: now(), failure, progress: a.progress, kind }));
  if (attempts.length === 2) print("Round 2: re-diagnose the root cause from scratch (fresh researcher or another owner) before this fix.");
  const limit = a.progress ? pol.at("max_fix_rounds") : POL().at("fix_rounds"), repeat: number = pol.at("repeat_limit"), last = attempts.slice(-repeat);
  if (attempts.length > limit || (last.length === repeat && last.slice(1).reduce((same, r) => idsOf(r).filter((x) => same.includes(x)), idsOf(last[0]!)).length > 0 && !a.progress)) {
    block("Repair stalled or exceeded limit. " + (auto(d) && !d.get("lead_unblocks", new Dict()).has(sid)
      ? `No question yet: a fresh agent finds the root cause, you take another approach, then wave unblock ${a.slug} ${sid} --lead "<approach>" --evidence <diagnosis file>`
      : "Two approaches did not hold. Set this stage aside, finish every stage that does not need it, then put it to the person once: what fails, what was tried, the options."));
  }
  return false;
}

/**
 * `wave limit`: this environment cannot run the real path of a stage. The build goes on, checked as far as this environment
 * reaches; what was not run stays open in the hand-off and keeps the wave from `released`.
 */
function limitStage(d: Dict, sid: string, st: Dict, a: Values, w: string): void {
  const tried = strip(a.tried ?? "").replace(/\s+/g, " "), needs = strip(a.needs ?? "").replace(/\s+/g, " "), floor: number = POL().at("evidence").at("p0_min_level");
  check(d.at("running").includes(sid) && !d.at("verified").has(sid), "`wave limit` is for a running stage that is not verified yet");
  check(tried.length >= 20, "--tried: the command or step you ran against the real path, and what it answered");
  check(needs, "--needs: what must be there to run it (a service, an account, a device, data)");
  const f = [w, ROOT].map((base) => path.resolve(base, a.evidence ?? "")).find((p) => a.evidence && !path.relative(ROOT, p).startsWith("..") && isFilled(p));
  check(f, "--evidence: a file of this project that shows the attempt (a log, a screenshot)");
  check(a.level >= 1 && a.level < floor, `--level is the highest level this environment reaches, below E${floor}: 2 = the real handler on test data, 1 = unit tests`);
  check(!truthy(d.get("destructive")) || strip(a.quote ?? ""), "This wave has a destructive step: going on without its real run is the person's decision. Ask them, then add --quote \"<their words>\"");
  st.update(dict({ p0_level: a.level, limit: `${tried} · needs: ${needs}` }));
  d.init("limits", new Dict()).set(sid, dict({ time: now(), tried, needs, evidence: rel(ROOT, f!), quote: strip(a.quote ?? "") || null }));
  const env: Dict[] = d.init("env_retries", new Dict()).init(sid, []), over = env.length > POL().at("autonomy").at("env_retries");
  if (over && env.at(-1)!.get("kind") === "infra" && env.at(-1)!.at("failure") === str(d.get("blocked", new Dict()).get(sid))) d.at("blocked").pop(sid);
  env.push(dict({ time: now(), failure: "cannot run here", kind: "infra" }));
  print(`${sid} goes on at E${a.level}. Still to do here: every check this environment can run, and each case it cannot as a \`blocked\` row with needs: in manual.yml.\n` +
    `Then take a new snapshot and check the stage again. The hand-off lists what was not run; when ${needs} is there, run those cases on the same build.`);
}

/** `wave snapshot` prints the fingerprint of the build; `wave verify` records the evidence for it. True when nothing is to be saved. */
/** Notes the environment of the check. Another one than last time, and test results from before say nothing about it (`product`). True when the ledger changed. */
function envNow(d: Dict, env: string): boolean {
  const was: Dict | null = d.get("env") ?? null, name = strip(env);
  if (was?.at("now") === name) return false;
  d.set("env", dict({ now: name, moves: was ? was.at("moves") + 1 : 0 }));
  return true;
}
/** The fingerprint of a stage that may be checked now: it runs, it is not held, and every failed round has its repair. */
function buildOf(w: string, d: Dict, sid: string, st: Dict, a: Values): string {
  open(w, d, sid, a);
  const sig = fingerprint(w, d, st, a.env), [failed, logged] = v2(d) ? unrepaired(w, d, sid, sig) : [0, 0];
  check(failed <= logged, `${failed} build(s) of ${sid} did not pass a review or an audit, but ${logged} repair(s) are logged. Log the repair first: ` +
    `wave retry ${a.slug} ${sid} --failure <id> --class <class> (a fix outside the stage's Owns is the lead's: class solution, reopen, plan, assign)`);
  if (envNow(d, a.env)) save(path.join(w, "wave.json"), dumps(d, { ascii: false, indent: 2 }) + "\n");
  return sig;
}
/** Refuses when the stage may not be checked. */
function open(w: string, d: Dict, sid: string, a: Values): void {
  const running: string[] = d.at("running"), verified: Dict = d.at("verified"), blocked: Dict = d.get("blocked", new Dict());
  check(!blocked.has(sid), `${sid} is blocked at the fix limit (${str(blocked.get(sid))}): ` +
    (auto(d) && !d.get("lead_unblocks", new Dict()).has(sid)
      ? `have an agent that did not write the fixes diagnose it, choose another approach, then wave unblock ${a.slug} ${sid} --lead "<approach>" --evidence <diagnosis file>`
      : `finish the stages that do not need it, then ask the person once; wave unblock ${a.slug} ${sid} --quote "<their words>"`));
  check(running.includes(sid) || (auto(d) && verified.has(sid) && !d.at("accepted").has(sid)), "Start this stage first");
  if (verified.has(sid) && auto(d)) check(![...verified.keys(), ...running].some((other) => dependencies(d, other).has(sid)), "Reopen with dependents before reverification");
  ready(w, d, sid);
}

function snapshotOrVerify(w: string, d: Dict, sid: string, st: Dict, a: Values, verify: boolean): boolean {
  if (!verify) { print(buildOf(w, d, sid, st, a)); return true; }
  open(w, d, sid, a);
  envNow(d, a.env);
  const verified: Dict = d.at("verified"), strict = v2(d), sig = fingerprint(w, d, st, a.env), stage: string = `${d.at("slug")} ${sid}`;
  if (strict) specGuard(w, d); // enterprise: also after start and on the --fast lane
  const probs = [...specCheck(w, d, [sid]), ...buildCheck(w, d, sid, sig), ...smokeCheck(d, sid), ...unexplained(w, d, sid)];
  check(sig === a.snapshot, "Build or dataset changed. Re-run affected checks.");
  if (strict) {
    for (const [flag, f] of [["--audit", a.audit], ["--ci", a.ci], ["--p0", a.p0]] as [string, string][]) {
      if (!bound([scoped(f, w)], sig).length || snaps(scoped(f, w)).length !== 1) probs.push(`${flag} ${f} must cite the build it checked: a line \`Snapshot: ${sig}\` (wave snapshot)`);
    }
    for (const f of bound(auditFiles(w), sig)) if (auditVerdict(f) !== "PASS") probs.push(`${rel(w, f)} audits this build and does not say PASS`);
    for (const name of uncited(sortPaths(new Set([...stageAudits(w, sid), ...auditFiles(w).filter((f) => snaps(f).length)])))) {
      probs.push(`${L(w, "audit")}/…/${name} needs exactly one \`Snapshot: <sig>\` line; a report not tied to a build goes under ${L(w, "scratch")}/`);
    }
    const [failed, logged] = unrepaired(w, d, sid, sig);
    if (failed > logged) {
      probs.push(`${failed} earlier build(s) of ${sid} did not pass a review or an audit, but ${logged} repair(s) are logged: ` +
        `run \`wave retry ${stage} --failure <id> --class <class>\` for each fix round (autonomous.md)`);
    }
  }
  check(!probs.length, "Verify check failed (wave check-spec SLUG for the spec part):\n" + bullets(probs));
  const audit = read(scoped(a.audit, w));
  check(onlyPass(findall(auto(d) ? String.raw`^#+ Verdict:[ \t]*(.*)$` : String.raw`^#+ Verdict:\s*(\w+)`, audit, "m")), "Need one independent PASS");
  const results = (t: string): string[] => findall(String.raw`^Result:[ \t]*(.*)$`, t, "m");
  check(onlyPass(results(read(scoped(a.ci, w)))), "Missing CI PASS");
  const p0 = read(scoped(a.p0, w));
  check(!search(String.raw`^(?:Result|Verdict):[ \t]*(?:FAIL|BLOCKED|REVISE)\b`, p0, "mi"), "P0 evidence reports failure");
  const level = p0Level(p0, st), acs: string[] = st.at("ac");
  if (auto(d)) {
    check(onlyPass(results(p0)) && strip(sub("^Result:.*$", "", p0, 0, "m")), "P0 requires observed evidence and one Result: PASS");
    for (const ac of acs) {
      const rows = findall(String.raw`^[ \t]*[-*|]?[ \t]*${ac}[ \t]*[|·:][ \t]*(.*)$`, audit, "m");
      check(rows.length === 1 && fullmatch(String.raw`MET[ \t]*[|·:][ \t]*\S.*`, rows[0]!), `Need one MET row with evidence: ${ac}`);
    }
  }
  for (const ac of acs) check(search(String.raw`^\s*[-*|]?\s*${ac}\b\s*[|·:]\s*MET\b`, audit, "m"), `Missing MET: ${ac}`);
  const own = new Set([a.ci, a.audit, a.p0].map((f: string) => scoped(f, w)));
  const reviews = strict ? reviewNames(w, sid, sig).filter((r) => !own.has(scoped(r, w))) : [];
  const sheets = (st.at("screens") as string[]).map((key): [string, string] => [key, `${L(w, "compare").slice(2)}/${sid}/${key}.png`]);
  const files: string[] = [a.ci, a.audit, a.p0, ...sheets.map(([, f]) => f), ...reviews];
  for (const [key, f] of sheets) check(firstBytes(scoped(f, w), 8).equals(PNG), `Invalid sheet: ${key}`);
  check(new Set(files.map((f) => scoped(f, w))).size === files.length, "Separate CI, audit and P0 evidence required");
  const v = dict({ snapshot: sig, env: a.env, files: artifacts(w, files), refs: refs(st, w), level, time: now() });
  verified.set(sid, v);
  if (strict) v.update(dict({ reviews: reviewNames(w, sid, sig), audit: a.audit, audits: true, acs: acRows(w, st) }));
  if (auto(d)) drop(d.at("running"), sid);
  const free = startable(w, d);
  if (free.length) print(`Can start now: ${free.join(", ")} (wave start each, one builder per owner at the same time)`);
  return false;
}

/** A person's UAT of a closed wave. */
function acceptAll(w: string, d: Dict, a: Values): void {
  check(d.get("closed"), "`accept all` records a person's UAT of a closed wave. Before close, accept stages (manual mode)");
  const cur: string = d.at("build_id"), tested = strip(a.build ?? "");
  const entry = dict({ time: now(), quote: a.quote, build_id: cur, round: d.get("handoffs", []).length });
  check(!a.build || fullmatch("[0-9a-f]{12,64}", tested), "--build takes the 12+ hex build id from the UAT invitation");
  if (a.build && !cur.startsWith(tested)) {
    entry.update(dict({ build_id: tested, history: true }));
    print(`Recorded as history only: the person tested build ${tested.slice(0, 12)}, the delivered build is ${cur.slice(0, 12)}`);
  } else {
    check(buildId(w, d) === cur, "The delivered build changed after close: verify and close again, then invite UAT");
    const bad = qaFailedSince(d);
    check(!bad.length, "QA failed after close: " + bad.slice(0, 5).join(", ") + ". Return the wave (wave return) instead of accepting");
    if (v2(d)) { // other waves may change other files meanwhile; only what this delivery relied on must hold
      const moved = movedSince(d);
      check(!moved.length, "Files this delivery explained at close changed since: " + moved.slice(0, 10).join(", ") +
        ". Return the wave (wave return), verify and close again, then invite UAT");
      const later = (undeclared(d) ?? []).filter((f) => !d.get("explained", new Dict()).has(f));
      if (later.length) {
        print("Note: changed since close, outside this delivery: " + later.slice(0, 10).join(", ") +
          ". If the person's test touched them, return the wave instead of accepting.");
      }
    }
  }
  d.init("acceptances", []).push(entry);
}
function acceptStage(w: string, d: Dict, sid: string, quote: string): void {
  check(d.at("verified").has(sid) && !d.at("accepted").has(sid), "Expected a verified, unaccepted stage");
  if (truthy(d.get("closed")) && truthy(d.get("build_id"))) check(d.at("build_id") === buildId(w, d), "Delivered build is stale");
  if (!auto(d)) {
    check(d.at("running").includes(sid), "Stage inactive");
    ready(w, d, sid);
  }
  fresh(w, d, sid);
  d.at("accepted").set(sid, dict({ time: now(), quote }));
  drop(d.at("running"), sid);
}

function returnOrReopen(w: string, d: Dict, sid: string, st: Dict, a: Values): void {
  if (a.cmd === "return") {
    check(d.at("verified").has(sid), "No verified result to return");
    if (truthy(d.get("closed"))) { // UAT said no: reopen the same wave, keep the delivered round as history
      const f = path.join(w, "report.md");
      if (isFile(f)) fs.renameSync(f, path.join(w, `report-round${d.get("handoffs", []).length + 1}.md`));
      const round = new Dict(["closed", "build_id", "qa", "uat", "scope_check", "explained", "released"].filter((k) => d.has(k)).map((k) => [k, d.pop(k)]));
      d.init("handoffs", []).push(round.update(dict({ returned: now(), quote: a.quote, stage: sid })));
    }
    d.at("returns").set(sid, d.at("returns").get(sid, 0) + 1);
  }
  const affected = new Set([sid]);
  for (const [key, s] of stagesOf(d)) {
    if ((s.at("after") as string[]).some((x) => affected.has(x)) || (truthy(st.at("pilot")) && truthy(s.at("screens")))) affected.add(key);
  }
  reopen(d, affected);
  print("Reopened", sorted(affected));
}

function cost(d: Dict, a: Values): void {
  const remaining: Float | null = a.remaining;
  check(!remaining || (Number.isFinite(remaining.v) && remaining.v >= 0), "Invalid remaining estimate");
  const usage: Dict = loads(script(path.join(HERE, "wave-cost.mjs"), "--json", ...a.sessions));
  check(num(usage.at("turns")) > 0, "No usage data");
  d.update(usage);
  const usd = usage.at("usd"), estimate = truthy(d.at("estimate")) ? d.at("estimate") : 0;
  d.set("forecast", remaining ? new Float(num(usd) + remaining.v) : num(estimate) > num(usd) ? estimate : usd);
  budget(d);
}

function released(w: string, d: Dict, a: Values): void {
  check(truthy(d.get("closed")) && truthy(d.get("qa")) && !truthy(d.get("released")), "Need closed release candidate with final QA");
  const build = d.get("build_id"), off = stillNotRun(d);
  check(!off.length, `Not released: ${off.map((x) => `${str(x.at("tc"))} (needs ${str(x.at("needs"))})`).join(", ")} never ran. Run them on this build first (qa.mjs start --build-id "$(wave build-id SLUG)")`);
  if (truthy(d.get("not_run"))) { // they ran after close: the report written then is the one that counts
    check(qaSlugs(d.at("slug")).every((q) => { const s = qaStatus(q); return s.get("ready") === true && s.get("last_build") === build; }), "The run after close did not pass for this build");
    d.update(dict({ not_run: [], qa: dict({ path: d.at("qa").at("path"), sha256: digest(scoped(d.at("qa").at("path"))) }) }));
  }
  check(build === buildId(w, d) && digest(scoped(d.at("qa").at("path"))) === d.at("qa").at("sha256"), "Release evidence stale");
  const proves = (t: string): boolean => {
    const target = findall("^Target: (.+)$", t, "m");
    return onlyPass(findall("^Result: (.+)$", t, "m")) && t.includes(d.at("build_id")) && target.length === 1 && target[0] === a.target;
  };
  check(strip(a.target) && proves(read(scoped(a.evidence, w))), "Need observed deployment proof with build ID, Target and Result: PASS");
  d.set("released", dict({ time: now(), quote: a.quote, target: a.target, proof: artifacts(w, [a.evidence]) }));
}

/** Final QA: the report given with --qa and every linked QA that has run pass for this build. Returns the QA that passed. */
function finalQa(d: Dict, qa: string | null): string[] {
  const strict = v2(d), build: string = d.at("build_id"), passed: string[] = [];
  let given: string | null = null, page = "";
  if (qa && !strict) { // 5.1 ledger: the 5.1 rule, unchanged
    const html = read(scoped(qa)), verdict = findall(String.raw`<p class="verdict (\w+)">`, html);
    check(verdict.length === 1 && verdict[0] === "ok", "Expected passing acceptance-testing report.html");
    const ids = findall('<meta name="wave-build" content="([a-f0-9]{64})">', html);
    if (auto(d)) check(ids.length === 1 && ids[0] === build, "Wrong or missing QA build ID");
    d.set("qa", dict({ path: qa, sha256: digest(scoped(qa)) }));
  } else if (qa) {
    page = scoped(qa);
    check(nameOf(page) === "report.html" && nameOf(parent(parent(page))) === ".qa", "Give --qa .qa/<slug>/report.html");
    given = nameOf(parent(page));
  }
  for (const q of sorted(new Set([...(strict ? qaSlugs(d.at("slug")) : []), ...(given ? [given] : [])]))) {
    const st = qaStatus(q); // recomputed from results, not read from the HTML
    const last = str(st.at("last_build")).slice(0, 12), info: Dict[] = st.get("run_info", []), pending = truthy(st.get("pending"));
    const at = info.findLastIndex((r) => r.at("build") === build), mine = info[at];
    // this build's last run, followed only by passing runs for no build (a smoke), with nothing pending
    const settled = mine !== undefined && truthy(mine.at("registered")) && !truthy(mine.at("fail")) && !pending &&
      info.slice(at + 1).every((r) => r.at("build") === null && !truthy(r.at("fail")));
    const failed = (st.at("criteria") as Dict[]).filter((x) => !truthy(x.at("ok"))).map((x) => `${x.at("name")}: ${str(x.at("value"))}`).join("; ");
    if (q === given) {
      check(st.at("ready"), `QA ${q} is not passing: ${failed}`);
      check(st.at("last_build") === build || (!auto(d) && !strict),
        `QA ${q}: its latest run is for another build (${last}) than this one (${build.slice(0, 12)}). ` +
        "Register a new run for this build (qa.mjs start --build-id), run it, collect, report");
      check(truthy(st.at("last_registered")) || !strict, `QA ${q}: the latest run was not registered before it ran (qa.mjs start)`);
      const run_ = str(st.at("last_run")), html = strict ? read(page) : "";
      check(!strict || search(`<meta name="qa-run" content="${escape(run_)}">`, html), `QA ${q}: report.html is older than run ${run_}: run qa.mjs report again`);
      check(!strict || (html.includes(`<meta name="qa-slug" content="${q}">`) && html.includes(`<meta name="wave-build" content="${build}">`)),
        `QA ${q}: report.html was not generated by qa.mjs report for this QA and this build: run qa.mjs report again`);
      d.set("qa", dict({ path: qa, sha256: digest(page), slug: q, run: st.at("last_run") }));
      passed.push(q);
    } else if (strict && (truthy(st.at("runs")) || pending)) { // a linked QA that has run at all: a run for no or another build, or one never collected, must not hide a failure on this one
      // the verdict as of this build's own run: a later smoke for no build can break it, never complete it
      const then = settled ? qaStatus(q, mine.at("run")) : st;
      const unknown = info.filter((r) => !truthy(r.at("registered")) && truthy(r.at("fail"))).map((r) => r.at("run"));
      check(!unknown.length, `QA ${q} is linked to this wave and has failing runs that were never registered: ${unknown.join(", ")}`);
      check(truthy(then.at("ready")) && settled,
        `QA ${q} is linked to this wave: its latest run must be registered for this build (qa.mjs start --build-id), ` +
        `collected and passing. Latest run ${str(st.at("last_run"))} (build ${last}): ${failed || "passing"}`);
      passed.push(q);
    }
  }
  return passed;
}

/** Layout 2: no worktree or loose script stays behind, the rules join the living spec, throwaway files go. */
function tidyUp(w: string): void {
  const left = isDir(P(w, "wt")) ? children(P(w, "wt")).map(nameOf) : [];
  check(!left.length, `Worktrees left in ${L(w, "wt")}: ${left.join(", ")}. Merge or drop each (git worktree remove), then close`);
  const loose = glob(path.join(ROOT, ".qa"), "*").filter((x) => isFile(x) && LAYOUT().at("script_ext").includes(suffix(x).toLowerCase())).map(nameOf).filter((n) => !n.startsWith("playwright.config."));
  if (loose.length) print(`Note: loose scripts at the .qa root: ${loose.slice(0, 8).join(", ")}. A throwaway one belongs in ${L(w, "probes")}/<owner>/, a shared helper in .qa/lib/.`);
  if (search(String.raw`^(?:#{2,4}|\s*[-*])\s*\**R-\d+`, textOf(P(w, "spec")), "m")) { // Phase A ran: its rules join the living spec
    const r = child(process.execPath, [path.join(HERE, "living-spec.mjs"), "merge", w, "--root", ROOT], 0);
    check(r.code === 0, "Living spec not merged (packs.md \"Living spec\"): " + strip(r.stderr || r.stdout));
    print(strip(r.stdout));
  }
  removeFolder(P(w, "scratch")); // notes only; evidence lives in evidence/
  const probes = P(w, "probes");
  if (isDir(probes)) { // throwaway scripts of this wave; acceptance tests stay in .qa/<slug>/tests/
    const n = countFiles(probes);
    removeFolder(probes);
    print(`Removed ${L(w, "probes")}/ (${n} throwaway file(s))`);
  }
}

function close(w: string, d: Dict, a: Values): void {
  const strict = v2(d), stages = [...stagesOf(d).values()];
  if (strict) specGuard(w, d);
  check(!d.at("running").length, `Running stages remain: ${d.at("running").join(", ")}. Verify or stop them before close`);
  d.set("build_id", buildId(w, d));
  check(!(a.uat_none && a.demo), "Use --demo or --uat-none, not both");
  const planned = new Set<string>(stages.flatMap((s) => s.at("ac")));
  const inSpec = findall(String.raw`^\s*(?:[-*|]\s*)?(AC-\d+)` + TRACE + String.raw`\s*\|`, read(P(w, "plan")), "m");
  check(inSpec.every((ac) => planned.has(ac)) || !auto(d), "Uncovered spec ACs");
  check(!truthy(d.at("ui")) || stages.some((s) => truthy(s.at("screens"))), "Missing UI coverage");
  check((d.at("required") as string[]).every((ac) => planned.has(ac)), "Uncovered brief ACs");
  const asks = splitlines(read(path.join(w, "ASKS.md"))).filter((x) => match(String.raw`^- A\d+\s*·`, x)), idOf = (row: string): string => words(row)[1]!;
  const expected = unique(findall(String.raw`^\s*\|\s*(A\d+)\s*\|`, read(P(w, "task")), "m"));
  if (auto(d)) {
    check(asks.every((row) => !expected.includes(idOf(row)) || search(String.raw`·\s*done\s*·\s*\S`, row, "i")), "Original requests must be done, rebrief explicit scope changes");
  }
  check(expected.every((id) => asks.some((row) => idOf(row) === id)), "Missing requests from task.md");
  check(asks.length && asks.every((x) => search(String.raw`·\s*(done|parked)\s*·\s*\S`, x, "i")), "Resolve ASKS with evidence or explicit deferral");
  if (strict) {
    for (const k of d.get("keep", []) as string[]) { // every keep-working item was checked on the build by the auditor
      const audits = [...(d.at("verified") as Dict).values()].filter((v: Dict) => truthy(v.get("audit"))).map((v: Dict) => read(scoped(v.at("audit"), w))).join("\n");
      const rows = findall(String.raw`^\s*[-*|]?\s*${k}\s*[|·:]\s*(.*)$`, audits, "m");
      check(rows.length && rows.every((x) => fullmatch(String.raw`MET\s*[|·:]\s*[^\s|].*`, strip(x))), `${k} (keep working) needs \`${k} | MET | evidence\` rows only, in the stage audits`);
    }
    const changed = changedFiles(d), left = undeclared(d, changed), known = declared(d);
    check(!left?.length, scopeProblem(d, left) ?? "");
    d.set("scope_check", left === null ? "unavailable" : "clean");
    const theirs = othersFiles(d), met = [...(changed ?? [])].filter((f) => theirs.has(f)).sort();
    if (met.length) {
      print(`Changed by others in this folder, left to them: ${met.map((f) => `${f} (${theirs.get(f)})`).join(", ")}. The checks of this wave ran `
        + "with those changes present. If this wave changed one of them or relies on it, reopen the stage and declare it.");
    }
    d.set("explained", hashes([...(changed ?? [])].filter((f) => !known.has(f) && !theirs.has(f))));
  }
  const full = !tiered(d) || d.at("tier") === "L" || truthy(d.at("release")) || a.release;
  check(a.qa || !full || (!tiered(d) && qaSlugs(d.at("slug")).length), "Need a passing acceptance-testing report for this build: every wave runs its test cases (Final QA)");
  const passed = finalQa(d, a.qa);
  check(tiered(d) || !strict || passed.length, "Final QA: no linked test run for this build. Register it (qa.mjs start --build-id), run all ready cases, collect, report");
  if (strict) {
    const lists = (key: string): Dict[] => [...(d.get(key, new Dict()) as Dict).values()].flat();
    const tried = [...lists("retries"), ...lists("env_retries"), ...(d.get("past_retries", []) as Dict[])].map((r) => r.at("failure")).join(" ");
    const loose = qaFailures(d).filter(([q, r]) => !search(String.raw`(?<!\S)${escape(q)}\s+${escape(r)}(?!\S)`, tried)).map(([q, r]) => `${q} ${r}`);
    check(!loose.length, "QA defects repaired outside the repair limits: " + loose.join(", ") + ". For each: wave reopen the stage " +
      "that owns the fix, wave start, wave retry --failure \"<qa> <run> <case>\", fix, verify");
    const retro = retroProblems(w, d);
    check(!retro.length, "Retro not done (ledger.md \"Retro\"):\n- " + retro.join("\n- "));
    const off = notRunHere(d);
    d.set("not_run", off);
    if (off.length) print(`Closed with ${off.length} test case(s) this environment could not run: ${off.map((x) => str(x.at("tc"))).join(", ")}. Say so first in the hand-off.`);
    d.set("uat", dict({ demo: strip(a.demo ?? "") || null, none: strip(a.uat_none ?? "") || null }));
  }
  if (layout(w) === "2") tidyUp(w);
  d.set("closed", now());
}

/** Runs one command on a wave, under the lock when it writes. */
export function operate(w: string, a: Values): void {
  const c: string = a.cmd, ledger = path.join(w, "wave.json");
  if (c === "init") {
    const d = initialize(w, a);
    if (a.solo) {
      stagesOf(d).set("S1", dict({ ac: d.at("required"), inputs: [], screens: [], after: [], pilot: false, owners: dict({ lead: a.solo }) }));
      validate(d); // registered, not started: the test cases are designed first (wave start S1)
    }
    persist(w, d, c);
    budget(d);
    return;
  }
  const d: Dict = c === "check-spec" && !exists(ledger) ? ledgerless(w) : loads(read(ledger));
  for (const st of stagesOf(d).values()) for (const job of (st.get("dispatch", new Dict()) as Dict).values()) job.set("role", jobOf(job.at("role")));
  if (!truthy(d.get("closed"))) indexWrite(w, d); // before the guards: a refused start still leaves a current index
  if (c === "check-spec") return checkSpec(w, d);
  if (c === "retro") {
    print(`retro.md: ${retroWrite(w, d).length} event(s)`);
    print(bullets(retroProblems(w, d)) || "Retro: done");
    return;
  }
  if (c === "status" || c === "resume" || c === "report") {
    if (d.at("task") !== digest(P(w, "task"))) print("WARNING: task.md changed. Reconcile the approved brief.");
    print(c === "report" ? report(w, d) : summary(w, d));
    if (c === "resume") print("Teammates do not survive a closed session; what they left on disk does. ListAgents first: message a live agent instead of a second mission. Then ASKS, the inbox, env and baseline (recovery.md).");
    budget(d);
    return;
  }
  check(!truthy(d.get("closed")) || ["accept", "released", "next", "return", "miss", "build-id", "diff", "files"].includes(c), "Wave closed");
  if (c === "rebrief") return rebrief(w, d, a);
  check(digest(P(w, "task")) === d.at("task"), "Approved brief changed. A requirement repair: wave rebrief after a new approval; new scope: a new brief.");
  if (c === "trace") return traceCmd(w, d, a as TraceOptions);
  if (["start", "verify", "close"].includes(c)) {
    conceptGuard(w);
    layoutGuard(w);
    traceGuard(w, d);
    const probs = fidelityProblems(w, d);
    check(!probs.length, "Intent check (spec and plan against what was approved; spec-phase.md \"Intent check\"):\n- " + probs.join("\n- "));
  }
  const sid: string = a.stage ?? "", found = stagesOf(d).get(sid), st = found ?? new Dict();
  if (sid && c !== "plan" && !(c === "accept" && sid === "all")) check(found != null, "Unknown stage");
  if ("quote" in a && c !== "unblock" && c !== "limit") check(strip(a.quote), "User quote required");
  switch (c) {
    case "next": print(dumps(nextActions(w, d), { ascii: false, indent: 2 })); return;
    case "diff": return diff(d);
    case "files": return files(w, d, a.repo);
    case "build-id": {
      if (a.files) return print(product(d).map(([f, h]) => `${h}  ${f}`).join("\n"));
      const id = buildId(w, d), { own, others } = unowned(d);
      if (own.length) eprint(`Changed, and no stage owns it: ${own.join(", ")}. Test results from before that change do not count. Not of this wave? wave scope ${d.at("slug")} <file>… --reason '<why>' before you register the run`);
      if (others.length) eprint(`Changed by another session, and no stage owns it: ${others.join(", ")}. The final run repeats the P0 cases with it; other cases are taken over. One of them depends on it? Declare it first (reopen, plan --inputs)`);
      return print(id);
    }
    case "plan": case "assign":
      check(!d.at("running").includes(sid) && !d.at("verified").has(sid), "Reopen before changing the plan");
      if (c === "plan") planStage(d, sid, a); else assign(st, a);
      validate(d);
      meeting(d);
      break;
    case "mission": return mission(w, d, sid, st, a.owner);
    case "consent":
      check(d.at("destructive"), "No destructive step declared");
      // the plan check must exist; the quote is the standing authorization line (gates.md, Plan check 4)
      if (EDITION === "enterprise") d.set("gates", merged(d.get("gates"), gateCheck(w)));
      d.set("consent", dict({ spec: digest(P(w, "plan")), quote: a.quote, time: now() }));
      break;
    case "approve": case "design-check": approve(w, d, sid, st, a, c === "design-check"); break;
    case "start": start(w, d, sid); meeting(d); break;
    case "retry": if (retry(w, d, sid, a)) return; break;
    case "limit": limitStage(d, sid, st, a, w); break;
    case "unblock": {
      const lead = strip(a.lead ?? ""), led: Dict = d.init("lead_unblocks", new Dict());
      check(strip(a.quote ?? "") || lead, `Say who decided: --lead "<the new approach>" --evidence <diagnosis file in the wave>, or --quote "<the person's words>"`);
      check(d.get("blocked", new Dict()).has(sid), "No retry blocker");
      if (lead) {
        check(auto(d) && !led.has(sid), auto(d) ? `The lead already unblocked ${sid} once (${str(led.get(sid)?.get("approach"))}). ` +
          `This one is the person's: say what was tried and the options, then --quote "<their words>"` : "Manual mode: the person decides (--quote)");
        const f = path.resolve(w, a.evidence ?? "");
        check(a.evidence && !path.relative(w, f).startsWith("..") && isFilled(f), "--lead needs --evidence: a diagnosis in the wave by an agent that did not write the failed fixes");
        led.set(sid, dict({ time: now(), approach: lead, evidence: a.evidence }));
      }
      d.at("blocked").pop(sid);
      const rounds: Dict[] = [...d.get("retries", new Dict()).pop(sid, []), ...d.get("env_retries", new Dict()).pop(sid, [])];
      d.init("past_retries", []).push(...rounds.map((r) => merged(r, dict({ stage: sid }))));
      break;
    }
    case "stage-check": {
      if (a.save) return stageCheckSave(w, sid, a.save, now());
      check(strip(a.env ?? ""), "--env is required (as for wave snapshot)");
      return stageCheck(w, d, sid, buildOf(w, d, sid, st, a), strip(a.run ?? ""), changedFiles(d) === null ? null : diffText(d));
    }
    case "snapshot": case "verify": if (snapshotOrVerify(w, d, sid, st, a, c === "verify")) return; break;
    case "accept": if (sid === "all") acceptAll(w, d, a); else acceptStage(w, d, sid, a.quote); break;
    case "return": case "reopen": returnOrReopen(w, d, sid, st, a); break;
    case "scope": {
      const reason = strip(a.reason);
      check(reason, "Say why the files are unrelated to this wave");
      for (const f of a.files as string[]) {
        check(!isDir(scoped(f)), `${f} is a folder: name the changed files`);
        d.init("scope", new Dict()).set(tidy(f), dict({ hash: fileHash(tidy(f)), reason, time: now() }));
      }
      break;
    }
    case "cost": cost(d, a); break;
    case "miss": d.at("misses").push(dict({ time: now(), category: a.category, quote: a.quote, test: a.test })); break;
    case "released": released(w, d, a); break;
    case "close": close(w, d, a); break;
  }
  persist(w, d, [c, sid, a.quote, a.reason].filter(Boolean).join(" "));
  if (truthy(d.get("closed"))) {
    save(path.join(w, "report.md"), report(w, d));
    copyHome(w);
  }
  print(summary(w, d));
}
