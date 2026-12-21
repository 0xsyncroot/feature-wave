#!/usr/bin/env python3
"""Phase A checks by script (A1-A4 and the pack). Generic: knows nothing about any product.

  python3 -I phase-a.py lint discovery <I> [--pack <pack dir>]
  python3 -I phase-a.py lint intent <I>
  python3 -I phase-a.py lint concept <I>       # A6-A7: prototype from proto-gen, proto-check with UX, reviewer answers
  python3 -I phase-a.py lint pack <pack dir> [--verify --repo <dir> ... [--offline]]
  python3 -I phase-a.py card <I>            # the gate card a person reads: summary + questions with options

<I> is the intent directory (raw.md, discovery.md, intent.md). Exit 1 with one line per problem.
The lint covers what a script can decide: structure, cross-references and coverage. Whether a fact is true
stays with the intent-reviewer, who gets this output and does not re-report it.

`lint pack --verify` checks that sources say what the pack claims: every «quote» in a source cell must appear in
one of that cell's sources (a help URL, fetched and cached in ~/.cache/feature-wave/pages; a repo path, found
under a --repo root, within the cited lines; an image must exist in the pack). In ux.md every row with a primary
source needs a quote, and its Check cell holds proto-check rules or `review: <what to look at>`.
"""

import hashlib
import html
import json
import os
import re
import shutil
import subprocess
import sys
import unicodedata
import urllib.request
from pathlib import Path

RECOMMENDED = re.compile(r"^\s*-\s*\((?:Đề xuất|Recommended)\)", re.I)
CELLS = ("1 ", "2 ", "3 ", "4 ", "5 ")
INTERNAL = re.compile(r"\b(?:[QUCRDKFW]-\d+[a-z]?|LEAD|AC-\d+|NG-\d+)\b\s*[·:,]?\s*")


def text(p):
    return Path(p).read_text(encoding="utf-8") if Path(p).is_file() else ""


def section(doc, *names):
    """Body of the first `## ` section whose heading starts with one of names (case-insensitive)."""
    parts = re.split(r"^## +", doc, flags=re.M)
    for part in parts[1:]:
        head, _, body = part.partition("\n")
        if any(head.strip().lower().startswith(n.lower()) for n in names):
            return body
    return None


def rows(body):
    """Table rows (cells) of a markdown section, header and divider left out."""
    out = []
    for line in (body or "").splitlines():
        if line.strip().startswith("|") and not re.match(r"^\s*\|[\s|:-]+\|\s*$", line):
            out.append(split_cells(line))
    return out[1:] if out else []


def split_cells(line):
    """Cells of a markdown table row; `\\|` is a literal bar inside a cell."""
    body = re.sub(r"^\s*\||(?<!\\)\|\s*$", "", line.rstrip())
    return [c.strip().replace("\\|", "|") for c in re.split(r"(?<!\\)\|", body)]


def bigrams(s):
    words = re.findall(r"[^\W\d_]+", s.lower())
    return {f"{a} {b}" for a, b in zip(words, words[1:]) if len(a) + len(b) >= 5}


def matching_lessons(raw, pack):
    """Pack lesson rows (lessons.md line numbers) that share ≥2 word pairs with the request."""
    req = bigrams(raw)
    hits = []
    for n, line in enumerate(text(Path(pack) / "lessons.md").splitlines(), 1):
        if line.startswith("|") and not re.match(r"^\|\s*(Date|Ngày|-)", line) and len(bigrams(line) & req) >= 2:
            hits.append(n)
    return hits


