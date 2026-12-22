/** Faults the Python release of qa had, found while the scripts moved to TypeScript. */
import * as assert from "node:assert/strict";
import * as path from "node:path";
import { test } from "node:test";
import { has, lacks, node, put, QA, read, run, tmp } from "./lib.js";

const BASIS = `slug: orders
wave: null
feature: Orders
basis:
- {id: AC-1, kind: ac, text: Order, priority: P1, negative: "n/a: fixture"}
cases:
`;
const CASE = (id: string, extra: string, type = "type: functional, "): string =>
  `- {id: ${id}, title: Order ${id}, covers: [AC-1], ${type}priority: P1, surface: web, steps: [Open ${id}], expected: ["ui: order 2,1"], automation: "manual: fixture", status: ready${extra}}\n`;

function project(cases: string): { root: string; lint: () => ReturnType<typeof node>; map: string } {
  const root = tmp();
  run("git", ["init", "-q"], { cwd: root });
  assert.equal(node(QA, ["init", "orders"], { cwd: root }).code, 0);
  put(path.join(root, ".qa/orders/testcases.yml"), BASIS + cases);
  return { root, lint: () => node(QA, ["lint", "orders"], { cwd: root }), map: path.join(root, ".qa/orders/testcases.md") };
}

test("lint accepts a date in a case's data", () => {
  const p = project(CASE("TC-W-001", ", data: {from: 2026-01-02}")), r = p.lint();
  assert.equal(r.stderr, "");
  has(r.stdout, "coverage: 1/1");
  has(read(p.map), "2026-01-02");
});

test("lint reports a case without a type beside a typed one", () => {
  const r = project(CASE("TC-W-001", "") + CASE("TC-W-002", "", "")).lint();
  assert.equal(r.stderr, "");
  assert.equal(r.code, 1);
  has(r.stdout, "ERROR TC-W-002");
  has(r.stdout, "type");
});

test("data with number and text keys leaves a full testcases.md", () => {
  const p = project(CASE("TC-W-001", ", data: {1: one, b: two}")), r = p.lint();
  assert.equal(r.stderr, "");
  has(read(p.map), "TC-W-001");
});

test("init keeps the last line of .git/info/exclude whole", () => {
  const root = tmp();
  run("git", ["init", "-q"], { cwd: root });
  const ex = put(path.join(root, ".git/info/exclude"), "*.log\n/build");
  assert.equal(node(QA, ["init", "orders"], { cwd: root }).code, 0);
  assert.equal(read(ex), "*.log\n/build\n/.qa/\n");
  lacks(node(QA, ["init", "other"], { cwd: root }).stdout, "exclude");
});
