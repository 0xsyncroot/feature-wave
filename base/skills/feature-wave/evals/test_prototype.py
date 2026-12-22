"""The kit (real product controls in a prototype), prototype walks against a build, and the lint that asks for them.
Run: python3 -m unittest base/skills/feature-wave/evals/test_prototype.py"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

# Test the shipped files: the built solo payload (run tools/build.py first), or FW_SKILL_DIR.
SKILL = Path(os.environ.get("FW_SKILL_DIR") or Path(__file__).resolve().parents[4] / "dist/solo/.claude/skills/feature-wave")
NODE = shutil.which("node")
PW = os.environ.get("PW_PATH")
# The generator is tested with a stub kit; real components need a React app, see MAINTENANCE.md for the apps tried.
KIT = {"repo": "", "commit": "abc", "components": {"Button": {"module": "Button.tsx", "required": []},
                                                    "Toggle": {"module": "Toggle.tsx", "required": ["onChange"]}}, "files": {}}


def run(script, *args, cwd=None):
    return subprocess.run([NODE, str(SKILL / "scripts" / script), *map(str, args)], cwd=cwd, capture_output=True, text=True, encoding="utf-8", timeout=90)


@unittest.skipUnless(NODE, "needs node")
class Kit(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.repo, self.kit = self.root / "repo", self.root / "pack/ui/kit"
        self.repo.mkdir()
        self.kit.mkdir(parents=True)
        (self.repo / "Button.tsx").write_text("export function Button() {}\n", encoding="utf-8")
        import hashlib
        fp = hashlib.sha256((self.repo / "Button.tsx").read_bytes()).hexdigest()[:12]
        (self.kit / "kit.json").write_text(json.dumps(dict(KIT, repo=str(self.repo), files={"Button.tsx": fp})), encoding="utf-8")
        (self.kit / "kit.js").write_text("window.FwKit={};", encoding="utf-8")
        (self.kit / "kit.css").write_text(".btn{color:red}", encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def gen(self, html, ok=True, **kw):
        story = {"title": "T", "pack": "pack", "places": [{"id": "start", "title": "S", "html": html}], **kw}
        (self.root / "s.json").write_text(json.dumps(story), encoding="utf-8")
        r = run("proto-gen.mjs", "--story", self.root / "s.json", "--out", self.root / "p.html")
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        return r.stdout + r.stderr

    def test_places_draw_with_the_real_controls(self):
        out = self.gen("""<fw-kit c="Toggle" props='{"checked":"$on=1"}' data-set="on=1"></fw-kit>""")
        self.assertIn("kit: Toggle", out)
        html = (self.root / "p.html").read_text(encoding="utf-8")
        self.assertIn(".btn{color:red}", html)
        self.assertIn('window.FwKitRequired = {"Toggle":["onChange"]}', html)
        self.assertIn("function apply() {\n    fwKit(state, holds);", html)
        first = (self.root / "p.html").read_bytes()
        self.gen("""<fw-kit c="Toggle" props='{"checked":"$on=1"}' data-set="on=1"></fw-kit>""")
        self.assertEqual(first, (self.root / "p.html").read_bytes())

    def test_look_alikes_are_refused(self):
        self.assertIn('the kit has no "Buton"', self.gen('<fw-kit c="Buton">Lưu</fw-kit>', ok=False))
        self.assertIn("hand-drawn <button>", self.gen('<button data-go="start">Lưu</button>', ok=False))
        self.assertIn("props is not JSON", self.gen("<fw-kit c=\"Button\" props='{variant}'>Lưu</fw-kit>", ok=False))
        self.gen('<button class="fw-approx" data-go="start">Lưu</button>')  # a missing control is marked and listed
        shutil.rmtree(self.kit)
        self.assertIn("needs a kit", self.gen('<fw-kit c="Button">Lưu</fw-kit>', ok=False))

    def test_a_kit_older_than_the_code_is_reported(self):
        self.assertNotIn("older than the code", self.gen('<fw-kit c="Button">Lưu</fw-kit>'))
        (self.repo / "Button.tsx").write_text("export function Button() { return 1 }\n", encoding="utf-8")
        self.assertIn("older than the code (1 file(s): Button.tsx)", self.gen('<fw-kit c="Button">Lưu</fw-kit>'))

    def test_review_aids_stay_out_of_the_product_screen(self):
        html_in = '<div class="fw-sims"><button class="fw-sim" data-set="x=1">[Giả lập] Mất mạng</button></div><p>Màn</p>'
        self.assertNotIn("inside the product screen", self.gen(html_in, frames={"app": "<main>{{content}}</main>"},
                         places=[{"id": "start", "title": "S", "frame": "app", "html": html_in}]))
        html = (self.root / "p.html").read_text(encoding="utf-8")
        self.assertIn("</div><main><p>Màn</p></main>", html)
        self.assertIn('class="fw-nomarks"', html)
        self.assertIn("inside the product screen", self.gen('<p>Màn</p><button class="fw-sim" data-set="x=1">[Giả lập]</button>'))


@unittest.skipUnless(NODE, "needs node")
class KitBuilder(unittest.TestCase):
    def test_says_what_is_missing(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root / "package.json").write_text("{}", encoding="utf-8")
            (root / "Button.tsx").write_text("export function Button() { return null }\n", encoding="utf-8")
            (root / "Page.tsx").write_text("const a = <Button/>;\nconst b = <Button/>;\n", encoding="utf-8")
            r = run("proto-kit.mjs", "--init", "--repo", root, "--out", root / "k")
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertEqual(json.loads((root / "k/kit.config.json").read_text(encoding="utf-8"))["modules"], ["Button.tsx"])
            r = run("proto-kit.mjs", "--config", root / "k/kit.config.json")
            self.assertEqual(r.returncode, 1)
            self.assertIn("not a React app", r.stderr)


REQ = """# Concept & requirement: Trả hàng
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
"""


class Concept(unittest.TestCase):
    """A wave with a req.md; the helpers of the two ways to draw it."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.W = Path(self.tmp.name) / "w"
        self.c = self.W / "concept"
        self.c.mkdir(parents=True)
        (self.W / "LAYOUT").write_text("2\n", encoding="utf-8")
        (self.c / "req.md").write_text(REQ, encoding="utf-8")

    def tearDown(self):
        self.tmp.cleanup()

    def draft(self, *more):
        r = run("proto-draft.mjs", "--req", self.c / "req.md", "--out", self.c / "storyboard.json", *more)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return r.stdout

    def gen(self, ok=True, **kw):
        f = self.c / "storyboard.json"
        story = dict(json.loads(f.read_text(encoding="utf-8")), **kw)
        f.write_text(json.dumps(story, ensure_ascii=False), encoding="utf-8")
        r = run("proto-gen.mjs", "--story", f, "--out", self.c / "prototype.html", "--req", self.c / "req.md")
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        return r.stdout + r.stderr

    def lint(self):
        return subprocess.run([sys.executable, "-I", str(SKILL / "scripts/phase-a.py"), "lint", "concept", str(self.W)], capture_output=True, text=True, encoding="utf-8").stdout