def lint_discovery(I, pack=None):
    I = Path(I)
    doc, raw, probs = text(I / "discovery.md"), text(I / "raw.md"), []
    if not doc:
        return ["discovery.md is missing"]
    pm = section(doc, "Person and moment")
    if pm is None or not re.search(r"Who:\s*\S", pm) or not re.search(r"Moment:\s*\S", pm):
        probs.append("Person and moment: needs `Who: …` and `Moment: …` from the request (front.md A1 rung 1)")
    cand = section(doc, "Attach candidates")
    ids = []
    if cand is None:
        probs.append("Attach candidates: section missing (templates/discovery.md)")
    else:
        rs = [r for r in rows(cand) if r and re.fullmatch(r"C-\d+", r[0])]
        ids = [r[0] for r in rs]
        if not rs or rs[0][0] != "C-1":
            probs.append("Attach candidates: C-1 (where the person is at that moment) is missing")
        if len(rs) < 2 and not re.search(r"Only candidate:\s*\S", cand):
            probs.append("Attach candidates: list ≥2 places, or write `Only candidate: <reason>`")
        for r in rs:
            if len(r) < 6 or not r[5] or r[5].startswith("<"):
                probs.append(f"Attach candidates: {r[0]} has no source")
    if pack is None:
        m = re.search(r"^Pack:\s*([^·\n]+)", doc, re.M)
        p = m.group(1).strip().strip("`") if m else ""
        if p and p.lower() != "none":
            pack = Path(p.replace("~", str(Path.home()), 1)) if p.startswith("~") else Path(p)
    if pack and Path(pack).is_dir():
        les = section(doc, "Pack lessons") or ""
        for n in matching_lessons(raw, pack):
            row = next((r for r in rows(les) if re.search(rf"lessons\.md:{n}\b", r[0])), None)
            if not row:
                probs.append(f"Pack lessons: lessons.md:{n} shares terms with the request and is not listed")
            elif len(row) < 2 or not re.match(r"(applies|does not apply)\s*:\s*\S", row[1], re.I):
                probs.append(f"Pack lessons: lessons.md:{n} needs `applies: …` or `does not apply: <reason>`")
        sites = re.findall(r"https?://([^/\s)]+)", (re.search(r"^- Help sites.*$", text(Path(pack) / "README.md"), re.M) or [""])[0])
        seen = doc + text(I / "discovery-web.md")
        for host in dict.fromkeys(sites):
            if host not in seen:
                probs.append(f"Web: help site {host} from the pack README was not searched (no page from it in discovery)")
    for m in re.finditer(r"^- (U-\d+) · (.*)$", doc, re.M):
        line = m.group(2)
        cells = {k: re.search(rf"· {k.strip()} [^·:]*:\s*([^·]*)", " · " + line) for k in CELLS}
        for k, c in cells.items():
            v = c.group(1).strip() if c else ""
            if not v or v.startswith("<") or re.fullmatch(r"n/a\.?", v, re.I):
                probs.append(f"{m.group(1)}: rung {k.strip()} is empty or n/a without a reason")
    return probs


def questions(doc):
    body = section(doc, "Câu hỏi mở", "Open questions") or ""
    out = []
    for m in re.finditer(r"^- (Q-\d+) · (.*)\n((?:[ \t]+-.*\n?)*)", body, re.M):
        opts = [l for l in m.group(3).splitlines() if l.strip().startswith("-")
                and not re.match(r"\s*-\s*(Trạng thái|Status)\s*:", l)]
        out.append((m.group(1), m.group(2), opts, m.group(3)))
    return body, out


def lint_intent(I):
    I = Path(I)
    doc, disc, probs = text(I / "intent.md"), text(I / "discovery.md"), []
    if not doc:
        return ["intent.md is missing"]
    lines = doc.splitlines()
    head = [l for l in lines[: next((i for i, l in enumerate(lines) if l.startswith("## ")), len(lines))] if l.strip()]
    if not head or not head[0].startswith("# ") or len(head) != 2 or not head[1].startswith("Status:"):
        probs.append("Header: only the title line and one `Status:` line before the first section (templates/intent.md)")
    if len(lines) > 60:
        probs.append(f"intent.md has {len(lines)} lines; the limit is 60")
    body, qs = questions(doc)
    known_u = set(re.findall(r"^- (U-\d+) ·", disc, re.M))
    for q, line, opts, _ in qs:
        if not 2 <= len(opts) <= 3:
            probs.append(f"{q}: needs 2–3 options, has {len(opts)}")
        if sum(1 for o in opts if RECOMMENDED.match(o)) != 1:
            probs.append(f"{q}: exactly one option marked (Đề xuất)/(Recommended)")
        if opts and not RECOMMENDED.match(opts[0]):
            probs.append(f"{q}: the recommended option comes first")
        for o in opts:
            if "→" not in o:
                probs.append(f"{q}: option without `→ consequence`: {o.strip()[:50]}")
        us = re.findall(r"\bU-\d+\b", line)
        if not us:
            probs.append(f"{q}: cites no U-n")
        for u in us:
            if u not in known_u:
                probs.append(f"{q}: {u} is not in discovery.md's Unknown log")
    j = section(doc, "Hành trình", "Journey") or ""
    entry = next((r for r in rows(j) if r and re.match(r"(Điểm vào|Entry)", r[0], re.I)), None)
    cands = set(re.findall(r"^\|\s*(C-\d+)\s*\|", section(disc, "Attach candidates") or "", re.M))
    if entry is None:
        probs.append("Journey: no `Điểm vào` / `Entry` row")
    elif cands:
        row = " | ".join(entry)
        cited = re.findall(r"\bC-\d+\b", row)
        if not cited:
            probs.append("Journey: the entry row cites no attach candidate C-n from discovery.md")
        elif "C-1" not in cited:
            qref = re.findall(r"\bQ-\d+\b", row)
            opt_text = " ".join(" ".join(o) for q, _, o, _ in qs if q in qref)
            if not re.search(r"not C-1:\s*\S", row) and "C-1" not in opt_text:
                probs.append("Journey: entry is not C-1 (where the person is at that moment); say `not C-1: <reason>` or ask it as a question with C-1 as an option")
    return probs


