/** Phase A: proto-gen.mjs and proto-check.mjs --ux on a small storyboard, and phase-a.mjs on every document from A1 to A7 and the pack. */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { has, lacks, matches, node, PHASE_A, put, read, run, SKILL, tmp } from "./lib.js";
import { dumps } from "./py-json.js";

const GEN = path.join(SKILL, "scripts/proto-gen.mjs");
const CHECK = path.join(SKILL, "scripts/proto-check.mjs");
const isDir = (p: string): boolean => fs.statSync(p, { throwIfNoEntry: false })?.isDirectory() ?? false;

/** PW_PATH, or .qa/node_modules/playwright of this folder or one above it. */
function findPlaywright(): string | null {
  const dirs: string[] = [];
  for (let d = path.dirname(fileURLToPath(import.meta.url)); ; d = path.dirname(d)) {
    dirs.push(path.join(d, ".qa/node_modules/playwright"));
    if (d === path.dirname(d)) break;
  }
  return [process.env.PW_PATH, ...dirs].find((p) => p && isDir(p)) ?? null;
}
const PW = findPlaywright();
const browser = { env: { ...process.env, PW_PATH: PW ?? "" } };

const ENTRY = { candidate: "C-1", place: "start" };
const REQ_OK = `# Concept & requirement: x
Status: draft, from intent v1
Built from: intent.md {fp}

## Phương án
| # | Cách làm | Ưu | Nhược | Nguồn |
|---|---|---|---|---|
| P1 | Show it on the page | simple | none | discovery.md:2 |

## Breadboard
| Place | Affordance | Dẫn tới | Rule |
|---|---|---|---|
| start · Bắt đầu | Tiếp | done | R-1 |
| done · Xong | OK | | R-1 |

## Quy tắc (EARS)
- R-1 · When the user opens the page, the system shall show it. · nguồn: discovery.md:2
- R-2 · If the server fails, no-proto: server only · nguồn: app/list.py:12

## Trạng thái và ca biên
| Place | Rỗng | Đang tải | Lỗi | Không có quyền | Nhiều / dài | Nguồn |
|---|---|---|---|---|---|---|
| start | empty text | spinner | retry | n/a: one role | scroll | app/list.py:12 |
`;

interface Place { id: string; title: string; rules: string[]; frame?: string; source?: string; html: string }
interface Story { places: [Place, Place, ...Place[]]; [key: string]: unknown }

function story(more: Record<string, unknown> = {}): Story {
  return {
    title: "Thử", pack: "../pack", css: ["tokens.css", { file: "widget.css", scope: ".w" }],
    init: "a=1", frames: { app: "{{snippet:Top bar}}<main>{{content}}</main>" }, main: ["start", "done"],
    places: [{ id: "start", title: "Bắt đầu", rules: ["R-1"], frame: "app", source: "discovery.md:2",
      html: '<button type="button" data-go="done">Tiếp</button>' },
    { id: "done", title: "Xong", rules: ["R-1"], source: "req.md:14", html: "<p>OK</p>" }],
    ...more,
  };
}

