/** Screens the product has every part of already: looked up in req.md, not drawn, and not forgotten by any later step (from-existing.md). */
import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { BRIEF, has, lacks, matches, node, PHASE_A, put, QA, read, SKILL, tmp, WAVE } from "./lib.js";
import { dumps } from "./py-json.js";

const PW = process.env.PW_PATH ?? "";
const script = (name: string, args: string[]) => node(path.join(SKILL, "scripts", name), args, { timeout: 90_000 });
const HEAD = "| Place | Phần | Có sẵn ở | Khác chỗ đó |\n|---|---|---|---|\n";
/** Everything about a screen, taken from the list of leave requests. */
const like = (id: string): string => `| ${id} | bố cục, trạng thái | Danh sách nghỉ phép · \`LeaveList\` web/LeaveList.tsx:3 | chỉ khác cột Ca |
| | control | \`DataTable\` web/LeaveList.tsx:4, \`<ConfirmDialog />\` web/LeaveList.tsx:5 | không |
| | tương tác, vào/ra | web/LeaveList.tsx:6 | không |
`;
const REQ = `# Concept & requirement: Phân ca
Status: draft, from intent v1
Built from: intent.md {fp}

## Phương án
| # | Cách làm | Ưu | Nhược | Nguồn |
|---|---|---|---|---|
| P1 | Một màn danh sách | quen | không | web/LeaveList.tsx:3 |

## Breadboard
| Place | Affordance | Dẫn tới | Rule |
|---|---|---|---|
| list · Danh sách ca | nút "Xếp ca" | board | R-1 |
| board · Bảng xếp ca | nút "Lưu" | list | R-2 |

## Đã có sẵn ở đâu
{table}
## Quy tắc (EARS)
- R-1 · When mở màn, the system shall hiện các ca. · nguồn: web/LeaveList.tsx:3
- R-2 · When bấm Lưu, the system shall ghi ca. · nguồn: web/LeaveList.tsx:6

## Trạng thái và ca biên
| Place | Rỗng | Đang tải | Lỗi | Không có quyền | Nhiều / dài | Nguồn |
|---|---|---|---|---|---|---|
| list | "Chưa có ca nào" | n/a | "Không tải được ca" | n/a: mọi người xem được | n/a | web/LeaveList.tsx:3 |
| board | n/a | n/a | "Chưa lưu được" | n/a | n/a | web/LeaveList.tsx:6 |
`;

function wave(table: string) {
  const root = tmp(), W = path.join(root, ".wave/shift"), at = (rel: string): string => path.join(W, rel), opt = { cwd: root };
  put(path.join(root, "web/LeaveList.tsx"), "// the list of leave requests\n\nexport function LeaveList() {\n  const t = <DataTable rows={rows} />;\n  const c = <ConfirmDialog />;\n  const save = () => post(rows);\n}\n");
  put(at("LAYOUT"), "2\n");
  put(at("intent/intent.md"), "# Intent: x\nStatus: approved at Gate 1\n");
  const stamp = (n: number): string => node(PHASE_A, ["stamp", W], opt).stdout.split("\n").find((l) => l.includes(["Built from: intent", "Reviewed:", "Concept:", "Built from: req"][n]!))!.replace(/^spec\.md:\s*/, "").trim();
  put(at("concept/req.md"), REQ);
  const fp = /intent\.md ([0-9a-f]{12})/.exec(node(PHASE_A, ["stamp", W], opt).stdout)![1]!;
  const set = (t: string): string => put(at("concept/req.md"), REQ.replace("{fp}", fp).replace("{table}", HEAD + t));
  set(table);
  const lint = (kind: string, ok: boolean): string => {
    const r = node(PHASE_A, ["lint", kind, W], opt);
    assert.equal(r.code === 0, ok, r.out);
    return r.stdout;
  };
  return {
    root, W, at, set, stamp, lint,
    review: (): void => { for (const n of ["design", "concept"]) put(at(`evidence/review/${n}-r1.md`), `ok\n${stamp(1)}\nVerdict: PASS\n`); },
  };
}

