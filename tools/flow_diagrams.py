#!/usr/bin/env python3
"""Source of the README flow diagrams (overview + one per stage), drawn in the claude.ai visualize style.

python3 tools/flow_diagrams.py   # writes docs/diagrams-src/<n>-<name>.svg (widget classes)
                                 # and docs/images/<n>-<name>.svg (standalone, light + dark)
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "docs" / "diagrams-src", ROOT / "docs" / "images"

# Standalone stand-ins for the widget host classes (palette stops from the visualize design system).
HOST_CSS = """
svg{font-family:"Anthropic Sans",-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif;--b:#c8c8c4;--t:#73726c}
.bg{fill:#ffffff}
.t{font-size:14px;fill:#2c2c2a}.ts{font-size:12px;fill:#5e5e5a}.th{font-size:14px;font-weight:600;fill:#2c2c2a}
.box{fill:#f7f6f2;stroke:#b3b2ad}
.arr{stroke:#73726c;stroke-width:1.5;fill:none}
.ah{fill:none;stroke:#73726c}
.c-teal>rect,rect.c-teal{fill:#E1F5EE;stroke:#0F6E56}.c-teal>.th,.c-teal>.t{fill:#085041}.c-teal>.ts{fill:#0F6E56}
.c-amber>rect,rect.c-amber{fill:#FAEEDA;stroke:#854F0B}.c-amber>.th,.c-amber>.t{fill:#633806}.c-amber>.ts{fill:#854F0B}
@media (prefers-color-scheme: dark){
svg{--b:#5c5c58;--t:#a3a29c}
.bg{fill:#1f1f1e}
.t,.th{fill:#ecebe6}.ts{fill:#b3b2ad}
.box{fill:#2a2a28;stroke:#6b6a66}
.arr{stroke:#a3a29c}.ah{stroke:#a3a29c}
.c-teal>rect,rect.c-teal{fill:#085041;stroke:#5DCAA5}.c-teal>.th,.c-teal>.t{fill:#E1F5EE}.c-teal>.ts{fill:#9FE1CB}
.c-amber>rect,rect.c-amber{fill:#633806;stroke:#EF9F27}.c-amber>.th,.c-amber>.t{fill:#FAEEDA}.c-amber>.ts{fill:#FAC775}
}
"""
MARKER = ('<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">'
          '<path class="ah" d="M2 1 L8 5 L2 9" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>')


DASH = ' stroke-dasharray="4 3"'
HEAD = ' marker-end="url(#arrow)"'


class D:
    def __init__(self, title, desc):
        self.p, self.title, self.desc = [], title, desc

    def node(self, x, y, w, title, sub=None, kind="box", h=56, ask=None):
        """kind: box (agent step), doc (file), check (teal), gate (amber)."""
        cls = {"box": "", "doc": "", "check": "c-teal", "gate": "c-amber"}[kind]
        box_cls = ' class="box"' if kind == "box" else ""
        rect = (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="none" stroke="var(--b)" stroke-width="0.5" stroke-dasharray="4 3"/>'
                if kind == "doc" else
                f'<rect{box_cls} x="{x}" y="{y}" width="{w}" height="{h}" rx="8" stroke-width="0.5"/>')
        cx = x + w / 2
        if sub:
            txt = (f'<text class="th" x="{cx}" y="{y + h/2 - 9}" text-anchor="middle" dominant-baseline="central">{title}</text>'
                   f'<text class="ts" x="{cx}" y="{y + h/2 + 9}" text-anchor="middle" dominant-baseline="central">{sub}</text>')
        else:
            txt = f'<text class="th" x="{cx}" y="{y + h/2}" text-anchor="middle" dominant-baseline="central">{title}</text>'
        g_cls = " ".join(c for c in ["node" if ask else "", cls] if c)
        click = f' onclick="sendPrompt(\'{ask}\')"' if ask else ""
        g_attr = f' class="{g_cls}"' if g_cls else ""
        self.p.append(f'<g{g_attr}{click}>{rect}{txt}</g>')

    def pill(self, x, y, w, text, kind="gate"):
        cls = "c-amber" if kind == "gate" else "c-teal"
        self.p.append(f'<g class="{cls}"><rect x="{x}" y="{y}" width="{w}" height="24" rx="12" stroke-width="0.5"/>'
                      f'<text class="ts" x="{x + w/2}" y="{y + 12}" text-anchor="middle" dominant-baseline="central">{text}</text></g>')

    def line(self, x1, y1, x2, y2, head=True, dash=False):
        self.p.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" class="arr"{DASH if dash else ""}{HEAD if head else ""}/>')

    def path(self, pts, head=True, dash=False):
        d = "M" + " L".join(f"{a} {b}" for a, b in pts)
        self.p.append(f'<path d="{d}" fill="none" class="arr"{DASH if dash else ""}{HEAD if head else ""}/>')

    def frame(self, x, y, w, h, label, right=False):
        """right=True puts the label in the top-right corner, clear of a centre arrow column."""
        tx, anchor = (x + w - 16, "end") if right else (x + 16, "start")
        self.p.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="none" stroke="var(--b)" stroke-width="0.5" stroke-dasharray="5 4"/>'
                      f'<text class="th" x="{tx}" y="{y + 20}" text-anchor="{anchor}" dominant-baseline="central">{label}</text>')

    def note(self, x, y, text, anchor="start"):
        self.p.append(f'<text class="ts" x="{x}" y="{y}" text-anchor="{anchor}" dominant-baseline="central">{text}</text>')

    def legend(self, y, items=("step", "doc", "check", "gate")):
        x = 40
        for it in items:
            if it == "step":
                self.p.append(f'<rect class="box" x="{x}" y="{y}" width="28" height="18" rx="4" stroke-width="0.5"/>'); label = "Agent step"
            elif it == "doc":
                self.p.append(f'<rect x="{x}" y="{y}" width="28" height="18" rx="4" fill="none" stroke="var(--b)" stroke-width="0.5" stroke-dasharray="4 3"/>'); label = "File"
            elif it == "check":
                self.p.append(f'<rect class="c-teal" x="{x}" y="{y}" width="28" height="18" rx="9" stroke-width="0.5"/>'); label = "Agent check"
            elif it == "gate":
                self.p.append(f'<rect class="c-amber" x="{x}" y="{y}" width="28" height="18" rx="9" stroke-width="0.5"/>'); label = "Gate"
            else:
                self.p.append(f'<line x1="{x}" y1="{y + 9}" x2="{x + 28}" y2="{y + 9}" class="arr" stroke-dasharray="4 3"/>'); label = it
            self.p.append(f'<text class="ts" x="{x + 36}" y="{y + 9}" dominant-baseline="central">{label}</text>')
            x += 36 + len(label) * 7 + 28

    def save(self, name, h):
        body = "".join(self.p)
        head = f'<svg width="100%" viewBox="0 0 680 {h}" role="img"><title>{self.title}</title><desc>{self.desc}</desc>'
        SRC.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
        (SRC / name).write_text(head + body + "</svg>\n", encoding="utf8")
        import re
        clean = re.sub(r' onclick="[^"]*"', "", body).replace('class="node c-', 'class="c-').replace(' class="node"', "")
        (OUT / name).write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" width="680" height="{h}" viewBox="0 0 680 {h}" role="img">'
            f'<title>{self.title}</title><desc>{self.desc}</desc><style>{HOST_CSS}</style>{MARKER}'
            f'<rect class="bg" width="680" height="{h}" rx="12"/>{clean}</svg>\n', encoding="utf8")


def overview():
    d = D("Feature Wave overview", "Six stages. Gate 1 and Gate 2 close Phase A; an agent plan check opens the autonomous build.")
    d.frame(52, 118, 588, 232, "Phase A: agree before building", right=True)
    d.frame(52, 398, 588, 328, "Build: autonomous", right=True)
    rows = [(40, "1. Intake", "task-brief turns asks into criteria", "task.md (brief)", "stage 1, intake with task-brief"),
            (160, "2. Intent", "research, frame, write, review", "intent.md", "stage 2, intent"),
            (276, "3. Concept and prototype", "rules, clickable screens, checks", "req.md, prototype.html", "stage 3, concept and prototype"),
            (436, "4. Spec and plan", "contracts, stages, critic review", "spec.md, stage plan", "stage 4, spec and plan"),
            (552, "5. Build", "specialists, one writer per file", "code, tests, evidence", "stage 5, build"),
            (650, "6. Verify and hand-off", "audit, acceptance tests, delivery", "report, demo or PR", "stage 6, verify and hand-off")]
    for y, t, s, out, ask in rows:
        d.node(70, y, 300, t, s, ask=f"Explain {ask} in Feature Wave")
        d.p.append(f'<rect x="420" y="{y + 10}" width="200" height="36" rx="4" fill="none" stroke="var(--b)" stroke-width="0.5" stroke-dasharray="4 3"/>')
        d.note(520, y + 28, out, "middle")
        d.line(372, y + 28, 418, y + 28)
    for a, b in [(96, 158), (216, 274), (332, 434), (492, 550), (608, 648)]:
        d.line(220, a, 220, b)
    d.pill(236, 233, 180, "Gate 1: understood?")
    d.pill(236, 364, 200, "Gate 2: right scenario?")
    d.pill(236, 509, 160, "Plan check: critic", "check")
    d.path([(70, 68), (44, 68), (44, 464), (68, 464)], dash=True)
    d.legend(752, ("step", "doc", "gate", "check", "No behavior change"))
    d.save("0-overview.svg", 792)


def intake():
    d = D("Stage 1: intake with task-brief", "The raw request becomes a linted brief, checked by an independent judge, then routed.")
    d.node(40, 40, 180, "Request", "text, images, links", "doc")
    d.node(250, 40, 180, "Split asks", "each to AC or non-goal")
    d.node(460, 40, 180, "Measure quality", "adjectives get numbers")
    d.line(222, 68, 248, 68); d.line(432, 68, 458, 68)
    d.path([(550, 96), (550, 123), (130, 123), (130, 148)])
    d.node(40, 150, 180, "brief.py lint", "deterministic checks", "check")
    d.node(250, 150, 180, "brief-judge", "fresh-context review", "check")
    d.node(460, 150, 180, "Route", "pick path and tier")
    d.line(222, 178, 248, 178); d.line(432, 178, 458, 178)
    d.path([(550, 206), (550, 238), (130, 238), (130, 268)]); d.path([(340, 238), (340, 268)]); d.path([(550, 238), (550, 268)])
    d.node(40, 270, 180, "Direct fix", "small and reversible", ask="When does task-brief route a request to a direct fix?")
    d.node(250, 270, 180, "feature-wave", "tier S, M or L", ask="How are tiers S, M and L chosen?")
    d.node(460, 270, 180, "acceptance-testing", "test-only work", ask="How does acceptance-testing run?")
    d.line(340, 326, 340, 346, head=False)
    d.pill(220, 346, 240, "Phase A when behavior changes")
    d.legend(400, ("step", "doc", "check", "gate"))
    d.save("1-intake.svg", 440)


def intent():
    d = D("Stage 2: intent", "Research on five rungs, an unknown log, framing, sorting unknowns, intent.md, an independent reviewer, Gate 1.")
    d.frame(40, 40, 200, 250, "Research ladder")
    for i, t in enumerate(["1 Request", "2 Code", "3 Docs and web", "4 Running app", "5 Decisions, pack"]):
        d.node(56, 76 + 42 * i, 168, t, None, h=34)
    d.node(280, 137, 170, "discovery.md", "facts, unknown log", "doc", ask="What is the unknown log in discovery.md?")
    d.line(242, 165, 278, 165)
    d.node(480, 60, 160, "Frame X and Y", "problem vs means", ask="What is X/Y framing?")
    d.node(480, 180, 160, "Sort unknowns", "decide or ask", ask="How are unknowns sorted into four classes?")
    d.path([(452, 165), (466, 165), (466, 88), (478, 88)])
    d.line(560, 116, 560, 178)
    d.path([(560, 236), (560, 308), (130, 308), (130, 328)])
    d.node(40, 330, 180, "intent.md", "60 lines max, sourced", "doc")
    d.node(250, 330, 180, "intent-reviewer", "falsify, 3 rounds max", "check", ask="How does the intent-reviewer falsify open questions?")
    d.node(460, 330, 180, "Gate 1", "problem understood?", "gate", ask="Who passes Gate 1 in solo and enterprise?")
    d.line(222, 358, 248, 358); d.line(432, 358, 458, 358)
    d.legend(418, ("step", "doc", "check", "gate"))
    d.save("2-intent.svg", 458)


def concept():
    d = D("Stage 3: concept and prototype", "Inputs feed req.md and prototype.html; proto-check, design-compare and two reviewers run before Gate 2.")
    d.node(40, 40, 180, "intent.md", "passed Gate 1", "doc")
    d.node(250, 40, 180, "discovery + ref/", "facts, real screenshots", "doc")
    d.node(460, 40, 180, "Product pack", "real controls, CSS", "doc", ask="What goes into a product pack?")
    d.line(130, 96, 130, 148)
    d.path([(340, 96), (340, 120), (230, 120), (230, 148)]); d.path([(340, 120), (430, 120), (430, 148)])
    d.line(550, 96, 550, 148)
    d.node(40, 150, 280, "req.md", "rules R-n, states, breadboard", "doc", ask="What does req.md contain?")
    d.node(360, 150, 280, "prototype.html", "real controls, mock data", "doc", ask="How is the prototype built and marked?")
    d.line(322, 178, 358, 178)
    d.path([(500, 206), (500, 238)], head=False)
    d.path([(130, 238), (550, 238)], head=False)
    for x in (130, 340, 550):
        d.line(x, 238, x, 268)
    d.node(40, 270, 180, "proto-check", "controls, states, rules", "check", ask="What does proto-check verify?")
    d.node(250, 270, 180, "design-compare", "vs real screenshots", "check")
    d.node(460, 270, 180, "Two reviewers", "design and concept", "check")
    d.path([(130, 326), (130, 352), (550, 352)], head=False); d.path([(550, 326), (550, 352)], head=False)
    d.line(340, 326, 340, 378)
    d.node(215, 380, 250, "Gate 2", "right proposal, real scenario?", "gate", ask="Who passes Gate 2 in solo and enterprise?")
    d.note(205, 408, "fix, 3 rounds max", "end")
    d.line(340, 436, 340, 478)
    d.node(215, 480, 250, "task.md", "AC-n from R-n", "doc")
    d.legend(560, ("step", "doc", "check", "gate"))
    d.save("3-concept.svg", 600)


def spec_plan():
    d = D("Stage 4: spec and plan", "Research only real unknowns, clarify material choices, write the spec, self-check, critic, then Gate 3 in enterprise.")
    d.node(40, 40, 180, "task.md", "approved ACs", "doc")
    d.node(250, 40, 180, "Research", "only real unknowns", ask="How does the spec-phase research work?")
    d.node(460, 40, 180, "Clarify", "4 questions max, material", ask="Which questions may the agent ask during the spec?")
    d.line(222, 68, 248, 68); d.line(432, 68, 458, 68)
    d.path([(550, 96), (550, 128), (130, 128), (130, 158)])
    d.node(40, 160, 180, "spec.md", "contracts, stages, ACs", "doc", ask="What sections does spec.md have?")
    d.node(250, 160, 180, "Self-check", "lead checklist", "check")
    d.node(460, 160, 180, "wave-critic", "2 rounds max, r2 on the diff", "check", ask="How does the wave-critic review the plan?")
    d.line(222, 188, 248, 188); d.line(432, 188, 458, 188)
    d.path([(550, 216), (550, 252), (240, 252), (240, 288)])
    d.node(150, 290, 180, "Gate 3 (enterprise)", "APPROVE in GATES.md", "gate")
    d.node(360, 290, 180, "wave start", "build unlocked")
    d.line(332, 318, 358, 318)
    d.note(150, 366, "Solo: the critic runs for tier M and L; there is no gate")
    d.legend(398, ("step", "doc", "check", "gate"))
    d.save("4-spec-plan.svg", 438)


def build():
    d = D("Stage 5: build", "Stages open in the ledger, contracts lock first, owners are assigned, specialists build in parallel, tests run per behavior.")
    d.node(40, 40, 180, "wave start", "ledger opens stages")
    d.node(250, 40, 180, "Lock contracts", "shared files first")
    d.node(460, 40, 180, "Assign owners", "one writer per file")
    d.line(222, 68, 248, 68); d.line(432, 68, 458, 68)
    d.path([(550, 96), (550, 130)], head=False); d.path([(130, 130), (550, 130)], head=False)
    for x in (130, 340, 550):
        d.line(x, 130, x, 168)
    d.node(40, 170, 180, "frontend-engineer", "screens")
    d.node(250, 170, 180, "backend-engineer", "APIs, workers")
    d.node(460, 170, 180, "database-engineer", "queries, migrations")
    d.path([(130, 226), (130, 262), (550, 262)], head=False); d.path([(550, 226), (550, 262)], head=False); d.path([(340, 226), (340, 262)], head=False)
    d.line(235, 262, 235, 298)
    d.node(145, 300, 180, "Focused tests", "one per behavior", "check")
    d.node(355, 300, 180, "wave next", "unlock dependents")
    d.line(327, 328, 353, 328)
    d.note(340, 386, "Builders run in parallel only when their writes do not overlap", "middle")
    d.legend(416, ("step", "check"))
    d.save("5-build.svg", 456)


def verify():
    d = D("Stage 6: verify and hand-off", "CI, an independent auditor and P0 checks on the real app; gaps go back to the owner; acceptance tests; delivery per edition.")
    d.node(40, 40, 180, "Merged CI", "once per build", "check")
    d.node(250, 40, 180, "wave-auditor", "checks every AC", "check", ask="What does the wave-auditor check?")
    d.node(460, 40, 180, "P0 on real app", "safe data, evidence", "check")
    d.line(222, 68, 248, 68); d.line(432, 68, 458, 68)
    d.path([(500, 96), (500, 128), (180, 128), (180, 158)])
    d.note(190, 116, "all ACs pass")
    d.line(600, 96, 600, 158)
    d.note(608, 127, "gap")
    d.node(40, 160, 280, "acceptance-testing", "design, review, run, report", "check", ask="How does acceptance-testing work?")
    d.node(360, 160, 280, "Repair by owner", "within budget, re-audited")
    d.line(180, 216, 180, 268)
    d.node(40, 270, 280, "Hand-off", "demo, evidence, residual risks", "doc")
    d.node(360, 270, 280, "Solo", "no commit unless asked")
    d.node(360, 346, 280, "Enterprise", "draft PR, never merges")
    d.line(322, 298, 358, 298)
    d.path([(340, 298), (340, 374), (358, 374)])
    d.note(40, 436, "Stops only for: a destructive action, a missing permission,")
    d.note(40, 456, "a scope change, or a blocker left after the repair budget")
    d.legend(486, ("step", "doc", "check"))
    d.save("6-verify.svg", 526)


if __name__ == "__main__":
    for f in (overview, intake, intent, concept, spec_plan, build, verify):
        f()
    print("wrote", ", ".join(sorted(p.name for p in OUT.glob("[0-9]-*.svg"))))
