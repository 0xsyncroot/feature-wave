#!/usr/bin/env python3
"""Card-style flow diagrams (icon, title, role, highlight line, 👁 observe/intervene line), light + dark.

python3 tools/card_diagrams.py   # writes docs/images/flow-*.svg
Layout: rows of 1–3 cards joined by elbow connectors. Text sizes are fixed; check with a renderer.
"""
from pathlib import Path
from html import escape

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "images"
W = 920
PAD = 24

CSS = """
svg{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif}
.bg{fill:#ffffff}
.card{fill:#f6f8fa;stroke:#d0d7de}
.card.green{fill:#f0faf3;stroke:#9fd8b0}.card.blue{fill:#f1f6fd;stroke:#a8c7f0}.card.amber{fill:#fdf6ee;stroke:#e9c39b}
.card.lead{fill:#f6f8fa;stroke:#c3cbd4}.card.done{fill:#eefaf1;stroke:#8fd19e}
.title{font-size:16px;font-weight:600;fill:#1f2328}.role{font-size:13.5px;fill:#424a53}
.hl{font-size:13.5px;font-weight:600}.hl.green{fill:#1a7f37}.hl.blue{fill:#0969da}.hl.amber{fill:#9a6700}.hl.lead{fill:#0969da}.hl.done{fill:#1a7f37}
.eye{font-size:13.5px;font-weight:600;fill:#bc4c00}.eyeic{stroke:#bc4c00;fill:none;stroke-width:1.4}
.wire{stroke:#8c959f;stroke-width:1.4;fill:none}.ah{fill:none;stroke:#8c959f;stroke-width:1.4}
.ic{fill:none;stroke:#57606a;stroke-width:1.5;stroke-linejoin:round;stroke-linecap:round}
.icf{fill:#ffffff;stroke:#57606a;stroke-width:1.5;stroke-linejoin:round}
.acc-green{fill:#4ac26b}.acc-blue{stroke:#0969da!important}.acc-amber{fill:#fb8f44}.acc-amberS{stroke:#fb8f44!important}
.cap{font-size:15px;font-weight:600;fill:#1f2328}.capr{font-size:14px;font-weight:600;fill:#bc4c00}
.note{font-size:13px;fill:#57606a}
@media (prefers-color-scheme: dark){
.bg{fill:#0d1117}
.card{fill:#161b22;stroke:#30363d}
.card.green{fill:#12201a;stroke:#2c5a3b}.card.blue{fill:#111a26;stroke:#24406a}.card.amber{fill:#1f1a14;stroke:#5c4122}
.card.lead{fill:#151b24;stroke:#2d3a4e}.card.done{fill:#0f1f17;stroke:#2c5a3b}
.title{fill:#f0f6fc}.role{fill:#c9d1d9}
.hl.green{fill:#7ee787}.hl.blue{fill:#79c0ff}.hl.amber{fill:#f0b072}.hl.lead{fill:#79c0ff}.hl.done{fill:#7ee787}
.eye{fill:#f0a06a}.eyeic{stroke:#f0a06a}
.wire{stroke:#8b949e}.ah{stroke:#8b949e}
.ic{stroke:#c9d1d9}.icf{fill:#0d1117;stroke:#c9d1d9}
.acc-green{fill:#3fb950}.acc-blue{stroke:#58a6ff!important}.acc-amber{fill:#f0883e}.acc-amberS{stroke:#f0883e!important}
.cap{fill:#f0f6fc}.capr{fill:#f0a06a}.note{fill:#8b949e}
}
"""

ARROW = ('<defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">'
         '<path class="ah" d="M1 1 L8 5 L1 9"/></marker></defs>')

ISO = "matrix(1.12,0.42,-1.05,0.46,{x},{y})"  # flat 2D drawing → tilted isometric plate


def iso(x, y, inner, w=64, h=48):
    """Draw `inner` (coordinates 0..w × 0..h) as a tilted plate with thickness, centred at x,y."""
    ox, oy = x - (1.12 * w - 1.05 * h) / 2, y - (0.42 * w + 0.46 * h) / 2
    base = f'<rect class="icf" x="0" y="0" width="{w}" height="{h}" rx="3"/>'
    return (f'<g transform="{ISO.format(x=ox, y=oy + 5)}">{base}</g>'
            f'<g transform="{ISO.format(x=ox, y=oy)}">{inner}</g>')


def window(w=64, h=48):
    return (f'<rect class="icf" x="0" y="0" width="{w}" height="{h}" rx="3"/>'
            f'<line class="ic" x1="0" y1="7" x2="{w}" y2="7"/>'
            f'<circle class="ic" cx="4" cy="3.5" r="1"/><circle class="ic" cx="8" cy="3.5" r="1"/>')