@unittest.skipUnless(NODE, "needs node")
class OwnPrototype(Concept):
    """No design tool and no product controls: req.md → draft → default control set → prototype."""

    def test_draft_follows_the_requirement(self):
        self.assertIn("drafted 3 place(s): items order sent", self.draft())
        items = (self.c / "places/items.html").read_text(encoding="utf-8")
        self.assertRegex(items, r'data-go="sent"[^>]*>Tiếp tục<.*data-go="order"[^>]*>Quay lại<')  # the n-th button, the n-th target
        self.assertIn('data-state="empty" data-show-if="view=empty"><p>[Không có món nào trả được]</p>', items)  # not n/a; no quotes in req.md, so it is a description and the words are still to write
        self.assertIn("<span>Chưa gửi được</span>", items)  # the quoted words are the product's
        for gone in ("loading", "denied", "many"):
            self.assertNotIn(f'data-state="{gone}"', items)
        self.assertEqual((self.c / "places/order.html").read_text(encoding="utf-8").count("data-go="), 2)  # a continuation row
        self.assertIn("still a draft from proto-draft: items order sent", self.gen())
        out = self.lint()
        self.assertIn("items: still the draft of proto-draft.mjs", out)
        self.assertNotIn("leads to", out)
        self.assertNotIn("does not draw it", out)

    def test_a_second_run_keeps_the_work(self):
        self.draft()
        f = self.c / "places/items.html"
        f.write_text('<p>Của tôi</p><button class="ui-btn" data-go="sent">Gửi</button>', encoding="utf-8")
        req = self.c / "req.md"
        req.write_text(REQ.replace("| sent · Đã gửi", "| help · Trợ giúp | nút \"Đóng\" | order | R-2 |\n| sent · Đã gửi"), encoding="utf-8")
        self.assertIn("drafted 1 place(s): help · kept items order sent", self.draft())
        self.assertIn("Của tôi", f.read_text(encoding="utf-8"))
        out = self.lint()
        self.assertIn('items: concept/req.md has the state empty ("Không có món nào trả được"), the place does not draw it', out)
        self.assertIn("items: the breadboard leads to order, the storyboard has no data-go to it", out)
        f.write_text("<fw-kit c=\"Bar\" on='{\"[aria-label=Lùi]\":{\"go\":\"order\"}}'></fw-kit>", encoding="utf-8")
        self.assertNotIn("the breadboard leads to order", self.lint())  # a link inside a real component counts

    def test_default_set_is_closed(self):
        self.draft()
        self.gen(theme={"accent": "#2f6b4f", "radius": "10px"})
        self.assertIn(":root{--ui-accent:#2f6b4f;--ui-radius:10px}", (self.c / "prototype.html").read_text(encoding="utf-8"))
        self.assertIn("under 4.5", self.gen(ok=False, theme={"accent": "#ffd54a"}))
        self.gen(theme={"accent": "#ffd54a", "accent-ink": "#18212d"})
        self.assertIn("theme.colour", self.gen(ok=False, theme={"colour": "red"}))
        self.gen(theme={})
        f = self.c / "places/sent.html"
        f.write_text('<p class="ui-heading">x</p><button data-go="order">Về</button>', encoding="utf-8")
        out = self.gen(ok=False)
        self.assertIn('no class "ui-heading"', out)
        self.assertIn("<button> without a class of the default set", out)

    def test_colours_keep_the_standard(self):
        """STANDARD.md, contrast: computed from tokens.css, not promised."""
        import re
        css = (SKILL / "default-ui/tokens.css").read_text(encoding="utf-8")
        c = dict(re.findall(r"--ui-([\w-]+):(#[0-9a-f]{6})", css))

        def lum(h):
            v = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
            r, g, b = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
            return 0.2126 * r + 0.7152 * g + 0.0722 * b

        def ratio(a, b):
            x, y = sorted((lum(a), lum(b)), reverse=True)
            return (x + 0.05) / (y + 0.05)

        def mix(a, share, b):
            return "#" + "".join("%02x" % round(int(a[i:i + 2], 16) * share + int(b[i:i + 2], 16) * (1 - share)) for i in (1, 3, 5))
        for ground in ("surface", "bg"):
            for text in ("text", "muted", "accent", "danger"):
                self.assertGreaterEqual(ratio(c[text], c[ground]), 4.5, (text, ground))
            for part in ("line-strong", "accent"):
                self.assertGreaterEqual(ratio(c[part], c[ground]), 3, (part, ground))
        self.assertGreaterEqual(ratio(c["accent-ink"], c["accent"]), 4.5)
        for s, share in (("ok", 0.12), ("warn", 0.12), ("danger", 0.10)):  # a badge: the word on its own tint
            self.assertGreaterEqual(ratio(c[s], mix(c[s], share, "#ffffff")), 4.5, s)

    def test_every_pattern_of_the_catalog_generates(self):
        import re
        self.draft()
        names = [n for n in re.findall(r"^### (.+)$", (SKILL / "default-ui/components.md").read_text(encoding="utf-8"), re.M) if n not in ("Web app", "Phone app", "Single page")]
        self.assertGreater(len(names), 65)
        self.gen(places=[{"id": "all", "title": "A", "rules": ["R-1", "R-2"], "html": "".join("{{snippet:%s}}" % n for n in names)}], main=["all"])
        html = (self.c / "prototype.html").read_text(encoding="utf-8")
        self.assertNotIn("{{", html.split("<body")[1])

    def test_lists_are_never_the_browsers(self):
        self.draft()
        f = self.c / "places/sent.html"
        go = '<button class="ui-btn" data-go="order">Về</button>'
        for markup, says in (('<select class="ui-select"><option>A</option></select>', "write {{select"), ("{{icon:nope}}", 'no icon "nope"'),
                             ('{{select key=a options="A|B"}}', 'needs key='), ('{{select key=a label="L" options="Đá|Da"}}', 'two options are "da"'),
                             ('{{menu key=a label="L" items="Sửa > Chỗ Khác"}}', 'write "> place"'), ('{{date key=a label="L"}}', "month=YYYY-MM"),
                             ('{{select key=a label="L" option="A"}}', 'has no "option"')):
            f.write_text(markup + go, encoding="utf-8")
            self.assertIn(says, self.gen(ok=False), markup)

    @unittest.skipUnless(PW, "needs PW_PATH")
    def test_lists_open_and_the_map_names_every_state(self):
        """A list and a dialog are pressed like a user does; the checker leaves a map of screens and states for spec, plan and tests."""
        self.draft()
        bar = '<button class="ui-btn" data-set="off=1" disabled>Tắt</button>'  # an option that is off is not a crash
        places = [{"id": "order", "title": "Đơn", "rules": ["R-2"], "html": '<div class="fw-sims"><button class="fw-sim" data-set="view=empty">[Giả lập] Hết món</button><button class="fw-sim" data-set="view=">[Giả lập] Thường</button></div>'
                   '{{select key=why label="Lý do" options="Sai cỡ|Hàng lỗi"}}' + bar + '<div data-state="empty" data-show-if="view=empty">Không có món<button class="ui-btn" data-set="view=">Tải lại</button></div>'
                   '<p class="ui-error" data-state="error" data-show-if="err=1">Chọn lý do</p><button class="ui-btn" data-show-if="why=" data-set="err=1">Gửi</button><button class="ui-btn" data-hide-if="why=" data-set="dlg=ok">Gửi</button>'
                   '<div class="ui-scrim" data-pop="dlg=ok"><div class="ui-dialog" role="dialog"><button class="ui-btn" data-go="sent" data-set="dlg=">Đồng ý</button></div></div>'},
                  {"id": "sent", "title": "Xong", "rules": ["R-1"], "html": '<p>Đã nhận</p><button class="ui-btn" data-go="order" data-set="why=;err=">Về</button>'}]
        self.gen(places=places, main=["order", "sent"], entry={"candidate": "C-1", "place": "order"})
        out = self.W / "evidence/review"
        r = run("proto-check.mjs", "--file", self.c / "prototype.html", "--req", self.c / "req.md", "--out", out, "--no-shots")
        self.assertIn("can be pressed in no reachable state", r.stdout)  # "Tắt" is always off
        places[0]["html"] = places[0]["html"].replace(bar, "")
        self.gen(places=places)
        r = run("proto-check.mjs", "--file", self.c / "prototype.html", "--req", self.c / "req.md", "--out", out, "--no-shots")
        self.assertIn('"pass":true', r.stdout, r.stdout + r.stderr)
        m = {x["id"]: x for x in json.loads((out / "proto-check.json").read_text(encoding="utf-8"))["map"]}
        self.assertEqual(sorted(m), ["P-order", "P-order/empty", "P-order/error", "P-sent"])
        self.assertEqual((m["P-order/error"]["steps"], m["P-order/error"]["text"]), (["Gửi"], "Chọn lý do"))
        self.assertEqual((m["P-order/empty"]["needs"], m["P-order/empty"]["text"]), ("Hết món", "Không có món"))
        self.assertEqual((m["P-sent"]["steps"][-2:], m["P-sent"]["rules"]), (["Gửi", "Đồng ý"], ["R-1"]))
        self.chain(m)

    def test_a_products_own_set_on_the_default_one(self):
        """theme.css in a pack: its values and patterns win, everything else comes from the default set, and its checks still hold."""
        self.draft()
        ui = self.W / "pack/ui"
        ui.mkdir(parents=True)
        (ui / "theme.css").write_text(":root{--ui-accent:#0e9a62}\n.ui-ribbon{color:red}\n.xx-shell{display:grid}", encoding="utf-8")
        (ui / "components.md").write_text("# X\n### Badge\n```html\n<span class=\"ui-ribbon\">Của tôi</span>\n```\n### Shell\n```html\n<div class=\"xx-shell\">{{snippet:Badge}}{{snippet:Spinner}}</div>\n```\n### Loop\n```html\n{{snippet:Loop}}\n```\n", encoding="utf-8")
        page = lambda html: [{"id": "a", "title": "A", "rules": ["R-1", "R-2"], "html": html}]
        self.gen(pack="../pack", places=page('{{snippet:Shell}}{{select key=k required label="Kỳ" options="Một|Hai"}}'), main=["a"])
        html = (self.c / "prototype.html").read_text(encoding="utf-8")
        self.assertIn('<div class="xx-shell"><span class="ui-ribbon">Của tôi</span>', html)
        self.assertIn('class="ui-label is-req"', html)
        self.assertLess(html.index("--ui-accent:#1f5fae"), html.index("--ui-accent:#0e9a62"))  # the product's value comes last
        self.gen(pack="../pack", places=page('{{date key=d label="Ngày" month=2026-12 from=22 to=2027-01-20 error="view=error: Chọn ngày" state=error}}'), main=["a"])
        html = (self.c / "prototype.html").read_text(encoding="utf-8")
        self.assertIn('data-show-if="d=2027-01-20">20/01/2027<', html)
        self.assertNotIn("d=2027-01-21", html)
        self.assertNotIn('data-show-if="d=21"', html)
        self.assertIn('data-set="d_m=1"', html)
        self.assertIn('role="alert" data-state="error"', html)
        for bad, says in (('<b class="ui-nope">x</b>', 'no class "ui-nope"'), ("<button>x</button>", "without a class"), ("{{snippet:Loop}}", "contains itself")):
            self.assertIn(says, self.gen(ok=False, pack="../pack", places=page(bad), main=["a"]))

    def test_a_plan_builds_every_screen(self):
        import importlib.machinery, importlib.util
        l = importlib.machinery.SourceFileLoader("wave_cli", str(SKILL / "scripts/wave"))
        m = importlib.util.module_from_spec(importlib.util.spec_from_loader("wave_cli", l))
        l.exec_module(m)
        w = self.W
        (w / "LAYOUT").write_text("2", encoding="utf-8")
        for d in ("plan", "evidence/review"):
            (w / d).mkdir(parents=True, exist_ok=True)
        plan = lambda s: (w / "plan/plan.md").write_text("## Stages\n### S1: A\n" + s, encoding="utf-8")
        plan("Screens: none\n")
        self.assertEqual(m.screen_problems(w), [])  # a wave without a prototype
        ids = [{"id": "P-a", "place": "a", "state": "", "open": "?place=a", "text": "Trả hàng"}, {"id": "P-a/error", "place": "a", "state": "error", "open": "?place=a&state=e", "text": "Hãy chọn", "needs": "Lỗi"}, {"id": "P-b", "place": "b", "state": "", "open": "?place=b", "text": ""}]
        (w / "evidence/review/proto-check.json").write_text(json.dumps({"map": ids}), encoding="utf-8")
        plan("Screens: P-a, P-zzz\n")
        out = " ".join(m.screen_problems(w))
        self.assertIn("P-zzz is not a screen", out)
        self.assertIn("P-b of the approved prototype is in no stage", out)
        plan("Screens: P-a\n### S2: B\nOwns: x\n## Risks\n- Unchanged: P-b — nằm ngoài thay đổi\n")
        self.assertEqual(m.screen_problems(w), [])
        m.ROOT = self.W.parent
        said = m.mission_screens(w, "S1")
        self.assertIn('P-a/error: ', said)
        self.assertIn('"Hãy chọn" · prepare: Lỗi', said)
        self.assertEqual(m.mission_screens(w, "S2"), "")

    def chain(self, m):
        """The same ids in the spec and in the draft of the walks."""
        def lint(*lines):
            (self.W / "spec").mkdir(exist_ok=True)
            (self.W / "spec/spec.md").write_text("# Spec\n## Màn và trạng thái\n" + "\n".join(lines) + "\n", encoding="utf-8")
            return subprocess.run([sys.executable, "-I", str(SKILL / "scripts/phase-a.py"), "lint", "spec", str(self.W)], capture_output=True, text=True, encoding="utf-8").stdout
        out = lint('- P-order · Đơn', '- P-order/error · "Hãy chọn lý do trả" · bấm "Gửi"', '- P-help · Trợ giúp')
        self.assertIn("P-sent (Xong) is drawn in the approved prototype and has no line", out)
        self.assertIn('P-order/error: "Hãy chọn lý do trả" is not what the approved prototype says', out)
        self.assertIn("P-help: the approved prototype has no such screen", out)
        printed = subprocess.run([sys.executable, "-I", str(SKILL / "scripts/phase-a.py"), "map", str(self.W)], capture_output=True, text=True, encoding="utf-8").stdout
        self.assertNotIn("P-", lint(*[x for x in printed.splitlines() if x.startswith("- ")]).replace("Phase A", ""))  # what map prints passes
        w = self.W / "walks.json"
        w.write_text(json.dumps({"prototype": "p", "open": "/", "walks": [{"id": "mine", "place": "order", "steps": ["x"]}]}), encoding="utf-8")
        run("proto-walk.mjs", "--init", self.W / "evidence/review/proto-check.json", "--walks", w)
        walks = json.loads(w.read_text(encoding="utf-8"))["walks"]
        self.assertEqual([x["id"] for x in walks], ["mine", "W-order-empty", "W-order-error", "W-sent"])  # what a person wrote stays
        self.assertEqual((walks[1]["open"], walks[1]["needs"], walks[2]["steps"]), ("TODO", "Hết món", ["Gửi"]))
        r = run("proto-walk.mjs", "--walks", w, "--build", "http://127.0.0.1:1", "--only", "P-order/empty", "--out", self.W / "ev", cwd=self.W)
        self.assertEqual(r.returncode, 2)

    @unittest.skipUnless(PW, "needs PW_PATH")
    def test_filter_review_strip_and_cell_errors(self):
        """Faults three agents met while laying out apps: search brought back rows another filter hid, a simulated step closed the
        dialog it belongs to, and a wrong table cell could not be drawn."""
        self.draft()
        html = """<div class="fw-sims"><button class="fw-sim" data-set="view=error">[Giả lập] Lỗi</button></div><input class="ui-input" data-capture="q" aria-label="Tìm">
<table class="ui-table" data-filter="q"><tbody><tr id="x" data-show-if="wh=b"><td>Áo A</td></tr><tr id="y"><td>Áo B</td></tr></tbody></table><input class="ui-cell-input" id="c" aria-label="Số" data-invalid-if="view=error">
<div class="ui-scrim" data-pop="dlg"><div class="ui-dialog" id="d">Hỏi</div></div>"""
        self.gen(places=[{"id": "a", "title": "A", "rules": ["R-1", "R-2"], "enter": "dlg=1", "note": "breaks ux: UX-1 because x", "html": html}], main=["a"], frames={})
        self.assertIn("breaks ux: UX-1 because x</div>", (self.c / "prototype.html").read_text(encoding="utf-8"))
        js = self.W / "f.cjs"
        js.write_text("""const {chromium}=require(process.argv[2]);(async()=>{const b=await chromium.launch(),g=await b.newPage();await g.goto(process.argv[3]);
const see=()=>g.evaluate(()=>['x','y','d'].map(i=>!!document.getElementById(i).offsetParent||getComputedStyle(document.getElementById(i)).display!='none'&&document.getElementById(i).getClientRects().length>0));
await g.click('.fw-sim');const one=await see(),bad=await g.getAttribute('#c','aria-invalid');await g.keyboard.press('Escape');await g.fill('[data-capture=q]','ao');const two=await see();
console.log(JSON.stringify({one,bad,two}));await b.close()})()""", encoding="utf-8")
        r = subprocess.run([NODE, str(js), PW, (self.c / "prototype.html").as_uri()], capture_output=True, text=True, encoding="utf-8", timeout=60)
        self.assertEqual(json.loads(r.stdout or "{}"), {"one": [False, True, True], "bad": "true", "two": [False, True, False]}, r.stderr)

    @unittest.skipUnless(PW, "needs PW_PATH")
    def test_sizes_keep_the_standard(self):
        """STANDARD.md, type and heights: measured in the browser, with a pointer, in the phone frame and on a 320 px screen."""
        self.draft()
        one = "{{snippet:Text field}}{{snippet:Buttons}}<table class='ui-table'><tr><td>1042</td><td>An</td></tr></table>{{snippet:Checkbox}}<h1 class='ui-title'>Ổ Ễ Ặ</h1>"
        self.gen(places=[{"id": "web", "title": "W", "rules": ["R-1", "R-2"], "frame": "app", "html": one}, {"id": "phone", "title": "P", "frame": "phone", "html": '<div class="ui-body">' + one + "</div>"}],
                 main=["web"], frames={"app": "{{snippet:Web app}}", "phone": "{{snippet:Phone app}}"})
        js = self.W / "m.cjs"
        js.write_text("""const {chromium}=require(process.argv[2]);(async()=>{const b=await chromium.launch(),out={};
for(const [n,w,p] of [['web',1280,'web'],['phone',1280,'phone'],['narrow',320,'web']]){const g=await b.newPage({viewport:{width:w,height:800}});await g.goto(process.argv[3]+'?clean=1&place='+p);await g.evaluate(()=>document.fonts.ready);
out[n]=await g.evaluate(()=>{const q=s=>document.querySelector('.place.fw-on '+s),h=s=>Math.round(q(s).getBoundingClientRect().height),f=s=>getComputedStyle(q(s)).fontSize;
return {input:h('.ui-input'),btn:h('.ui-btn'),check:h('.ui-check'),row:h('.ui-table td'),text:f('.ui-input'),font:document.fonts.check('14px Geist','Ặ'),wide:document.documentElement.scrollWidth>innerWidth}})}
console.log(JSON.stringify(out));await b.close()})()""", encoding="utf-8")
        r = subprocess.run([NODE, str(js), PW, (self.c / "prototype.html").as_uri()], capture_output=True, text=True, encoding="utf-8", timeout=60)
        m = json.loads(r.stdout or "{}")
        self.assertEqual(m.get("web"), {"input": 32, "btn": 32, "check": 32, "row": 40, "text": "14px", "font": True, "wide": False}, r.stderr)
        self.assertEqual(m["phone"], {"input": 44, "btn": 44, "check": 44, "row": 56, "text": "16px", "font": True, "wide": False})
        self.assertEqual(m["narrow"], {"input": 44, "btn": 44, "check": 44, "row": 48, "text": "16px", "font": True, "wide": False})

    def test_every_catalog_entry_generates(self):
        import re
        md = (SKILL / "default-ui/components.md").read_text(encoding="utf-8")
        names = re.findall(r"^### (.+)$", md, re.M)
        self.assertEqual(len(names), md.count("```html"))
        frames = {"Web app", "Phone app", "Single page"}
        self.draft()
        self.gen(places=[{"id": "a", "title": "A", "rules": ["R-1", "R-2"], "html": "".join("{{snippet:%s}}" % n for n in names if n not in frames)}], main=["a"],
                 frames={"f%d" % i: "{{snippet:%s}}" % n for i, n in enumerate(sorted(frames))})

    @unittest.skipUnless(PW, "needs PW_PATH")
    def test_the_draft_clicks_through_and_a_hidden_state_is_found(self):
        self.draft("--frame", "phone")
        self.gen()
        args = ("--file", self.c / "prototype.html", "--no-shots", "--out", self.W / "ev")
        r = run("proto-check.mjs", *args)
        self.assertIn('"pass":true', r.stdout, r.stdout + r.stderr)
        f = self.c / "places/items.html"
        f.write_text(f.read_text(encoding="utf-8").replace('data-set="view=empty"', 'data-set="view=other"'), encoding="utf-8")
        self.gen()
        r = run("proto-check.mjs", *args)
        self.assertIn('items: state "empty" is drawn but no click reaches it', r.stdout + r.stderr)


