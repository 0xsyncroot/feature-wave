#!/usr/bin/env python3
"""Source of the README flow diagrams: one overview per edition and one diagram per stage.

python3 tools/flow_diagrams.py   # writes docs/images/0-<edition>.svg and docs/images/<n>-<stage>[-solo].svg

Style rule: few boxes, a title and one short line each, one colour per kind of step.
Stages 2, 3, 4 and 6 differ by edition (who passes the gate, when the critic runs, what is delivered); 1 and 5 are shared.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "images"
W = 680

HOST_CSS = """
svg{font-family:"Anthropic Sans",-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif;--b:#c8c8c4}
.bg{fill:#ffffff}
.t{font-size:14px;fill:#2c2c2a}.ts{font-size:12px;fill:#5e5e5a}.th{font-size:14px;font-weight:600;fill:#2c2c2a}
.box{fill:#f7f6f2;stroke:#b3b2ad}
.arr{stroke:#73726c;stroke-width:1.5;fill:none}
.ah{fill:none;stroke:#73726c}
.c-teal>rect,rect.c-teal{fill:#E1F5EE;stroke:#0F6E56}.c-teal>.th{fill:#085041}.c-teal>.ts{fill:#0F6E56}
.c-purple>rect,rect.c-purple{fill:#EEEDFE;stroke:#534AB7}.c-purple>.th{fill:#3C3489}.c-purple>.ts{fill:#534AB7}
.c-amber>rect,rect.c-amber{fill:#FAEEDA;stroke:#854F0B}.c-amber>.th{fill:#633806}.c-amber>.ts{fill:#854F0B}
@media (prefers-color-scheme: dark){
svg{--b:#5c5c58}
.bg{fill:#1f1f1e}
.t,.th{fill:#ecebe6}.ts{fill:#b3b2ad}
.box{fill:#2a2a28;stroke:#6b6a66}
.arr{stroke:#a3a29c}.ah{stroke:#a3a29c}
.c-teal>rect,rect.c-teal{fill:#085041;stroke:#5DCAA5}.c-teal>.th{fill:#E1F5EE}.c-teal>.ts{fill:#9FE1CB}
.c-purple>rect,rect.c-purple{fill:#3C3489;stroke:#AFA9EC}.c-purple>.th{fill:#EEEDFE}.c-purple>.ts{fill:#CECBF6}
.c-amber>rect,rect.c-amber{fill:#633806;stroke:#EF9F27}.c-amber>.th{fill:#FAEEDA}.c-amber>.ts{fill:#FAC775}
}
"""
MARKER = ('<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">'
          '<path class="ah" d="M2 1 L8 5 L2 9" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>')
DASH, HEAD = ' stroke-dasharray="4 3"', ' marker-end="url(#arrow)"'
KIND = {"box": "", "doc": "", "script": "c-teal", "agent": "c-purple", "gate": "c-amber"}
LEGEND = {"step": ("box", "Agent step"), "doc": ("doc", "File"), "script": ("script", "Script check"),
          "agent": ("agent", "Agent review"), "gate": ("gate", "Person approves"), "gate-pr": ("gate", "Person approves (merges a PR)")}


class D:
    def __init__(self, title, desc):
        self.p, self.title, self.desc = [], title, desc

    def node(self, x, y, w, title, sub=None, kind="box", h=56):
        """kind: box (agent step), doc (file), script (script check), agent (independent agent), gate (person)."""
        rect = (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="none" stroke="var(--b)" stroke-width="0.5"{DASH}/>'
                if kind == "doc" else
                f'<rect{" class=\"box\"" if kind == "box" else ""} x="{x}" y="{y}" width="{w}" height="{h}" rx="8" stroke-width="0.5"/>')
        cx = x + w / 2
        if sub:
            txt = (f'<text class="th" x="{cx}" y="{y + h/2 - 9}" text-anchor="middle" dominant-baseline="central">{title}</text>'
                   f'<text class="ts" x="{cx}" y="{y + h/2 + 9}" text-anchor="middle" dominant-baseline="central">{sub}</text>')
        else:
            txt = f'<text class="th" x="{cx}" y="{y + h/2}" text-anchor="middle" dominant-baseline="central">{title}</text>'
        cls = KIND[kind]
        self.p.append(f'<g{f" class=\"{cls}\"" if cls else ""}>{rect}{txt}</g>')

    def pill(self, x, y, w, text, kind="gate"):
        self.p.append(f'<g class="{KIND[kind]}"><rect x="{x}" y="{y}" width="{w}" height="24" rx="12" stroke-width="0.5"/>'
                      f'<text class="ts" x="{x + w/2}" y="{y + 12}" text-anchor="middle" dominant-baseline="central">{text}</text></g>')

    def line(self, x1, y1, x2, y2, head=True, dash=False):
        self.p.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" class="arr"{DASH if dash else ""}{HEAD if head else ""}/>')

    def path(self, pts, head=True, dash=False):
        d = "M" + " L".join(f"{a} {b}" for a, b in pts)
        self.p.append(f'<path d="{d}" fill="none" class="arr"{DASH if dash else ""}{HEAD if head else ""}/>')

    def frame(self, x, y, w, h, label):
        self.p.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="none" stroke="var(--b)" stroke-width="0.5" stroke-dasharray="5 4"/>'
                      f'<text class="th" x="{x + w - 16}" y="{y + 20}" text-anchor="end" dominant-baseline="central">{label}</text>')

    def note(self, x, y, text, anchor="start"):
        self.p.append(f'<text class="ts" x="{x}" y="{y}" text-anchor="{anchor}" dominant-baseline="central">{text}</text>')

    def legend(self, y, items):
        x = 40
        for it in items:
            if it in LEGEND:
                kind, label = LEGEND[it]
                if kind == "doc":
                    self.p.append(f'<rect x="{x}" y="{y}" width="28" height="18" rx="4" fill="none" stroke="var(--b)" stroke-width="0.5"{DASH}/>')
                else:
                    cls = "box" if kind == "box" else KIND[kind]
                    self.p.append(f'<rect class="{cls}" x="{x}" y="{y}" width="28" height="18" rx="{4 if kind == "box" else 9}" stroke-width="0.5"/>')
            else:
                label = it
                self.p.append(f'<line x1="{x}" y1="{y + 9}" x2="{x + 28}" y2="{y + 9}" class="arr"{DASH}/>')
            self.p.append(f'<text class="ts" x="{x + 36}" y="{y + 9}" dominant-baseline="central">{label}</text>')
            x += 36 + len(label) * 7 + 22

    def save(self, name, h):
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / name).write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{h}" viewBox="0 0 {W} {h}" role="img">'
            f'<title>{self.title}</title><desc>{self.desc}</desc><style>{HOST_CSS}</style>{MARKER}'
            f'<rect class="bg" width="{W}" height="{h}" rx="12"/>{"".join(self.p)}</svg>\n', encoding="utf8")
        return name


def suffix(ed):
    return "" if ed == "enterprise" else "-solo"


# ---------- overview, one per edition: one row per stage, its checks on the right ----------

def pw(text):
    """Pill width for 12px text."""
    return round(len(text) * 6.3 + 18)


def overview(ed):
    """Swimlane: columns are who acts, rows are the stages top to bottom.
    Right arrow = the file goes to the checkers; dashed arrow back = a check failed, the agent fixes;
    down arrow = everything passed, the next stage starts."""
    ent = ed == "enterprise"
    d = D(f"Feature Wave, {ed} edition",
          "Swimlane. Columns: the agent doing the work, script checks, independent AI reviewers"
          + (", the product owner. " if ent else ". ")
          + "Each stage hands its file to the checks; a failure goes back to the agent; when all pass the next stage starts."
          + (" The product owner merges a PR after stage 2 and after stage 3." if ent else " No person approves anything.")
          + " The result is ready for a person to try (UAT).")
    if ent:
        lanes = [(44, 234, "Agent does the work"), (242, 382, "Script checks"), (390, 530, "AI reviewer"), (538, 660, "Product owner")]
    else:
        lanes = [(44, 264, "Agent does the work"), (276, 460, "Script checks"), (472, 660, "AI reviewer")]
    for x1, x2, label in lanes:
        d.p.append(f'<rect x="{x1}" y="20" width="{x2 - x1}" height="{{H}}" rx="10" fill="none" stroke="var(--b)" stroke-width="0.5"/>')
        d.p.append(f'<text class="th" x="{(x1 + x2) / 2}" y="40" text-anchor="middle" dominant-baseline="central">{label}</text>')
    ax, aw = lanes[0][0] + 12, lanes[0][1] - lanes[0][0] - 24
    acx = ax + aw / 2

    def mid(i):
        return (lanes[i][0] + lanes[i][1]) / 2

    y = 64
    prev_bottom = None

    def stage(name, sub, script=None, agent=None, person=None, first=False, label=None):
        nonlocal y, prev_bottom
        if prev_bottom is not None:
            d.line(acx, prev_bottom, acx, y - 2)
            if label:
                d.note(acx + 8, (prev_bottom + y) / 2, label, "start")
        d.node(ax, y, aw, name, sub)
        cy, last_right = y + 18, ax + aw
        for i, (text, kind) in enumerate([(script, "script"), (agent, "agent"), (person, "gate")], start=1):
            if not text:
                continue
            t, s = text if isinstance(text, tuple) else (text, None)
            w = lanes[i][1] - lanes[i][0] - 20
            x = lanes[i][0] + 10
            d.line(last_right + 2, cy, x - 2, cy)
            d.node(x, y + 2, w, t, s, kind, h=48 if s else 32)
            last_right = x + w
        if script or agent:
            rx = last_right - 30
            d.path([(rx, y + 50), (rx, y + 60), (ax + aw + 14, y + 60), (ax + aw + 14, y + 42), (ax + aw + 2, y + 42)], dash=True)
            if first:
                d.note(ax + aw + 22, y + 69, "fails: back to the agent", "start")
        prev_bottom = y + 56
        y += 84 if (script or agent) else 70

    def bracket(y1, y2, text):
        d.p.append(f'<path d="M34 {y1} L28 {y1} L28 {y2} L34 {y2}" fill="none" stroke="var(--b)" stroke-width="1"/>'
                   f'<text class="ts" transform="translate(20 {(y1 + y2) / 2}) rotate(-90)" text-anchor="middle" dominant-baseline="central">{text}</text>')

    stage("1. Intake", "writes task.md", ("Brief check", "brief.py lint"), ("Brief review", "brief-judge"), first=True)
    a1 = y
    stage("2. Intent", "writes intent.md", ("Intent check", "phase-a lint"), ("Intent review", "intent-reviewer"),
          ("Gate 1", "reads, merges PR") if ent else None, label="all pass")
    stage("3. Concept", "writes the prototype", ("Screen check", "proto-check"), ("Concept review", "concept + UX"),
          ("Gate 2", "clicks, merges PR") if ent else None)
    bracket(a1, y - 18, "Phase A")
    a2 = y
    stage("4. Spec and plan", "writes spec.md", ("Spec check", "check-spec"), ("Plan review", "wave-critic"))
    d.note(mid(1), y + 28, "checked in stage 6", "middle")
    stage("5. Build", "writes code and tests")
    stage("6. Verify", "runs the real app", ("Tests, evidence", "wave verify"), ("Code, audit", "reviewers"))
    d.line(acx, prev_bottom, acx, y - 2)
    d.node(ax, y, aw, "Ready for UAT", "draft PR, never merges" if ent else "demo, no commit unless asked", "doc")
    y += 70
    bracket(a2, y - 14, "Automatic")
    H = y - 20
    d.p = [p.replace("{H}", str(H)) for p in d.p]
    y += 14
    d.note(20, y, "Phase A runs only when users will see a change. A fix or refactor goes from intake straight to stage 4.")
    y += 20
    d.note(20, y, "Each loop has a round limit. If a check still fails, the work stops and reports what is open.")
    y += 20
    d.note(20, y, "After delivery a person tries the build. Only their reply is recorded as acceptance; nobody waits for it.")
    y += 30
    d.legend(y, ("step", "script", "agent", "gate-pr") if ent else ("step", "script", "agent", "doc"))
    return d.save(f"0-{ed}.svg", y + 36)


# ---------- stages ----------

def intake(ed):
    d = D("Stage 1: intake with task-brief", "The request becomes a brief, checked by a script and an independent judge, then routed to one of three paths.")
    d.node(40, 40, 180, "Request", "text, images, links", "doc")
    d.node(250, 40, 180, "Split asks", "each a criterion or non-goal")
    d.node(460, 40, 180, "Measure", "vague words get numbers")
    d.line(222, 68, 248, 68); d.line(432, 68, 458, 68)
    d.path([(550, 96), (550, 123), (130, 123), (130, 148)])
    d.node(40, 150, 180, "brief.py lint", "same input, same answer", "script")
    d.node(250, 150, 180, "brief-judge", "fresh context", "agent")
    d.node(460, 150, 180, "Route", "choose one path")
    d.line(222, 178, 248, 178); d.line(432, 178, 458, 178)
    d.path([(550, 206), (550, 238), (130, 238), (130, 268)]); d.path([(340, 238), (340, 268)]); d.path([(550, 238), (550, 268)])
    d.node(40, 270, 180, "Direct fix", "small, reversible")
    d.node(250, 270, 180, "feature-wave", "stages 2 to 6")
    d.node(460, 270, 180, "acceptance-testing", "test-only work")
    d.legend(352, ("step", "doc", "script", "agent"))
    return d.save("1-intake.svg", 392)


def intent(ed):
    ent = ed == "enterprise"
    d = D(f"Stage 2: intent ({ed})", "Research in order, discovery.md, framing, intent.md, a script lint, an independent reviewer, then "
          + ("Gate 1: the product owner merges the intent PR." if ent else "the result is logged and the work goes on."))
    d.frame(40, 40, 200, 276, "In order")
    for i, t in enumerate(["0 Product pack", "1 Request", "2 Code", "3 Docs and web", "4 Running app", "5 Past decisions"]):
        d.node(56, 72 + 39 * i, 168, t, None, h=32)
    d.node(280, 150, 170, "discovery.md", "facts and sources", "doc")
    d.line(242, 178, 278, 178)
    d.node(480, 70, 160, "Frame", "problem, not means")
    d.node(480, 200, 160, "Open questions", "ask the requester" if ent else "agent picks, logs it")
    d.path([(452, 178), (466, 178), (466, 98), (478, 98)])
    d.line(560, 126, 560, 198)
    d.path([(560, 256), (560, 334), (108, 334), (108, 354)])
    d.node(40, 356, 137, "intent.md", "short, sourced", "doc")
    d.node(194, 356, 137, "phase-a lint", "who, when, where", "script")
    d.node(348, 356, 137, "intent-reviewer", "up to 3 rounds", "agent")
    if ent:
        d.node(502, 356, 138, "Gate 1", "PO merges the PR", "gate")
    else:
        d.node(502, 356, 138, "decisions.md", "passed, goes on", "doc")
    d.line(179, 384, 192, 384); d.line(333, 384, 346, 384); d.line(487, 384, 500, 384)
    d.note(40, 434, "Research stops at the first source that answers. Only what no source answers becomes a question.")
    d.legend(462, ("step", "doc", "script", "agent", "gate") if ent else ("step", "doc", "script", "agent"))
    return d.save(f"2-intent{suffix(ed)}.svg", 502)


def concept(ed):
    ent = ed == "enterprise"
    d = D(f"Stage 3: concept and prototype ({ed})", "req.md and a storyboard; the prototype is built from them; a script and two reviewers check it; then "
          + ("Gate 2: the product owner merges the concept PR." if ent else "the result is logged and the work goes on."))
    d.node(40, 40, 180, "intent.md", "passed stage 2", "doc")
    d.node(250, 40, 180, "discovery + ref/", "facts, screenshots", "doc")
    d.node(460, 40, 180, "Product pack", "real controls, CSS", "doc")
    d.line(130, 96, 130, 148); d.line(340, 96, 340, 148); d.line(550, 96, 550, 148)
    d.node(40, 150, 180, "req.md", "rules and states", "doc")
    d.node(250, 150, 180, "storyboard.json", "screens and paths", "doc")
    d.node(460, 150, 180, "prototype.html", "built, not hand-made", "doc")
    d.line(222, 178, 248, 178); d.line(432, 178, 458, 178)
    d.path([(550, 206), (550, 238)], head=False); d.path([(235, 238), (550, 238)], head=False)
    d.line(235, 238, 235, 268); d.line(445, 238, 445, 268)
    d.node(145, 270, 180, "proto-check", "clicks every state", "script")
    d.node(355, 270, 180, "Two reviewers", "concept and UX", "agent")
    d.path([(235, 326), (235, 352), (445, 352)], head=False); d.path([(445, 326), (445, 352)], head=False)
    d.path([(130, 352), (235, 352)], head=False); d.line(130, 352, 130, 380)
    d.node(40, 382, 180, "lint concept", "still matches the source", "script")
    if ent:
        d.node(250, 382, 180, "Gate 2", "PO merges the PR", "gate")
    else:
        d.node(250, 382, 180, "decisions.md", "passed, summary in chat", "doc")
    d.node(460, 382, 180, "task.md", "criteria updated", "doc")
    d.line(222, 410, 248, 410); d.line(432, 410, 458, 410)
    d.note(40, 466, "A failed check: fix req.md or the storyboard, rebuild, check again. 3 rounds at most.")
    d.legend(494, ("doc", "script", "agent", "gate") if ent else ("doc", "script", "agent"))
    return d.save(f"3-concept{suffix(ed)}.svg", 534)


def spec_plan(ed):
    ent = ed == "enterprise"
    d = D(f"Stage 4: spec and plan ({ed})", "Research real unknowns, write the spec, wave check-spec, plan check by wave-critic, wave start.")
    d.node(40, 40, 180, "task.md", "criteria", "doc")
    d.node(250, 40, 180, "Research", "only real unknowns")
    d.node(460, 40, 180, "Decide", "agent picks, logs why")
    d.line(222, 68, 248, 68); d.line(432, 68, 458, 68)
    d.path([(550, 96), (550, 128), (130, 128), (130, 158)])
    d.node(40, 160, 180, "spec.md", "contracts, stages", "doc")
    d.node(250, 160, 180, "wave check-spec", "criteria and risks", "script")
    d.node(460, 160, 180, "wave-critic", "every plan" if ent else "larger plans", "agent")
    d.line(222, 188, 248, 188); d.line(432, 188, 458, 188)
    d.path([(550, 216), (550, 248), (340, 248), (340, 278)])
    d.node(250, 280, 180, "wave start", "refuses until both pass", "script")
    d.note(40, 370, "Touches login, payments, uploads or heavy queries? The spec must name")
    d.note(40, 390, "a security review or a speed budget, or wave check-spec refuses it.")
    d.legend(422, ("step", "doc", "script", "agent"))
    return d.save(f"4-spec-plan{suffix(ed)}.svg", 462)


def build(ed):
    d = D("Stage 5: build", "Contracts lock first, each builder writes a task list and a failing test first, specialists build in parallel.")
    d.node(40, 40, 180, "Lock contracts", "shared files first")
    d.node(250, 40, 180, "Task lists", "one line per edit")
    d.node(460, 40, 180, "Test first", "a failing check")
    d.line(222, 68, 248, 68); d.line(432, 68, 458, 68)
    d.path([(550, 96), (550, 130)], head=False); d.path([(130, 130), (550, 130)], head=False)
    for x in (130, 340, 550):
        d.line(x, 130, x, 168)
    d.node(40, 170, 180, "frontend-engineer", "screens")
    d.node(250, 170, 180, "backend-engineer", "APIs, workers")
    d.node(460, 170, 180, "database-engineer", "queries, migrations")
    d.path([(130, 226), (130, 262), (550, 262)], head=False); d.path([(550, 226), (550, 262)], head=False)
    d.line(340, 226, 340, 298)
    d.node(250, 300, 180, "All parts built", "go to stage 6")
    d.note(340, 386, "Each file has one writer. Builders run in parallel only on different files.", "middle")
    d.legend(416, ("step",))
    return d.save("5-build.svg", 456)


def verify(ed):
    ent = ed == "enterprise"
    d = D(f"Stage 6: verify and hand-off ({ed})", "Code review, security or speed when required, the auditor, wave verify on this build; gaps go back to the builder; "
          + "acceptance tests; wave close rechecks tests and changed files; "
          + ("a draft PR, ready for UAT." if ent else "a demo, ready for UAT."))
    d.node(40, 40, 180, "code-reviewer", "the diff", "agent")
    d.node(250, 40, 180, "If required", "security, speed", "agent")
    d.node(460, 40, 180, "wave-auditor", "every criterion", "agent")
    d.path([(130, 96), (130, 124), (550, 124)], head=False); d.path([(550, 96), (550, 124)], head=False)
    d.line(340, 96, 340, 158)
    d.node(215, 160, 250, "wave verify", "every PASS on this build", "script")
    d.path([(280, 216), (280, 244), (180, 244), (180, 268)]); d.note(190, 256, "all pass")
    d.path([(400, 216), (400, 244), (500, 244), (500, 268)]); d.note(510, 256, "a gap")
    d.node(40, 270, 280, "acceptance-testing", "browser tests, report")
    d.node(360, 270, 280, "Builder fixes it", "limited rounds, then stops")
    d.path([(640, 298), (660, 298), (660, 188), (467, 188)], dash=True); d.note(652, 244, "again", "end")
    d.line(180, 326, 180, 368)
    d.node(40, 370, 280, "wave close", "tests, changed files", "script")
    d.line(320, 398, 358, 398)
    if ent:
        d.node(360, 370, 280, "Ready for UAT", "draft PR, a person tries it", "doc")
    else:
        d.node(360, 370, 280, "Ready for UAT", "demo, you try it", "doc")
    d.legend(456, ("step", "doc", "script", "agent"))
    return d.save(f"6-verify{suffix(ed)}.svg", 496)


if __name__ == "__main__":
    wrote = set()
    for ed in ("enterprise", "solo"):
        for f in (overview, intake, intent, concept, spec_plan, build, verify):
            wrote.add(f(ed))
    print("wrote", ", ".join(sorted(wrote)))
