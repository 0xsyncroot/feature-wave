/**
 * 5.3 checks taken from Spec Kit: the coverage scan in discovery.md (lint discovery), and after Gate 2 the behaviour spec
 * spec/spec.md with its requirement checklist (lint spec). req.md and the prototype keep the Phase A form agreed before 5.3.
 * The new checks apply only to waves with a LAYOUT file holding 2; older waves get no new errors.
 */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { has, lacks, node, PHASE_A, put, read, tmp } from "./lib.js";

type PhaseA = typeof import("../src/phase-a.js");
let loads = 0;
/** The shipped module, loaded anew each time: WARNINGS starts empty. (src/phase-a.ts itself needs layout.json beside it, as in a payload.) */
const phaseA = async (): Promise<PhaseA> => await import(`${pathToFileURL(PHASE_A).href}?${++loads}`) as PhaseA;

const RAW = "Help a first-time user import their payroll spreadsheet.\n";
const CATEGORIES = ["Functional scope & behaviour", "Domain & data model", "Interaction & UX flow", "Non-functional",
  "Integration & external dependencies", "Edge cases & failure handling", "Constraints & tradeoffs",
  "Terminology & consistency", "Completion signals", "Misc / placeholders"];

/** The coverage table; `overrides` replaces a row by its number, "" drops it. */
function coverage(overrides: Record<number, string> = {}): string {
  const rows = CATEGORIES.map((c, i) => overrides[i + 1] ?? `| ${i + 1} | ${c} | Clear | https://help.example/import | — |`);
  return `## Coverage\n| # | Category | Rating | Evidence | Next |\n|---|---|---|---|---|\n${rows.filter(Boolean).join("\n")}\n`;
}

const QUESTIONS = `## Questions to the sources
| ID | Question, as asked | Source | Answer |
|---|---|---|---|
| Q-1 | To import a payroll sheet, from the file to the paid list, what has to be done and by whom? | wiki/ | answers/q-1.md |
| Q-2 | What did customers ask before about importing sheets, and what became of it? | wiki/ | n/a: no source keeps requests |
`;

const discovery = (cov: string): string => `# Discovery: x
Pack: none · Help sites searched: help.example

## Person and moment
- Who: a first-time user · Moment: first use · Source: raw.md:1

## Attach candidates
| ID | Where | System · owner | Fits | Already does | Source |
|---|---|---|---|---|---|
| C-1 | Welcome checklist | app · us | yes | lists setup steps | https://help.example/start |

Only candidate: the import lives only in the welcome checklist

${QUESTIONS}
${cov}
## Unknown log
- U-1 · Which sheets? · 1 request: not said · 2 code: importer.py · 3 web: "import payroll" → https://help.example/import · 4 app: n/a: no login · 5 decisions/pack: none → open
`;

const SPEC = `# Concept & requirement: import
Status: draft
Built from: intent.md 000000000000

## Quy tắc (EARS) và kịch bản
- R-1 · When a sheet is dropped, the system shall list its rows. · nguồn: raw.md:1
  - Kịch bản: Cho một tệp 3 dòng, khi thả tệp, thì bảng hiện 3 dòng
`;

const CHECKLIST_OK = `# Requirement checklist: import
## Completeness
- [x] CHK-01 · Is the behaviour for a dropped sheet described? [Completeness] [spec.md:6] → yes: spec.md:6
- [x] CHK-02 · Is every vague word given a number? [Clarity] [spec.md:7] → yes
- [ ] CHK-03 · Are privacy expectations stated? [Non-functional] [Gap] → open: no source says what may be stored
- [x] CHK-04 · Do the rules use one term per thing? [Consistency] [spec.md:6] → yes
- [x] CHK-05 · Is the empty sheet covered by a scenario? [Edge case] → yes: added
`;

const REQ = `# Concept & requirement: import
Status: approved at Gate 2
Built from: intent.md 000000000000

## Quy tắc (EARS)
- R-1 · When a sheet is dropped, the system shall list its rows. · nguồn: raw.md:1
- R-2 · If a sheet has more than 500 rows, then the system shall refuse it. · nguồn: raw.md:1
`;

