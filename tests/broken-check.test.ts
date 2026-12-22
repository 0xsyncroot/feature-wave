/** A check that cannot run must stop the wave. On Python 3.11 phase-a crashed and `wave check-spec` passed a wave without spec/spec.md. */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { test } from "node:test";
import { has, node, put, type Ran, SKILL, tmp } from "./lib.js";

function wave(): string {
  const root = tmp(), W = path.join(root, ".wave/demo-wave");
  put(path.join(W, "LAYOUT"), "2\n");
  put(path.join(W, "task.md"), "# Task\nRoute: feature-wave · Destructive: no\nFront: yes\nAC-1 ← R-1 | When a user opens the list, the app shall keep the order | P0\n");
  put(path.join(W, "concept/req.md"), "# Req\n- R-1 The list keeps the entry order · source: USER\n");
  put(path.join(W, "plan/plan.md"), "# Plan\n## Verification\n| AC | verify | stage | priority |\n|---|---|---|---|\n| AC-1 | verify: node test.mjs | S1 | P0 |\n"
    + "## Risks\nsecurity: none — list only\nperformance: none — small\n## Change log\n");
  return root;
}
const checkSpec = (skill: string, root: string): Ran => node(path.join(skill, "scripts/wave.mjs"), ["check-spec", "demo-wave"], { cwd: root });

test("a plan without the behaviour spec is refused", () => {
  const r = checkSpec(SKILL, wave());
  assert.equal(r.code, 1, r.out);
  has(r.out, "spec/spec.md is missing");
});

test("a spec check that crashes is a problem, not a pass", () => {
  const skills = path.join(tmp(), "skills");
  fs.cpSync(path.dirname(SKILL), skills, { recursive: true });
  const skill = path.join(skills, "feature-wave");
  put(path.join(skill, "scripts/phase-a.mjs"), "syntax error(\n");
  const r = checkSpec(skill, wave());
  assert.equal(r.code, 1, r.out);
  has(r.out, "the check of spec/spec.md could not run");
  has(r.out, "SyntaxError");
});
