/** The linked acceptance testing: its cases, its runs and what they say about this build. */
import * as path from "node:path";
import { cut, str } from "../lib/py.js";
import { check, QA, ROOT, script, tiered, v2 } from "./base.js";
import { ChildFailed, Dict, errText, glob, isDir, isFile, loads, nameOf, read, Refusal, truthy } from "./values.js";

/** QA dirs linked to the wave: a registered run names it (run.json), or its testcases.yml does (as the qa script parses it). */
export function qaSlugs(slug: string): string[] {
  const out: string[] = [];
  for (const q of glob(path.join(ROOT, ".qa"), "*").filter(isDir)) {
    const cases = path.join(q, "testcases.yml"), name = nameOf(q);
    const linked = glob(path.join(q, "runs"), "*").map((r) => path.join(r, "run.json")).filter(isFile).some((m) => {
      try { return loads(read(m)).get("wave") === slug; }
      catch (e) { if (e instanceof Refusal) return true; throw e; } // unreadable registration: treat as linked, qa status will say what is wrong
    });
    if (linked) check(isFile(cases), `QA ${name} has runs registered for this wave but no testcases.yml: restore it`);
    // the wave: field as the qa script parses it (YAML or JSON)
    if (linked || (isFile(cases) && read(cases).includes(slug) && (qaStatus(name).get("linked_waves", []) as string[]).includes(slug))) out.push(name);
  }
  return out;
}

const CACHE = new Map<string, Dict>();
export function qaStatus(slug: string, upto: string | null = null): Dict {
  const key = JSON.stringify([slug, upto]), hit = CACHE.get(key);
  if (hit) return hit;
  try {
    const st: Dict = loads(script(QA, "--root", ROOT, "status", slug, "--json", ...(upto ? ["--upto", upto] : [])));
    CACHE.set(key, st);
    return st;
  } catch (e) {
    if (e instanceof ChildFailed) throw new Refusal(`qa.mjs status ${slug} failed: ${e.stdout || e.stderr || e.message}`);
    if (e instanceof Refusal) throw new Refusal(`qa.mjs status ${slug} failed: ${e.message}`);
    throw e;
  }
}
export const runsOf = (q: string): Dict[] => qaStatus(q).get("run_info", []);

/** (qa, run) of failing QA runs registered for a build of this wave: each is a defect the build repaired. */
export function qaFailures(d: Dict): [string, string][] {
  if (!v2(d)) return [];
  return qaSlugs(d.at("slug")).flatMap((q) => {
    let info: Dict[];
    try { info = runsOf(q); } catch (e) { if (e instanceof Refusal) return []; throw e; }
    return info.filter((r) => truthy(r.get("fail")) && truthy(r.get("registered")) && truthy(r.get("build"))).map((r): [string, string] => [q, r.at("run")]);
  });
}

/** Test cases of the linked QA that this environment could not run, each with what is missing. */
export const notRunHere = (d: Dict): Dict[] => (v2(d) ? qaSlugs(d.at("slug")).flatMap((q) => qaStatus(q).get("cannot_run", []) as Dict[]) : []);

/** Of the cases that were open at close, those that still never ran on this build. */
export const stillNotRun = (d: Dict): Dict[] => (truthy(d.get("not_run")) ? notRunHere(d) : []);

/** Linked QA runs after the delivered build's run that failed (a smoke or retest after close found a problem). */
export function qaFailedSince(d: Dict): string[] {
  const build = d.get("build_id");
  if (!v2(d) || !truthy(build)) return [];
  return qaSlugs(d.at("slug")).flatMap((q) => {
    const info = runsOf(q);
    return info.slice(info.findLastIndex((r) => r.at("build") === build) + 1)
      .filter((r) => truthy(r.at("fail")) && (r.at("build") === null || r.at("build") === build)).map((r) => `${q} ${r.at("run")}`);
  });
}

/** The design is finished: lint is clean for ready cases, so every basis item has one. */
export const casesReady = (g: Dict): boolean => truthy(g.get("ready_cases")) && !truthy(g.get("lint_errors"));

/**
 * The linked QA whose test cases are designed, lint clean and mapped (testcases.md from this testcases.yml), else a
 * reason. 5.3: designed from the plan while the build runs; `wave verify` needs it. A review of the cases is asked for
 * by whoever wants one; one that says REVISE holds until the cases change.
 */
export function qaDesign(d: Dict): { qa: string; why: null } | { qa: null; why: string } {
  const slug: string = d.at("slug");
  let qs: string[];
  try { qs = qaSlugs(slug); } catch (e) { if (e instanceof Refusal) return { qa: null, why: e.message }; throw e; }
  if (!qs.length) {
    return { qa: null, why: `no test cases: qa.mjs init ${slug} --wave ${slug}, then design (test-engineer), ` +
      "qa.mjs lint (acceptance-testing T0–T1)" };
  }
  const why: string[] = [];
  for (const q of qs) {
    let g: Dict;
    try { g = qaStatus(q).get("design") ?? new Dict(); }
    catch (e) { if (e instanceof Refusal) { why.push(cut(errText(e), 0, 120)); continue; } throw e; }
    const map = g.get("map", "current"), open = truthy(g.get("review_open"));
    if (casesReady(g) && !open && map === "current") return { qa: q, why: null };
    why.push(`${q}: ${str(g.get("ready_cases", 0))} ready case(s), lint errors ${str(g.get("lint_errors", "?"))}` +
      (open ? `, reviews/${str(g.get("review"))} says REVISE on these cases: repair what it found, then qa.mjs lint ${q}` : "") +
      (map !== "current" ? `, testcases.md ${map} (qa.mjs lint ${q} writes it)` : ""));
  }
  return { qa: null, why: "test cases not ready: " + why.join("; ") };
}

export function qaPhase(d: Dict): string {
  if (tiered(d)) return "–";
  const { qa } = qaDesign(d);
  return qa ? `✓ ${qa}` : "✗";
}

/** 5.3: the stage's P0 test cases (`stage: Sn`, priority P0, ready) have passed in a collected QA run (the stage smoke). */
export function smokeCheck(d: Dict, sid: string): string[] {
  if (tiered(d) || d.get("rules", 1) < 3) return [];
  const { qa: q, why } = qaDesign(d);
  if (!q) return [`test cases not ready for the stage smoke: ${why}`];
  const sm: Dict = qaStatus(q).get("stages")?.get(sid) ?? new Dict(), p0: string[] = sm.get("p0") ?? [], pass: string[] = sm.get("pass", []);
  if (!p0.length) return [`no ready P0 test case with \`stage: ${sid}\` in .qa/${q}/testcases.yml: the stage smoke has nothing to run`];
  const off = sm.get("cannot_run", []) as string[], miss = p0.filter((t) => !pass.includes(t) && !off.includes(t));
  if (off.length && !truthy((d.at("stages").get(sid) as Dict | null)?.get("limit"))) {
    return [`this environment cannot run ${off.join(", ")}: try to repair it first, then record it once and go on: ` +
      `wave limit ${d.at("slug")} ${sid} --level 2 --tried "<what you tried and saw>" --needs "<what is missing>" --evidence <log>`];
  }
  return miss.length
    ? [`stage smoke: P0 test case(s) of ${sid} not passing in the latest collected run: ${miss.slice(0, 8).join(", ")} ` +
      `(qa.mjs select ${q} --stage ${sid}, qa.mjs start, run, qa.mjs collect)`]
    : [];
}