QUOTE = re.compile(r"«([^»]+)»")
URL = re.compile(r"https?://[^\s`|)»«;,]+")
PATH = re.compile(r"`?((?:[\w.-]+/)+[\w.-]+\.[A-Za-z0-9]+)(?::(\d+)(?:-(\d+))?)?`?")
CHECK = re.compile(r"^(?:(?:when|after)\s+`|has\s+`|none\s+`|max\s+`|order\s+`|review:\s*\S)", re.I)


def norm(s):
    s = unicodedata.normalize("NFC", s).casefold()
    s = s.translate(str.maketrans({"“": '"', "”": '"', "‘": "'", "’": "'", "–": "-", "—": "-", "\u00a0": " "}))
    return re.sub(r"\s+", " ", re.sub(r"[`*_]", "", s)).strip()


def page_text(url, offline):
    cache = Path(os.path.expanduser("~/.cache/feature-wave/pages")) / (hashlib.sha1(url.encode()).hexdigest() + ".txt")
    if cache.is_file():
        return cache.read_text(encoding="utf-8")
    if offline:
        return None
    req = urllib.request.Request(url, headers={"User-Agent": "feature-wave source check"})
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read().decode("utf-8", "replace")
    body = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", raw)
    body = html.unescape(re.sub(r"<[^>]+>", " ", body))
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(body, encoding="utf-8")
    return body


def verify_cell(P, cell, repos, offline, stats):
    """Problems for the «quotes» of one source cell: each must be found in one of the cell's sources."""
    probs, quotes = [], [q.strip() for q in QUOTE.findall(cell)]
    rest = QUOTE.sub(" ", cell)
    urls = URL.findall(rest)
    paths = [m for m in PATH.finditer(URL.sub(" ", rest))]
    for m in paths:
        if m.group(1).lower().endswith((".png", ".jpg", ".jpeg", ".webp")):
            name = Path(m.group(1)).name
            if not any(P.rglob(name)):
                probs.append(f"image {m.group(1)} not in the pack")
    for q in quotes:
        if len(q.split()) < 3:
            probs.append(f"quote «{q}» is shorter than 3 words")
            continue
        nq, where = norm(q), []
        for u in urls:
            try:
                t = page_text(u, offline)
            except Exception as e:  # network or HTTP error: the quote stays unproven
                where.append(f"{u}: {type(e).__name__}")
                continue
            if t is None:
                stats["offline"] += 1
                where.append(f"{u}: offline")
                continue
            if nq in norm(t):
                stats["ok"] += 1
                break
            where.append(f"not on {u}")
        else:
            for m in paths:
                f = next((Path(r) / m.group(1) for r in repos if (Path(r) / m.group(1)).is_file()), None)
                if f is None:
                    if not m.group(1).lower().endswith((".png", ".jpg", ".jpeg", ".webp")):
                        where.append(f"{m.group(1)} not found under --repo")
                    continue
                lines = f.read_text(encoding="utf-8", errors="replace").splitlines()
                a = int(m.group(2) or 1)
                b = int(m.group(3) or (m.group(2) or len(lines)))
                win = norm(" ".join(lines[max(0, a - 6):b + 5]))
                if nq in win:
                    stats["ok"] += 1
                    break
                hit = next((n for n in range(1, len(lines) + 1) if nq in norm(lines[n - 1])), None) or next(
                    (n for n in range(1, len(lines) + 1) if nq in norm(" ".join(lines[n - 1:n + 2]))), None)
                where.append(f"in {m.group(1)} at line {hit}, not at {a}-{b}" if hit else f"not in {m.group(1)}")
            else:
                if not (urls or paths):
                    where.append("no URL or path to look in")
                elif not where:
                    where.append("only images, which cannot prove a quote")
                if not any(w.endswith("offline") for w in where):
                    probs.append(f"quote «{q[:60]}» not found: " + "; ".join(where))
    return probs


