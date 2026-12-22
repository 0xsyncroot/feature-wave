/** The kit (real product controls in a prototype), prototype walks against a build, and the lint that asks for them. */
import * as assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { has, lacks, matches, node, PHASE_A, put, QA, type Ran, read, run, SKILL, tmp, WAVE } from "./lib.js";
import { dumps } from "./py-json.js";

const PW = process.env.PW_PATH ?? "";
const inBrowser = { skip: PW ? false : "needs PW_PATH" };
const script = (name: string, args: string[], cwd?: string): Ran => node(path.join(SKILL, "scripts", name), args, { timeout: 90_000, ...(cwd ? { cwd } : {}) });
const json = <T>(file: string): T => JSON.parse(read(file)) as T;
const count = (text: string, part: string): number => text.split(part).length - 1;

// The generator is tested with a stub kit; real components need a React app, see MAINTENANCE.md for the apps tried.
const KIT = { repo: "", commit: "abc", components: { Button: { module: "Button.tsx", required: [] }, Toggle: { module: "Toggle.tsx", required: ["onChange"] } }, files: {} };

describe("kit", () => {
  function kitted() {
    const root = tmp(), kit = path.join(root, "pack/ui/kit"), button = path.join(root, "repo/Button.tsx"), page = path.join(root, "p.html");
    put(button, "export function Button() {}\n");
    const fp = createHash("sha256").update(fs.readFileSync(button)).digest("hex").slice(0, 12);
    put(path.join(kit, "kit.json"), dumps({ ...KIT, repo: path.join(root, "repo"), files: { "Button.tsx": fp } }));
    put(path.join(kit, "kit.js"), "window.FwKit={};");
    put(path.join(kit, "kit.css"), ".btn{color:red}");
    const gen = (html: string, ok = true, more: Record<string, unknown> = {}): string => {
      put(path.join(root, "s.json"), dumps({ title: "T", pack: "pack", places: [{ id: "start", title: "S", html }], ...more }));
      const r = script("proto-gen.mjs", ["--story", path.join(root, "s.json"), "--out", page]);
      assert.equal(r.code === 0, ok, r.out);
      return r.out;
    };
    return { kit, button, page, gen };
  }

  test("places draw with the real controls", () => {
    const { gen, page } = kitted(), toggle = `<fw-kit c="Toggle" props='{"checked":"$on=1"}' data-set="on=1"></fw-kit>`;
    has(gen(toggle), "kit: Toggle");
    const html = read(page);
    has(html, ".btn{color:red}");
    has(html, 'window.FwKitRequired = {"Toggle":["onChange"]}');
    has(html, "function apply() {\n    fwKit(state, holds);");
    const first = fs.readFileSync(page);
    gen(toggle);
    assert.deepEqual(first, fs.readFileSync(page));
  });

  test("look-alikes are refused", () => {
    const { gen, kit } = kitted();
    has(gen('<fw-kit c="Buton">Lưu</fw-kit>', false), 'the kit has no "Buton"');
    has(gen('<button data-go="start">Lưu</button>', false), "hand-drawn <button>");
    has(gen("<fw-kit c=\"Button\" props='{variant}'>Lưu</fw-kit>", false), "props is not JSON");
    gen('<button class="fw-approx" data-go="start">Lưu</button>'); // a missing control is marked and listed
    fs.rmSync(kit, { recursive: true });
    has(gen('<fw-kit c="Button">Lưu</fw-kit>', false), "needs a kit");
  });

  test("a kit older than the code is reported", () => {
    const { gen, button } = kitted();
    lacks(gen('<fw-kit c="Button">Lưu</fw-kit>'), "older than the code");
    put(button, "export function Button() { return 1 }\n");
    has(gen('<fw-kit c="Button">Lưu</fw-kit>'), "older than the code (1 file(s): Button.tsx)");
  });

  test("review aids stay out of the product screen", () => {
    const { gen, page } = kitted();
    const aid = '<div class="fw-sims"><button class="fw-sim" data-set="x=1">[Giả lập] Mất mạng</button></div><p>Màn</p>';
    lacks(gen(aid, true, { frames: { app: "<main>{{content}}</main>" }, places: [{ id: "start", title: "S", frame: "app", html: aid }] }), "inside the product screen");
    const html = read(page);
    has(html, "</div><main><p>Màn</p></main>");
    has(html, 'class="fw-nomarks"');
    has(gen('<p>Màn</p><button class="fw-sim" data-set="x=1">[Giả lập]</button>'), "inside the product screen");
  });

  test("the kit builder says what is missing", () => {
    const root = tmp(), config = path.join(root, "k/kit.config.json");
    put(path.join(root, "package.json"), "{}");
    put(path.join(root, "Button.tsx"), "export function Button() { return null }\n");
    put(path.join(root, "Page.tsx"), "const a = <Button/>;\nconst b = <Button/>;\n");
    let r = script("proto-kit.mjs", ["--init", "--repo", root, "--out", path.join(root, "k")]);
    assert.equal(r.code, 0, r.stderr);
    assert.deepEqual(json<{ modules: string[] }>(config).modules, ["Button.tsx"]);
    r = script("proto-kit.mjs", ["--config", config]);
    assert.equal(r.code, 1);
    has(r.stderr, "not a React app");
  });
});

const REQ = `# Concept & requirement: Trả hàng
Status: draft, from intent v1

## Breadboard
| Place | Affordance | Dẫn tới | Rule |
|---|---|---|---|
| items · Chọn món | Trường Ghi chú, công tắc "Nhận email"; nút "Tiếp tục", nút "Quay lại" | sent, order | R-1 |
| order · Đơn hàng | nút "Trả hàng" | items | R-2 |
| | nút "Xem yêu cầu" | sent | |
| sent · Đã gửi | Thông báo "Đã nhận" | | R-1 |

## Quy tắc (EARS)
- R-1 · When khách gửi, the system shall ghi yêu cầu. · nguồn: a.py:1
- R-2 · When đơn mở, the system shall hiện nút. · nguồn: a.py:2

## Trạng thái và ca biên
| Place | Rỗng | Đang tải | Lỗi | Không có quyền | Nhiều / dài | Nguồn |
|---|---|---|---|---|---|---|
| items | Không có món nào trả được | n/a | Báo "Chưa gửi được" | — | n/a: tối đa 3 món | a.py:3 |
`;