/** A pack with a small UI set, and a wave whose intent, req and discovery are good. */
function concept() {
  const root = tmp(), ui = path.join(root, "pack/ui"), I = path.join(root, "I"), at = (rel: string): string => path.join(I, rel);
  put(path.join(ui, "assets/img/logo.svg"), "<svg xmlns='http://www.w3.org/2000/svg'/>");
  put(path.join(ui, "tokens.css"), ":root{--c:#123}\n.top{background:url(assets/img/logo.svg)}\n");
  put(path.join(ui, "widget.css"), "button{color:red}\n");
  put(path.join(ui, "components.md"), '# Catalog\n\n### Top bar (`.top`) — template\n```html\n<div class="top">Lương ✓</div>\n```\n');
  const stamp = (): string[] => node(PHASE_A, ["stamp", I]).stdout.split("\n");
  put(at("intent.md"), "# Intent: x\nStatus: approved at Gate 1\n\n## Hành trình\n| Bước | Nội dung | Nguồn |\n|---|---|---|\n| Điểm vào | Màn bắt đầu (C-1) | discovery.md |\n");
  put(at("req.md"), REQ_OK.replaceAll("{fp}", stamp()[0]!.trim().split(/\s+/).at(-1)!));
  put(at("discovery.md"), "# Discovery\nThe page lists items today: app/list.py:12\n");
  const lint = (kind: string, ok: boolean): string => {
    const r = node(PHASE_A, ["lint", kind, I]);
    assert.equal(r.code === 0, ok, r.out);
    return r.stdout;
  };
  const gen = (s: Story, ok = true, args = ["--req", at("req.md")]): string => {
    put(at("storyboard.json"), dumps(s, false));
    const r = node(GEN, ["--story", at("storyboard.json"), "--out", at("prototype.html"), ...args]);
    assert.equal(r.code === 0, ok, r.out);
    return r.out;
  };
  return {
    root, I, at, stamp, gen,
    lintReq: (ok = true): string => lint("req", ok),
    concept: (ok = true): string => lint("concept", ok),
    /** A review of the current version, or of what `stamp` says. */
    review: (name: string, body: string): string => put(at(`review/${name}`), `${body}\n${stamp()[1]}\n`),
    checked: (result: unknown = { pass: true, problems: [] }): string => put(at("review/proto-check.json"), dumps(result)),
    /** proto-check ran again on the new prototype. */
    recheck: (): void => { const f = at("review/proto-check.json"); fs.writeFileSync(f, fs.readFileSync(f)); },
    check: (...more: string[]) => node(CHECK, ["--file", at("prototype.html"), "--out", at("review"), ...more], browser),
  };
}

