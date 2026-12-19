#!/usr/bin/env python3
"""Generate the README diagrams as self-contained SVG (light and dark via prefers-color-scheme).

Usage: python3 tools/diagrams.py            # writes docs/images/*.svg
Every label comes from the skill files: front.md, gates.md (both editions), SKILL.md.
"""
import html
import textwrap
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "docs" / "images"
W = 960
FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif'

STYLE = """
.bg{fill:#ffffff}
.t{font-family:%(font)s;fill:#1f2328}
.h{font-size:20px;font-weight:650}
.st{font-size:13.5px;fill:#57606a}
.nt{font-size:14px;font-weight:600}
.ns{font-size:12.5px;fill:#424a53}
.fl{font-size:12px;font-weight:600;fill:#57606a}
.al{font-size:11.5px;fill:#57606a}
.frame{fill:#f6f8fa;stroke:#d0d7de;stroke-width:1}
.agent{fill:#eef4fb;stroke:#2f6fb5;stroke-width:1.4}
.file{fill:#ffffff;stroke:#8c959f;stroke-width:1.4}
.fold{fill:#eaeef2;stroke:#8c959f;stroke-width:1.4}
.check{fill:#e9f6f1;stroke:#1a7f5a;stroke-width:1.4}
.gate{fill:#fff4e0;stroke:#b26a00;stroke-width:2}
.gt{fill:#7a4700}
.stop{fill:#fdeeee;stroke:#c93c37;stroke-width:1.4}
.input{fill:#ffffff;stroke:#57606a;stroke-width:1.4;stroke-dasharray:5 3}
.solo{fill:#ffffff;stroke:#b26a00;stroke-width:1}
.ent{fill:#ffffff;stroke:#6639ba;stroke-width:1}
.tag-solo{fill:#7a4700}.tag-ent{fill:#5a32a3}
.ln{fill:none;stroke:#6e7781;stroke-width:1.5}
.dash{stroke-dasharray:6 4}
.ah{fill:#6e7781}
.pill{fill:#ffffff}
@media (prefers-color-scheme: dark){
.bg{fill:#0d1117}
.t{fill:#e6edf3}
.st,.fl,.al{fill:#9198a1}
.ns{fill:#c9d1d9}
.frame{fill:#151b23;stroke:#30363d}
.agent{fill:#0f2238;stroke:#4b8fd6}
.file{fill:#0d1117;stroke:#6e7681}
.fold{fill:#21262d;stroke:#6e7681}
.check{fill:#0c2a20;stroke:#3fb68b}
.gate{fill:#2b1f0a;stroke:#d29922}
.gt{fill:#e3b341}
.stop{fill:#341616;stroke:#f47067}
.input{fill:#0d1117;stroke:#8b949e}
.solo{fill:#0d1117;stroke:#d29922}
.ent{fill:#0d1117;stroke:#a371f7}
.tag-solo{fill:#e3b341}.tag-ent{fill:#c297ff}
.ln{stroke:#8b949e}
.ah{fill:#8b949e}
.pill{fill:#0d1117}
}
""" % {"font": FONT}


def esc(s):
    return html.escape(s, quote=True)


def wrap(text, width_px, px_per_char=6.45):
    return textwrap.wrap(text, max(8, int(width_px / px_per_char)))


