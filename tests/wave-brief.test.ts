/** wave.mjs and brief.mjs: the approved brief, its change during the build, and the gates of the enterprise edition. */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { BRIEF, has, lacks, node, type Ran, WAVE } from "./lib.js";
import { BRIEF_MD, ENT_SKILL, P0_FULL, P0_SHORT, Project, specSha, sub } from "./wave-fixture.js";

const lint = (p: Project): Ran => node(BRIEF, ["lint", p.w.at("task.md"), "--final"], { cwd: p.root.dir });

/** A rule found wrong while building: req.md changes through a new Gate 2, task.md is compiled again, then rebrief. */
test("requirement repair during build", () => {
  const p = new Project(), G2 = "LEAD self-check: decisions.md G-2", BY_DATE = "keep the order by date";
  const rebrief = ["--reason", "order is by date"];
  p.front("yes", G2, { concept: p.concept(["R-1", "R-2"]) });
  has(p.refused("init"), "R-2 of req.md has no acceptance criterion");
  p.front("yes", G2);
  fs.renameSync(p.w.at("prototype.html"), p.w.at("proto.bak")); // skipped prototype: the empty-file fingerprint is no proof
  has(p.refused("init"), "prototype.html not found");
  fs.renameSync(p.w.at("proto.bak"), p.w.at("prototype.html"));
  p.init();
  p.cli("start", "S1");
  p.w.edit("req.md", "keep the order", BY_DATE);
  has(p.refused("start", "S1"), "req.md changed after Gate 2");
  p.front("yes", G2, { concept: p.concept(["R-1"], BY_DATE) });
  has(p.refused("start", "S1"), "wave rebrief");
  has(p.refused("rebrief", ...rebrief), "STATUS is the old approval");
  p.front("yes", "LEAD self-check: decisions.md G-2b", { concept: p.concept(["R-1"], BY_DATE),
    brief: sub(BRIEF_MD, "The items shall preserve order", "The items shall preserve order by date") });
  has(p.refused("rebrief", ...rebrief), "a new Gate 2 record"); // G-2b not in decisions.md
  p.w.write("decisions.md", "G-2 · t1 · LEAD self-check · r1\nG-2b · t2 · LEAD self-check · order by date\n");
  const good = p.w.read("task.md");
  p.w.write("task.md", sub(good, "UI: no · Design: n/a", "UI: yes · Design: provided design/list.png"));
  has(p.refused("rebrief", ...rebrief), "that is a new wave");
  p.w.write("task.md", good);
  has(p.cli("rebrief", ...rebrief), "Criteria changed: AC-1");
  assert.ok(!p.state().running.includes("S1"));
  has(p.refused("start", "S1"), "AC-1 changed at the rebrief but its spec.md row did not");
  p.w.edit("spec.md", "preserve order |", "preserve order by date |");
  p.cli("start", "S1");
  has(p.cli("retro") + p.w.read("retro.md"), "requirement changed during the build");
});

test("rebrief without phase a needs the persons words", () => {
  const p = new Project();
  p.init();
  p.cli("start", "S1");
  p.w.edit("task.md", "The items shall preserve order", "The items shall exist");
  p.w.edit("task.md", 'USER: "test fixture approval"', 'USER: "chỉ cần có là được"');
  p.cli("rebrief", "--reason", "weaker"); // the user's words are in STATUS
  p.w.edit("task.md", "The items shall exist", "The items shall be listed");
  p.w.edit("task.md", 'USER: "chỉ cần có là được"', "LEAD auto: feature-wave");
  has(p.refused("rebrief", "--reason", "lead alone"), "--quote");
});

test("solo destructive phase a needs the users words", () => {
  const p = new Project();
  p.front("yes", "LEAD self-check: decisions.md G-2", { brief: sub(BRIEF_MD, "Destructive: no", "Destructive: yes") });
  has(lint(p).stdout, "destructive work needs the user's own words");
});