/** proto-gen.mjs: same storyboard -> same bytes; fails early on what it can check without a browser. */
describe("proto-gen and lint concept", () => {
  test("lint req needs a source for every part", () => {
    const w = concept(), req = w.at("req.md");
    w.lintReq();
    put(req, REQ_OK.replace(" · nguồn: discovery.md:2", "")
      .replaceAll("· nguồn: app/list.py:12\n", "· nguồn: app/list.py:12\n- R-3 · While the list is open, the system shall show 50 rows. · LEAD: one page is simpler\n"
        + "- R-4 · While the list is open, the system shall keep one list. · LEAD: one place is simpler\n")
      .replaceAll("| none | discovery.md:2 |", "| none | discovery.md:9 |")
      .replaceAll("| app/list.py:12 |", "| |"));
    const out = w.lintReq(false);
    for (const want of ["R-1: no source", "R-3: sets a number on `LEAD:` only", "Options P1: discovery.md:9 is not a line with content", "States: start has no source"]) has(out, want);
    lacks(out, "R-4"); // a reversible design choice may rest on the lead's reason
    put(req, 'Status: approved at Gate 2 (2026-01-02, PO: "ok")\n' + read(req));
    has(node(PHASE_A, ["lint", "concept", w.I]).stdout, "- req.md: R-1: no source"); // a Status line saying approved does not hide errors
  });

  test("deterministic and complete", () => {
    const w = concept(), out = w.at("prototype.html");
    w.gen(story());
    const first = fs.readFileSync(out);
    w.gen(story());
    assert.deepEqual(first, fs.readFileSync(out));
    const html = first.toString("utf8");
    has(html, ":root{--c:#123}");
    has(html, "@scope (.w) {\nbutton{color:red}");
    has(html, '<div class="top">Lương ✓</div><main><button');
    has(html, '<div class="fw-note">Rules: R-1</div>');
    has(html, '<body data-init="a=1"');
    lacks(html, 'data-place="start" data-title="Điểm vào"');
    assert.ok(fs.statSync(w.at("assets/img/logo.svg")).isFile());
    lacks(html, "proto-logic"); // no logic: the same bytes as before logic existed
  });

  test("logic computes from state only", () => {
    const w = concept(), logic = "function fwCompute(s) { s.total = String(Number(s.qty || 0) * 150000); }";
    const st = story({ logic, init: "qty=2" });
    st.places[1].html = '<p data-bind="total"></p>';
    w.gen(st);
    const html = read(w.at("prototype.html"));
    has(html, '<script id="proto-logic">\n' + logic);
    has(html, "function apply() {\n    fwCompute(state);");
    // run the shell's apply() path: the computed key is drawn by data-bind
    has(run(process.execPath, ["-e", "const s={qty:'2'};" + logic + "fwCompute(s);console.log(s.total)"]).stdout, "300000");
    for (const bad of ["document.title = 1;", "fetch('/x');", "Math.random();", "new Date(5);", "localStorage.x = 1;",
      "setTimeout(f, 1);", "performance.now();", "crypto.getRandomValues(a);", "window['x'] = 1;",
      "Function('return 1')();", "s.constructor.constructor('x')();", "s.d = Date();", "open('x');",
      "const u = 'http://a'; window.fetch(u);"]) {
      has(w.gen(story({ logic: "function fwCompute(s) { " + bad + " }" }), false), "is not allowed: logic reads and sets state only", bad);
    }
    has(w.gen(story({ logic: "var x = 1;" }), false), "must define function fwCompute");
    w.gen(story({ logic: "function fwCompute(s) { /* window, document */ s.location = s.city || ''; s.top = s.top || 1; }" })); // names, not access
  });

  test("rejects what it can check", () => {
    const w = concept();
    let bad = story();
    bad.places[0].html = '<button data-go="nowhere">x</button>';
    has(w.gen(bad, false), 'data-go="nowhere"');
    has(w.gen(story({ frames: { app: "{{snippet:Nope}}{{content}}" } }), false), "unknown snippet");
    has(w.gen(story({ colour: "red" }), false), 'unknown key "colour"');
    bad = story();
    bad.places[1].html = "<script>alert(1)</script>";
    has(w.gen(bad, false), "no <script>");
    bad = story();
    for (const p of bad.places) p.rules = [];
    has(w.gen(bad, false), "R-1 of req.md is on no place");
    assert.ok(!fs.existsSync(w.at("prototype.html")));
  });

  test("the entry matches the intent", () => {
    const w = concept();
    put(w.at("intent.md"), "# Intent: x\nStatus: draft v1\n\n## Hành trình\n| Bước | Nội dung | Nguồn |\n|---|---|---|\n| Điểm vào | Màn bắt đầu (C-1) | discovery.md |\n");
    const gen = (s: Story, ok = true): string => w.gen(s, ok, ["--intent", w.at("intent.md")]);
    has(gen(story(), false), "entry: required");
    gen(story({ entry: { candidate: "C-1", place: "start" } }));
    has(gen(story({ entry: { candidate: "C-2", place: "start" } }), false), "does not cite C-2");
    has(gen(story({ entry: { candidate: "C-1", place: "done" } }), false), "must be the first place");
  });

  /** Gate 2 by script: generator output only, proto-check passed with UX, every UX pattern left to a person answered. */
  test("lint concept", () => {
    const w = concept();
    put(path.join(w.root, "pack/ux.md"), "| ID | Pattern | Rule | Check | Source |\n|---|---|---|---|---|\n| UX-1 | a | b | review: x | unverified |\n");
    w.gen(story({ entry: ENTRY }));
    has(w.concept(false), "proto-check.json missing");
    w.checked();
    has(w.concept(false), "run proto-check with --ux");
    w.checked({ pass: true, problems: [], ux: { checked: [], notExercised: ["UX-2"], review: [{ id: "UX-1", name: "a", what: "x" }] } });
    has(w.concept(false), "no review/concept-r<n>.md");
    w.review("design-r1.md", "PASS");
    w.review("concept-r1.md", "UX-1 · ok");
    has(w.concept(false), "no line `UX-2");
    w.review("concept-r2.md", "UX-1 · ok\nUX-2 · n/a: no dialog in this flow");
    w.concept();
    // A later diff-based round re-answers only what changed: older answers still count, the newest one wins.
    w.review("concept-r3.md", "UX-2 · ok");
    w.concept();
    w.review("concept-r4.md", "UX-1 · see the diff");
    has(w.concept(false), "no line `UX-1");
    fs.unlinkSync(w.at("review/concept-r4.md"));
    put(w.at("prototype.html"), read(w.at("prototype.html")).replaceAll("Tiếp", "Tiếp tục"));
    w.recheck();
    has(w.concept(false), "differs from what proto-gen makes");
  });

  /** A change at Gate 2 goes req.md -> storyboard -> prototype -> review; a change made in one file only fails. */
  test("Gate 2 feedback changes the whole chain", () => {
    const w = concept();
    w.gen(story({ entry: ENTRY }));
    w.checked();
    has(w.concept(false), "no review/design-r<n>.md");
    w.review("design-r1.md", "PASS");
    w.review("concept-r1.md", "PASS");
    w.concept();
    // Feedback: "Xong should lead back to the start". Changed in req.md only:
    const req = w.at("req.md");
    put(req, read(req).replaceAll("| done · Xong | OK | |", "| done · Xong | OK | start |"));
    let out = w.concept(false);
    has(out, "done: the breadboard leads to start, the storyboard has no data-go to it");
    has(out, "design-r1.md reviewed another version of req.md");
    // Storyboard and prototype follow, but nobody reviewed the change yet:
    const st = story({ entry: ENTRY });
    st.places[1].html = '<p>OK</p><button type="button" data-go="start">Lại</button>';
    w.gen(st);
    w.recheck();
    out = w.concept(false);
    lacks(out, "data-go to it");
    has(out, "concept-r1.md reviewed another version of prototype.html");
    w.review("design-r2.md", "PASS: done → start");
    w.review("concept-r2.md", "PASS: done → start");
    w.concept();
    // A place only the storyboard has, a rule moved in the storyboard only:
    st.places.push({ id: "extra", title: "Thêm", rules: ["R-1"], html: "<p>x</p>" });
    st.places[0].rules = [];
    w.gen(st); // the generator alone cannot see it: every rule is still on some place
    w.recheck();
    out = w.concept(false);
    has(out, "place extra is in the storyboard but not in the req.md breadboard");
    has(out, "start: rule R-1 is on this place in the breadboard, not in the storyboard");
    // Every place says where it comes from; the first place cites the screen as it is today.
    st.places.pop();
    st.places[0].rules = ["R-1"];
    st.places[0].source = "req.md:13";
    delete st.places[1].source;
    w.gen(st);
    w.recheck();
    out = w.concept(false);
    has(out, "start: the first place is the attach point as it is today");
    has(out, "done: no `source`");
    st.places[0].source = "ref/start.png, req.md:13";
    st.places[1].source = "req.md:99";
    w.gen(st);
    w.recheck();
    out = w.concept(false);
    has(out, "start source: ref/start.png does not exist");
    has(out, "done source: req.md:99 is not a line with content");
    // The approved intent is frozen; an approval that edits only Status is not a change.
    const intent = w.at("intent.md");
    put(intent, read(intent).replaceAll("Status: approved at Gate 1", "Status: approved at Gate 1 (PO)"));
    lacks(w.concept(false), "intent.md changed");
    put(intent, read(intent) + "A new goal.\n");
    has(w.concept(false), "intent.md changed after Gate 1");
  });

  /** A place kept in @places/*.html is covered by the stamp; after the last round a logged fix counts. */
  test("the review stamp covers place files and the last round", () => {
    const w = concept(), place = w.at("places/done.html");
    put(place, "<p>OK</p>");
    const st = story({ entry: ENTRY });
    st.places[1].html = "@places/done.html";
    w.gen(st);
    w.checked();
    w.review("design-r1.md", "PASS");
    w.review("concept-r1.md", "PASS");
    w.concept();
    put(place, "<p>Xong rồi</p>"); // layout feedback in a place file
    w.gen(st);
    w.recheck();
    has(w.concept(false), "concept-r1.md reviewed another version of prototype.html");
    const stamped = w.stamp()[1]!;
    put(w.at("decisions.md"), `| D-5 | 2026-12-21 | After last review: wording on done · ${stamped.slice(stamped.indexOf(":") + 1).trim()} |\n`);
    has(w.concept(false), "reviewed another version"); // round 1 is not the last round
    for (const k of ["design", "concept"]) for (const n of [2, 3]) put(w.at(`review/${k}-r${n}.md`), "PASS\nReviewed: req.md 000000000000 · prototype.html 000000000000\n");
    has(w.concept(), "changed after the last review round, logged in decisions.md");
  });

  /** A wave approved at Gate 2 before req.md had `Built from:` gets warnings; a new wave without it fails. */
  test("old waves warn only after Gate 2", () => {
    const w = concept(), req = w.at("req.md");
    put(req, read(req).split("\n").filter((l) => !l.startsWith("Built from")).join("\n"));
    w.gen(story({ entry: ENTRY }));
    w.checked();
    w.review("design-r1.md", "PASS");
    w.review("concept-r1.md", "PASS");
    put(req, read(req).replaceAll("Status: draft, from intent v1", "Status: draft, not approved yet"));
    has(w.concept(false), "no `Built from:");
    put(w.at("decisions.md"), "G-2 · 2026-12-01 · LEAD self-check · review/concept-r1.md PASS\n");
    has(w.concept(), "- warning: req.md: Header: no `Built from:");
  });

  test("edge cases of sources and breadboard", () => {
    const w = concept(), req = w.at("req.md"), base = read(req);
    put(req, base.replaceAll("· nguồn: app/list.py:12", "· nguồn: List.tsx:12")
      .replaceAll("| P1 |", "| **P1** |").replaceAll("| none | discovery.md:2 |", "| none | |")
      + "- R-3 · While the list is open, the system shall keep it as R-2a and P1 do (vd: 3 rows → 3). · LEAD: simpler\n"
      + "- R-4 · When asked, the system shall cite req.md:0. · nguồn: req.md:0\n");
    const out = w.lintReq(false);
    lacks(out, "R-2:"); // a file at a repo root is a source
    has(out, "Options: P1 has no source"); // **P1** is still an option row
    lacks(out, "R-3"); // identifiers and examples are not numbers the rule sets
    has(out, "R-4: req.md:0 is not a line with content");
    put(req, base.replaceAll("| done · Xong | OK | | R-1 |", "| done · Xong | OK | done (stays) | R-1 |\n| | Lại | start | |"));
    const st = story({ entry: ENTRY }), lint = () => node(PHASE_A, ["lint", "concept", w.I]);
    st.places[1].html = "<p>OK</p><button type='button' data-go='start'>Lại</button>";
    w.gen(st);
    lacks(lint().stdout, "leads to"); // continuation row, single quotes, a link to itself
    put(w.at("review/proto-check.json"), "\ufeff" + dumps({ pass: true, problems: [] }));
    put(w.at("storyboard.json"), "[]");
    let r = lint();
    has(r.stdout, "an object with `places`", r.stderr);
    noTrace(r.stderr);
    put(w.at("storyboard.json"), "\ufeff" + dumps(st, false)); // a BOM is read, not a crash
    r = lint();
    noTrace(r.stderr);
  });
});

