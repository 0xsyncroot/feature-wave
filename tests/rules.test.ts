/** Rules written in the project's documents: who may loosen one, and what the reviewers see of it. */
import { test } from "node:test";
import * as path from "node:path";
import { has, lacks, read } from "./lib.js";
import { gitIn, type Json, Project } from "./wave-fixture.js";

const API = "# API\nSame key, same body: the first answer again.\nSame key, other body: 422.\nAmounts are whole cents.\n";
const HEAD = "| Rule | Source | How |\n|---|---|---|\n";
/** A planned wave in a git project; `files` belong to the stage, `row` is its row about the contract. */
function planned(files: string[], row = "| first answer again | docs/api.md:2 | the key is stored |", more: Record<string, string> = {}): Project {
  const p = new Project();
  p.root.mkdir("docs");
  p.root.write("docs/api.md", API);
  for (const [f, text] of Object.entries(more)) p.root.write(f, text);
  p.root.write(".gitignore", ".wave/\n.qa/\n");
  p.git("init", "-q"); p.git("add", "."); p.git("commit", "-qm", "base");
  p.cli("init");
  p.specAc();
  p.w.write("spec.md", p.w.read("spec.md").replace("## Stages", `${HEAD}${row}\n## Stages`));
  p.w.append("spec.md", "\n## Decisions\n| D-1 | LEAD | CHANGED: not a rule row |\n");
  p.cli("plan", "S1", "--ac", "AC-1");
  p.cli("assign", "S1", "b-api", ...files);
  return p;
}
const row = (how: string): string => `| first answer again | docs/api.md:2 | ${how} |`;

test("a written rule is loosened only by somebody who may", () => {
  for (const how of ["CHANGED: a 409 is judged anew", "**CHANGED:** a 409 is judged anew · source LEAD", "changed: a 409 is judged anew · A9", 'CHANGED: a 409 is judged anew · USER ""']) {
    const out = planned(["items.py", "docs/api.md"], row(how)).refused("check-spec");
    has(out, "- CRITICAL · the written rule \"first answer again\" (docs/api.md:2) is marked CHANGED");
    has(out, "a LEAD decision cannot loosen a written rule");
  }
  for (const how of ["CHANGED: a 409 is judged anew · A1", "CHANGED: a 409 is judged anew · AC-1", 'CHANGED: a 409 is judged anew · USER (2026-12-23) "a 409 may be tried again"', "changed in the same stage", "honoured; 409 unchanged: stored"]) {
    has(planned(["items.py", "docs/api.md"], row(how)).cli("check-spec"), "Spec check: PASS");
  }
});

test("the plan is told that it writes in a document of rules, and nothing more", () => {
  const p = planned(["items.py", "docs/api.md"]), out = p.cli("check-spec");
  has(out, "Note: this wave changes docs/api.md (S1)");
  has(out, "Spec check: PASS");
  lacks(planned(["items.py"]).cli("check-spec"), "Note:"); // cited, not written
  lacks(planned(["items.py", "docs/api.md"], "| order | items.py:1 | kept |").cli("check-spec"), "Note:"); // written, not cited; code is no document
  lacks(planned(["items.py", "docs/api.md"], row("CHANGED: judged anew · A1")).cli("check-spec"), "Note:"); // said already
  const own = planned(["items.py", "CLAUDE.md"]); // rules of the project, cited or not
  has(own.cli("check-spec"), "changes CLAUDE.md (S1)");
});

test("a changed rule brings the plan check", () => {
  const p = planned(["items.py"], row("CHANGED: judged anew · A1"));
  p.autoQa = false;
  has(p.refused("start", "S1"), "Plan check needed (a written rule changes: docs/api.md:2)");
  const plain = planned(["items.py"]);
  plain.autoQa = false;
  plain.cli("start", "S1");
});