PAGE = """<!doctype html><meta charset="utf-8"><body><button onclick="s.textContent='Giao lúc '+t">Đặt giao</button>
<div role="status" id="s"></div><script>var t='%s'</script>%s</body>"""


@unittest.skipUnless(NODE, "needs node")
class Canvas(Concept):
    """Claude Design: req.md → brief and empty artboards → drawn artboards, read back → storyboard → prototype."""

    def brief(self, *more):
        r = run("proto-canvas.mjs", "brief", "--req", self.c / "req.md", "--out", self.c / "canvas", *more)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return r.stdout

    def board(self, name, body=None, css=""):
        f = self.c / "canvas/project" / f"{name}.dc.html"
        if body is not None:
            f.write_text(f'<!doctype html>\n<html><head><script src="./support.js"></script></head><body>\n<x-dc>\n<helmet><style>body{{margin:0}}{css}</style></helmet>\n{body}\n</x-dc>\n<script type="text/x-dc" data-dc-script>class Component extends DCLogic {{}}</script></body></html>', encoding="utf-8")
        return f

    def draw(self):
        self.brief()
        items = '<div class="app"><h1 id="t">Chọn món</h1>%s<label for="n">Ghi chú</label><input id="n" value="hộp móp" data-capture="ghichu"><button>Nhận email</button><a class="b" href="sent.dc.html">Tiếp tục</a><a data-as="link" href="order.dc.html">Quay lại</a></div>'
        css = ".b{color:red} a:hover{color:blue} @media (max-width:600px){.b{color:green}} @keyframes k{from{opacity:0}to{opacity:1}}"
        self.board("Main", items % "", css)
        self.board("items.empty", items % '<p data-state="empty">Đơn này không có món trả được.</p>', css)
        self.board("items.error", items % "<p><b>Chưa gửi được</b></p>", css)  # no data-state: the quoted words say where it goes
        self.board("order", '<div><a href="Main.dc.html">Trả hàng</a><a href="sent.dc.html">Xem yêu cầu</a></div>')
        self.board("sent", "<div><p>Đã nhận</p></div>")

    def imp(self, *more, ok=True):
        r = run("proto-canvas.mjs", "import", "--req", self.c / "req.md", "--canvas", self.c / "canvas", "--out", self.c / "storyboard.json", *more)
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        return r.stdout + r.stderr

    def test_the_brief_asks_for_every_screen_and_state(self):
        out = self.brief("--system", "https://example.test/ds")
        self.assertIn("5 artboard(s), 5 new: Main.dc.html items.empty.dc.html items.error.dc.html order.dc.html sent.dc.html", out)
        text = (self.c / "canvas/brief.md").read_text(encoding="utf-8")
        for part in ("P-items/error", 'Báo "Chưa gửi được"', '<a href="order.dc.html">', "https://example.test/ds", "- R-1 · When khách gửi"):
            self.assertIn(part, text)
        self.assertNotIn("nguồn:", text)
        index = json.loads((self.c / "canvas/project/canvas.json").read_text(encoding="utf-8"))
        self.assertEqual(index["order"], list(index["boards"]))
        boxes = [(b["x"], b["y"], b["w"], b["h"]) for b in index["boards"].values()]
        for i, a in enumerate(boxes):
            for b in boxes[i + 1:]:
                self.assertFalse(a[0] < b[0] + b[2] and b[0] < a[0] + a[2] and a[1] < b[1] + b[3] and b[1] < a[1] + a[3], "artboards overlap")
        self.assertIn("still the empty artboard", self.imp(ok=False))
        self.board("Main", "<p>Của tôi</p>")
        (self.c / "req.md").write_text(REQ.replace("| items | Không có món nào trả được | n/a |", "| items | Không có món nào trả được | Khung xám |"), encoding="utf-8")
        self.assertIn("1 new: items.loading.dc.html", self.brief())  # what is drawn stays
        self.assertIn("Của tôi", self.board("Main").read_text(encoding="utf-8"))

    def test_artboards_become_the_prototype(self):
        self.draw()
        self.assertIn("imported 5 artboard(s) into 3 place(s)", self.imp("--url", "https://example.test/c", "--version", "7"))
        story = json.loads((self.c / "storyboard.json").read_text(encoding="utf-8"))
        self.assertEqual((story["main"], story["init"], story["design"]["version"]), (["items", "sent"], "ghichu=hộp móp", "7"))
        items = (self.c / "places/items.html").read_text(encoding="utf-8")
        self.assertRegex(items, r'<button type="button" data-a class="b" data-go="sent" data-set="view=">Tiếp tục</button>')
        self.assertRegex(items, r'<a href="#" data-go="order" data-set="view=">Quay lại</a>')
        self.assertIn('<b data-state="error">Chưa gửi được</b>', items)
        self.assertIn('<label for="items-empty-n">', items)  # five artboards on one page: no id twice
        self.assertIn("<button data-static>Nhận email</button>", items)
        css = (self.c / "places/canvas.css").read_text(encoding="utf-8")
        self.assertIn('@scope ([data-dc="items"],[data-dc="items.empty"],[data-dc="items.error"]) {', css)  # one copy for the same styles
        self.assertLess(css.index("@keyframes k"), css.index("@scope"))
        self.assertIn(":where(a,[data-a]):hover{color:blue}", css)
        self.gen()
        out = self.lint()
        for bad in ("canvas:", "leads to", "does not draw it", "still the draft"):
            self.assertNotIn(bad, out)
        if PW:
            r = run("proto-check.mjs", "--file", self.c / "prototype.html", "--places", "items,order,sent", "--req", self.c / "req.md", "--out", self.c / "review", "--no-shots")
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            names = {m["id"] for m in json.loads((self.c / "review/proto-check.json").read_text(encoding="utf-8"))["map"]}
            self.assertLessEqual({"P-items", "P-items/empty", "P-items/error", "P-order", "P-sent"}, names)

    def test_what_an_independent_artist_ran_into(self):
        self.draw()
        body = """<div><select data-capture="khoa"><option>Tim</option><option>Da</option></select><p data-bind="khoa"></p>%s
<a href="items.phone-wrong.dc.html" data-set="ngay=2">Tiếp tục</a><a href="sent.dc.html">Gửi</a><a href="order.dc.html">Quay lại</a>
<p data-show-if="ngay=2" style="color: red; display: none">Ngày 2</p><button class="fw-sim" style="color:red" data-set="ngay=3">[Giả lập] Điền mẫu</button></div>"""
        for name, more in (("Main", ""), ("items.empty", '<p data-state="empty">Trống</p>'), ("items.error", '<p data-state="error">Chưa gửi được</p>'), ("items.phone-wrong", '<p data-state="phone-wrong">Số chưa đủ</p>')):
            self.board(name, body % more)
        self.assertIn("imported 6 artboard(s)", self.imp())
        items = (self.c / "places/items.html").read_text(encoding="utf-8")
        self.assertEqual(items.count('data-set="ngay=2;view=phone-wrong"'), 4)  # both survive, in one attribute
        self.assertEqual(items.count("[Giả lập] Điền mẫu"), 1)
        self.assertLess(items.index("Điền mẫu"), items.index("data-dc="))
        self.assertNotIn("display: none", items)
        f = self.c / "storyboard.json"
        story = json.loads(f.read_text(encoding="utf-8"))
        self.assertEqual(story["init"], "khoa=Tim")
        story["places"][0]["enter"] = "ngay="
        f.write_text(json.dumps(story, ensure_ascii=False), encoding="utf-8")
        self.imp()
        self.assertEqual(json.loads(f.read_text(encoding="utf-8"))["places"][0]["enter"], "ngay=")
        self.gen()
        if PW:
            js = """const {chromium}=require(process.argv[1]);(async()=>{const b=await chromium.launch(),p=await b.newPage();await p.goto('file://'+process.argv[2]);
const v=(n)=>p.locator(`[data-dc="${n}"] `+'select').inputValue();await p.locator('[data-dc="items"] select').selectOption('Da');await p.locator('[data-dc="items"] >> text=Tiếp tục').click();
console.log(await v('items.phone-wrong'),(await p.evaluate(()=>window.__fw.state())).khoa,await p.locator('[data-dc="items.phone-wrong"] >> text=Ngày 2').isVisible());await b.close()})()"""
            r = subprocess.run([NODE, "-e", js, PW, str(self.c / "prototype.html")], capture_output=True, text=True, encoding="utf-8", timeout=60)
            self.assertEqual(r.stdout.strip(), "Da Da true", r.stderr)  # the hidden copies of the list do not win

    def test_drift_between_canvas_requirement_and_places_is_stopped(self):
        self.draw()
        self.imp()
        self.gen()
        f = self.c / "places/sent.html"
        was = f.read_text(encoding="utf-8")
        f.write_text(was.replace("Đã nhận", "Xong"), encoding="utf-8")
        self.assertIn("canvas: places/sent.html is not what the canvas copy gives", self.lint())
        f.write_text(was, encoding="utf-8")
        self.board("sent", "<div><p>Đã nhận yêu cầu</p></div>")
        self.assertIn("canvas:", self.lint())  # read back, not imported yet
        self.assertIn('changed places/sent.html: -"Đã nhận" +"Đã nhận yêu cầu"', self.imp())
        self.board("items.error", self.board("items.error").read_text(encoding="utf-8").split("<x-dc>")[1].split("</helmet>")[1].split("</x-dc>")[0].replace("Chưa gửi được", "Lỗi rồi"))
        self.assertIn('req.md says "Chưa gửi được" for P-items/error', self.imp(ok=False))
        self.board("order", '<a href="Main.dc.html">Trả hàng</a>')
        self.assertIn('P-order: the button "Xem yêu cầu" of req.md is on none', self.imp(ok=False))
        self.board("order").unlink()
        self.assertIn("order.dc.html: missing; P-order of req.md is not drawn", self.imp(ok=False))

    def test_only_plain_markup_comes_back(self):
        self.draw()
        for body, why in (('<p>{{ten}}</p>', "a {{hole}}"), ('<sc-for list="x"><p>a</p></sc-for>', "a repeat"), ("<script>1</script>", "a script"), ('<img src="x"onerror="a()">', "a handler"),
                          ('<a href="javascript:a()">x</a>', "a script address"), ('<img src="https://example.test/a.png">', "a picture from the web"), ('<iframe src="a"></iframe>', "a script, a form or an embed"),
                          ('<img src="../../../../etc/hostname">', "file not found"), ('<img src="/_blob/ab1">', "save it as ab1.<ext>"), ('<a href="khac.dc.html">x</a>', "no screen or state")):
            self.board("sent", f"<p>Đã nhận</p>{body}")
            self.assertIn(why, self.imp(ok=False), body)
        self.board("sent", '<p>Đã nhận</p><img alt="" src="/_blob/ab1">')
        (self.c / "canvas/assets").mkdir()
        (self.c / "canvas/assets/ab1.png").write_bytes(b"\x89PNG")
        self.imp()
        self.assertIn("data:image/png;base64,iVBORw==", (self.c / "places/sent.html").read_text(encoding="utf-8"))