class Svg:
    def __init__(self, height, title, subtitle):
        self.h = height
        self.maxb = 0
        self.parts = []
        self.title, self.subtitle = title, subtitle

    def add(self, s):
        self.parts.append(s)

    def text(self, x, y, s, cls, anchor="start"):
        self.add(f'<text class="t {cls}" x="{x}" y="{y}" text-anchor="{anchor}">{esc(s)}</text>')

    def frame(self, x, y, w, h, label):
        self.add(f'<rect class="frame" x="{x}" y="{y}" width="{w}" height="{h}" rx="12"/>')
        self.text(x + 14, y + 20, label, "fl")
        self.maxb = max(self.maxb, y + h)

    def mark(self):
        return len(self.parts)

    def frame_around(self, idx, x, y, w, bottom, label):
        """Insert a frame behind everything drawn since mark(); its height follows the content."""
        h = bottom - y
        self.parts.insert(idx, f'<rect class="frame" x="{x}" y="{y}" width="{w}" height="{h}" rx="12"/>'
                               f'<text class="t fl" x="{x + 14}" y="{y + 20}">{esc(label)}</text>')
        self.maxb = max(self.maxb, bottom)

    def node(self, x, y, w, kind, title, sub=(), h=None, wrap_sub=True):
        lines = []
        for s in sub:
            lines += wrap(s, w - 26) if wrap_sub else [s]
        hh = h or (34 + 17 * len(lines) + (8 if lines else 0))
        g = ['<g class="n">']
        if kind == "gate":
            k = 14
            pts = f"{x+k},{y} {x+w-k},{y} {x+w},{y+hh/2} {x+w-k},{y+hh} {x+k},{y+hh} {x},{y+hh/2}"
            g.append(f'<polygon class="gate shape" points="{pts}"/>')
        elif kind == "file":
            f = 12
            g.append(f'<path class="file shape" d="M{x},{y+4} q0,-4 4,-4 H{x+w-f} L{x+w},{y+f} V{y+hh-4} q0,4 -4,4 H{x+4} q-4,0 -4,-4 Z"/>')
            g.append(f'<path class="fold" d="M{x+w-f},{y} V{y+f} H{x+w} Z"/>')
        else:
            g.append(f'<rect class="{kind} shape" x="{x}" y="{y}" width="{w}" height="{hh}" rx="{8 if kind != "check" else 14}"/>')
        tx = x + (w / 2 if kind == "gate" else 13)
        anchor = "middle" if kind == "gate" else "start"
        tcls = "nt gt" if kind == "gate" else "nt"
        if kind == "check":
            title = "\u2713 " + title
        if kind == "stop":
            title = "\u25a0 " + title
        g.append(f'<text class="t {tcls}" x="{tx}" y="{y+22}" text-anchor="{anchor}">{esc(title)}</text>')
        for i, s in enumerate(lines):
            g.append(f'<text class="t ns" x="{tx}" y="{y+41+17*i}" text-anchor="{anchor}">{esc(s)}</text>')
        g.append("</g>")
        self.add("".join(g))
        self.maxb = max(self.maxb, y + hh)
        return {"x": x, "y": y, "w": w, "h": hh, "cx": x + w / 2, "cy": y + hh / 2, "b": y + hh, "r": x + w}

    def card(self, x, y, w, edition, sub):
        lines = []
        for s in sub:
            lines += wrap(s, w - 22, 6.4)
        hh = 30 + 16 * len(lines) + 6
        cls, tag, label = ("solo", "tag-solo", "Solo") if edition == "solo" else ("ent", "tag-ent", "Enterprise")
        g = ['<g class="n">', f'<rect class="{cls} shape" x="{x}" y="{y}" width="{w}" height="{hh}" rx="8"/>',
             f'<text class="t fl {tag}" x="{x+11}" y="{y+19}">{label}</text>']
        for i, s in enumerate(lines):
            g.append(f'<text class="t ns" x="{x+11}" y="{y+37+16*i}">{esc(s)}</text>')
        g.append("</g>")
        self.add("".join(g))
        self.maxb = max(self.maxb, y + hh)
        return {"x": x, "y": y, "w": w, "h": hh, "b": y + hh}

    def arrow(self, pts, label=None, seg=0, dashed=False, lx=None, ly=None):
        d = "M" + " L".join(f"{a},{b}" for a, b in pts)
        cls = "ln dash" if dashed else "ln"
        self.add(f'<path class="{cls}" d="{d}" marker-end="url(#ah)"/>')
        if label:
            (x1, y1), (x2, y2) = pts[seg], pts[seg + 1]
            mx, my = (lx if lx is not None else (x1 + x2) / 2), (ly if ly is not None else (y1 + y2) / 2)
            w = len(label) * 6.2 + 12
            self.add(f'<rect class="pill" x="{mx - w/2}" y="{my - 9}" width="{w}" height="18" rx="9"/>')
            self.text(mx, my + 4, label, "al", "middle")

    def legend(self, y=None):
        y = (self.maxb + 30) if y is None else y
        self.h = y + 44
        x = 24
        items = [("agent", "Agent step"), ("file", "Document"), ("check", "Automated check"), ("gate", "Gate"), ("stop", "Stops the run")]
        self.text(x, y + 14, "Legend", "fl")
        x += 62
        for kind, label in items:
            if kind == "gate":
                self.add(f'<polygon class="gate" points="{x+5},{y} {x+23},{y} {x+28},{y+10} {x+23},{y+20} {x+5},{y+20} {x},{y+10}"/>')
            elif kind == "file":
                self.add(f'<path class="file" d="M{x},{y} H{x+20} L{x+28},{y+8} V{y+20} H{x} Z"/>')
            else:
                self.add(f'<rect class="{kind}" x="{x}" y="{y}" width="28" height="20" rx="5"/>')
            self.text(x + 36, y + 14, label, "al")
            x += 36 + len(label) * 6.4 + 26

    def save(self, name):
        head = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {self.h}" width="{W}" height="{self.h}" '
                f'role="img" aria-labelledby="t d"><title id="t">{esc(self.title)}</title><desc id="d">{esc(self.subtitle)}</desc>'
                f'<style>{STYLE}</style><defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
                f'<path class="ah" d="M0,0 L10,5 L0,10 z"/></marker></defs>'
                f'<rect class="bg" width="{W}" height="{self.h}" rx="14"/>')
        top = []
        top.append(f'<text class="t h" x="24" y="40">{esc(self.title)}</text>')
        top.append(f'<text class="t st" x="24" y="63">{esc(self.subtitle)}</text>')
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / name).write_text(head + "".join(top) + "".join(self.parts) + "</svg>\n", encoding="utf8")