/** The missions of the stage check, in the order of the call. */
function missions(p: Project): string[] {
  const { args } = JSON.parse(p.cli("stage-check", "S1", "--env", "runtime-v1", "--run", "python3 items.py")) as Json;
  return [...args.jobs.map((j: Json) => j.prompt), args.challenge].map((x: string) => read(/Your mission is in (.+?\.md)\. /.exec(x)![1]!));
}
test("the reviewers see each line of such a document that is gone, reworded or new", () => {
  const p = planned(["items.py", "docs/api.md"]);
  p.root.write("notes.md", "Not a document of rules\n");
  p.cli("start", "S1");
  for (const m of missions(p)) lacks(m, "documents that hold rules");
  p.root.write("docs/api.md", "# API\n\nAmounts are whole cents.\nSame key, same body: the first answer again, except after a 409.\n  Same key, other body: 422.\nRefunds: see below.\n");
  for (const m of missions(p)) {
    has(m, "Lines this wave changed in documents that hold rules of the project:\ndocs/api.md\n  gone: Same key, same body: the first answer again.\n  new: Same key, same body: the first answer again, except after a 409.\n  new: Refunds: see below.\n");
    has(m, "Nobody allowed it: P1");
    for (const same of ["gone: Same key, other", "gone: Amounts", "notes.md"]) lacks(m, same); // moved and indented lines are the same rule
  }
  p.root.write("docs/api.md", "# API\n" + Array.from({ length: 40 }, (_, i) => `Rule ${i}\n`).join(""));
  has(missions(p)[0]!, "and 10 more lines new: see the change");
  p.root.rm("docs/api.md"); // a deleted document takes its rules with it
  has(missions(p)[0]!, "gone: Amounts are whole cents.");
});

test("a project rule file counts without being cited; a new one, and a wave without git, do not", () => {
  const p = planned(["items.py"], undefined, { "CLAUDE.md": "- Never call the provider in a test\n" });
  p.cli("start", "S1");
  p.root.write("AGENTS.md", "- Never sort the items\n");
  for (const m of missions(p)) lacks(m, "documents that hold rules");
  p.root.write("CLAUDE.md", "- Avoid calling the provider in a test\n");
  has(missions(p)[0]!, "CLAUDE.md\n  gone: - Never call the provider in a test\n  new: - Avoid calling the provider in a test\nFor each");
  const plain = new Project();
  plain.init();
  plain.cli("start", "S1");
  for (const m of missions(plain)) lacks(m, "documents that hold rules");
});

test("a second section of rules is read too", () => {
  const p = planned(["items.py"]);
  p.w.append("spec.md", `\n## Project rules check\n${HEAD}${row("CHANGED: judged anew")}\n`);
  has(p.refused("check-spec"), "is marked CHANGED");
});

test("a wave over several repos: the document of a repo is found, cited with or without the repo's name", () => {
  for (const cited of ["api/docs/api.md:2", "docs/api.md:2"]) {
    const p = new Project();
    for (const n of ["api", "web"]) {
      p.root.mkdir(`${n}/docs`);
      p.root.write(`${n}/app.py`, "x = 1\n");
      p.root.write(`${n}/docs/api.md`, API);
      const at = path.join(p.root.dir, n);
      gitIn(at, "init", "-q"); gitIn(at, "add", "."); gitIn(at, "commit", "-qm", "base");
    }
    p.cli("init");
    p.specAc();
    p.w.write("spec.md", p.w.read("spec.md").replace("## Stages", `${HEAD}| first answer again | ${cited} | stored |\n## Stages`));
    p.cli("plan", "S1", "--ac", "AC-1");
    p.cli("assign", "S1", "b-api", "api/app.py", "api/docs/api.md");
    has(p.cli("check-spec"), "Note: this wave changes api/docs/api.md (S1)");
    p.cli("start", "S1");
    p.root.write("api/docs/api.md", API.replace("again.", "again, except after a 409."));
    has(missions(p)[0]!, "documents that hold rules of the project:\napi/docs/api.md\n  gone: Same key, same body: the first answer again.\n  new: Same key, same body: the first answer again, except after a 409.\nFor each");
  }
});