interface Place { id: string; title: string; rules: string[]; frame?: string; enter?: string; note?: string; html: string }
interface Story { main: string[]; init: string; design: { version: string }; places: Place[] }
/** A line of the map proto-check leaves. */
interface Screen { id: string; text: string; steps: string[]; needs: string; rules: string[] }

/** A wave with a req.md; the helpers of the two ways to draw it. */
function wave() {
  const W = path.join(tmp(), "w"), c = (rel: string): string => path.join(W, "concept", rel);
  put(path.join(W, "LAYOUT"), "2\n");
  put(c("req.md"), REQ);
  return {
    W, c, page: c("prototype.html"), story: c("storyboard.json"),
    draft: (...more: string[]): string => {
      const r = script("proto-draft.mjs", ["--req", c("req.md"), "--out", c("storyboard.json"), ...more]);
      assert.equal(r.code, 0, r.out);
      return r.stdout;
    },
    /** proto-gen on the storyboard, changed by `more` first. */
    gen: (more: Record<string, unknown> = {}, ok = true): string => {
      const f = c("storyboard.json");
      put(f, dumps({ ...json<Record<string, unknown>>(f), ...more }, false));
      const r = script("proto-gen.mjs", ["--story", f, "--out", c("prototype.html"), "--req", c("req.md")]);
      assert.equal(r.code === 0, ok, r.out);
      return r.out;
    },
    lint: (): string => node(PHASE_A, ["lint", "concept", W]).stdout,
    check: (out: string, ...more: string[]): Ran => script("proto-check.mjs", ["--file", c("prototype.html"), "--out", out, "--no-shots", ...more]),
  };
}
type Wave = ReturnType<typeof wave>;