/** An empty wave folder; `file` writes in it, `lint` runs the shipped CLI, checks its exit code and gives its stdout. */
function emptyWave() {
  const I = path.join(tmp(), "wave");
  fs.mkdirSync(I);
  return {
    I,
    file: (rel: string, text: string): string => put(path.join(I, rel), text),
    lint: (kind: string, pass = true): string => {
      const r = node(PHASE_A, ["lint", kind, I]);
      assert.equal(r.code === 0, pass, r.out);
      return r.stdout;
    },
  };
}
/** The same in the 5.3 layout. */
function wave() {
  const w = emptyWave();
  w.file("LAYOUT", "2\n");
  for (const d of ["intent/answers", "spec/checklists", "evidence/review"]) fs.mkdirSync(path.join(w.I, d), { recursive: true });
  w.file("intent/answers/q-1.md", "1. Drop the sheet (wiki/import.md:4)\n");
  w.file("intent/raw.md", RAW);
  return w;
}

describe("coverage of discovery.md", () => {
  function covered(cov: string) {
    const w = wave(), f = w.file("intent/discovery.md", discovery(cov));
    return { ...w, f };
  }

  /** Q-1 is asked whole, by an agent whose answer is on disk; a keyword, a missing answer or no section is refused. */
  test("questions to the sources", () => {
    const w = covered(coverage());
    w.lint("discovery");
    const good = read(w.f), q1 = good.split("\n").find((l) => l.startsWith("| Q-1"))!;
    for (const [bad, want] of [
      [good.replaceAll(QUESTIONS, ""), "Questions to the sources: section missing"],
      [good.replaceAll(q1 + "\n", ""), "Q-1 (how the whole job is done today) is missing"],
      [good.replaceAll(q1, "| Q-1 | import payroll sheet | wiki/ | answers/q-1.md |"), "Q-1: write the whole question"],
      [good.replaceAll("answers/q-1.md", "answers/q-9.md"), "Q-1: no answer file in intent/answers/"],
      [good.replaceAll("n/a: no source keeps requests", "n/a: <reason>"), "Q-2: no answer file"],
    ] as const) {
      put(w.f, bad);
      has(w.lint("discovery", false), want);
    }
  });

  test("an old wave needs no coverage table", () => {
    const w = emptyWave();
    w.file("raw.md", RAW);
    w.file("discovery.md", discovery(""));
    lacks(w.lint("discovery"), "Coverage");
  });

  test("a new wave needs the table", () => {
    has(covered("").lint("discovery", false), "Coverage: section missing");
  });

  test("a full table passes", () => {
    covered(coverage({
      2: "| 2 | Domain & data model | Partial | importer.py:12 | question: U-1 |",
      6: "| 6 | Edge cases & failure handling | Missing | searched help.example for errors | research: app, the error screen |",
    })).lint("discovery");
  });

  /** Ask the person only after the search: the code rung names what was searched, the web rung the queries and what they found. */
  test("a question needs proof of research", async (t) => {
    const code = "2 code: importer.py ·", web = '3 web: "import payroll" → https://help.example/import ·';
    const cov = coverage({ 2: "| 2 | Domain & data model | Partial | importer.py:12 | question: U-1 |" });
    for (const [bad, why] of [["2 code: importer.py ·", null], ["2 code: looked around ·", "rung 2 (code)"],
      ["3 web: searched the docs ·", "rung 3 (web)"], ['3 web: "import payroll" ·', "rung 3 (web)"]] as const) {
      await t.test(bad, () => {
        const w = covered(cov);
        put(w.f, read(w.f).replaceAll(bad.startsWith("2") ? code : web, bad));
        if (why) has(w.lint("discovery", false), why);
        else w.lint("discovery");
      });
    }
    await t.test("an open point that nobody answered is a hint", () => {
      const w = covered(cov);
      has(w.lint("discovery"), "U-1 is still open: give it your own best answer first");
      put(w.f, read(w.f).replaceAll("none → open", "none → assumption: every sheet, because the export writes them all"));
      lacks(w.lint("discovery"), "is still open");
      lacks(w.lint("discovery"), "Silence points to nothing");
    });
    await t.test("an assumption that rests on silence is a hint", () => {
      for (const why of ["because the request names no limit", "because nobody has set one", "vì chị chưa nêu mức nào", "because lời yêu cầu cho chuyển mà không nêu mức, thêm sau dễ"]) {
        const w = covered(cov);
        put(w.f, read(w.f).replaceAll("none → open", `none → assumption: no limit, ${why}`));
        has(w.lint("discovery"), "U-1: the reason given is that nobody said anything. Silence points to nothing");
      }
    });
    await t.test("an assumption that names what speaks against it is a hint", () => {
      const said = (end: string): string => { const w = covered(cov); put(w.f, read(w.f).replaceAll("none → open", `none → assumption: the holder goes first, ${end}`)); return w.lint("discovery"); };
      for (const end of ["because decision 2 says so · against: decision 1 promises 24 hours", "vì chị chốt lo cho người ta trước; khác lời giữ 24 tiếng ngày 14/03", "because decision 2 says so · against: none, decision 1 keeps a reservation for 24 hours, which is something else"])
        has(said(end), "U-1: something points the other way");
      for (const end of ["because decision 2 says so · against: none found in wiki and decisions", "vì quyết định 2 · against: không có", "because decision 2 says so · against: wiki/gia.md says 30%, outdated since June"])
        lacks(said(end), "points the other way");
    });
    await t.test("a web search with no result passes", () => {
      const w = covered(coverage());
      put(w.f, read(w.f).replaceAll(web, '3 web: "import payroll" → no result ·'));
      w.lint("discovery");
    });
  });

  test("rows need a rating, evidence and a next step", () => {
    const out = covered(coverage({
      1: "| 1 | Functional scope & behaviour | Clear, Partial or Missing | x | — |",
      3: "| 3 | Interaction & UX flow | Missing | searched the help center | — |",
      4: "| 4 | Non-functional | Partial | | LEAD assumption: U-7 |",
      5: "| 5 | Integration & external dependencies | Missing | nothing in importer.py | question: which systems? |",
      10: "",
    })).lint("discovery", false);
    for (const want of ["Coverage: 1 Functional scope & behaviour: rate it Clear, Partial or Missing",
      "Coverage: 3 Interaction & UX flow is Missing: name the next step",
      "Coverage: 4 Non-functional: no evidence",
      "Coverage: 4 Non-functional: U-7 is not in the Unknown log",
      "Coverage: 5 Integration & external dependencies: a question or LEAD assumption cites the U-n",
      "Coverage: no row for 10 Misc / placeholders"]) has(out, want);
    lacks(out, "Coverage: 2");
  });

  test("rows are found by name, without numbers", () => {
    let cov = coverage().replaceAll("| # | Category ", "| Category ");
    for (let i = 10; i > 0; i--) cov = cov.replace(`| ${i} | `, "| ");
    covered(cov).lint("discovery");
  });
});