describe("screens built from what exists", () => {
  test("the table decides, with proof", () => {
    const w = wave(like("list") + "| board | tất cả | chưa có: kéo thả người vào ô; đã tìm drag, drop, board trong web/ | |\n");
    const out = w.lint("req", true);
    has(out, "built from what exists: list");
    has(out, "drawn: board (");
    w.set(like("list").replace(/\| \| tương tác, vào\/ra.*\n/, "| | tương tác, vào/ra | vẽ ở board | không |\n") + "| board | tất cả | chưa có: kéo thả người vào ô; đã tìm drag, drop | |\n"); // one drawing for a part two screens share
    has(w.lint("req", true), "built from what exists: list");
    has(node(PHASE_A, ["map", w.W], { cwd: w.root }).stdout, "vẽ ở board (prototype.html?place=board)");
    const says = (table: string, ...want: string[]): void => { w.set(table); const o = w.lint("req", false); for (const x of want) has(o, x); };
    says(like("list"), "board has no row");
    says(like("list").replace("bố cục, trạng thái", "bố cục") + like("board"), "list says nothing about trạng thái");
    says(like("list").replace("`DataTable` web", "`SmartGrid` web") + like("board"), "`SmartGrid` does not occur in web/LeaveList.tsx");
    says(like("list").replace("LeaveList.tsx:6", "LeaveList.tsx:60") + like("board"), "web/LeaveList.tsx:60 is not a line with content");
    says(like("list").replace("web/LeaveList.tsx:6", "web/Gone.tsx:6") + like("board"), "web/Gone.tsx is not there");
    says(like("list").replace("| không |", "| |") + like("board"), "say what is different from there");
    says(like("list").replace(/\| \| control \|.*\n/, "| | control | https://help.example/leave | không |\n") + like("board"), "name the code");
    says(like("list") + "| board | tất cả | chưa có: | |\n", "say what is missing");
    says(like("list") + like("board").replace(/\| \| tương tác.*\n/, "| | tương tác, vào/ra | vẽ ở list | không |\n"), "list is not a screen that gets drawn");
    const far = path.join(w.root, "web/LeaveList.tsx"), was = read(far);
    put(far, was + "\n".repeat(20) + "export const LAST = 1;\n");
    w.set(like("list").replace("`DataTable` web/LeaveList.tsx:4", "`DataTable` web/LeaveList.tsx:28") + like("board"));
    has(w.lint("req", true), "`DataTable` stands in web/LeaveList.tsx, but not near line 28");
    put(far, was);
    says(like("list") + like("board") + like("map"), "map is no place of the breadboard");
    w.set(like("list") + like("board"));
    has(w.lint("req", true), "drawn: none, so no storyboard and no prototype");
    w.set(like("list") + like("board") + "- Vẽ: board — chủ sản phẩm muốn xem trước\n");
    has(w.lint("req", true), "drawn: board (chủ sản phẩm muốn xem trước)");
  });

  test("a requirement without the table draws everything", () => {
    const w = wave(""), f = w.at("concept/req.md");
    put(f, read(f).replace(/## Đã có sẵn ở đâu[\s\S]*?(?=## Quy tắc)/, ""));
    has(w.lint("req", true), "every screen is drawn");
    const r = script("proto-draft.mjs", ["--req", f, "--out", w.at("concept/storyboard.json")]);
    has(r.stdout, "drafted 2 place(s): list board");
  });

  test("a part is missing when the row says so or names no place, and by no other word", () => {
    const part = (from: string, differs = "không"): string => `| board | bố cục, control, vào/ra, trạng thái | \`DataTable\` web/LeaveList.tsx:4 | không |\n| | tương tác | ${from} | ${differs} |\n`;
    const drawn = (from: string): boolean => { const w = wave(like("list") + part(from)); const out = node(PHASE_A, ["lint", "req", w.W], { cwd: w.root }).stdout; return /^drawn: board/m.test(out); };
    for (const x of ["không tìm thấy kéo thả trong web/ (đã tìm drag, drop)", "không tìm thấy kéo thả; gần nhất web/LeaveList.tsx:6", "không có kéo thả; đã tìm drag trong web/LeaveList.tsx:6", "none: drag and drop; searched web/LeaveList.tsx:6", "Chưa thấy ở đâu; đã tìm web/LeaveList.tsx:6", "—", "TODO", "N/A – màn mới, chưa có gì giống", "mới hoàn toàn, vào/ra khác hẳn"]) assert.equal(drawn(x), true, x);
    for (const x of ["Không có quyền và rỗng: web/LeaveList.tsx:6", "nút \"Thêm mới\" web/LeaveList.tsx:4", "\"Chưa có dữ liệu\" web/LeaveList.tsx:3", "chưa có dữ liệu: web/LeaveList.tsx:3"]) assert.equal(drawn(x), false, x);
  });

  test("ids and words as people write them", () => {
    const w = wave(like("list").replace("| list |", "| P-list |") + "| **board** | **tất cả** | `DataTable` web/LeaveList.tsx:4 | thêm cột Ca, kéo thả để xếp |\n");
    const out = w.lint("req", true);
    has(out, "built from what exists: list, board");
    has(out, "one place for all five parts, and a difference: board.");
    has(out, "whether they do the same job is for the ux-designer to say");
  });

  test("only the others are drawn", () => {
    const w = wave(like("list") + "| board | tất cả | chưa có: kéo thả người vào ô; đã tìm drag, drop | |\n"), req = w.at("concept/req.md"), story = w.at("concept/storyboard.json");
    const r = script("proto-draft.mjs", ["--req", req, "--out", story]);
    assert.equal(r.code, 0, r.out);
    has(r.stdout, "drafted 1 place(s): board");
    has(read(w.at("concept/places/board.html")), "data-static"); // "Lưu" leads to a screen nobody draws
    let out = node(PHASE_A, ["lint", "concept", w.W], { cwd: w.root }).stdout;
    lacks(out, "list is in the breadboard");
    lacks(out, "leads to list");
    const s = JSON.parse(read(story)) as { places: { id: string }[] };
    put(story, dumps({ ...s, places: [...s.places, { ...s.places[0], id: "list" }] }));
    out = node(PHASE_A, ["lint", "concept", w.W], { cwd: w.root }).stdout;
    has(out, "place list is drawn although concept/req.md builds it from what exists");
  });

  test("a rule of an undrawn screen needs no drawing", { skip: PW ? false : "needs PW_PATH" }, () => {
    const w = wave(like("list") + "| board | tất cả | chưa có: kéo thả người vào ô; đã tìm drag, drop | |\n"), c = (f: string): string => w.at(`concept/${f}`);
    script("proto-draft.mjs", ["--req", c("req.md"), "--out", c("storyboard.json")]);
    put(c("places/board.html"), '<p>Bảng</p><button class="ui-btn" data-set="view=error">Lưu</button><p class="ui-error" data-state="error" data-show-if="view=error">Chưa lưu được</p>');
    const g = script("proto-gen.mjs", ["--story", c("storyboard.json"), "--out", c("prototype.html"), "--req", c("req.md")]);
    assert.equal(g.code, 0, g.out);
    const r = script("proto-check.mjs", ["--file", c("prototype.html"), "--out", w.at("evidence/review"), "--no-shots", "--req", c("req.md")]);
    lacks(r.out, "rule R-1 of req.md");
    has(r.stdout, '"pass":true', r.out);
  });

  test("nothing to draw", () => {
    const w = wave(like("list") + like("board"));
    const r = script("proto-draft.mjs", ["--req", w.at("concept/req.md"), "--out", w.at("concept/storyboard.json")]);
    assert.equal(r.code, 1);
    has(r.out, "nothing to draw");
    matches(w.stamp(2), /· req\.md [0-9a-f]{12} · prototype\.html none$/);
    has(w.lint("concept", false), "design"); // the reviews are still asked for
    w.review();
    w.lint("concept", true);
    // The brief carries the stamp, and only for a requirement that really draws nothing.
    const brief = (concept: string): string => {
      put(w.at("task.md"), `# x\nSTATUS: DRAFT\nRoute: feature-wave · Destructive: no\nFront: yes\nUI: yes · Design: system web/LeaveList.tsx\n${concept}\n`);
      return node(BRIEF, ["concept", "shift"], { cwd: w.root }).out;
    };
    const line = w.stamp(2);
    lacks(brief(line), "`prototype.html none`");
    w.set(like("list") + like("board") + "- Vẽ: board — muốn xem\n");
    has(brief(line), "leaves no screen to draw");
    w.set(like("list") + like("board"));
    put(w.at("concept/prototype.html"), "<p>x</p>");
    has(brief(line), "is there: stamp again");
    has(w.lint("concept", false), "is there although concept/req.md builds every screen from what exists");
  });

  test("spec, plan, builder and checker know them", async () => {
    const w = wave(like("list") + like("board")), map = node(PHASE_A, ["map", w.W], { cwd: w.root }).stdout;
    for (const x of ["- P-list · Danh sách ca · R-1", '- P-list/empty · Danh sách ca · "Chưa có ca nào"', "- P-board/error", "  - control: `DataTable` web/LeaveList.tsx:4", "khác: chỉ khác cột Ca"]) has(map, x);
    lacks(map, "khác: không");
    const spec = (lines: string): string => { put(w.at("spec/spec.md"), `# Spec\nBuilt from: req.md x\n## Màn và trạng thái\n${lines}\n`); return node(PHASE_A, ["lint", "spec", w.W], { cwd: w.root }).stdout; };
    const lines = map.split("\n").filter((l) => l.startsWith("- "));
    lacks(spec(lines.join("\n")), "P-");
    const out = spec([...lines.slice(1), "- P-help · Trợ giúp"].join("\n"));
    has(out, "P-list (Danh sách ca) is a screen of concept/req.md built from what exists and has no line");
    has(out, "P-help: ");

    const { missionScreens, nobodyDrew, screenProblems, setRoot } = await import(pathToFileURL(WAVE).href) as typeof import("../src/wave.js");
    const plan = (s: string): string => put(w.at("plan/plan.md"), "## Stages\n### S1: A\n" + s);
    plan("Screens: P-list\n### S2: B\nOwns: x\n");
    has(screenProblems(w.W).join(" "), "P-board of the approved req.md is in no stage");
    plan("Screens: P-list\n### S2: B\nScreens: P-board\n### S3: C\nOwns: x\n");
    assert.deepEqual(screenProblems(w.W), []);
    setRoot(w.root);
    const build = missionScreens(w.W, "S1", "builder"), check = missionScreens(w.W, "S1", "checker");
    // No picture shows what stands on the screen, so the mission does.
    for (const x of ['trên màn: nút "Xếp ca" → board (built in S2)', "in .wave/shift/concept/req.md", 'P-list/empty: "Chưa có ca nào"']) has(build, x);
    for (const x of ["P-list/error", '"Không tải được ca"', "`LeaveList` web/LeaveList.tsx:3", "Before you write code", "When a part is missing", "`Standard:`"]) has(build, x);
    for (const x of ["P-board", "<!--", "Compare: page frame"]) lacks(build, x);
    has(check, "Compare: page frame");
    lacks(check, "Before you write code");
    lacks(missionScreens(w.W, "S1"), "Before you write code"); // a backend engineer of the same stage
    assert.equal(missionScreens(w.W, "S3", "builder"), "");
    assert.deepEqual([nobodyDrew(w.W, "S1"), nobodyDrew(w.W, "S3")], [true, false]);
  });

  test("the test plan has a case for each, without a walk", () => {
    const w = wave(like("list") + like("board")), run = (...a: string[]) => node(QA, a, { cwd: w.root });
    fs.mkdirSync(path.join(w.root, ".git"), { recursive: true });
    put(w.at("spec/spec.md"), "# Spec\n### R-1 · Hiện các ca\n- Kịch bản: Cho ca A1, khi mở màn, thì thấy A1\n");
    assert.equal(run("init", "shift", "--wave", "shift").code, 0);
    const kase = (covers: string[]) => ({ id: "TC-S-001", title: "Mở danh sách ca", covers, type: "functional", priority: "P0", surface: "web", steps: ["Mở màn Danh sách ca"],
      expected: ["ui: thấy ca A1"], automation: "manual: fixture", status: "ready", viewports: ["desktop"], stage: "S1", preconditions: ["Có ca A1"] });
    const lint = (basis: string[], covers: string[]): string => {
      put(path.join(w.root, ".qa/shift/testcases.yml"), JSON.stringify({ slug: "shift", wave: "shift", basis: basis.map((id) => ({ id, kind: "place", text: "Màn", priority: "P0" })), cases: [kase(covers)] }));
      return run("lint", "shift").out;
    };
    const one = lint(["P-list"], ["P-list"]);
    has(one, 'P-board: screen "board" of req.md');
    lacks(one, "P-list: ");
    has(lint(["P-list", "P-board"], ["P-list"]), "P-board: no");
    has(lint(["P-list", "P-board", "P-help"], ["P-list", "P-board", "P-help"]), 'P-help: req.md has no screen "help"');
    const all = lint(["P-list", "P-board"], ["P-list", "P-board"]);
    for (const x of ["P-list: ", "P-board: ", "walk"]) lacks(all, x);
  });
});