def lint_pack(P, verify=False, repos=(), offline=False):
    P, probs = Path(P), []
    stats = {"ok": 0, "offline": 0}
    if not re.search(r"^- Help sites.*https?://", text(P / "README.md"), re.M):
        probs.append("README.md: no `- Help sites:` line with URLs")
    seen_ids, check_col = set(), None
    for name in ("capabilities.md", "lessons.md", "glossary.md", "ux.md"):
        sourced, prev_ok = False, True
        for n, line in enumerate(text(P / name).splitlines(), 1):
            if not line.startswith("|"):
                sourced = False  # a table ends; the next header decides again
                continue
            if re.match(r"^\|[\s|:-]+\|\s*$", line):
                continue
            cells = split_cells(line)
            src = cells[-1] if cells else ""
            if re.fullmatch(r"(Source|Sources|Nguồn)", src, re.I):
                sourced = True  # header row of a table whose last column is the source
                check_col = next((i for i, c in enumerate(cells) if re.fullmatch(r"(Kiểm|Check)", c, re.I)), None)
                continue
            if not sourced:
                continue
            if re.match(r"(như trên|same as above|ditto)", src, re.I):
                ok = prev_ok
            else:
                rest = re.sub(r"`?(?:CX|AUD):[^`;]*`?", "", src)
                ok = bool(re.search(r"https?://|screens/|[\w.-]+/[\w./-]+|\.(?:ts|py|md|vue|js|json|cs)\b", rest)) or "unverified" in line.lower()
            prev_ok = ok
            if not ok:
                probs.append(f"{name}:{n}: no primary source (URL, repo path or screens/); mark `unverified` or add one")
            if name == "ux.md":
                if not re.fullmatch(r"UX-\d+", cells[0]):
                    probs.append(f"ux.md:{n}: first cell must be the pattern ID UX-n")
                elif cells[0] in seen_ids:
                    probs.append(f"ux.md:{n}: duplicate {cells[0]}")
                seen_ids.add(cells[0])
                if check_col is None or not CHECK.match(cells[check_col] if check_col < len(cells) else ""):
                    probs.append(f"ux.md:{n}: Check cell needs proto-check rules (has/none/max/order, when/after) or `review: <what>`")
                if ok and "unverified" not in src.lower() and not QUOTE.search(src):
                    probs.append(f"ux.md:{n}: primary source without a «verbatim quote»")
            if verify and QUOTE.search(src):
                probs += [f"{name}:{n}: {x}" for x in verify_cell(P, src, repos, offline, stats)]
    if verify:
        print(f"sources: {stats['ok']} quote(s) found" + (f", {stats['offline']} not checked (offline, no cache)" if stats["offline"] else ""))
    return probs