ICONS = {
    "request": lambda: window() + '<line class="ic" x1="8" y1="16" x2="44" y2="16"/><line class="ic" x1="8" y1="24" x2="52" y2="24"/>'
                                  '<line class="ic" x1="8" y1="32" x2="36" y2="32"/>',
    "research": lambda: window() + '<circle class="ic" cx="30" cy="27" r="10"/><line class="ic" x1="37" y1="34" x2="46" y2="42"/>'
                                   '<line class="ic" x1="8" y1="14" x2="20" y2="14"/>',
    "design": lambda: window() + '<rect class="ic" x="6" y="12" width="22" height="30" rx="2"/>'
                                 '<line class="ic" x1="34" y1="14" x2="58" y2="14"/><line class="ic" x1="34" y1="20" x2="52" y2="20"/>'
                                 '<rect class="acc-green" x="34" y="27" width="22" height="13" rx="2"/>',
    "architecture": lambda: window() + '<rect class="ic acc-blue" x="6" y="14" width="16" height="10" rx="2"/>'
                                       '<rect class="ic acc-blue" x="42" y="12" width="16" height="10" rx="2"/>'
                                       '<rect class="ic acc-blue" x="42" y="32" width="16" height="10" rx="2"/>'
                                       '<path class="ic acc-blue" d="M22 19 H32 V17 H42 M32 19 V37 H42"/>',
    "tests": lambda: window() + ''.join(f'<path class="ic acc-amberS" d="M8 {y} l3 3 l6 -6"/><line class="ic" x1="22" y1="{y}" x2="56" y2="{y}"/>'
                                        for y in (16, 26, 36)),
    "code": lambda: window() + '<path class="ic acc-blue" d="M22 18 L14 27 L22 36 M42 18 L50 27 L42 36 M35 15 L29 39"/>',
    "run": lambda: window() + '<circle class="ic" cx="20" cy="27" r="9"/><path class="acc-amber" d="M17 22 L25 27 L17 32 Z"/>'
                              '<line class="ic" x1="34" y1="21" x2="56" y2="21"/><line class="ic" x1="34" y1="29" x2="50" y2="29"/>',
    "audit": lambda: window() + '<path class="ic" d="M32 12 L46 17 V27 C46 35 40 40 32 43 C24 40 18 35 18 27 V17 Z"/>'
                                '<path class="ic acc-amberS" d="M26 27 l4 4 l8 -8"/>',
    "plan": lambda: window() + '<rect class="ic" x="8" y="13" width="14" height="8" rx="1.5"/><rect class="ic" x="25" y="23" width="18" height="8" rx="1.5"/>'
                               '<rect class="ic" x="46" y="33" width="12" height="8" rx="1.5"/>',
    "deliver": lambda: window() + '<path class="ic" d="M20 18 L32 13 L44 18 L44 34 L32 39 L20 34 Z M20 18 L32 23 L44 18 M32 23 V39"/>'
                                  '<path class="acc-green" d="M48 34 l4 4 l8 -9 l-2 -2 l-6 7 l-2 -2 Z"/>',
}


NARROW = set("iljtfrI.,:;'|!·() -/")
WIDE = set("MWmw@%")


def text_width(text, size, bold=False):
    """Rough width of sans-serif text; good to a few pixels for UI labels."""
    em = sum(0.28 if ch in NARROW else 0.82 if ch in WIDE else 0.66 if ch.isupper() else 0.53 for ch in text)
    return em * size * (1.05 if bold else 1.0)


def eye(x, y):
    return (f'<path class="eyeic" d="M{x} {y} q8 -7 16 0 q-8 7 -16 0 Z"/>'
            f'<circle class="eyeic" cx="{x + 8}" cy="{y}" r="2.6"/>')