test("brief routes: an old Tier field is still read; the automatic approval names the route", () => {
  const p = new Project();
  const check = (text: string): Ran => { p.w.write("task.md", text); return lint(p); };
  const passes = (text: string): void => { const r = check(text); assert.equal(r.code, 0, r.out); };
  const refused = (text: string, why: string): void => { const r = check(text); assert.notEqual(r.code, 0); has(r.out, why); };
  const approvedBy = (text: string, who: string): string => sub(text, 'USER: "test fixture approval"', who);
  const tier = (name: string): string => sub(BRIEF_MD, "feature-wave · Destructive", `feature-wave · Tier: ${name} · Destructive`);
  passes(BRIEF_MD);
  passes(approvedBy(BRIEF_MD, "LEAD auto: feature-wave"));
  passes(approvedBy(tier("M"), "LEAD auto: M")); // a brief written before 5.3
  refused(tier("XL"), "drop the Tier field");
  refused(approvedBy(BRIEF_MD, "LEAD auto: M"), "LEAD auto: feature-wave");
  refused(sub(BRIEF_MD, "Route: feature-wave · Destructive: no", "Route: feature-wave"), "missing 'Route: … · Destructive: …' line");
});

test("enterprise gate3: a stage starts only on an approved plan check of this spec", () => {
  const p = new Project();
  p.useEnterprise();
  p.front("no", "LEAD auto: feature-wave"); // the enterprise brief check asks for a Front line
  p.w.write("spec.md", "# Spec\n## Change log — time · change · why\n");
  p.specAc();
  p.cli("init"); // the plan check comes after init: it reviews the registered stage plan
  has(p.refused("check-spec"), "no stage plan registered");
  p.cli("plan", "S1", "--ac", "AC-1");
  p.cli("assign", "S1", "b-api", "items.py");
  has(p.refused("start", "S1"), "plan check");
  p.w.mkdir("review");
  p.w.write("review/plan-r1.md", "# Plan review\n## Verdict: APPROVE\n");
  p.w.write("GATES.md", "| Plan check | approved | solution-architect | review/plan-r1.md | 2026-12-19 |\n");
  const out = p.cli("check-spec");
  has(out, "Spec check: PASS");
  has(p.refused("start", "S1"), "Spec: <sha256>"); // the plan review must name the spec it approved
  p.w.write("review/plan-r1.md", `# Plan review\nSpec: ${specSha(out)}\n## Verdict: APPROVE\n`);
  p.w.append("spec.md", "AC-1 note: changed after the plan review\n");
  has(p.refused("start", "S1"), "changed after the plan check");
  p.w.append("spec.md", "2026-12-19 · note on AC-1 · clarified wording · AC-1\n");
  p.cli("start", "S1");
  assert.equal(p.state().gates.evidence, "review/plan-r1.md");
});

test("enterprise spec drift after start and fast", () => {
  const p = new Project();
  p.enterprise();
  p.cli("init", "--fast", "items.py");
  p.cli("start", "S1"); // 5.3: the fast lane registers S1; the lead starts it after the test cases
  p.w.append("spec.md", "AC-1 note: changed after the plan review\n");
  p.buildNotes();
  has(p.p0(false, P0_SHORT), "changed after the plan check");
  p.w.append("spec.md", "2026-12-20 · note on AC-1 · clarified · AC-1\n");
  p.p0(true, sub(P0_FULL, "Order kept 2,1", "Order kept"));
  p.w.append("spec.md", "AC-1 second note, no log line\n");
  has(p.refused("close"), "no new Change log line");
});

test("enterprise po in session without intents repo", () => {
  const p = new Project();
  p.enterprise();
  p.front("yes", "LEAD auto: feature-wave");
  has(p.refused("init", "--manual"), "PO <name> in session"); // the agent never approves Phase A itself
  p.front("yes", 'PO Hiep in session: "duyệt, làm tiếp"');
  p.cli("init", "--manual"); // no intents repo: the PO's own reply in the session, recorded verbatim, is accepted
});