def overview():
    s = Svg(0, "Feature Wave: agree first, then build on its own",
            "One flow, two editions. The editions differ only in who passes each gate.")
    MX, MW = 130, 320           # main column
    SX, EX, CW = 498, 726, 210  # solo / enterprise cards
    mid = MX + MW / 2
    s.text(SX + CW / 2, 102, "Solo: one developer in the app", "fl tag-solo", "middle")
    s.text(EX + CW / 2, 102, "Enterprise: PO and policy owners", "fl tag-ent", "middle")

    req = s.node(MX, 90, MW, "input", "Request", ["Chat text, images, links, pasted files"])
    brief = s.node(MX, req["b"] + 30, MW, "agent", "task-brief", ["Every ask becomes a criterion or a non-goal; picks the route and tier"])
    s.arrow([(mid, req["b"]), (mid, brief["y"])])

    fa = s.mark(); fy = brief["b"] + 40
    a1 = s.node(MX, fy + 36, MW, "agent", "A1-A3 Discover and frame",
                ["Research before asking: request, code, docs and web, the running app, past decisions; frame the problem X and the asked means Y"])
    s.arrow([(mid, brief["b"]), (mid, a1["y"])], "behavior changes", 0, lx=mid + 70, ly=brief["b"] + 20)
    s.card(SX, a1["y"], CW, "solo", ["Open business question: take the recommended option as a LEAD assumption, report it"])
    s.card(EX, a1["y"], CW, "ent", ["Open business question: owned by the PO, decided in the PR review"])
    a4 = s.node(MX, a1["b"] + 28, MW, "file", "A4 intent.md",
                ["Problem, outcome, users and systems, constraints, open questions, journey; checked by intent-reviewer"])
    s.arrow([(mid, a1["b"]), (mid, a4["y"])])
    g1 = s.node(MX, a4["b"] + 28, MW, "gate", "Gate 1: did we understand the problem?", h=46)
    s.arrow([(mid, a4["b"]), (mid, g1["y"])])
    s.card(SX, g1["y"] - 12, CW, "solo", ["intent-reviewer PASS, then keep going"])
    s.card(EX, g1["y"] - 12, CW, "ent", ["The PO approves and merges the intent PR"])
    a5 = s.node(MX, g1["b"] + 28, MW, "file", "A5-A6 req.md and prototype.html",
                ["Rules R-n in EARS with examples, states, breadboard; a clickable prototype built from the product's own controls"])
    s.arrow([(mid, g1["b"]), (mid, a5["y"])])
    a7 = s.node(MX, a5["b"] + 28, MW, "check", "A7 Independent review",
                ["proto-check walks every control and state; design and concept reviewers"])
    s.arrow([(mid, a5["b"]), (mid, a7["y"])])
    g2 = s.node(MX, a7["b"] + 28, MW, "gate", "Gate 2: right proposal, real scenario?", h=46)
    s.arrow([(mid, a7["b"]), (mid, g2["y"])])
    s.card(SX, g2["y"] - 20, CW, "solo", ["proto-check and both reviewers PASS; a notice in the chat, no waiting"])
    s.card(EX, g2["y"] - 12, CW, "ent", ["The PO and policy owners merge the spec PR"])
    s.frame_around(fa, MX - 24, fy, MW + 48, g2["b"] + 24, "Phase A: agree first")

    fb = s.mark(); by = g2["b"] + 56
    plan = s.node(MX, by + 36, MW, "agent", "Plan", ["task.md with AC-n from R-n, tier S, M or L, spec and stages"])
    s.arrow([(mid, g2["b"]), (mid, plan["y"])])
    g3 = s.node(MX, plan["b"] + 28, MW, "check", "Plan review by wave-critic", ["Independent agent, at most 3 rounds"])
    s.arrow([(mid, plan["b"]), (mid, g3["y"])])
    s.card(SX, g3["y"], CW, "solo", ["Critic for tier M and L; no gate"])
    s.card(EX, g3["y"], CW, "ent", ["Gate 3: critic APPROVE recorded in GATES.md; no human"])
    bv = s.node(MX, g3["b"] + 28, MW, "agent", "Build and verify", ["Builders per stage; an auditor checks every AC; repair within a budget"])
    s.arrow([(mid, g3["b"]), (mid, bv["y"])])
    ho = s.node(MX, bv["b"] + 28, MW, "file", "Hand-off", ["Demo, checks run, evidence, residual risks"])
    s.arrow([(mid, bv["b"]), (mid, ho["y"])])
    s.card(SX, ho["y"], CW, "solo", ["No commit, push or deploy unless asked"])
    s.card(EX, ho["y"], CW, "ent", ["Draft PR per repo; never merges or deploys"])
    s.frame_around(fb, MX - 24, by, MW + 48, ho["b"] + 24, "Build: autonomous")

    s.add(f'<line class="ln dash" x1="{SX - 16}" y1="90" x2="{SX - 16}" y2="{ho["b"] + 24}"/>')
    rail = 62
    s.arrow([(MX, brief["cy"]), (rail, brief["cy"]), (rail, plan["cy"]), (MX, plan["cy"])], dashed=True)
    s.add(f'<text class="t al" transform="translate({rail - 8},{(brief["cy"] + plan["cy"]) / 2}) rotate(-90)" text-anchor="middle">'
          'No behavior change (fix, refactor, test-only): straight to the plan</text>')
    s.legend()
    s.save("overview.svg")