/** No crash: Python prints "Traceback", Node the stack ("    at …"). */
function noTrace(stderr: string): void {
  lacks(stderr, "Traceback");
  assert.doesNotMatch(stderr, /^\s+at .*:\d+:\d+\)?$/m);
}

/** proto-check --ux runs the pack's UX rules in every reachable state and reports what it could not decide. */
describe("proto-check in the browser", { skip: PW ? false : "playwright not found (set PW_PATH)" }, () => {
  test("UX rules", () => {
    const w = concept(), s = story();
    s.places[0].html = '<div role="dialog"><footer><button type="button" data-go="done">Đồng ý</button>'
      + '<button type="button" data-static>Hủy</button></footer></div>';
    s.places[1].html = "<p>Exception: stack trace</p>";
    w.gen(s);
    const ux = put(path.join(w.root, "ux.md"), `| ID | Pattern | Rule | Check | Source |
|---|---|---|---|---|
| UX-1 | Cancel first | x | when \`[role=dialog]\`: order \`button\` /Hủy/ < \`button\` /Đồng ý/ in \`[role=dialog] footer\` | https://a «x y z» |
| UX-2 | No tech errors | x | none \`p\` /Exception\\|stack trace/ | unverified |
| UX-3 | Confirm after delete | x | after \`button\` /^Xóa/: has \`[role=dialog]\` | https://a «x y z» |
| UX-4 | Icons | x | review: icon set | https://a «x y z» |
| UX-5 | Has a title | x | when \`[role=dialog]\`: has \`.top\` | https://a «x y z» |
`);
    const { code, out } = w.check("--ux", ux, "--no-shots");
    assert.equal(code, 1, out);
    const res = (JSON.parse(read(w.at("review/proto-check.json"))) as { ux: { checked: { id: string; pass: boolean }[]; notExercised: string[]; review: { id: string }[] } }).ux;
    const state = new Map(res.checked.map((c) => [c.id, c.pass]));
    assert.equal(state.get("UX-1"), false); // sourced pattern broken: a problem
    has(out, "UX-1 Cancel first");
    has(out, "~ UX-2"); // unverified pattern broken: a warning only
    assert.deepEqual(res.notExercised, ["UX-3"]);
    assert.deepEqual(res.review.map((x) => x.id), ["UX-4"]);
    assert.equal(state.get("UX-5"), true);
  });

  /** A rule with a formula computes from what the reviewer types; proto-check clicks it without console errors. */
  test("logic runs in the browser", () => {
    const w = concept(), s = story({ logic: "function fwCompute(s) { s.total = (Number(s.qty || 0) * 150000).toLocaleString('vi-VN'); }" });
    s.places[0].html = '<input data-capture="qty" value="1"><button type="button" data-go="done">Tiếp</button>';
    s.places[1].html = '<p>Tổng: <b data-bind="total"></b></p>';
    w.gen(s);
    const js = "const {chromium}=require(process.env.PW_PATH);(async()=>{const b=await chromium.launch();const p=await b.newPage();"
      + `await p.goto('file://${w.at("prototype.html").replaceAll("\\", "/")}');await p.fill('input','3');await p.click('text=Tiếp');`
      + "console.log(await p.textContent('b[data-bind=total]'));await b.close();})()";
    const r = run(process.execPath, ["-e", js], browser);
    has(r.stdout, "450.000", r.stderr);
    lacks(w.check().out.toLowerCase(), "console");
  });

  /** A place whose content is hidden at 390 px (e.g. a fixed layer with no height) fails; visible places pass. */
  test("a blank render fails", () => {
    const w = concept(), s = story();
    s.places[1].html = "<style>@media (max-width:600px){.hide-sm{visibility:hidden}}</style>"
      + '<div class="hide-sm"><p>Kết quả đối chiếu bảng lương của đơn vị</p></div>';
    w.gen(s);
    let r = w.check();
    assert.equal(r.code, 1, r.out);
    const first = s.places[0].id, second = s.places[1].id;
    has(r.out, `${second}: renders blank at 390 px`);
    lacks(r.out, `${second}: renders blank at 1440 px`);
    lacks(r.out, `${first}: renders blank`);
    // --no-shots skips the files, not the layout checks.
    r = w.check("--no-shots");
    assert.equal(r.code, 1, r.out);
    has(r.out, `${second}: renders blank at 390 px`);
  });
});