@unittest.skipUnless(NODE and PW, "needs node and PW_PATH")
class Walk(unittest.TestCase):
    def walk(self, build, **walk):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            (root / "p.html").write_text(walk.pop("proto", PAGE % ("19:00", "")), encoding="utf-8")
            (root / "b.html").write_text(build, encoding="utf-8")
            (root / "w.json").write_text(json.dumps({"prototype": "p.html", "build": root.as_uri() + "/", "mask": walk.pop("mask", []),
                "walks": [{"id": "W-start", "place": "start", "open": "b.html", "steps": ["Đặt giao"], **walk}]}), encoding="utf-8")
            r = run("proto-walk.mjs", "--walks", "w.json", "--out", "ev", cwd=root)
            self.assertTrue(r.returncode == 2 or "skip" in walk or (root / "ev/W-start.png").is_file(), r.stdout + r.stderr)
            return r.returncode, r.stdout + r.stderr

    def test_same_and_different(self):
        self.assertEqual(self.walk(PAGE % ("19:00", ""))[0], 0)
        code, out = self.walk(PAGE % ("18:30", ""))
        self.assertEqual(code, 1)
        self.assertIn("missing in the build: status: Giao lúc 19:00", out)
        self.assertEqual(self.walk(PAGE % ("18:30", ""), mask=["\\d{1,2}:\\d{2}"])[0], 0)  # data that cannot be seeded

    def test_missing_control_and_accepted_difference(self):
        self.assertIn('no control named "Đặt giao"', self.walk("<p>Trống</p>")[1])
        extra = PAGE % ("19:00", "<button>In phiếu</button>")
        self.assertIn('not in the prototype: button "In phiếu"', self.walk(extra)[1])
        self.assertEqual(self.walk(extra, accept=[{"has": "In phiếu", "why": "decisions.md:12"}])[0], 0)
        self.assertEqual(self.walk(extra, accept=[{"has": "In phiếu"}])[0], 2)  # no reason, no exception

    def test_what_must_stay_and_what_is_judged(self):
        page = lambda body: '<!doctype html><meta charset="utf-8"><body><h1>Lý do trả</h1>' + body + "</body>"
        drawn = page('<label><input type="radio" name="r">Sai cỡ</label><label><input type="radio" name="r">Hàng lỗi</label><button>Gửi yêu cầu</button><p>Hoàn tiền trong 5 ngày</p>')
        other = page('<label>Lý do <select><option>Chọn</option><option>Sai cỡ</option><option>Hàng lỗi</option></select></label><button>Gửi yêu cầu</button><p>Hoàn tiền trong 5 ngày</p>')
        code, out = self.walk(other, proto=drawn, steps=["Sai cỡ"], state="error")  # another control, the same choice: picked in the list, then judged
        self.assertEqual(code, 0, out)
        self.assertIn('another kind of control: radio → option for "Hàng lỗi"', out)
        for wrong, says in (("Gửi yêu cầu", 'missing in the build: button "Gửi yêu cầu"'), ("<button>", "other state: the prototype has button"), ("Hoàn tiền trong 5 ngày", None)):
            bad = drawn.replace(wrong, {"<button>": "<button disabled>"}.get(wrong, "Xong"))
            code, out = self.walk(bad, proto=drawn, steps=[])
            self.assertEqual(code, 1 if says else 0, out)
            self.assertIn(says or 'words of the prototype not on the screen: "Hoàn tiền trong 5 ngày"', out)
        bad = drawn.replace("Gửi yêu cầu", "Gửi")
        code, out = self.walk(bad, proto=drawn, steps=[], accept=[{"has": "Gửi", "why": "looks fine to me"}])
        self.assertEqual((code, "must cite the line" in out), (1, True), out)  # QA cannot approve a lost word on its own
        self.assertEqual(self.walk(bad, proto=drawn, steps=[], accept=[{"has": "Gửi", "why": "spec.md:41"}])[0], 0)
        code, out = self.walk(drawn, proto=drawn, steps=[], state="error", says="Chưa gửi được / Hoàn tiền trong 5 ngày")
        self.assertEqual((code, out.count("approved words of this state")), (1, 1), out)

    def test_order_and_skip(self):
        ab, ba = (PAGE % ("19:00", f"<button>{x}</button><button>{y}</button>") for x, y in ("AB", "BA"))
        self.assertEqual(self.walk(ab, proto=ab)[0], 0)
        code, out = self.walk(ba, proto=ab)
        self.assertEqual((code, 'different order: the build has button "B" before button "A"' in out), (0, True), out)  # to judge, not a defect
        code, out = self.walk(ab, skip="shown under 0,1 s on a local build")
        self.assertEqual((code, "SKIPPED" in out), (0, True))