describe("requirement checklist", () => {
  function specced() {
    const w = wave();
    w.file("spec/spec.md", SPEC);
    const problems = async (body: string | null): Promise<[string[], string[]]> => {
      if (body !== null) w.file("spec/checklists/requirements.md", body);
      const m = await phaseA();
      return [m.checklistProblems(w.I), m.WARNINGS];
    };
    return { ...w, problems };
  }

  test("a good checklist", async () => {
    const [probs, warns] = await specced().problems(CHECKLIST_OK);
    assert.deepEqual(probs, []);
    assert.ok(warns.some((w) => w.includes("1 item(s) open")), warns.join("\n"));
  });

  test("missing or empty", async () => {
    const w = specced();
    has((await w.problems(null))[0][0] ?? "", "spec/checklists/requirements.md is missing");
    has((await w.problems("# Requirement checklist\nnothing yet\n"))[0][0] ?? "", "no `- [ ] <question>` item");
  });

  test("items test the writing, not the product", async () => {
    const bad = CHECKLIST_OK.replaceAll("Is the behaviour for a dropped sheet described?", "Verify the sheet imports")
      .replaceAll("- [x] CHK-04 · Do the rules", "- [x] Test that the rules")
      .replaceAll("[Clarity] [spec.md:7] → yes", "[Clarity] [spec.md:99] → yes")
      .replaceAll("→ open: no source says what may be stored", "");
    const text = (await specced().problems(bad))[0].join("\n");
    has(text, "CHK-01 starts with `Verify`");
    has(text, "item 4 starts with `Test`");
    has(text, "CHK-02: spec.md:99 is not a line with content");
    has(text, "CHK-03 is not answered");
  });

  test("most items cite a line or a gap", async () => {
    const body = [0, 1, 2, 3, 4].map((i) => `- [x] CHK-${i} · Is part ${i} clear? [Clarity] → yes\n`).join("")
      + "- [x] CHK-9 · Is the import described? [Completeness] [spec.md:6]\n";
    has((await specced().problems(body))[0].join("\n"), "1 of 6 items cite");
  });

  test("lint spec runs it and lint concept does not", () => {
    const w = specced();
    has(w.lint("spec", false), "req.md is missing");
    w.file("concept/req.md", REQ);
    has(w.lint("spec", false), "spec/checklists/requirements.md is missing");
    lacks(w.lint("concept", false), "checklist");
  });
});