class Diagram:
    def __init__(self, title, desc):
        self.title, self.desc, self.p, self.y = title, desc, [], PAD

    def header(self, text, right=None):
        self.p.append(f'<text class="cap" x="{PAD}" y="{self.y + 14}">{escape(text)}</text>')
        if right:
            w = len(right) * 7.3 + 24
            self.p.append(eye(W - PAD - w, self.y + 9) + f'<text class="capr" x="{W - PAD}" y="{self.y + 14}" text-anchor="end">{escape(right)}</text>')
        self.y += 40

    def card(self, x, y, w, c):
        """c: dict(title, role, hl, eye, icon, tone). Returns (height)."""
        tone = c.get("tone", "lead")
        lines = [("title", c["title"])] + ([("role", c["role"])] if c.get("role") else []) \
            + ([("hl", c["hl"])] if c.get("hl") else []) + ([("eye", c["eye"])] if c.get("eye") else [])
        top = 18 + (96 if c.get("icon") else 0)
        h = top + 24 * len(lines) + 4
        self.p.append(f'<rect class="card {tone}" x="{x}" y="{y}" width="{w}" height="{h}" rx="10" stroke-width="1"/>')
        cx = x + w / 2
        if c.get("icon"):
            self.p.append(iso(cx, y + 60, ICONS[c["icon"]]()))
        ty = y + top + 6
        for kind, text in lines:
            if kind == "eye":
                tw = text_width(text, 13.5, bold=True)
                x0 = cx - (tw + 24) / 2
                self.p.append(eye(x0, ty - 4.5) + f'<text class="eye" x="{x0 + 24}" y="{ty}">{escape(text)}</text>')
            else:
                cls = {"title": "title", "role": "role", "hl": f"hl {tone}"}[kind]
                self.p.append(f'<text class="{cls}" x="{cx}" y="{ty}" text-anchor="middle">{escape(text)}</text>')
            ty += 24
        return h

    def row(self, cards, gap=18):
        n = len(cards)
        w = (W - 2 * PAD - gap * (n - 1)) / n
        xs = [PAD + i * (w + gap) for i in range(n)]
        hs = [self.card(x, self.y, w, c) for x, c in zip(xs, cards)]
        # equalise heights so a row reads as one step
        h = max(hs)
        self._fix_heights(n, h)
        centers = [x + w / 2 for x in xs]
        top, bottom = self.y, self.y + h
        self.y = bottom
        return centers, top, bottom

    def _fix_heights(self, n, h):
        import re
        k = 0
        for i in range(len(self.p) - 1, -1, -1):
            if self.p[i].startswith('<rect class="card'):
                self.p[i] = re.sub(r'height="[\d.]+"', f'height="{h}"', self.p[i])
                k += 1
                if k == n:
                    break

    def connect(self, from_centers, to_centers, gap=44):
        """Elbow connectors between the previous row (bottoms at self.y) and the next row (tops at self.y+gap)."""
        y0, y1 = self.y, self.y + gap
        mid = y0 + gap / 2
        if len(from_centers) == 1 and len(to_centers) == 1:
            self.p.append(f'<path class="wire" d="M{from_centers[0]} {y0} V{y1 - 2}" marker-end="url(#ah)"/>')
        else:
            xs = from_centers + to_centers
            for c in from_centers:
                self.p.append(f'<path class="wire" d="M{c} {y0} V{mid}"/>')
            self.p.append(f'<path class="wire" d="M{min(xs)} {mid} H{max(xs)}"/>')
            for c in to_centers:
                self.p.append(f'<path class="wire" d="M{c} {mid} V{y1 - 2}" marker-end="url(#ah)"/>')
        self.y = y1

    def footnote(self, text):
        self.y += 30
        self.p.append(f'<text class="note" x="{PAD}" y="{self.y}">{escape(text)}</text>')

    def save(self, name):
        h = self.y + PAD
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / name).write_text(
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{h}" viewBox="0 0 {W} {h}" role="img">'
            f'<title>{escape(self.title)}</title><desc>{escape(self.desc)}</desc><style>{CSS}</style>{ARROW}'
            f'<rect class="bg" width="{W}" height="{h}" rx="12"/>{"".join(self.p)}</svg>\n', encoding="utf8")


def flow(name, title, desc, header, rows, note=None):
    d = Diagram(title, desc)
    d.header(*header)
    prev = None
    for cards in rows:
        join = True
        if isinstance(cards, dict):  # {"cards": [...], "join": False}: same choice set as the row above (a grid)
            join, cards = cards.get("join", True), cards["cards"]
        if prev is not None:
            n = len(cards)
            w = (W - 2 * PAD - 18 * (n - 1)) / n
            if join:
                d.connect(prev, [PAD + j * (w + 18) + w / 2 for j in range(n)])
            else:
                d.y += 18
        prev, _, _ = d.row(cards)
    if note:
        d.footnote(note)
    d.save(name)


if __name__ == "__main__":
    import sys
    sys.path.insert(0, str(Path(__file__).parent))
    from flow_content import FLOWS  # content lives apart from drawing
    for f in FLOWS:
        flow(**f)
    print("wrote", ", ".join(f["name"] for f in FLOWS))