class PlacesAreTested(unittest.TestCase):
    """qa.py lint: every place of the approved prototype has a basis item, a case and a walk."""

    def test_lint(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            w, q = root / ".wave/shop-list", root / ".qa/shop-list"
            for sub in ("plan", "spec", "concept"):
                (w / sub).mkdir(parents=True)
            q.mkdir(parents=True)
            (w / "LAYOUT").write_text("2\n", encoding="utf-8")
            (w / "plan/plan.md").write_text("| AC-1 | The list shall keep order | t | P1 |\n", encoding="utf-8")
            (w / "spec/spec.md").write_text("### R-1 · x\n- Kịch bản: Cho a, khi b, thì c\n", encoding="utf-8")
            (w / "concept/storyboard.json").write_text(json.dumps({"places": [{"id": "start"}, {"id": "done"}]}), encoding="utf-8")
            doc = {"slug": "shop-list", "wave": "shop-list", "feature": "f", "surfaces": ["web"], "viewports": ["desktop"],
                   "basis": [{"id": "AC-1", "kind": "ac", "text": "The list shall keep order", "priority": "P1"}, {"id": "R-1", "kind": "spec", "text": "x", "priority": "P1"},
                             {"id": "P-start", "kind": "place", "text": "Màn bắt đầu", "priority": "P1"}],
                   "cases": [{"id": "TC-W-001", "title": "Order kept", "covers": ["AC-1", "R-1", "P-start"], "type": "functional", "priority": "P1", "surface": "web",
                              "steps": ["Open the order"], "expected": ["ui: order 2,1"], "status": "ready", "viewports": ["desktop"]}]}

            def lint():
                (q / "testcases.yml").write_text(json.dumps(doc), encoding="utf-8")
                r = subprocess.run([sys.executable, "-I", str(SKILL.parent / "acceptance-testing/scripts/qa.py"), "lint", "shop-list"], cwd=root, capture_output=True, text=True, encoding="utf-8")
                return r.stdout + r.stderr
            doc["wave"] = None
            self.assertIn("this run is not linked to it", lint())  # without the link nothing of the prototype would be tested
            doc["wave"] = "shop-list"
            out = lint()
            self.assertIn('P-done: place "done" of the approved prototype is not a basis item', out)
            self.assertIn("P-start: no walk in walks.json", out)
            (q / "walks.json").write_text(json.dumps({"walks": [{"id": "W-start", "place": "start"}]}), encoding="utf-8")
            doc["basis"].append({"id": "P-done", "kind": "place", "text": "Màn xong", "priority": "P2", "walk": "n/a: only a printed page"})
            doc["cases"][0]["covers"].append("P-done")
            out = lint()
            self.assertNotIn("P-start:", out)
            self.assertNotIn("P-done:", out)
            (w / "evidence/review").mkdir(parents=True)
            (w / "evidence/review/proto-check.json").write_text(json.dumps({"map": [{"id": "P-start", "place": "start", "state": ""}, {"id": "P-start/error", "place": "start", "state": "error"}, {"id": "P-start/loading", "place": "start", "state": "loading"}]}), encoding="utf-8")
            self.assertIn("P-start/error: this state of the approved prototype has no walk", lint())
            (q / "walks.json").write_text(json.dumps({"walks": [{"id": "W-start", "place": "start"}, {"id": "W-e", "place": "start", "state": "error"}, {"id": "W-l", "place": "start", "state": "loading", "skip": "x"}]}), encoding="utf-8")
            out = lint()
            self.assertNotIn("P-start/error", out)
            self.assertIn("P-start/loading: skip needs its reason", out)
            def kept(*results):  # the hand-over criterion
                (q / "evidence/walks").mkdir(parents=True, exist_ok=True)
                (q / "evidence/walks/walks.json").write_text(json.dumps({"results": results}), encoding="utf-8")
                return next((x for x in subprocess.run([sys.executable, "-I", str(SKILL.parent / "acceptance-testing/scripts/qa.py"), "status", "shop-list"], cwd=root, capture_output=True, text=True, encoding="utf-8").stdout.splitlines() if "trên prototype" in x), "")
            self.assertIn("chưa so 1: W-e", kept({"id": "W-start", "same": True, "review": []}))
            self.assertIn("khác điều đã duyệt: W-e", kept({"id": "W-start", "same": True}, {"id": "W-e", "same": False}))
            self.assertIn("1 chỗ khác chưa xét: W-e", kept({"id": "W-start", "same": True}, {"id": "W-e", "same": True, "review": ["x"]}))
            self.assertIn("2 màn/trạng thái", kept({"id": "W-start", "same": True}, {"id": "W-e", "same": True, "review": []}))


if __name__ == "__main__":
    unittest.main()