/** After Gate 2: spec/spec.md details every approved rule; req.md keeps its Phase A form. */
describe("behaviour spec", () => {
  async function approved() {
    const w = wave(), m = await phaseA();
    const req = w.file("concept/req.md", REQ), proto = w.file("concept/prototype.html", "<html>import</html>\n");
    w.file("spec/checklists/requirements.md", "- [x] CHK-1 · Is the row limit stated with its number? [Measurability] [spec.md:12] → yes\n");
    const good = `# Spec: import
Built from: req.md ${m.fingerprint(req)} · prototype.html ${m.fingerprint(proto)}
Domain: payroll · base: new

## Quy tắc

### R-1 · When a sheet is dropped, the system shall list its rows. · nguồn: req.md:6
- Kịch bản: Cho một tệp 3 dòng, khi thả tệp, thì bảng hiện 3 dòng
- Kiểm: AC-1 · e2e trên màn Nhập

### R-2 · If a sheet has more than 500 rows, then the system shall refuse it. · nguồn: req.md:7
- Kịch bản (biên): Cho tệp 500 dòng, khi thả tệp, thì bảng hiện 500 dòng
- Kịch bản (vượt): Cho tệp 501 dòng, khi thả tệp, thì thấy "Tệp quá 500 dòng"
- Thông báo: "Tệp quá 500 dòng" · nguồn: prototype.html#import-error
- Kiểm: AC-2 · unit và e2e
`;
    return { ...w, m, good, lintDoc: (doc: string, pass: boolean): string => { w.file("spec/spec.md", doc); return w.lint("spec", pass); } };
  }

  test("a full spec passes and req.md needs no scenarios", async () => {
    const w = await approved();
    w.lintDoc(w.good, true);
    lacks(w.m.lintReq(w.I).join("\n"), "scenario");
  });

  test("every rule has a section, and no new rule", async () => {
    const w = await approved();
    const out = w.lintDoc(w.good.split("### R-2")[0] + "### R-9 · The system shall export to PDF. · nguồn: req.md:6\n- Kịch bản: Cho a, khi b, thì c\n- Kiểm: x\n", false);
    has(out, "R-2 of concept/req.md has no `### R-2 · …` section");
    has(out, "R-9: not a rule of the approved concept/req.md");
  });

  test("scenarios, source line and check", async () => {
    const w = await approved();
    const out = w.lintDoc(w.good.replaceAll("nguồn: req.md:7", "nguồn: req.md:6")
      .replaceAll('- Kịch bản (vượt): Cho tệp 501 dòng, khi thả tệp, thì thấy "Tệp quá 500 dòng"\n', "")
      .replaceAll("- Kịch bản: Cho một tệp 3 dòng, khi thả tệp, thì bảng hiện 3 dòng", "- Kịch bản: bảng hiện các dòng")
      .replaceAll("- Kiểm: AC-1 · e2e trên màn Nhập\n", ""), false);
    has(out, "R-2: concept/req.md:6 is not the line of R-2");
    has(out, "R-2: the rule sets a number; add its boundary or failure scenario");
    has(out, "R-1: scenario `bảng hiện các dòng` needs `khi …`");
    has(out, "R-1: no `- Kiểm:");
  });

  test("a changed req.md makes the spec stale", async () => {
    const w = await approved();
    w.file("concept/req.md", REQ + "- R-3 · When a sheet is empty, the system shall say so. · nguồn: raw.md:1\n");
    const out = w.lintDoc(w.good, false);
    has(out, "changed after spec/spec.md was built");
    has(out, "R-3 of concept/req.md has no");
  });
});
