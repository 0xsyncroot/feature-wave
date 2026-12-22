/** wave.mjs: screens, approved design and the independent design review. */
import * as assert from "node:assert/strict";
import { test } from "node:test";
import { has } from "./lib.js";
import { BRIEF_MD, png, Project, sub } from "./wave-fixture.js";

/** The reference image and the description of one screen. */
function screen(p: Project, name: string, text: string): void {
  p.root.mkdir("design/ref");
  p.root.mkdir("design/screens");
  p.root.write(`design/ref/${name}-390.png`, png());
  p.root.write(`design/screens/${name}.md`, text);
}

test("review verdict", () => {
  const p = new Project();
  p.init();
  p.cli("plan", "S1", "--ac", "AC-1", "--screens", "orders-390", "--design-review");
  p.cli("assign", "S1", "front", "orders.ts", "--role", "frontend-engineer");
  screen(p, "orders", "fixture");
  p.refused("approve", "S1", "--quote", "test");
  const approve = ["S1", "--quote", "test", "--review", "review/design.md"];
  p.w.write("review/design.md", "Verdict: PASS\nVerdict: REVISE");
  p.refused("approve", ...approve);
  p.w.write("review/design.md", "Verdict: PASS");
  p.cli("approve", ...approve);
  p.cli("start", "S1");
  assert.equal(JSON.parse(p.cli("mission", "S1", "front")).subagent_type, "frontend-engineer");
  p.w.write("review/design.md", "Verdict: REVISE");
  p.refused("mission", "S1", "front");
});

test("ui: approval, the pilot stage first, a compare image, and a changed design", () => {
  const p = new Project();
  p.w.write("task.md", sub(BRIEF_MD, "UI: no · Design: n/a", "UI: yes · Design: needed"));
  p.init();
  p.specAc("AC-2");
  p.cli("plan", "S1", "--ac", "AC-1", "--screens", "list-390", "--pilot");
  p.cli("assign", "S1", "lead", "items.py");
  p.cli("plan", "S2", "--ac", "AC-2", "--screens", "detail-390");
  p.cli("assign", "S2", "lead", "detail.py");
  p.refused("start", "S1");
  for (const name of ["list", "detail"]) screen(p, name, "Fixture");
  p.refused("approve", "S1", "--quote", "fixture");
  p.w.write("review/design", "Verdict: PASS");
  p.cli("approve", "S1", "--review", "review/design", "--quote", "fixture");
  p.cli("approve", "S2", "--quote", "fixture");
  p.cli("start", "S1");
  p.refused("start", "S2");
  p.proof(false);
  p.w.mkdir("compare/S1");
  p.w.write("compare/S1/list-390.png", png());
  p.proof();
  p.cli("return", "S1", "--quote", "fixture code issue");
  p.cli("start", "S1");
  p.proof();
  p.accept();
  p.cli("start", "S2");
  p.cli("reopen", "S1", "--reason", "new design");
  p.root.write("design/screens/list.md", "new state");
  p.refused("start", "S1");
  p.refused("start", "S2");
});

test("auto ui pass and drift", () => {
  const p = new Project();
  p.autoBrief("system tokens.css");
  p.root.write("tokens.css", "body {}");
  p.init();
  p.cli("plan", "S1", "--ac", "AC-1", "--screens", "list-390", "--pilot", "--inputs", "tokens.css");
  p.cli("assign", "S1", "front", "items.py");
  screen(p, "list", "fixture");
  p.w.write("review/ux.md", "Verdict: REVISE");
  p.refused("design-check", "S1", "--review", "review/ux.md");
  p.w.write("review/ux.md", "Verdict: PASS");
  p.cli("design-check", "S1", "--review", "review/ux.md");
  assert.equal(p.state().approved.S1.quote, null);
  p.cli("start", "S1");
  p.w.mkdir("compare/S1");
  p.w.write("compare/S1/list-390.png", png());
  p.proof();
  p.root.write("tokens.css", "a {}");
  p.refused("build-id");
  has(p.cli("next"), "stale");
});

test("new direction requires user", () => {
  const p = new Project();
  p.autoBrief("needed");
  p.init();
  p.cli("plan", "S1", "--ac", "AC-1", "--screens", "list-390", "--pilot");
  p.w.write("review/ux.md", "Verdict: PASS");
  has(p.refused("design-check", "S1", "--review", "review/ux.md"), "requires user");
});