def lint_concept(I):
    """The concept gate by script: the prototype is exactly what proto-gen makes from the storyboard, proto-check passed on
    it (with the pack's UX patterns when the pack has ux.md), and the concept reviews answer every UX pattern
    a script could not decide or never exercised (each pattern's newest answer across rounds counts)."""
    I, probs = Path(I), []
    proto, story = I / "prototype.html", I / "storyboard.json"
    if not story.is_file() or not proto.is_file():
        return ["storyboard.json and prototype.html are required (prototype.md)"]
    node = shutil.which("node")
    if not node:
        return ["node not found: lint concept regenerates the prototype to compare"]
    tmp = I / ".prototype.regen.html"  # same folder: relative paths in the output stay the same
    try:
        cmd = [node, str(Path(__file__).with_name("proto-gen.mjs")), "--story", str(story), "--out", str(tmp)]
        for flag, name in (("--req", "req.md"), ("--intent", "intent.md")):
            if (I / name).is_file():
                cmd += [flag, str(I / name)]
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8")
        if r.returncode:
            probs.append("proto-gen fails on the storyboard: " + (r.stdout + r.stderr).strip().splitlines()[-1])
        elif tmp.read_bytes() != proto.read_bytes():
            probs.append("prototype.html differs from what proto-gen makes from storyboard.json: edit the storyboard and regenerate")
    finally:
        tmp.unlink(missing_ok=True)
    pc = I / "review" / "proto-check.json"
    if not pc.is_file():
        return probs + ["review/proto-check.json missing: run proto-check (prototype.md step 3)"]
    res = json.loads(pc.read_text(encoding="utf-8"))
    if not res.get("pass"):
        probs.append(f"proto-check did not pass ({len(res.get('problems', []))} problem(s))")
    if pc.stat().st_mtime < proto.stat().st_mtime:
        probs.append("proto-check.json is older than prototype.html: run proto-check again")
    pack = json.loads(story.read_text(encoding="utf-8")).get("pack")
    root = (story.parent / os.path.expanduser(pack)).resolve() if pack else None
    ux_file = next((d / "ux.md" for d in ([root, *root.parents][:3] if root else []) if (d / "ux.md").is_file()), None)
    ux = res.get("ux")
    if ux_file and ux_file.is_file() and not ux:
        probs.append(f"the pack has {ux_file.name}: run proto-check with --ux {ux_file}")
    if ux:
        need = {r["id"]: "review" for r in ux.get("review", [])}
        need.update({i: "not exercised" for i in ux.get("notExercised", [])})
        reviews = sorted((I / "review").glob("concept-r*.md"), key=lambda f: int(re.sub(r"\D", "", f.stem) or 0))
        bodies = [f.read_text(encoding="utf-8") for f in reversed(reviews)]  # newest first
        if need and not reviews:
            probs.append(f"no review/concept-r<n>.md answers the {len(need)} UX pattern(s) proto-check left to the reviewer")
        # Later rounds are diff-based and re-answer only what changed: each pattern's newest answer across rounds counts.
        for i, why in need.items():
            line = rf"^\W*{i}\b"
            latest = next((b for b in bodies if re.search(line, b, re.M)), None)
            if reviews and not (latest and re.search(line + r".*\b(ok|follows|n/a\b[^:\n]{0,40}:\s*\S|break\b[^:\n]{0,40}:\s*\S)", latest, re.M | re.I)):
                probs.append(f"review/concept-r<n>.md: no line `{i} · ok | n/a: <reason> | break: <finding>` ({why} by proto-check)")
    return probs


def card(I):
    """What a person reads at Gate 1: no internal IDs, each question with its options."""
    doc = text(Path(I) / "intent.md")
    title = (re.search(r"^# (?:Intent:\s*)?(.*)$", doc, re.M) or [None, "?"])[1]
    clean = lambda s: re.sub(r"\s{2,}", " ", INTERNAL.sub("", s)).strip(" ·")
    first = lambda name: clean(((section(doc, name) or "").strip().split("\n") or [""])[0])
    out = [f"**{title}**", f"Vấn đề: {first('Vấn đề')}", f"Kết quả mong muốn: {first('Kết quả mong muốn')}"]
    j = section(doc, "Hành trình", "Journey") or ""
    entry = next((r for r in rows(j) if r and re.match(r"(Điểm vào|Entry)", r[0], re.I)), None)
    if entry and len(entry) > 1:
        out.append(f"Điểm vào: {clean(entry[1])}")
    _, qs = questions(doc)
    if not qs:
        out.append("Câu hỏi: không có.")
    for i, (q, line, opts, _) in enumerate(qs, 1):
        ask, _, basis = line.partition("· căn cứ:")
        out.append(f"\n{i}. {clean(ask)}" + (f"\n   Căn cứ: {clean(basis)}" if basis else ""))
        for o in opts:
            label, _, why = re.sub(r"^\s*-\s*", "", o).partition("→")
            rec = bool(RECOMMENDED.match(o))
            label = re.sub(r"^\((?:Đề xuất|Recommended)\)\s*", "", label.strip(), flags=re.I)
            out.append(f"   - {clean(label)}{' (Recommended)' if rec else ''} → {clean(why)}")
    return "\n".join(out)


def main(argv):
    if len(argv) >= 2 and argv[0] == "card":
        print(card(argv[1]))
        return 0
    if len(argv) < 3 or argv[0] != "lint" or argv[1] not in ("discovery", "intent", "concept", "pack"):
        print(__doc__)
        return 2
    kind, target = argv[1], argv[2]
    pack = argv[argv.index("--pack") + 1] if "--pack" in argv else None
    probs = {"discovery": lambda: lint_discovery(target, pack), "intent": lambda: lint_intent(target),
             "concept": lambda: lint_concept(target),
             "pack": lambda: lint_pack(target, "--verify" in argv, [argv[i + 1] for i, a in enumerate(argv) if a == "--repo"],
                                       "--offline" in argv)}[kind]()
    for p in probs:
        print(f"- {p}")
    print(f"phase-a lint {kind}: {'PASS' if not probs else f'{len(probs)} problem(s)'}")
    return 1 if probs else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    sys.exit(main(sys.argv[1:]))