/** No design tool and no product controls: req.md → draft → default control set → prototype. */
describe("own prototype", () => {
  test("the draft follows the requirement", () => {
    const w = wave();
    has(w.draft(), "drafted 3 place(s): items order sent");
    const items = read(w.c("places/items.html"));
    matches(items, /data-go="sent"[^>]*>Tiếp tục<.*data-go="order"[^>]*>Quay lại</); // the n-th button, the n-th target
    has(items, 'data-state="empty" data-show-if="view=empty"><p>[Không có món nào trả được]</p>'); // not n/a; no quotes in req.md, so it is a description and the words are still to write
    has(items, "<span>Chưa gửi được</span>"); // the quoted words are the product's
    for (const gone of ["loading", "denied", "many"]) lacks(items, `data-state="${gone}"`);
    assert.equal(count(read(w.c("places/order.html")), "data-go="), 2); // a continuation row
    has(w.gen(), "still a draft from proto-draft: items order sent");
    const out = w.lint();
    has(out, "items: still the draft of proto-draft.mjs");
    lacks(out, "leads to");
    lacks(out, "does not draw it");
  });

  test("a second run keeps the work", () => {
    const w = wave(), f = w.c("places/items.html");
    w.draft();
    put(f, '<p>Của tôi</p><button class="ui-btn" data-go="sent">Gửi</button>');
    put(w.c("req.md"), REQ.replaceAll("| sent · Đã gửi", '| help · Trợ giúp | nút "Đóng" | order | R-2 |\n| sent · Đã gửi'));
    has(w.draft(), "drafted 1 place(s): help · kept items order sent");
    has(read(f), "Của tôi");
    const out = w.lint();
    has(out, 'items: concept/req.md has the state empty ("Không có món nào trả được"), the place does not draw it');
    has(out, "items: the breadboard leads to order, the storyboard has no data-go to it");
    put(f, "<fw-kit c=\"Bar\" on='{\"[aria-label=Lùi]\":{\"go\":\"order\"}}'></fw-kit>");
    lacks(w.lint(), "the breadboard leads to order"); // a link inside a real component counts
  });

  test("the default set is closed", () => {
    const w = wave();
    w.draft();
    w.gen({ theme: { accent: "#2f6b4f", radius: "10px" } });
    has(read(w.page), ":root{--ui-accent:#2f6b4f;--ui-radius:10px}");
    has(w.gen({ theme: { accent: "#ffd54a" } }, false), "under 4.5");
    w.gen({ theme: { accent: "#ffd54a", "accent-ink": "#18212d" } });
    has(w.gen({ theme: { colour: "red" } }, false), "theme.colour");
    w.gen({ theme: {} });
    put(w.c("places/sent.html"), '<p class="ui-heading">x</p><button data-go="order">Về</button>');
    const out = w.gen({}, false);
    has(out, 'no class "ui-heading"');
    has(out, "<button> without a class of the default set");
  });

  /** STANDARD.md, contrast: computed from tokens.css, not promised. */
  test("colours keep the standard", () => {
    const c = new Map([...read(path.join(SKILL, "default-ui/tokens.css")).matchAll(/--ui-([\w-]+):(#[0-9a-f]{6})/g)].map((m) => [m[1]!, m[2]!]));
    const colour = (name: string): string => { const v = c.get(name); assert.ok(v, `no --ui-${name} in tokens.css`); return v; };
    const parts = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const lum = (h: string): number => {
      const [r, g, b] = parts(h).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const mix = (a: string, share: number, b: string): string => { const other = parts(b); return "#" + parts(a).map((x, i) => Math.round(x * share + other[i]! * (1 - share)).toString(16).padStart(2, "0")).join(""); };
    const atLeast = (got: number, want: number, what: string): void => assert.ok(got >= want, `${what}: ${got} is under ${want}`);
    for (const ground of ["surface", "bg"]) {
      for (const text of ["text", "muted", "accent", "danger"]) atLeast(ratio(colour(text), colour(ground)), 4.5, `${text} on ${ground}`);
      for (const part of ["line-strong", "accent"]) atLeast(ratio(colour(part), colour(ground)), 3, `${part} on ${ground}`);
    }
    atLeast(ratio(colour("accent-ink"), colour("accent")), 4.5, "accent-ink on accent");
    for (const [s, share] of [["ok", 0.12], ["warn", 0.12], ["danger", 0.10]] as const) atLeast(ratio(colour(s), mix(colour(s), share, "#ffffff")), 4.5, s); // a badge: the word on its own tint
  });

  const FRAMES = ["Phone app", "Single page", "Web app"];
  const catalog = (): string => read(path.join(SKILL, "default-ui/components.md"));
  const entries = (): string[] => [...catalog().matchAll(/^### (.+)$/gm)].map((m) => m[1]!);
  const snippets = (names: string[]): string => names.filter((n) => !FRAMES.includes(n)).map((n) => `{{snippet:${n}}}`).join("");

  test("every pattern of the catalog generates", () => {
    const w = wave(), names = entries().filter((n) => !FRAMES.includes(n));
    w.draft();
    assert.ok(names.length > 65, String(names.length));
    w.gen({ places: [{ id: "all", title: "A", rules: ["R-1", "R-2"], html: snippets(names) }], main: ["all"] });
    lacks(read(w.page).split("<body")[1]!, "{{");
  });

  test("lists are never the browser's", () => {
    const w = wave(), go = '<button class="ui-btn" data-go="order">Về</button>';
    w.draft();
    for (const [markup, says] of [['<select class="ui-select"><option>A</option></select>', "write {{select"], ["{{icon:nope}}", 'no icon "nope"'],
      ['{{select key=a options="A|B"}}', "needs key="], ['{{select key=a label="L" options="Đá|Da"}}', 'two options are "da"'],
      ['{{menu key=a label="L" items="Sửa > Chỗ Khác"}}', 'write "> place"'], ['{{date key=a label="L"}}', "month=YYYY-MM"],
      ['{{select key=a label="L" option="A"}}', 'has no "option"']] as const) {
      put(w.c("places/sent.html"), markup + go);
      has(w.gen({}, false), says, markup);
    }
  });

  /** A list and a dialog are pressed like a user does; the checker leaves a map of screens and states for spec, plan and tests. */
  test("lists open and the map names every state", inBrowser, () => {
    const w = wave(), review = path.join(w.W, "evidence/review");
    w.draft();
    const bar = '<button class="ui-btn" data-set="off=1" disabled>Tắt</button>'; // an option that is off is not a crash
    const order: Place = { id: "order", title: "Đơn", rules: ["R-2"], html: '<div class="fw-sims"><button class="fw-sim" data-set="view=empty">[Giả lập] Hết món</button><button class="fw-sim" data-set="view=">[Giả lập] Thường</button></div>'
      + '{{select key=why label="Lý do" options="Sai cỡ|Hàng lỗi"}}' + bar + '<div data-state="empty" data-show-if="view=empty">Không có món<button class="ui-btn" data-set="view=">Tải lại</button></div>'
      + '<p class="ui-error" data-state="error" data-show-if="err=1">Chọn lý do</p><button class="ui-btn" data-show-if="why=" data-set="err=1">Gửi</button><button class="ui-btn" data-hide-if="why=" data-set="dlg=ok">Gửi</button>'
      + '<div class="ui-scrim" data-pop="dlg=ok"><div class="ui-dialog" role="dialog"><button class="ui-btn" data-go="sent" data-set="dlg=">Đồng ý</button></div></div>' };
    const places = [order, { id: "sent", title: "Xong", rules: ["R-1"], html: '<p>Đã nhận</p><button class="ui-btn" data-go="order" data-set="why=;err=">Về</button>' }];
    w.gen({ places, main: ["order", "sent"], entry: { candidate: "C-1", place: "order" } });
    has(w.check(review, "--req", w.c("req.md")).stdout, "can be pressed in no reachable state"); // "Tắt" is always off
    order.html = order.html.replaceAll(bar, "");
    w.gen({ places });
    const r = w.check(review, "--req", w.c("req.md"));
    has(r.stdout, '"pass":true', r.out);
    const m = new Map(json<{ map: Screen[] }>(path.join(review, "proto-check.json")).map.map((x) => [x.id, x]));
    assert.deepEqual([...m.keys()].sort(), ["P-order", "P-order/empty", "P-order/error", "P-sent"]);
    const error = m.get("P-order/error")!, empty = m.get("P-order/empty")!, sent = m.get("P-sent")!;
    assert.deepEqual([error.steps, error.text], [["Gửi"], "Chọn lý do"]);
    assert.deepEqual([empty.needs, empty.text], ["Hết món", "Không có món"]);
    assert.deepEqual([sent.steps.slice(-2), sent.rules], [["Gửi", "Đồng ý"], ["R-1"]]);
    sameIds(w);
  });

  /** theme.css in a pack: its values and patterns win, everything else comes from the default set, and its checks still hold. */
  test("a product's own set on the default one", () => {
    const w = wave();
    w.draft();
    put(path.join(w.W, "pack/ui/theme.css"), ":root{--ui-accent:#0e9a62}\n.ui-ribbon{color:red}\n.xx-shell{display:grid}");
    put(path.join(w.W, "pack/ui/components.md"), '# X\n### Badge\n```html\n<span class="ui-ribbon">Của tôi</span>\n```\n### Shell\n```html\n<div class="xx-shell">{{snippet:Badge}}{{snippet:Spinner}}</div>\n```\n### Loop\n```html\n{{snippet:Loop}}\n```\n');
    const gen = (html: string, ok = true): string => w.gen({ pack: "../pack", places: [{ id: "a", title: "A", rules: ["R-1", "R-2"], html }], main: ["a"] }, ok);
    gen('{{snippet:Shell}}{{select key=k required label="Kỳ" options="Một|Hai"}}');
    let html = read(w.page);
    has(html, '<div class="xx-shell"><span class="ui-ribbon">Của tôi</span>');
    has(html, 'class="ui-label is-req"');
    before(html, "--ui-accent:#1f5fae", "--ui-accent:#0e9a62"); // the product's value comes last
    gen('{{date key=d label="Ngày" month=2026-12 from=22 to=2027-01-20 error="view=error: Chọn ngày" state=error}}');
    html = read(w.page);
    has(html, 'data-show-if="d=2027-01-20">20/01/2027<');
    lacks(html, "d=2027-01-21");
    lacks(html, 'data-show-if="d=21"');
    has(html, 'data-set="d_m=1"');
    has(html, 'role="alert" data-state="error"');
    for (const [bad, says] of [['<b class="ui-nope">x</b>', 'no class "ui-nope"'], ["<button>x</button>", "without a class"], ["{{snippet:Loop}}", "contains itself"]] as const) has(gen(bad, false), says);
  });

  test("a plan builds every screen", async () => {
    const { missionScreens, screenProblems, setRoot } = await import(pathToFileURL(WAVE).href) as typeof import("../src/wave.js"); // the source needs the build's edition
    const w = wave().W, plan = (s: string): string => put(path.join(w, "plan/plan.md"), "## Stages\n### S1: A\n" + s);
    put(path.join(w, "LAYOUT"), "2");
    fs.mkdirSync(path.join(w, "evidence/review"), { recursive: true });
    plan("Screens: none\n");
    assert.deepEqual(screenProblems(w), []); // a wave without a prototype
    put(path.join(w, "evidence/review/proto-check.json"), dumps({ map: [{ id: "P-a", place: "a", state: "", open: "?place=a", text: "Trả hàng" },
      { id: "P-a/error", place: "a", state: "error", open: "?place=a&state=e", text: "Hãy chọn", needs: "Lỗi" }, { id: "P-b", place: "b", state: "", open: "?place=b", text: "" }] }));
    plan("Screens: P-a, P-zzz\n");
    const out = screenProblems(w).join(" ");
    has(out, "P-zzz is not a screen");
    has(out, "P-b of the approved prototype is in no stage");
    plan("Screens: P-a\n### S2: B\nOwns: x\n## Risks\n- Unchanged: P-b — nằm ngoài thay đổi\n");
    assert.deepEqual(screenProblems(w), []);
    setRoot(path.dirname(w));
    const said = missionScreens(w, "S1");
    has(said, "P-a/error: ");
    has(said, '"Hãy chọn" · prepare: Lỗi');
    assert.equal(missionScreens(w, "S2"), "");
  });

  /** The same ids in the spec and in the draft of the walks. */
  function sameIds(w: Wave): void {
    const lint = (...lines: string[]): string => {
      put(path.join(w.W, "spec/spec.md"), "# Spec\n## Màn và trạng thái\n" + lines.join("\n") + "\n");
      return node(PHASE_A, ["lint", "spec", w.W]).stdout;
    };
    const out = lint("- P-order · Đơn", '- P-order/error · "Hãy chọn lý do trả" · bấm "Gửi"', "- P-help · Trợ giúp");
    has(out, "P-sent (Xong) is drawn in the approved prototype and has no line");
    has(out, 'P-order/error: "Hãy chọn lý do trả" is not what the approved prototype says');
    has(out, "P-help: the approved prototype has no such screen");
    const printed = node(PHASE_A, ["map", w.W]).stdout;
    lacks(lint(...printed.split("\n").filter((x) => x.startsWith("- "))).replaceAll("Phase A", ""), "P-"); // what map prints passes
    const f = put(path.join(w.W, "walks.json"), dumps({ prototype: "p", open: "/", walks: [{ id: "mine", place: "order", steps: ["x"] }] }));
    script("proto-walk.mjs", ["--init", path.join(w.W, "evidence/review/proto-check.json"), "--walks", f]);
    const { walks } = json<{ walks: { id: string; open: string; needs: string; steps: string[] }[] }>(f);
    assert.deepEqual(walks.map((x) => x.id), ["mine", "W-order-empty", "W-order-error", "W-sent"]); // what a person wrote stays
    assert.deepEqual([walks[1]!.open, walks[1]!.needs, walks[2]!.steps], ["TODO", "Hết món", ["Gửi"]]);
    assert.equal(script("proto-walk.mjs", ["--walks", f, "--build", "http://127.0.0.1:1", "--only", "P-order/empty", "--out", path.join(w.W, "ev")], w.W).code, 2);
  }

  /** Runs a browser script on the prototype: argv 2 is Playwright, argv 3 the page. */
  const drive = (w: Wave, name: string, js: string): Ran => run(process.execPath, [put(path.join(w.W, name), js), PW, pathToFileURL(w.page).href], { timeout: 60_000 });

  /** Faults three agents met while laying out apps: search brought back rows another filter hid, a simulated step closed the
   * dialog it belongs to, and a wrong table cell could not be drawn. */
  test("filter, review strip and cell errors", inBrowser, () => {
    const w = wave();
    w.draft();
    const html = `<div class="fw-sims"><button class="fw-sim" data-set="view=error">[Giả lập] Lỗi</button></div><input class="ui-input" data-capture="q" aria-label="Tìm">
<table class="ui-table" data-filter="q"><tbody><tr id="x" data-show-if="wh=b"><td>Áo A</td></tr><tr id="y"><td>Áo B</td></tr></tbody></table><input class="ui-cell-input" id="c" aria-label="Số" data-invalid-if="view=error">
<div class="ui-scrim" data-pop="dlg"><div class="ui-dialog" id="d">Hỏi</div></div>`;
    w.gen({ places: [{ id: "a", title: "A", rules: ["R-1", "R-2"], enter: "dlg=1", note: "breaks ux: UX-1 because x", html }], main: ["a"], frames: {} });
    has(read(w.page), "breaks ux: UX-1 because x</div>");
    const r = drive(w, "f.cjs", `const {chromium}=require(process.argv[2]);(async()=>{const b=await chromium.launch(),g=await b.newPage();await g.goto(process.argv[3]);
const see=()=>g.evaluate(()=>['x','y','d'].map(i=>!!document.getElementById(i).offsetParent||getComputedStyle(document.getElementById(i)).display!='none'&&document.getElementById(i).getClientRects().length>0));
await g.click('.fw-sim');const one=await see(),bad=await g.getAttribute('#c','aria-invalid');await g.keyboard.press('Escape');await g.fill('[data-capture=q]','ao');const two=await see();
console.log(JSON.stringify({one,bad,two}));await b.close()})()`);
    assert.deepEqual(JSON.parse(r.stdout || "{}"), { one: [false, true, true], bad: "true", two: [false, true, false] }, r.stderr);
  });

  /** STANDARD.md, type and heights: measured in the browser, with a pointer, in the phone frame and on a 320 px screen. */
  test("sizes keep the standard", inBrowser, () => {
    const w = wave();
    w.draft();
    const one = "{{snippet:Text field}}{{snippet:Buttons}}<table class='ui-table'><tr><td>1042</td><td>An</td></tr></table>{{snippet:Checkbox}}<h1 class='ui-title'>Ổ Ễ Ặ</h1>";
    w.gen({ places: [{ id: "web", title: "W", rules: ["R-1", "R-2"], frame: "app", html: one }, { id: "phone", title: "P", frame: "phone", html: '<div class="ui-body">' + one + "</div>" }],
      main: ["web"], frames: { app: "{{snippet:Web app}}", phone: "{{snippet:Phone app}}" } });
    const r = drive(w, "m.cjs", `const {chromium}=require(process.argv[2]);(async()=>{const b=await chromium.launch(),out={};
for(const [n,w,p] of [['web',1280,'web'],['phone',1280,'phone'],['narrow',320,'web']]){const g=await b.newPage({viewport:{width:w,height:800}});await g.goto(process.argv[3]+'?clean=1&place='+p);await g.evaluate(()=>document.fonts.ready);
out[n]=await g.evaluate(()=>{const q=s=>document.querySelector('.place.fw-on '+s),h=s=>Math.round(q(s).getBoundingClientRect().height),f=s=>getComputedStyle(q(s)).fontSize;
return {input:h('.ui-input'),btn:h('.ui-btn'),check:h('.ui-check'),row:h('.ui-table td'),text:f('.ui-input'),font:document.fonts.check('14px Geist','Ặ'),wide:document.documentElement.scrollWidth>innerWidth}})}
console.log(JSON.stringify(out));await b.close()})()`);
    const m = JSON.parse(r.stdout || "{}") as Record<string, unknown>;
    assert.deepEqual(m.web, { input: 32, btn: 32, check: 32, row: 40, text: "14px", font: true, wide: false }, r.stderr);
    assert.deepEqual(m.phone, { input: 44, btn: 44, check: 44, row: 56, text: "16px", font: true, wide: false });
    assert.deepEqual(m.narrow, { input: 44, btn: 44, check: 44, row: 48, text: "16px", font: true, wide: false });
  });

  test("every catalog entry generates", () => {
    const names = entries(), w = wave();
    assert.equal(names.length, count(catalog(), "```html"));
    w.draft();
    w.gen({ places: [{ id: "a", title: "A", rules: ["R-1", "R-2"], html: snippets(names) }], main: ["a"], frames: Object.fromEntries(FRAMES.map((n, i) => [`f${i}`, `{{snippet:${n}}}`])) });
  });

  test("the draft clicks through and a hidden state is found", inBrowser, () => {
    const w = wave(), f = w.c("places/items.html"), ev = path.join(w.W, "ev");
    w.draft("--frame", "phone");
    w.gen();
    const r = w.check(ev);
    has(r.stdout, '"pass":true', r.out);
    put(f, read(f).replaceAll('data-set="view=empty"', 'data-set="view=other"'));
    w.gen();
    has(w.check(ev).out, 'items: state "empty" is drawn but no click reaches it');
  });
});

/** `a` is in the text before `b`; both are there. */
function before(text: string, a: string, b: string): void {
  has(text, a); has(text, b);
  assert.ok(text.indexOf(a) < text.indexOf(b), `${a} is not before ${b}`);
}

/** Claude Design: req.md → brief and empty artboards → drawn artboards, read back → storyboard → prototype. */
describe("canvas", () => {
  function canvas() {
    const w = wave(), { c } = w;
    const board = (name: string): string => c(`canvas/project/${name}.dc.html`);
    const setBoard = (name: string, body: string, css = ""): string => put(board(name),
      `<!doctype html>\n<html><head><script src="./support.js"></script></head><body>\n<x-dc>\n<helmet><style>body{margin:0}${css}</style></helmet>\n${body}\n</x-dc>\n<script type="text/x-dc" data-dc-script>class Component extends DCLogic {}</script></body></html>`);
    const brief = (...more: string[]): string => {
      const r = script("proto-canvas.mjs", ["brief", "--req", c("req.md"), "--out", c("canvas"), ...more]);
      assert.equal(r.code, 0, r.out);
      return r.stdout;
    };
    const imported = (ok: boolean, more: string[]): string => {
      const r = script("proto-canvas.mjs", ["import", "--req", c("req.md"), "--canvas", c("canvas"), "--out", c("storyboard.json"), ...more]);
      assert.equal(r.code === 0, ok, r.out);
      return r.out;
    };
    return {
      ...w, board, setBoard, brief,
      draw: (): void => {
        brief();
        const items = (more: string): string => `<div class="app"><h1 id="t">Chọn món</h1>${more}<label for="n">Ghi chú</label><input id="n" value="hộp móp" data-capture="ghichu"><button>Nhận email</button><a class="b" href="sent.dc.html">Tiếp tục</a><a data-as="link" href="order.dc.html">Quay lại</a></div>`;
        const css = ".b{color:red} a:hover{color:blue} @media (max-width:600px){.b{color:green}} @keyframes k{from{opacity:0}to{opacity:1}}";
        setBoard("Main", items(""), css);
        setBoard("items.empty", items('<p data-state="empty">Đơn này không có món trả được.</p>'), css);
        setBoard("items.error", items("<p><b>Chưa gửi được</b></p>"), css); // no data-state: the quoted words say where it goes
        setBoard("order", '<div><a href="Main.dc.html">Trả hàng</a><a href="sent.dc.html">Xem yêu cầu</a></div>');
        setBoard("sent", "<div><p>Đã nhận</p></div>");
      },
      imp: (...more: string[]): string => imported(true, more),
      refused: (): string => imported(false, []),
    };
  }

  test("the brief asks for every screen and state", () => {
    const w = canvas(), out = w.brief("--system", "https://example.test/ds");
    has(out, "5 artboard(s), 5 new: Main.dc.html items.empty.dc.html items.error.dc.html order.dc.html sent.dc.html");
    const text = read(w.c("canvas/brief.md"));
    for (const part of ["P-items/error", 'Báo "Chưa gửi được"', '<a href="order.dc.html">', "https://example.test/ds", "- R-1 · When khách gửi"]) has(text, part);
    lacks(text, "nguồn:");
    const index = json<{ order: string[]; boards: Record<string, { x: number; y: number; w: number; h: number }> }>(w.c("canvas/project/canvas.json"));
    assert.deepEqual(index.order, Object.keys(index.boards));
    const boxes = Object.values(index.boards);
    boxes.forEach((a, i) => { for (const b of boxes.slice(i + 1)) assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), "artboards overlap"); });
    has(w.refused(), "still the empty artboard");
    w.setBoard("Main", "<p>Của tôi</p>");
    put(w.c("req.md"), REQ.replaceAll("| items | Không có món nào trả được | n/a |", "| items | Không có món nào trả được | Khung xám |"));
    has(w.brief(), "1 new: items.loading.dc.html"); // what is drawn stays
    has(read(w.board("Main")), "Của tôi");
  });

  test("artboards become the prototype", async (t) => {
    const w = canvas();
    w.draw();
    has(w.imp("--url", "https://example.test/c", "--version", "7"), "imported 5 artboard(s) into 3 place(s)");
    const story = json<Story>(w.story);
    assert.deepEqual([story.main, story.init, story.design.version], [["items", "sent"], "ghichu=hộp móp", "7"]);
    const items = read(w.c("places/items.html"));
    matches(items, /<button type="button" data-a class="b" data-go="sent" data-set="view=">Tiếp tục<\/button>/);
    matches(items, /<a href="#" data-go="order" data-set="view=">Quay lại<\/a>/);
    has(items, '<b data-state="error">Chưa gửi được</b>');
    has(items, '<label for="items-empty-n">'); // five artboards on one page: no id twice
    has(items, "<button data-static>Nhận email</button>");
    const css = read(w.c("places/canvas.css"));
    has(css, '@scope ([data-dc="items"],[data-dc="items.empty"],[data-dc="items.error"]) {'); // one copy for the same styles
    before(css, "@keyframes k", "@scope");
    has(css, ":where(a,[data-a]):hover{color:blue}");
    w.gen();
    const out = w.lint();
    for (const bad of ["canvas:", "leads to", "does not draw it", "still the draft"]) lacks(out, bad);
    await t.test("in the browser", inBrowser, () => {
      const r = w.check(w.c("review"), "--places", "items,order,sent", "--req", w.c("req.md"));
      assert.equal(r.code, 0, r.out);
      const names = json<{ map: Screen[] }>(w.c("review/proto-check.json")).map.map((m) => m.id);
      assert.deepEqual(["P-items", "P-items/empty", "P-items/error", "P-order", "P-sent"].filter((x) => !names.includes(x)), [], names.join(" "));
    });
  });

  test("what an independent artist ran into", async (t) => {
    const w = canvas();
    w.draw();
    const body = (more: string): string => `<div><select data-capture="khoa"><option>Tim</option><option>Da</option></select><p data-bind="khoa"></p>${more}
<a href="items.phone-wrong.dc.html" data-set="ngay=2">Tiếp tục</a><a href="sent.dc.html">Gửi</a><a href="order.dc.html">Quay lại</a>
<p data-show-if="ngay=2" style="color: red; display: none">Ngày 2</p><button class="fw-sim" style="color:red" data-set="ngay=3">[Giả lập] Điền mẫu</button></div>`;
    for (const [name, more] of [["Main", ""], ["items.empty", '<p data-state="empty">Trống</p>'], ["items.error", '<p data-state="error">Chưa gửi được</p>'], ["items.phone-wrong", '<p data-state="phone-wrong">Số chưa đủ</p>']] as const) w.setBoard(name, body(more));
    has(w.imp(), "imported 6 artboard(s)");
    const items = read(w.c("places/items.html"));
    assert.equal(count(items, 'data-set="ngay=2;view=phone-wrong"'), 4); // both survive, in one attribute
    assert.equal(count(items, "[Giả lập] Điền mẫu"), 1);
    before(items, "Điền mẫu", "data-dc=");
    lacks(items, "display: none");
    const story = json<Story>(w.story);
    assert.equal(story.init, "khoa=Tim");
    story.places[0]!.enter = "ngay=";
    put(w.story, dumps(story, false));
    w.imp();
    assert.equal(json<Story>(w.story).places[0]!.enter, "ngay=");
    w.gen();
    await t.test("in the browser", inBrowser, () => {
      const js = `const {chromium}=require(process.argv[1]);(async()=>{const b=await chromium.launch(),p=await b.newPage();await p.goto('file://'+process.argv[2]);
const v=(n)=>p.locator(\`[data-dc="\${n}"] \`+'select').inputValue();await p.locator('[data-dc="items"] select').selectOption('Da');await p.locator('[data-dc="items"] >> text=Tiếp tục').click();
console.log(await v('items.phone-wrong'),(await p.evaluate(()=>window.__fw.state())).khoa,await p.locator('[data-dc="items.phone-wrong"] >> text=Ngày 2').isVisible());await b.close()})()`;
      const r = run(process.execPath, ["-e", js, PW, w.page], { timeout: 60_000 });
      assert.equal(r.stdout.trim(), "Da Da true", r.stderr); // the hidden copies of the list do not win
    });
  });

  test("drift between canvas, requirement and places is stopped", () => {
    const w = canvas(), f = w.c("places/sent.html");
    w.draw();
    w.imp();
    w.gen();
    const was = read(f);
    put(f, was.replaceAll("Đã nhận", "Xong"));
    has(w.lint(), "canvas: places/sent.html is not what the canvas copy gives");
    put(f, was);
    w.setBoard("sent", "<div><p>Đã nhận yêu cầu</p></div>");
    has(w.lint(), "canvas:"); // read back, not imported yet
    has(w.imp(), 'changed places/sent.html: -"Đã nhận" +"Đã nhận yêu cầu"');
    w.setBoard("items.error", read(w.board("items.error")).split("<x-dc>")[1]!.split("</helmet>")[1]!.split("</x-dc>")[0]!.replaceAll("Chưa gửi được", "Lỗi rồi"));
    has(w.refused(), 'req.md says "Chưa gửi được" for P-items/error');
    w.setBoard("order", '<a href="Main.dc.html">Trả hàng</a>');
    has(w.refused(), 'P-order: the button "Xem yêu cầu" of req.md is on none');
    fs.unlinkSync(w.board("order"));
    has(w.refused(), "order.dc.html: missing; P-order of req.md is not drawn");
  });

  test("only plain markup comes back", () => {
    const w = canvas();
    w.draw();
    for (const [body, why] of [["<p>{{ten}}</p>", "a {{hole}}"], ['<sc-for list="x"><p>a</p></sc-for>', "a repeat"], ["<script>1</script>", "a script"], ['<img src="x"onerror="a()">', "a handler"],
      ['<a href="javascript:a()">x</a>', "a script address"], ['<img src="https://example.test/a.png">', "a picture from the web"], ['<iframe src="a"></iframe>', "a script, a form or an embed"],
      ['<img src="../../../../etc/hostname">', "file not found"], ['<img src="/_blob/ab1">', "save it as ab1.<ext>"], ['<a href="khac.dc.html">x</a>', "no screen or state"]] as const) {
      w.setBoard("sent", `<p>Đã nhận</p>${body}`);
      has(w.refused(), why, body);
    }
    w.setBoard("sent", '<p>Đã nhận</p><img alt="" src="/_blob/ab1">');
    put(w.c("canvas/assets/ab1.png"), Buffer.from("\x89PNG", "latin1"));
    w.imp();
    has(read(w.c("places/sent.html")), "data:image/png;base64,iVBORw==");
  });
});

describe("walks of a build against the prototype", inBrowser, () => {
  const page = (time: string, more = ""): string => `<!doctype html><meta charset="utf-8"><body><button onclick="s.textContent='Giao lúc '+t">Đặt giao</button>
<div role="status" id="s"></div><script>var t='${time}'</script>${more}</body>`;
  type Walk = { proto?: string; mask?: string[] } & Record<string, unknown>;
  function walk(build: string, { proto = page("19:00"), mask = [], ...more }: Walk = {}): Ran {
    const root = tmp();
    put(path.join(root, "p.html"), proto);
    put(path.join(root, "b.html"), build);
    put(path.join(root, "w.json"), dumps({ prototype: "p.html", build: pathToFileURL(root).href + "/", mask,
      walks: [{ id: "W-start", place: "start", open: "b.html", steps: ["Đặt giao"], ...more }] }));
    const r = script("proto-walk.mjs", ["--walks", "w.json", "--out", "ev"], root);
    assert.ok(r.code === 2 || "skip" in more || fs.existsSync(path.join(root, "ev/W-start.png")), r.out);
    return r;
  }

  test("same and different", () => {
    assert.equal(walk(page("19:00")).code, 0);
    const r = walk(page("18:30"));
    assert.equal(r.code, 1);
    has(r.out, "missing in the build: status: Giao lúc 19:00");
    assert.equal(walk(page("18:30"), { mask: ["\\d{1,2}:\\d{2}"] }).code, 0); // data that cannot be seeded
  });

  test("a missing control and an accepted difference", () => {
    has(walk("<p>Trống</p>").out, 'no control named "Đặt giao"');
    const extra = page("19:00", "<button>In phiếu</button>");
    has(walk(extra).out, 'not in the prototype: button "In phiếu"');
    assert.equal(walk(extra, { accept: [{ has: "In phiếu", why: "decisions.md:12" }] }).code, 0);
    assert.equal(walk(extra, { accept: [{ has: "In phiếu" }] }).code, 2); // no reason, no exception
  });

  test("what must stay and what is judged", () => {
    const form = (body: string): string => `<!doctype html><meta charset="utf-8"><body><h1>Lý do trả</h1>${body}</body>`;
    const drawn = form('<label><input type="radio" name="r">Sai cỡ</label><label><input type="radio" name="r">Hàng lỗi</label><button>Gửi yêu cầu</button><p>Hoàn tiền trong 5 ngày</p>');
    const other = form("<label>Lý do <select><option>Chọn</option><option>Sai cỡ</option><option>Hàng lỗi</option></select></label><button>Gửi yêu cầu</button><p>Hoàn tiền trong 5 ngày</p>");
    let r = walk(other, { proto: drawn, steps: ["Sai cỡ"], state: "error" }); // another control, the same choice: picked in the list, then judged
    assert.equal(r.code, 0, r.out);
    has(r.out, 'another kind of control: radio → option for "Hàng lỗi"');
    for (const [wrong, by, says] of [["Gửi yêu cầu", "Xong", 'missing in the build: button "Gửi yêu cầu"'], ["<button>", "<button disabled>", "other state: the prototype has button"], ["Hoàn tiền trong 5 ngày", "Xong", null]] as const) {
      r = walk(drawn.replaceAll(wrong, by), { proto: drawn, steps: [] });
      assert.equal(r.code, says ? 1 : 0, r.out);
      has(r.out, says ?? 'words of the prototype not on the screen: "Hoàn tiền trong 5 ngày"');
    }
    const bad = drawn.replaceAll("Gửi yêu cầu", "Gửi");
    r = walk(bad, { proto: drawn, steps: [], accept: [{ has: "Gửi", why: "looks fine to me" }] });
    assert.deepEqual([r.code, r.out.includes("must cite the line")], [1, true], r.out); // QA cannot approve a lost word on its own
    assert.equal(walk(bad, { proto: drawn, steps: [], accept: [{ has: "Gửi", why: "spec.md:41" }] }).code, 0);
    r = walk(drawn, { proto: drawn, steps: [], state: "error", says: "Chưa gửi được / Hoàn tiền trong 5 ngày" });
    assert.deepEqual([r.code, count(r.out, "approved words of this state")], [1, 1], r.out);
  });

  test("order and skip", () => {
    const [ab, ba] = ["AB", "BA"].map((x) => page("19:00", `<button>${x[0]}</button><button>${x[1]}</button>`)) as [string, string];
    assert.equal(walk(ab, { proto: ab }).code, 0);
    let r = walk(ba, { proto: ab });
    assert.deepEqual([r.code, r.out.includes('different order: the build has button "B" before button "A"')], [0, true], r.out); // to judge, not a defect
    r = walk(ab, { skip: "shown under 0,1 s on a local build" });
    assert.deepEqual([r.code, r.out.includes("SKIPPED")], [0, true]);
  });
});

/** qa.mjs lint: every place of the approved prototype has a basis item, a case and a walk. */
test("the places of the prototype are tested", () => {
  const root = tmp(), w = (rel: string): string => path.join(root, ".wave/shop-list", rel), q = (rel: string): string => path.join(root, ".qa/shop-list", rel);
  put(w("LAYOUT"), "2\n");
  put(w("plan/plan.md"), "| AC-1 | The list shall keep order | t | P1 |\n");
  put(w("spec/spec.md"), "### R-1 · x\n- Kịch bản: Cho a, khi b, thì c\n");
  put(w("concept/storyboard.json"), dumps({ places: [{ id: "start" }, { id: "done" }] }));
  const covers = ["AC-1", "R-1", "P-start"];
  const basis: Record<string, string>[] = [{ id: "AC-1", kind: "ac", text: "The list shall keep order", priority: "P1" }, { id: "R-1", kind: "spec", text: "x", priority: "P1" },
    { id: "P-start", kind: "place", text: "Màn bắt đầu", priority: "P1" }];
  const lint = (wave: string | null = "shop-list"): string => {
    put(q("testcases.yml"), dumps({ slug: "shop-list", wave, feature: "f", surfaces: ["web"], viewports: ["desktop"], basis,
      cases: [{ id: "TC-W-001", title: "Order kept", covers, type: "functional", priority: "P1", surface: "web",
        steps: ["Open the order"], expected: ["ui: order 2,1"], status: "ready", viewports: ["desktop"] }] }));
    return node(QA, ["lint", "shop-list"], { cwd: root }).out;
  };
  has(lint(null), "this run is not linked to it"); // without the link nothing of the prototype would be tested
  let out = lint();
  has(out, 'P-done: place "done" of the approved prototype is not a basis item');
  has(out, "P-start: no walk in walks.json");
  put(q("walks.json"), dumps({ walks: [{ id: "W-start", place: "start" }] }));
  basis.push({ id: "P-done", kind: "place", text: "Màn xong", priority: "P2", walk: "n/a: only a printed page" });
  covers.push("P-done");
  out = lint();
  lacks(out, "P-start:");
  lacks(out, "P-done:");
  put(w("evidence/review/proto-check.json"), dumps({ map: [{ id: "P-start", place: "start", state: "" }, { id: "P-start/error", place: "start", state: "error" }, { id: "P-start/loading", place: "start", state: "loading" }] }));
  has(lint(), "P-start/error: this state of the approved prototype has no walk");
  put(q("walks.json"), dumps({ walks: [{ id: "W-start", place: "start" }, { id: "W-e", place: "start", state: "error" }, { id: "W-l", place: "start", state: "loading", skip: "x" }] }));
  out = lint();
  lacks(out, "P-start/error");
  has(out, "P-start/loading: skip needs its reason");
  /** The hand-over criterion of qa status for these results of the walks. */
  const kept = (...results: { id: string; same: boolean; review?: string[] }[]): string => {
    put(q("evidence/walks/walks.json"), dumps({ results }));
    return node(QA, ["status", "shop-list"], { cwd: root }).stdout.split("\n").find((x) => x.includes("trên prototype")) ?? "";
  };
  has(kept({ id: "W-start", same: true, review: [] }), "chưa so 1: W-e");
  has(kept({ id: "W-start", same: true }, { id: "W-e", same: false }), "khác điều đã duyệt: W-e");
  has(kept({ id: "W-start", same: true }, { id: "W-e", same: true, review: ["x"] }), "1 chỗ khác chưa xét: W-e");
  has(kept({ id: "W-start", same: true }, { id: "W-e", same: true, review: [] }), "2 màn/trạng thái");
});