def intent():
    s = Svg(720, "Phase A1-A4: how intent.md is researched and checked",
            "Agents research before they ask. Only an unknown researched on all five rungs may become a question.")
    # column 1: ladder
    f1 = s.mark()
    rungs = [("1  Request", "Text, images, earlier messages"),
             ("2  Code", "CodeGraph or grep: entry, handler, service, tests"),
             ("3  Docs and web", "Every product name; every help site of the product"),
             ("4  Running app", "The real attach screen, saved to ref/"),
             ("5  Decisions and pack", "Earlier decisions, product knowledge pack")]
    y = 118
    prev = None
    for t, d in rungs:
        n = s.node(40, y, 238, "agent", t, [d])
        if prev:
            s.arrow([(159, prev["b"]), (159, n["y"])])
        prev, y = n, n["b"] + 14
    disc = s.node(40, prev["b"] + 22, 238, "file", "discovery.md",
                  ["Facts with sources, plus the unknown log: one U-n per gap, one cell per rung"])
    s.arrow([(159, prev["b"]), (159, disc["y"])], "stop when found", 0)
    bottom = disc["b"] + 20

    # column 2: frame + classes
    f2 = s.mark()
    xy = s.node(346, 118, 258, "agent", "Frame X and Y", ["X: the user's real problem", "Y: the means the request names; fixed or candidate"])
    s.arrow([(278, disc["cy"]), (312, disc["cy"]), (312, xy["cy"]), (346, xy["cy"])])
    classes = [("check", "Researchable", "Back to the ladder; never asked"),
               ("agent", "Reversible design choice", "LEAD decides, with a one-line reason"),
               ("gate", "Business or policy", ""),
               ("agent", "Owned by someone else", "Concern with an owner")]
    y = xy["b"] + 34
    s.text(346, y - 10, "Each U-n is one of:", "fl")
    nodes = []
    for kind, t, d in classes:
        if kind == "gate":
            n = s.node(346, y, 258, "agent", t, ["Solo: LEAD assumption, reported", "Enterprise: PO decides in the PR"])
        else:
            n = s.node(346, y, 258, kind, t, [d])
        nodes.append(n)
        y = n["b"] + 12
    s.arrow([(346, nodes[0]["cy"]), (279, nodes[0]["cy"])], "re-research", 0, dashed=True, lx=312)

    # column 3: intent + review + gate
    f3 = s.mark()
    it = s.node(672, 118, 240, "file", "intent.md (at most 60 lines)",
                ["Problem, outcome, affected users and systems, constraints, open questions, X/Y, journey; every fact cites a source"])
    s.arrow([(604, xy["cy"]), (640, xy["cy"]), (640, it["cy"]), (672, it["cy"])])
    rv = s.node(672, it["b"] + 34, 240, "check", "intent-reviewer",
                ["Round 1: full review, then tries to answer each open question itself (5 searches max)",
                 "Rounds 2-3: the diff only, same reviewer"])
    s.arrow([(792, it["b"]), (792, rv["y"])])
    s.arrow([(912, rv["cy"]), (926, rv["cy"]), (926, it["cy"]), (912, it["cy"])], "fix", 1, dashed=True, lx=926)
    g = s.node(672, rv["b"] + 34, 240, "gate", "Gate 1", ["Did we understand the problem?"], h=62)
    s.arrow([(792, rv["b"]), (792, g["y"])], "PASS", 0)
    s.add(f'<text class="t al" x="672" y="{g["b"] + 24}">After the last round only an open</text>')
    s.add(f'<text class="t al" x="672" y="{g["b"] + 40}">blocker stops; majors are fixed and logged.</text>')
    bottom = max(bottom, nodes[-1]["b"] + 20, g["b"] + 56)
    s.frame_around(f3, 656, 86, 280, bottom, "A4 Write and check")
    s.frame_around(f2, 330, 86, 290, bottom, "A2-A3 Frame and sort unknowns")
    s.frame_around(f1, 24, 86, 270, bottom, "A1 Research ladder, in order")
    s.legend()
    s.save("intent.svg")