const RAW = "Help a first-time user import their payroll spreadsheet.\n";
const LESSONS = `| Date | Lesson | Source |
|---|---|---|
| 2026-01-01 | A first-time user starts at the welcome checklist, not the payroll screen. | https://help.example/start |
| 2026-01-01 | Exports go through the report menu. | https://help.example/report |
`;
const discoveryOk = (pack: string): string => `# Discovery: x
Pack: ${pack} · Help sites searched: help.example

## Person and moment
- Who: a first-time user · Moment: first use · Source: raw.md:1

## Attach candidates
| ID | Where | System · owner | Fits | Already does | Source |
|---|---|---|---|---|---|
| C-1 | Welcome checklist | app · us | yes | lists setup steps | https://help.example/start |
| C-2 | Payroll screen | app · us | no: routine use | edits a sheet | https://help.example/payroll |

## Pack lessons
| Lesson | Verdict |
|---|---|
| lessons.md:3 | applies: start at the checklist |

## Unknown log
- U-1 · Which sheets? · 1 request: not said · 2 code: importer.py · 3 web: "import payroll" → https://help.example/import · 4 app: n/a: no login · 5 decisions/pack: none → open
`;
const INTENT_OK = `# Intent: Import payroll
Status: draft v1

## Vấn đề
A first-time user rebuilds the sheet by hand.

## Hành trình
| Bước | Nội dung | Nguồn |
|---|---|---|
| Điểm vào | Welcome checklist (C-1) | discovery.md |

## Câu hỏi mở
- Q-1 · Which sheets first? · căn cứ: the request names none · U-1
  - (Đề xuất) Three real files → closest to need · needs files
  - One common sheet → faster · may miss others
  - Trạng thái: open · owner PO
`;
const GROUPED = `# Example lessons

## Start
Summary: where a first-time user begins.
| Date | Lesson | Source |
|---|---|---|
| 2026-06-01 | A first-time user opens the app → start at the welcome checklist, not the payroll screen | \`docs/start.md\` |
| 2026-01-01 | Old export path → exports go through the report menu | \`docs/gone.md\` |

## Reports
| Date | Lesson | Source |
|---|---|---|
| 2026-06-01 | Totals match but lines may not, because one raise and one cut of the same person cancel out in the total, so compare every line too | https://help.example/report |
| 2026-06-01 | A first-time user opens the app → start at the welcome checklist first | https://help.example/start |
`;