test("enterprise po link and destructive", () => {
  const p = new Project();
  p.enterprise();
  p.front("yes", "PO Lan merge https://example.org/acme/app/pull/7");
  p.cli("init", "--manual"); // a PO merge given as a PR link (gates.md) is accepted
  fs.rmSync(p.w.dir, { recursive: true });
  p.w.mkdir("");
  p.w.write("raw.md", "Preserve item order");
  p.enterprise();
  p.front("no", "LEAD auto: feature-wave", { brief: sub(BRIEF_MD, "Destructive: no", "Destructive: yes") });
  p.cli("init"); // destructive steps are authorized per step (wave consent), not by a verbatim brief quote
  p.cli("plan", "S1", "--ac", "AC-1");
  p.cli("assign", "S1", "b-api", "items.py");
  has(p.refused("start", "S1"), "destructive consent");
});

const entLint = (p: Project): Ran => node(path.join(ENT_SKILL, "../task-brief/scripts/brief.mjs"), ["lint", p.w.at("task.md"), "--final"], { cwd: p.root.dir });

/** Direct work (task-brief/direct.md): four sections are the whole record, also for a change on a screen. */
const DIRECT = `# Task brief
STATUS: APPROVED (2026-12-01T08:00:00Z, LEAD auto: direct)
Route: direct · Destructive: no
UI: yes · Design: system src/ui
Front: no
Origin: user · Run: real
## Goal
Find an order by name.
## Asks
| A1 | "Preserve item order" | Search box on the order list screen | AC-1 |
## Current state
- The list has no search: items.py:1
## Acceptance criteria
AC-1 | When a name is typed on the order list screen, the list shall show the orders of that name only | verify: type "Lan" on the running program | P0
`;

test("direct work needs four sections, also on a screen", () => {
  const p = new Project();
  p.w.write("task.md", DIRECT);
  const solo = lint(p);
  assert.equal(solo.code, 0, solo.out);
  has(solo.out, "no '## Plan'"); // no spec, always a plan
  p.w.write("task.md", DIRECT + "## Plan\n- A box above the list in items.py:1, filters the rows already read; the list itself stays\n");
  assert.ok(!lint(p).out.includes("no '## Plan'"));
  p.w.write("task.md", sub(DIRECT, "Route: direct", "Route: feature-wave"));
  has(lint(p).out, "missing section '## Keep working'");
});

test("the size of a feature is counted, not left as the template has it", () => {
  const p = new Project(), at = (size: string): string => { p.w.write("task.md", sub(DIRECT, "Front: no", `Front: no\n${size}`)); return lint(p).out; };
  has(at(""), "no 'Size:' line");
  has(at("Size: adds <new screens> · changes <flows>"), "no 'Size:' line");
  lacks(at("Size: adds 1 box · changes 0 flows · reaches 1 screen · wrong: nobody loses anything → deep: none"), "no 'Size:' line");
});

test("list --open names light work that was cut short, until it is handed over", () => {
  const p = new Project(), open = (): string => node(WAVE, ["list", "--open"], { cwd: p.root.dir }).stdout;
  p.w.write("task.md", DIRECT);
  lacks(open(), "check-wave"); // nobody has begun to build
  const begun = DIRECT + "\nChanged so far: `items.py`\n";
  p.w.write("task.md", begun);
  has(open(), "check-wave · light work, not handed over");
  p.w.write("task.md", sub(begun, "Route: direct", "Done: 2026-12-24T10:00:00Z\nRoute: direct"));
  lacks(open(), "check-wave");
});

test("enterprise: a changed value with nothing left to decide carries the PO's yes without Phase A", () => {
  const p = new Project();
  p.enterprise();
  p.front("no", "LEAD auto: feature-wave");
  p.w.edit("task.md", "LEAD auto: feature-wave", 'PO Lan in session: "đúng rồi, làm đi"');
  assert.equal(entLint(p).code, 0, entLint(p).out);
});

test("enterprise direct work: a hint when no PO said yes, never a refusal", () => {
  const p = new Project();
  p.enterprise();
  p.w.write("task.md", DIRECT);
  const none = entLint(p);
  assert.equal(none.code, 0, none.out);
  has(none.out, "direct work without a PO's yes");
  p.w.write("task.md", sub(DIRECT, "LEAD auto: direct", 'PO Lan in session: "ok, đúng rồi"'));
  assert.ok(!entLint(p).out.includes("without a PO's yes"));
});