def concept():
    s = Svg(760, "Phase A5-A7: from intent to a checked concept and prototype",
            "req.md says what and how it is used, never how it is built. The prototype must show every rule.")
    f1 = s.mark()
    ins = [("file", "intent.md", "Passed Gate 1"),
           ("file", "discovery.md and ref/", "Facts, exact UI labels, real screenshots"),
           ("input", "Design system or pack", "The product's real controls and CSS; every fact has a source"),
           ("input", "Policy skills", "Brand, security, UX rules of the organisation")]
    y = 118
    innodes = []
    for k, t, d in ins:
        n = s.node(40, y, 200, k, t, [d])
        innodes.append(n)
        y = n["b"] + 16

    f2 = s.mark()
    req = s.node(308, 118, 298, "file", "A5 req.md",
                 ["2-3 options, one chosen with the reason",
                  "Breadboard: places, affordances, links",
                  "Rules R-n in EARS; computing rules carry e.g. input → output",
                  "States: empty, loading, error, denied, partial, many",
                  "Affected users and systems, before and after",
                  "Open questions from intent: answered or carried forward"])
    for n in innodes:
        s.arrow([(240, n["cy"]), (270, n["cy"]), (270, req["cy"]), (308, req["cy"])])
    pr = s.node(308, req["b"] + 40, 298, "file", "A6 prototype.html",
                ["Built from the product's own controls, mock data from rule examples",
                 "Marks: Mới (added), Đã đổi (changed), ≈ (no matching control)",
                 "Each place notes the R-n it shows"])
    s.arrow([(457, req["b"]), (457, pr["y"])], "rules and states", 0)

    f3 = s.mark()
    pc = s.node(674, 118, 246, "check", "proto-check",
                ["Clicks every control in every reachable state; with --req, every R-n must appear on a reachable place"])
    dc = s.node(674, pc["b"] + 14, 246, "check", "design-compare", ["Prototype against the real screenshots"])
    rv = s.node(674, dc["b"] + 14, 246, "check", "Two reviewers",
                ["wave-design-reviewer: look, usability, every state", "intent-reviewer: rules against the prototype, every path",
                 "At most 3 rounds; later rounds see the diff only"])
    s.arrow([(606, pr["cy"] - 16), (632, pr["cy"] - 16), (632, pc["cy"]), (674, pc["cy"])])
    s.arrow([(797, pc["b"]), (797, dc["y"])])
    s.arrow([(797, dc["b"]), (797, rv["y"])])
    g = s.node(674, rv["b"] + 30, 246, "gate", "Gate 2", ["Right proposal, real scenario?"], h=62)
    s.arrow([(797, rv["b"]), (797, g["y"])])
    tk = s.node(674, g["b"] + 26, 246, "file", "task.md", ["AC-n from R-n; the build starts"])
    s.arrow([(797, g["b"]), (797, tk["y"])], "approved", 0)
    s.arrow([(674, rv["cy"] + 20), (648, rv["cy"] + 20), (648, pr["b"] - 14), (606, pr["b"] - 14)], "fix", 1, dashed=True,
            lx=648, ly=(rv["cy"] + 20 + pr["b"] - 14) / 2)
    bottom = max(innodes[-1]["b"], pr["b"], tk["b"]) + 20
    s.frame_around(f3, 658, 86, 278, bottom, "A7 Check, then Gate 2")
    s.frame_around(f2, 292, 86, 330, bottom, "A5-A6 Write and draw")
    s.frame_around(f1, 24, 86, 232, bottom, "Inputs")
    s.legend()
    s.save("concept.svg")