/** phase-a.mjs: Phase A1-A4 and the pack checked by script; generic fixtures, no product data. */
describe("discovery, intent and pack", () => {
  function phaseA() {
    const root = tmp(), pack = path.join(root, "pack"), I = path.join(root, "I");
    put(path.join(pack, "README.md"), "# Example\n- Help sites: https://help.example/\n");
    put(path.join(pack, "lessons.md"), LESSONS);
    put(path.join(I, "raw.md"), RAW);
    put(path.join(I, "discovery.md"), discoveryOk(pack));
    put(path.join(I, "intent.md"), INTENT_OK);
    const call = (ok: boolean, args: string[]): string => {
      const r = node(PHASE_A, args);
      assert.equal(r.code === 0, ok, r.out);
      return r.stdout;
    };
    return {
      root, pack, I,
      ok: (...args: string[]): string => call(true, args),
      fails: (...args: string[]): string => call(false, args),
      edit: (name: string, old: string, by: string): void => { const p = path.join(I, name); put(p, read(p).replaceAll(old, by)); },
      /** The pack gets lessons in groups; gives a repo that holds one of their two source files. */
      grouped: (): string => {
        put(path.join(pack, "lessons.md"), GROUPED);
        put(path.join(root, "repo/docs/start.md"), "start\n");
        return path.join(root, "repo");
      },
    };
  }

  test("good files pass", () => {
    const w = phaseA();
    w.ok("lint", "discovery", w.I);
    w.ok("lint", "intent", w.I);
    w.ok("lint", "pack", w.pack);
  });

  test("discovery failures", () => {
    const w = phaseA();
    w.edit("discovery.md", "| lessons.md:3 | applies: start at the checklist |\n", "");
    w.edit("discovery.md", "4 app: n/a: no login", "4 app: n/a");
    w.edit("discovery.md", "- Who: a first-time user · Moment: first use", "- Who: someone");
    const out = w.fails("lint", "discovery", w.I);
    for (const want of ["lessons.md:3 shares terms", "U-1: rung 4", "Person and moment"]) has(out, want);
  });

  test("the entry and the questions of the intent", () => {
    const w = phaseA();
    w.edit("intent.md", "Welcome checklist (C-1)", "Payroll screen (C-2)");
    w.edit("intent.md", "  - (Đề xuất) Three real files", "  - Three real files");
    w.edit("intent.md", "Status: draft v1", "Status: draft v1\nVersion: 1 · Wave: x · Request: raw.md");
    const out = w.fails("lint", "intent", w.I);
    for (const want of ["entry is not C-1", "exactly one option", "Header"]) has(out, want);
    w.edit("intent.md", "Payroll screen (C-2)", "Payroll screen (C-2, not C-1: the checklist cannot open files)");
    lacks(w.fails("lint", "intent", w.I), "entry is not C-1");
  });

  test("pack sources", () => {
    const w = phaseA();
    put(path.join(w.pack, "lessons.md"), LESSONS + "| 2026-01-02 | Agent note | `CX:notes.md` |\n");
    has(w.fails("lint", "pack", w.pack), "lessons.md:5: no primary source");
  });

  test("the lessons lint keeps them short and current", () => {
    const w = phaseA(), repo = w.grouped();
    const out = w.ok("lint", "pack", w.pack, "--repo", repo, "--today", "2026-07-15"); // warnings never fail the lint
    for (const want of ["group 'Reports' has no `Summary:`", "lessons.md:13: write it as",
      "lessons.md:8: not confirmed for 195 days", "lessons.md:7 and :14 say much the same",
      "lessons.md:8: source docs/gone.md is gone", "PASS ("]) has(out, want);
    lacks(out, "lessons.md:7: not confirmed");
    lacks(out, "docs/start.md is gone");
    put(path.join(w.pack, "lessons.md"), GROUPED.replaceAll("so compare every line too", "so compare every line too" + " x".repeat(40)));
    matches(w.ok("lint", "pack", w.pack, "--today", "2026-07-15"), /lessons\.md:13: 2\d\d characters, cap 200/);
  });

  test("lessons shows summaries and matches only", () => {
    const w = phaseA();
    w.grouped();
    const out = w.ok("lessons", w.pack, "--request", path.join(w.I, "raw.md")), [groups, sharing] = out.split("Lessons sharing");
    has(out, "## Start (2) · where a first-time user begins.");
    lacks(groups!, "lessons.md:8 ·"); // a summarised group is not listed row by row
    has(groups!, "lessons.md:13 · Totals match"); // a group without summary is
    has(sharing!, "- lessons.md:7 · A first-time user opens the app");
  });

  test("lessons apply confirms and archives", () => {
    const w = phaseA();
    w.grouped();
    put(path.join(w.I, "discovery.md"), discoveryOk(w.pack).replaceAll("| lessons.md:3 | applies: start at the checklist |",
      "| lessons.md:7 | applies: start at the checklist |\n| lessons.md:14 | outdated: the checklist was removed, https://help.example/new |"));
    const out = w.ok("lessons", "apply", w.I, "--wave", "w1", "--today", "2026-07-15");
    for (const want of ["confirmed: lessons.md:7", "archived: lessons.md:14", "archived: lessons.md:8 (2026-07-15 w1 · not confirmed since 2026-01-01)"]) has(out, want);
    const les = read(path.join(w.pack, "lessons.md"));
    has(les, "| Date | Lesson | Confirmed | Source |");
    has(les, "| 2026-07-15 w1 | `docs/start.md` |");
    lacks(les, "Old export path");
    lacks(les, "welcome checklist first");
    has(read(path.join(w.pack, "lessons-archive.md")), "Reports · 2026-07-15 w1 · outdated: the checklist was removed, https://help.example/new");
    // a later lint reads the stamped date: no stale warning for the confirmed lesson
    lacks(w.ok("lint", "pack", w.pack, "--today", "2026-08-01"), "not confirmed");
    // discovery refers to the old line numbers now: close refuses instead of stamping the wrong row
    has(w.fails("lessons", "apply", w.I, "--today", "2026-07-15"), "not a lesson row now");
  });

  test("outdated needs a source", () => {
    const w = phaseA();
    w.edit("discovery.md", "| lessons.md:3 | applies: start at the checklist |", "| lessons.md:3 | outdated: I think it changed |");
    has(w.fails("lint", "discovery", w.I), "`outdated` without a source");
  });

  /** A made-up quote, a quote at the wrong lines and a ux.md row without quote or check all fail. */
  test("pack quotes are checked", () => {
    const w = phaseA(), repo = path.join(w.root, "repo");
    put(path.join(repo, "app/dialog.ts"), "// one\n// two\nconst cancelFirst = 'Cancel comes before OK in every dialog';\n");
    put(path.join(w.pack, "ux.md"), `| ID | Pattern | Rule | Where | Check | Source |
|---|---|---|---|---|---|
| UX-1 | Cancel first | x | dialogs | review: order | \`app/dialog.ts:3\` «Cancel comes before OK» |
| UX-2 | Made up | x | dialogs | review: x | \`app/dialog.ts:3\` «OK comes before Cancel» |
| UX-3 | Wrong lines | x | dialogs | review: x | \`app/dialog.ts:40-41\` «Cancel comes before OK» |
| UX-4 | No quote | x | dialogs | review: x | \`app/dialog.ts:3\` |
| X-5 | No ID | x | dialogs | maybe | unverified |
`);
    const out = w.fails("lint", "pack", w.pack, "--verify", "--repo", repo, "--offline");
    has(out, "1 quote(s) found");
    has(out, "ux.md:4: quote «OK comes before Cancel» not found");
    has(out, "at line 3, not at 40-41");
    has(out, "ux.md:6: primary source without a «verbatim quote»");
    has(out, "ux.md:7: first cell must be the pattern ID");
    has(out, "ux.md:7: Check cell needs");
    lacks(out, "ux.md:3");
  });

  test("the card has options and no ids", () => {
    const w = phaseA(), out = w.ok("card", w.I);
    has(out, "Three real files (Recommended) →");
    has(out, "One common sheet →");
    for (const internal of ["Q-1", "U-1", "C-1"]) lacks(out, internal);
  });
});