def build():
    s = Svg(1010, "After Gate 2: plan, build and verify without a human in the loop",
            "The lead agent plans, delegates, checks and repairs within limits; it stops only for the exceptions on the right.")
    MX, MW = 60, 380
    t = s.node(MX, 92, MW, "file", "task.md", ["Approved ACs traced to rules (AC-n from R-n), decisions, non-goals"])
    r = s.node(MX, t["b"] + 30, MW, "agent", "Route by risk", ["S: lead builds. M: one subsystem or new screen. L: integration, migration, data model"])
    s.arrow([(MX + MW / 2, t["b"]), (MX + MW / 2, r["y"])])
    p = s.node(MX, r["b"] + 30, MW, "agent", "Plan", ["Spec and stages; shared contracts first; one writer per file; rollback and tests named"])
    s.arrow([(MX + MW / 2, r["b"]), (MX + MW / 2, p["y"])])
    c = s.node(MX, p["b"] + 30, MW, "check", "wave-critic",
               ["Independent review of spec and plan, at most 3 rounds", "Enterprise: Gate 3, APPROVE recorded in GATES.md before wave start"])
    s.arrow([(MX + MW / 2, p["b"]), (MX + MW / 2, c["y"])])
    b = s.node(MX, c["b"] + 30, MW, "agent", "Build stages",
               ["Specialist builders (frontend, backend, database...) in parallel when writes are disjoint; focused test per behavior"])
    s.arrow([(MX + MW / 2, c["b"]), (MX + MW / 2, b["y"])], "APPROVE", 0)
    v = s.node(MX, b["b"] + 30, MW, "check", "Verify",
               ["CI once per build; wave-auditor checks every AC on the diff; P0 paths on the real app with safe data"])
    s.arrow([(MX + MW / 2, b["b"]), (MX + MW / 2, v["y"])])
    s.arrow([(MX + MW, v["cy"]), (MX + MW + 26, v["cy"]), (MX + MW + 26, b["cy"]), (MX + MW, b["cy"])], "repair", 1,
            lx=MX + MW + 26, ly=(v["cy"] + b["cy"]) / 2)
    a = s.node(MX, v["b"] + 30, MW, "check", "acceptance-testing", ["Browser tests from the ACs, evidence and report on the final build"])
    s.arrow([(MX + MW / 2, v["b"]), (MX + MW / 2, a["y"])], "all ACs pass", 0)
    h = s.node(MX, a["b"] + 30, MW, "file", "Hand-off", ["Demo or steps, checks run, evidence links, residual risks"])
    s.arrow([(MX + MW / 2, a["b"]), (MX + MW / 2, h["y"])])

    RX, RW = 520, 416
    fs = s.mark()
    y = 124
    for tt, dd in [("Destructive or irreversible action", "Migration, delete or bulk write on shared data: show action, risk, rollback (enterprise: the tech lead approves)"),
                   ("Missing permission", "Commit, push, publish, deploy, secrets or paid services need their own authorization"),
                   ("Scope change", "New asks go to the backlog with cost and time impact"),
                   ("Blocker after the repair budget", "Open findings are reported; never turned into PASS")]:
        n = s.node(RX, y, RW, "stop", tt, [dd])
        y = n["b"] + 12
    s.frame_around(fs, RX - 16, 92, RW + 32, y + 12, "Stops and asks only for")
    fd = s.mark(); dy = y + 40
    c1 = s.card(RX, dy + 32, RW, "solo", ["Demo and evidence in the chat; no commit, push or deploy unless asked"])
    c2 = s.card(RX, c1["b"] + 10, RW, "ent", ["Draft PR per repo linking intent, req.md, plan review, AC evidence, test report and screenshots against the prototype; never merges or deploys"])
    s.frame_around(fd, RX - 16, dy, RW + 32, c2["b"] + 16, "Delivery")
    s.arrow([(MX + MW, h["cy"]), (RX + RW / 2, h["cy"]), (RX + RW / 2, c2["b"] + 16)])
    s.legend()
    s.save("build.svg")


if __name__ == "__main__":
    overview(); intent(); concept(); build()
    print("wrote", ", ".join(sorted(p.name for p in OUT.glob("*.svg"))))
