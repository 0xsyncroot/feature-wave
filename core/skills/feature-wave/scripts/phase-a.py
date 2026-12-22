#!/usr/bin/env python3
"""Phase A checks by script (A1-A4 and the pack). Generic: knows nothing about any product.

  python3 -I phase-a.py lint discovery <I> [--pack <pack dir>]   # LAYOUT 2: also the 10-category coverage table
  python3 -I phase-a.py lint intent <I>
  python3 -I phase-a.py lint req <I>           # A5: every option, rule and state has a source that exists
  python3 -I phase-a.py map <I>                # the approved screens and states with their ids, for spec.md
  python3 -I phase-a.py stamp <I>              # A5/A7: `Built from:` for req.md, `Reviewed:` for each review
  python3 -I phase-a.py lint concept <I>       # A6-A7: prototype from proto-gen, proto-check with UX, reviewer answers
  python3 -I phase-a.py lint spec <I>          # LAYOUT 2, after Gate 2: spec/spec.md details every approved rule of
                                               # concept/req.md (scenarios, check), plus spec/checklists/requirements.md
  python3 -I phase-a.py lint pack <pack dir> [--verify --repo <dir> ... [--offline]]
  python3 -I phase-a.py card <I>            # the gate card a person reads: summary + questions with options
  python3 -I phase-a.py lessons <pack dir> --request <I>/raw.md   # A1: group summaries + lessons sharing terms
  python3 -I phase-a.py lessons apply <wave dir> [--pack <dir>] [--wave <slug>]  # close: discovery verdicts + retro.md ops, archive stale

<I> is the intent directory (raw.md, discovery.md, intent.md). Exit 1 with one line per problem.
The lint covers what a script can decide: structure, cross-references and coverage. Whether a fact is true
stays with the intent-reviewer, who gets this output and does not re-report it.

`lint pack --verify` checks that sources say what the pack claims: every «quote» in a source cell must appear in
one of that cell's sources (a help URL, fetched and cached in ~/.cache/feature-wave/pages; a repo path, found
under a --repo root, within the cited lines; an image must exist in the pack). In ux.md every row with a primary
source needs a quote, and its Check cell holds proto-check rules or `review: <what to look at>`. With --repo it also
warns when a cited file is gone. lessons.md warnings: a group without `Summary:`, a lesson over 200 characters or not
written `situation → what to do`, more than 40 lessons, near-duplicate pairs, a lesson unconfirmed for 90 days.
"""

import datetime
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

LAYOUT = json.loads((Path(__file__).resolve().parents[1] / "layout.json").read_text(encoding="utf-8"))


def P(I, key):
    """The path of a Phase A file by its role (layout.json): flat in waves before 5.3, in intent/ concept/ spec/ evidence/ after."""
    f = Path(I) / "LAYOUT"
    v = "2" if f.is_file() and f.read_text(encoding="utf-8").strip() == "2" else "1"
    return Path(I) / LAYOUT[v][key]


def layout2(I):
    """True for a wave started with 5.3 (a LAYOUT file holding 2): the checks added with that layout apply only there."""
    f = Path(I) / "LAYOUT"
    return f.is_file() and f.read_text(encoding="utf-8").strip() == "2"


CITE = {"intent": "intent", "discovery-web": "discovery_web", "discovery": "discovery", "decisions": "decisions", "raw": "raw", "req": "req"}

RECOMMENDED = re.compile(r"^\s*-\s*\((?:Đề xuất|Recommended)\)", re.I)
CELLS = ("1 ", "2 ", "3 ", "4 ", "5 ")
INTERNAL = re.compile(r"\b(?:[QUCRDKFW]-\d+[a-z]?|LEAD|AC-\d+|NG-\d+)\b\s*[·:,]?\s*")


def text(p):
    return Path(p).read_text(encoding="utf-8-sig") if Path(p).is_file() else ""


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


def pack_of(doc):
    """Pack directory named on discovery.md's `Pack:` line, or None."""
    m = re.search(r"^Pack:\s*([^·\n]+)", doc, re.M)
    p = m.group(1).strip().strip("`") if m else ""
    if not p or p.lower() == "none":
        return None
    return Path(p.replace("~", str(Path.home()), 1)) if p.startswith("~") else Path(p)


def lint_discovery(I, pack=None):
    I = Path(I)
    doc, raw, probs = text(P(I, "discovery")), text(P(I, "raw")), []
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
    pack = pack or pack_of(doc)
    if pack and Path(pack).is_dir():
        les = section(doc, "Pack lessons") or ""
        for n in matching_lessons(raw, pack):
            row = next((r for r in rows(les) if re.search(rf"lessons\.md:{n}\b", r[0])), None)
            if not row:
                probs.append(f"Pack lessons: lessons.md:{n} shares terms with the request and is not listed")
            elif len(row) < 2 or not re.match(r"(applies|does not apply|outdated)\s*:\s*\S", row[1], re.I):
                probs.append(f"Pack lessons: lessons.md:{n} needs `applies: …`, `does not apply: <reason>` or `outdated: <evidence>`")
        for row in rows(les):
            if len(row) > 1 and re.match(r"outdated\s*:", row[1], re.I) and not (URL.search(row[1]) or PATH.search(row[1])):
                probs.append(f"Pack lessons: {row[0]} is `outdated` without a source (URL, file or screenshot) showing the product changed")
        sites = re.findall(r"https?://([^/\s)]+)", (re.search(r"^- Help sites.*$", text(Path(pack) / "README.md"), re.M) or [""])[0])
        seen = doc + text(P(I, "discovery_web"))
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
            elif k == "2 " and not (re.search(r"\b[\w.-]+\.[A-Za-z0-9]{1,5}\b", v) or PATH.search(v) or re.search(r"`[^`]+`", v)):
                probs.append(f"{m.group(1)}: rung 2 (code) names no path, symbol or search in backticks: say what was searched")
            elif k == "3 " and not re.fullmatch(r"n/a\s*:\s*\S.*", v, re.I) and not (
                    re.search(r"[\"“`][^\"”`]{3,}[\"”`]", v) and (URL.search(v) or re.search(r"\b(no result|0 result|không có kết quả)", v, re.I))):
                probs.append(f"{m.group(1)}: rung 3 (web) needs the queries in quotes and what they found: a URL, or `no result`")
    if layout2(I):
        probs += question_problems(I, doc)
        probs += coverage_problems(doc, set(re.findall(r"^- (U-\d+) ·", doc, re.M)))
    return probs


def question_problems(I, doc):
    """discovery.md `## Questions to the sources` (ask-sources.md): Q-1 asks for the whole job today; each row has the question as
    asked, its source, and an answer file that exists, or `n/a: <reason>`."""
    body = section(doc, "Questions to the sources", "Câu hỏi cho nguồn")
    if body is None:
        return ["Questions to the sources: section missing: ask how the whole job is done today before lookups (ask-sources.md)"]
    probs, seen = [], set()
    for r in rows(body):
        r = [c.strip("*` ") for c in r]
        if not r or not re.fullmatch(r"Q-\d+", r[0]):
            continue
        r += [""] * (4 - len(r))
        qid, question, answer = r[0], r[1], r[3]
        seen.add(qid)
        na = re.match(r"n/a\s*:\s*[^<\s]", answer, re.I)
        if "<" in question or len(question.split()) < 8:
            probs.append(f"{qid}: write the whole question as it was asked, in plain words, not keywords (ask-sources.md 1)")
        if na:
            continue
        name = Path(answer.split()[0]).name if answer.split() else ""
        f = P(I, "answers") / name
        if not name or "<" in answer or not f.is_file() or not text(f).strip():
            probs.append(f"{qid}: no answer file in {P(I, 'answers').relative_to(I).as_posix()}/: give the question to an agent, or write `n/a: <reason>`")
    if "Q-1" not in seen:
        probs.append("Questions to the sources: Q-1 (how the whole job is done today) is missing")
    return probs


# Coverage scan (5.3, from Spec Kit clarify): ten categories, each rated after the research ladder.
COVERAGE = ("Functional scope & behaviour", "Domain & data model", "Interaction & UX flow",
            "Non-functional (performance, scale, reliability, security, privacy)", "Integration & external dependencies",
            "Edge cases & failure handling", "Constraints & tradeoffs", "Terminology & consistency",
            "Completion signals (acceptance, measurable done)", "Misc / placeholders")
RATINGS = {"clear": "Clear", "rõ": "Clear", "partial": "Partial", "một phần": "Partial", "missing": "Missing", "thiếu": "Missing"}
NEXT = re.compile(r"^(?:research|nghiên cứu|question|câu hỏi|LEAD assumption|giả định)\b\s*:?\s*\S", re.I)
ASKED = re.compile(r"^(?:question|câu hỏi|LEAD assumption|giả định)\b", re.I)


def coverage_problems(doc, units):
    """discovery.md `## Coverage`: one row per category with a rating and its evidence; a Partial or Missing row names its next
    step, and a question or LEAD assumption cites a U-n of the Unknown log (the ladder was climbed before asking)."""
    body = section(doc, "Coverage", "Độ phủ")
    if body is None:
        return ["Coverage: section missing: rate the 10 categories Clear / Partial / Missing (templates/discovery.md, front.md A1)"]
    probs, seen = [], set()
    blank = lambda v: not v or v.startswith("<") or v.strip("—- ") == ""  # noqa: E731
    for r in rows(body):
        r = [c.strip("*` ") for c in r]
        if not r:
            continue
        num = re.fullmatch(r"(\d{1,2})\.?", r[0])
        if num and 1 <= int(num.group(1)) <= len(COVERAGE):
            n = int(num.group(1))
        else:
            head = " ".join(r[:2]).lower()
            n = next((i for i, c in enumerate(COVERAGE, 1) if head.startswith(c.split()[0].lower())), None)
        if n is None:
            continue
        seen.add(n)
        name = f"{n} {COVERAGE[n - 1].split(' (')[0]}"
        ri = next((i for i, c in enumerate(r) if c.lower() in RATINGS), None)
        if ri is None:
            probs.append(f"Coverage: {name}: rate it Clear, Partial or Missing")
            continue
        rating = RATINGS[r[ri].lower()]
        evidence, nxt = (r[ri + 1:] + ["", ""])[:2]
        if blank(evidence):
            probs.append(f"Coverage: {name}: no evidence (file:line, help page URL or discovery.md line; for Missing, what was searched)")
        if rating == "Clear":
            continue
        if blank(nxt) or not NEXT.match(nxt):
            probs.append(f"Coverage: {name} is {rating}: name the next step, `research: <rung, what>`, `question: U-n` or `LEAD assumption: U-n`")
        elif ASKED.match(nxt):
            us = re.findall(r"\bU-\d+\b", nxt)
            if not us:
                probs.append(f"Coverage: {name}: a question or LEAD assumption cites the U-n whose ladder was climbed first")
            probs += [f"Coverage: {name}: {u} is not in the Unknown log" for u in us if u not in units]
    probs += [f"Coverage: no row for {i} {c.split(' (')[0]}" for i, c in enumerate(COVERAGE, 1) if i not in seen]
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
    doc, disc, probs = text(P(I, "intent")), text(P(I, "discovery")), []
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

# Lessons stay short, current and few: a wave reads group summaries plus the lessons that share terms with the request.
LESSON_MAX, LESSONS_MAX, STALE_DAYS, ARCHIVE_DAYS = 200, 40, 90, 180
DATE = re.compile(r"\d{4}-\d{2}-\d{2}")
SUMMARY = re.compile(r"^(?:Summary|Tóm tắt)\s*:\s*(\S.*)$", re.I)
ARCHIVE_HEAD = ("# Archived lessons\n\nMoved out of lessons.md: outdated, or not confirmed for a long time. Waves do not read this file;"
                " move a row back with a fresh source when it holds again.\n\n| Date | Lesson | Archived | Source |\n|---|---|---|---|\n")
WARNINGS = []


def lesson_rows(pack):
    """Active lessons: rows of lessons.md tables whose header has a lesson column and ends with the source column."""
    out, group, summary, cols = [], "", "", None
    for n, line in enumerate(text(Path(pack) / "lessons.md").splitlines(), 1):
        if line.startswith("## "):
            group, summary, cols = line[3:].strip(), "", None
            continue
        m = SUMMARY.match(line.strip())
        if m:
            summary = m.group(1).strip()
            continue
        if not line.startswith("|"):
            cols = None  # any other line ends a table
            continue
        if re.match(r"^\|[\s|:-]+\|\s*$", line):
            continue
        cells = split_cells(line)
        if cols is None:
            names = [c.lower() for c in cells]
            find = lambda *ks: next((i for i, c in enumerate(names) if c.startswith(ks)), None)  # noqa: E731
            if find("lesson", "bài học") is not None and find("source", "nguồn") == len(cells) - 1:
                cols = {"head": n, "date": find("date", "ngày"), "lesson": find("lesson", "bài học"),
                        "confirmed": find("confirmed", "xác nhận"), "vi": "nguồn" in names[-1]}
            continue
        out.append({"n": n, "group": group, "summary": summary, "cells": cells, "cols": cols})
    return out


def cell(r, key):
    i = r["cols"][key] if key != "source" else len(r["cells"]) - 1
    return r["cells"][i] if i is not None and i < len(r["cells"]) else ""


def last_seen(r):
    """Date a lesson was last confirmed by a wave, else the date it was written."""
    for key in ("confirmed", "date"):
        m = DATE.search(cell(r, key))
        if m:
            try:
                return datetime.date.fromisoformat(m.group(0))
            except ValueError:
                pass
    return None


def lint_lessons(P, today):
    """Warnings that keep lessons.md readable: summaries, one short line each, a cap, duplicates, stale rows."""
    warns, rs = [], lesson_rows(P)
    for g in dict.fromkeys(r["group"] for r in rs):
        if not next(r["summary"] for r in rs if r["group"] == g):
            warns.append(f"lessons.md: group '{g or '(no heading)'}' has no `Summary:` line under its heading; waves read summaries, not the whole file")
    if len(rs) > LESSONS_MAX:
        warns.append(f"lessons.md: {len(rs)} lessons, cap {LESSONS_MAX}: merge the similar pairs, or archive what no wave needs")
    for r in rs:
        les = cell(r, "lesson")
        if len(les) > LESSON_MAX:
            warns.append(f"lessons.md:{r['n']}: {len(les)} characters, cap {LESSON_MAX}: one line `situation → what to do`; the story belongs in the source file")
        elif "→" not in les and "->" not in les:
            warns.append(f"lessons.md:{r['n']}: write it as `situation → what to do`")
        seen = last_seen(r)
        if seen and (today - seen).days > STALE_DAYS:
            warns.append(f"lessons.md:{r['n']}: not confirmed for {(today - seen).days} days: confirm it in a wave (`applies`) or mark it `outdated`;"
                         f" `lessons apply` archives it after {ARCHIVE_DAYS}")
    bg = [(r["n"], bigrams(cell(r, "lesson"))) for r in rs]
    for i, (a, x) in enumerate(bg):
        for b, y in bg[i + 1:]:
            common = x & y
            if len(common) >= 3 and len(common) >= 0.4 * min(len(x), len(y)):
                warns.append(f"lessons.md:{a} and :{b} say much the same: merge them into one line")
    return warns


def source_paths(src):
    """Repo paths and images cited in a source cell; URLs and the CX:/AUD: shorthands are left out."""
    rest = URL.sub(" ", re.sub(r"`?(?:CX|AUD):[^`;]*`?", "", QUOTE.sub(" ", src)))
    return [m.group(1) for m in PATH.finditer(rest)]


def missing_source(P, path, repos):
    if path.lower().endswith((".png", ".jpg", ".jpeg", ".webp")):
        return not any(P.rglob(Path(path).name))
    return not any((Path(r) / path).exists() for r in (*repos, P, P / "ui"))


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


def lint_pack(P, verify=False, repos=(), offline=False, today=None):
    P, probs = Path(P), []
    WARNINGS.extend(lint_lessons(P, today or datetime.date.today()))
    stats = {"ok": 0, "offline": 0}
    if not (P / "README.md").is_file():  # a pack the retro just started holds lessons only
        WARNINGS.append("README.md missing: add the product in 10 lines and its `- Help sites:` (packs.md Layout)")
    elif not re.search(r"^- Help sites.*https?://", text(P / "README.md"), re.M):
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
            if repos:
                for path in dict.fromkeys(source_paths(src)):
                    if missing_source(P, path, repos):
                        WARNINGS.append(f"{name}:{n}: source {path} is gone (not under --repo or the pack): check the fact again, then fix the source or archive the row")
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


def show_lessons(pack, request=None):
    """What a wave reads instead of the whole lessons.md: each group's summary, then the lessons sharing terms with the request."""
    rs, out = lesson_rows(pack), []
    for g in dict.fromkeys(r["group"] for r in rs):
        grp = [r for r in rs if r["group"] == g]
        out.append(f"## {g or '(no heading)'} ({len(grp)}) · {grp[0]['summary'] or 'no summary, so every lesson of the group follows:'}")
        if not grp[0]["summary"]:
            out += [f"- lessons.md:{r['n']} · {cell(r, 'lesson')}" for r in grp]
    if request:
        hits = set(matching_lessons(text(request), pack))
        out.append("\nLessons sharing terms with the request (list each in discovery.md, Pack lessons):")
        out += [f"- lessons.md:{r['n']} · {cell(r, 'lesson')} · {cell(r, 'source')}" for r in rs if r["n"] in hits] or ["- none"]
    out.append("\nOpen a group in lessons.md only when its summary bears on the request.")
    return "\n".join(out)


def row_line(cells):
    return "| " + " | ".join(c.replace("|", "\\|") for c in cells) + " |"


def resolve(p):
    p = p.strip().strip("`")
    return Path(p.replace("~", str(Path.home()), 1)) if p.startswith("~") else Path(p)


def similar(x, y):
    common = x & y
    return len(common) >= 3 and len(common) >= 0.4 * min(len(x), len(y))


def lasting(W, src):
    """A source path relative to the wave folder, rewritten relative to where the wave runs, so it resolves later."""
    m = None if URL.search(src) else PATH.search(src)
    if not m or not (W / m.group(1)).exists():
        return src
    return src.replace(m.group(1), os.path.relpath(W / m.group(1), Path.cwd()).replace(os.sep, "/"))


def apply_lessons(W, pack=None, wave=None, today=None):
    """At wave close: apply the wave's lesson changes to the pack as small edits, never a rewrite.
    From discovery.md: `applies` → confirm, `outdated` → archive. From retro.md: ADD, EDIT, CONFIRM, OUTDATE.
    Lessons unconfirmed for ARCHIVE_DAYS move to lessons-archive.md. Nothing is deleted."""
    W, today = Path(W), today or datetime.date.today()
    m = re.search(r"^See:\s*(\S+)/raw\.md", text(P(W, "raw")), re.M)
    I = Path(m.group(1)) if m else W
    disc, retro = text(P(I, "discovery")), text(W / "retro.md")
    pm = re.search(r"^Pack:\s*([^·\n]+)", retro, re.M)
    pk = pack or (pm.group(1).strip() if pm and not pm.group(1).strip().startswith("<") and pm.group(1).strip().lower() != "none" else None) or pack_of(disc)
    if not pk:
        return ["no pack: name it on retro.md's `Pack:` line or with --pack"], []
    pack = resolve(str(pk))
    wave = wave or W.name
    stamp = f"{today} {wave}"
    lf = pack / "lessons.md"
    rs = {r["n"]: r for r in lesson_rows(pack)}
    probs, confirm, archive, edit, adds = [], set(), {}, {}, []

    def target(n, where):
        if n not in rs:
            probs.append(f"{where}: lessons.md:{n} is not a lesson row now (lessons.md changed since?)")
            return False
        return True

    for row in rows(section(disc, "Pack lessons")):
        v = row[1] if len(row) > 1 else ""
        for n in map(int, re.findall(r"lessons\.md:(\d+)", row[0])):
            if re.match(r"applies\s*:", v, re.I) and target(n, "discovery.md"):
                confirm.add(n)
            elif re.match(r"outdated\s*:", v, re.I) and target(n, "discovery.md"):
                archive[n] = f"{stamp} · outdated: {re.sub(r'(?i)^outdated\s*:\s*', '', v)}"
    for line in retro.splitlines():
        cells = split_cells(line) if line.startswith("|") else []
        if len(cells) < 5 or not re.fullmatch(r"L-\d+", cells[0]):
            continue
        op, les, src = cells[2], cells[3], cells[4]
        src = lasting(W, src)
        n = int(re.search(r"lessons\.md:(\d+)", op).group(1)) if "lessons.md:" in op else None
        kind = op.split()[0] if op else ""
        if kind == "CONFIRM" and target(n, cells[0]):
            confirm.add(n)
        elif kind == "OUTDATE" and target(n, cells[0]):
            archive[n] = f"{stamp} · outdated: {les} ({src})"
        elif kind == "EDIT" and target(n, cells[0]):
            edit[n] = (les, src)
        elif kind == "ADD":
            group, _, summary = op[4:].partition(":")
            big = bigrams(les)
            dup = next((k for k, r in rs.items() if k not in archive and similar(big, bigrams(cell(r, "lesson")))), None)
            if dup:
                probs.append(f"{cells[0]}: much the same as lessons.md:{dup}; use `EDIT lessons.md:{dup}` instead of ADD")
                continue
            groups = {r["group"] for r in rs.values()}
            if group.strip() not in groups and not summary.strip():
                probs.append(f"{cells[0]}: group '{group.strip()}' is new: write `ADD {group.strip()}: <one-line summary of the group>`")
                continue
            adds.append((group.strip(), summary.strip(), les, src))
    if probs:
        return probs, []
    for n, r in rs.items():
        seen = last_seen(r)
        if n not in confirm and n not in edit and n not in archive and seen and (today - seen).days > ARCHIVE_DAYS:
            archive[n] = f"{stamp} · not confirmed since {seen}"
    touched_groups = {g for g, *_ in adds}
    heads = {r["cols"]["head"]: r["cols"] for r in rs.values()}
    widen = {r["cols"]["head"] for k, r in rs.items() if (k in confirm or k in edit or r["group"] in touched_groups) and r["cols"]["confirmed"] is None}
    last_of = {}
    for k, r in rs.items():
        last_of[r["group"]] = max(last_of.get(r["group"], 0), k)
    lines, out, table, report = text(lf).splitlines(), [], None, []
    for i, line in enumerate(lines, 1):
        if i in heads:
            table = i
        elif not line.startswith("|"):
            table = None
        if i not in archive:
            if table in widen and line.startswith("|"):
                cells = split_cells(line)
                new = ("Xác nhận" if heads[table]["vi"] else "Confirmed") if i == table else "---" if re.match(r"^\|[\s|:-]+\|\s*$", line) else ""
                line = row_line(cells[:-1] + [new] + cells[-1:])
            if i in confirm or i in edit:
                cells = split_cells(line)
                col = heads[table]["confirmed"]
                col = len(cells) - 2 if col is None else col
                cells[col] = stamp
                if i in edit:
                    cells[heads[table]["lesson"]], cells[-1] = edit[i]
                    report.append(f"edited: lessons.md:{i}")
                else:
                    report.append(f"confirmed: lessons.md:{i}")
                line = row_line(cells)
            out.append(line)
        for g, _, les, src in adds:
            if last_of.get(g) == i:
                c = heads[rs[i]["cols"]["head"]]
                cells = [""] * (len(split_cells(lines[c["head"] - 1])) + (1 if c["head"] in widen else 0))
                cells[c["lesson"]], cells[-1], cells[len(cells) - 2] = les, src, stamp
                if c["date"] is not None:
                    cells[c["date"]] = str(today)
                out.append(row_line(cells))
                report.append(f"added to '{g}': {les[:60]}")
    for g, summary, les, src in adds:
        if g not in last_of:
            out += ["", f"## {g}", f"Summary: {summary}", "| Date | Lesson | Confirmed | Source |", "|---|---|---|---|",
                    row_line([str(today), les, stamp, src])]
            last_of[g] = -1
            report.append(f"added group '{g}' with: {les[:60]}")
    pack.mkdir(parents=True, exist_ok=True)
    lf.write_text(("\n".join(out) if out else "# Lessons") + "\n", encoding="utf-8")
    if archive:
        arc = pack / "lessons-archive.md"
        body = text(arc) or ARCHIVE_HEAD
        for n, why in sorted(archive.items()):
            r = rs[n]
            body = body.rstrip("\n") + "\n" + row_line([cell(r, "date"), cell(r, "lesson"), f"{r['group']} · {why}", cell(r, "source")]) + "\n"
            report.append(f"archived: lessons.md:{n} ({why})")
        arc.write_text(body, encoding="utf-8")
    if retro:
        done = f"Applied: {today} · {len(report)} change(s) to {pack}/lessons.md"
        new_retro = re.sub(r"^Applied:.*$", done, retro, count=1, flags=re.M) if re.search(r"^Applied:", retro, re.M) else retro + "\n" + done + "\n"
        (W / "retro.md").write_text(new_retro, encoding="utf-8")
    return [], report or ["nothing to change"]


RULE = re.compile(r"^\s*[-*]\s*\**(R-\d+[a-z]?)\b(.*)$", re.M)
SOURCE = re.compile(r"(?:nguồn|source)\s*:\s*(.+)$", re.I)
LEAD_ONLY = re.compile(r"\bLEAD\s*:\s*\S", re.I)


def source_problems(I, src, pack, where):
    """Each reference in a source cell must point at something that exists."""
    probs, found = [], False
    for f, n in re.findall(r"\b(intent|discovery-web|discovery|decisions|raw|req|spec)\.md:(\d+)", src):
        found = True
        lines = text(P(I, CITE.get(f, "req"))).splitlines()
        if not 1 <= int(n) <= len(lines) or not lines[int(n) - 1].strip():
            probs.append(f"{where}: {f}.md:{n} is not a line with content")
    for d in re.findall(r"\bD-\d+\b", src):
        found = True
        if not re.search(rf"\b{d}\b", text(P(I, "decisions"))):
            probs.append(f"{where}: {d} is not in decisions.md")
    for u in re.findall(r"\bUX-\d+\b", src):
        found = True
        if not (pack and re.search(rf"^\|\s*{u}\s*\|", text(Path(pack) / "ux.md"), re.M)):
            probs.append(f"{where}: {u} is not a pattern of the pack's ux.md" if pack else f"{where}: {u}: there is no pack, so no ux.md; name the source itself (a page read, a file, a decision)")
    found = found or bool(URL.search(src) or PATH.search(src) or FILE_LINE.search(src))
    if not found:
        probs.append(f"{where}: source `{src.strip()[:60]}` names no line, decision, UX pattern, file or URL")
    return probs


FILE_LINE = re.compile(r"\b[\w.-]+\.[A-Za-z0-9]{1,5}:\d+\b")  # App.tsx:40 at a repo root
IDS = re.compile(r"\b(?:R|P|S|T|D|U|Q|C|K|G|L|AC|NG|UX)-?\d+[a-z]?\b")  # R-2a, P1, S1, UX-3: identifiers, not numbers a rule sets


def fingerprint(path):
    """12 hex of sha256 over the file without its `Status:` lines (an approval edits only Status)."""
    lines = text(path).splitlines()
    body = "\n".join(l for l in lines if not (str(path).endswith(".md") and re.match(r"\s*Status\s*:", l)))
    return hashlib.sha256(body.encode("utf-8")).hexdigest()[:12]


def stamp(I):
    """`Built from:` goes into req.md when A5 starts. `Reviewed:` goes into the prompt of every A7 reviewer, which copies it
    as its last line. It names prototype.html, not the storyboard: lint concept proves the page is the generator's output,
    so its fingerprint covers the storyboard and every file it pulls in (places, frames, protoCss, logic)."""
    I = Path(I)
    try:  # brief.py reads the Concept path relative to the repo root of the wave
        top = Path(subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True, timeout=10).stdout.strip() or Path.cwd())
    except OSError:
        top = Path.cwd()
    top = top.resolve()
    where = os.path.relpath(I.resolve(), top) if I.resolve().is_relative_to(top) else str(I.resolve())
    pair = f"{P(I, 'req').name} {fingerprint(P(I, 'req'))} · prototype.html {fingerprint(P(I, 'prototype'))}"
    # `Concept:` goes into task.md after Gate 2: the build checks it still names the approved files (brief.py concept).
    # spec/spec.md (layout 2) starts with `Built from: <pair>`: lint spec checks it still names the approved files.
    out = (f"Built from: intent.md {fingerprint(P(I, "intent"))}\n"
           f"Reviewed: {pair}\nConcept: {Path(where).as_posix()} · {pair}")
    return out + (f"\nspec.md: Built from: {pair}" if layout2(I) else "")


SCENARIO = re.compile(r"^\s*[-*]\s*\**(?:Kịch bản|Scenario)\b[^:]*:\**\s*(.+)$", re.I)
CHECK_LINE = re.compile(r"^\s*[-*]\s*\**(?:Kiểm|Check)\**\s*:\s*\S", re.I)
SPEC_HEAD = re.compile(r"^#{2,4}\s*\**(R-\d+[a-z]?)\b(.*)$")


def spec_sections(doc):
    """{R-n: (heading rest, [lines])} from spec/spec.md: one `### R-n · …` section per approved rule."""
    out, cur = {}, None
    for line in doc.splitlines():
        m = SPEC_HEAD.match(line)
        if m:
            cur = m.group(1)
            out[cur] = (m.group(2), [])
        elif line.startswith("#"):
            cur = None
        elif cur:
            out[cur][1].append(line)
    return out


def screen_map(I):
    """The approved prototype as data: [{id: "P-items/error", place, state, title, rules, steps, needs, open, text}], written by
    proto-check into proto-check.json. spec.md, the plan's `Screens:` lines, walks.json and the test cases use these ids."""
    try:
        return json.loads(text(P(I, "review") / "proto-check.json")).get("map") or []
    except ValueError:
        return []


def print_map(I):
    """One line per screen and state, ready for spec.md "Màn và trạng thái"."""
    m = screen_map(I)
    if not m:
        print("no map: run proto-check on the approved prototype (prototype.md step 3)")
        return 1
    for x in m:
        how = f'cần chuẩn bị: {x["needs"]}' if x.get("needs") else ("bấm: " + " → ".join(x["steps"]) if x["steps"] else "mở màn")
        said = f' · "{x["text"][:160]}"' if x.get("text") and x["state"] not in ("many",) else ""
        print(f'- {x["id"]} · {x["title"]}{said} · {", ".join(x["rules"]) or "no rule"} · {how}')
    print("open one: prototype.html" + m[0]["open"])
    return 0


def screens_in_spec(I, doc):
    """Every screen and state the prototype draws is described in spec.md, and words quoted there are the words approved."""
    probs, squash = [], lambda s: re.sub(r"\s+(?:/\s+)?", " ", s).strip()
    known = {x["id"]: x for x in screen_map(I)}
    lines = {}
    for l in doc.splitlines():
        m = re.match(r"^\s*[-*|]\s*`?(P-[a-z0-9-]+(?:/[\w-]+)?)`?\s*[·|]", l)
        if m:
            lines[m.group(1)] = l
    for pid, x in known.items():
        if pid not in lines:
            probs.append(f"{pid} ({x['title']}) is drawn in the approved prototype and has no line in spec.md \"Màn và trạng thái\" (phase-a.py map <W> prints it)")
        elif x.get("text"):
            shows = re.split(r"[·|]\s*(?:mở|bấm|tick|dữ liệu|cần chuẩn bị|open|click|data|prepare)\b", lines[pid])[0]  # what it shows, not how to get there
            for q in re.findall(r'["“]([^"”]{3,})["”]', shows):
                if squash(q).rstrip(".… ") not in squash(x["text"]) and len(x["text"]) < 300:
                    probs.append(f'{pid}: "{q[:60]}" is not what the approved prototype says there ("{x["text"][:80]}")')
    for pid in lines:
        if known and pid not in known:
            probs.append(f"{pid}: the approved prototype has no such screen or state; new behaviour reopens Gate 2")
    return probs


def lint_spec(I):
    """After Gate 2, before the plan (layout 2). concept/req.md says what the product does, at the depth a prototype needs;
    spec/spec.md says it at the depth an automatic build needs, one section per approved rule: where it comes from in
    req.md, scenarios with concrete data (GIVEN/WHEN/THEN; a rule with a number or a limit also gets its boundary or
    failure case), and how a test proves it. It adds detail, never behaviour: a rule req.md lacks goes back to req.md
    and reopens Gate 2. `Built from:` binds it to the approved req.md and prototype."""
    I = Path(I)
    req, doc = text(P(I, "req")), text(P(I, "spec"))
    if not req:
        return ["req.md is missing: spec.md details the approved req.md of Phase A"]
    if not doc:
        return ["spec.md is missing: write it from templates/spec.md after Gate 2 (spec-phase.md, Behaviour spec)"]
    probs = []
    built = re.search(r"^Built from\s*:\s*req\.md\s+([0-9a-f]{12})\s*·\s*prototype\.html\s+([0-9a-f]{12})", doc, re.M)
    if not built:
        probs.append("Header: no `Built from: req.md <fingerprint> · prototype.html <fingerprint>` line (phase-a.py stamp I)")
    elif (built.group(1), built.group(2)) != (fingerprint(P(I, "req")), fingerprint(P(I, "prototype"))):
        probs.append("req.md or prototype.html changed after spec.md was built from them: a changed rule reopens Gate 2; "
                     "then update spec.md and its `Built from:` line")
    rules = dict(RULE.findall(req))
    secs = spec_sections(doc)
    reql = req.splitlines()
    for rid in rules:
        if rid not in secs:
            probs.append(f"{rid} of req.md has no `### {rid} · …` section")
    for rid, (head, lines) in secs.items():
        if rid not in rules:
            probs.append(f"{rid}: not a rule of the approved req.md. New behaviour goes into req.md and reopens Gate 2; "
                         "detail of an existing rule goes under that rule")
            continue
        body = head + "\n" + "\n".join(lines)
        cites = [int(n) for n in re.findall(r"\breq\.md:(\d+)", body)]
        if not cites:
            probs.append(f"{rid}: no `req.md:<line>` naming the approved rule")
        elif not any(1 <= n <= len(reql) and re.search(rf"\b{re.escape(rid)}\b", reql[n - 1]) for n in cites):
            probs.append(f"{rid}: req.md:{cites[0]} is not the line of {rid}")
        scs = [m.group(1) for m in map(SCENARIO.match, lines) if m]
        if not scs:
            probs.append(f"{rid}: no scenario; add `- Kịch bản: Cho <trạng thái và dữ liệu>, khi <hành động>, thì <kết quả thấy được>`")
        for sc in scs:
            if not (re.search(r"\b(khi|when)\b", sc, re.I) and re.search(r"\b(thì|then)\b", sc, re.I)):
                probs.append(f"{rid}: scenario `{sc[:60]}` needs `khi …` (when) and `thì …` (then)")
        rule = IDS.sub("", re.split(r"·\s*(?:nguồn|source|LEAD)\b", rules[rid], flags=re.I)[0])
        if len(scs) == 1 and re.search(r"\d", rule):
            probs.append(f"{rid}: the rule sets a number; add its boundary or failure scenario (at the limit, just past it)")
        if not any(CHECK_LINE.match(l) for l in lines):
            probs.append(f"{rid}: no `- Kiểm: <how a test proves it>` line")
    return probs + screens_in_spec(I, doc) + checklist_problems(I)


def lint_req(I):
    """A5 by script: every option, rule and state of req.md ends with a source that exists; `LEAD:` marks reversible
    design choices and never sets a number (a limit, amount or threshold needs research or a question)."""
    I = Path(I)
    doc = text(P(I, "req"))
    if not doc:
        return ["req.md is missing"]
    probs, pack = [], pack_of(text(P(I, "discovery")))
    built = re.search(r"^Built from\s*:\s*intent\.md\s+([0-9a-f]{12})\b", doc, re.M)
    if not built:
        probs.append("Header: no `Built from: intent.md <fingerprint>` line (phase-a.py stamp I)")
    elif built.group(1) != fingerprint(P(I, "intent")):
        probs.append("intent.md changed after Gate 1: the approved intent is frozen. Restore it; a change of goal is a new request")
    rules = RULE.findall(doc)
    if not rules:
        probs.append("Rules: no `- R-n · …` line")
    for rid, body in rules:
        m = SOURCE.search(body)
        if m:
            probs += source_problems(I, m.group(1), pack, rid)
        elif LEAD_ONLY.search(body):
            rule = re.sub(r"`?(?:vd|no-proto)\s*:[^·]*", "", re.split(r"·\s*LEAD", body)[0])
            if re.search(r"\d", IDS.sub("", rule)):
                probs.append(f"{rid}: sets a number on `LEAD:` only; research it (front.md A5, second research pass) or make it a question")
        else:
            probs.append(f"{rid}: no source; end it with `· nguồn: …` or, for a reversible design choice, `· LEAD: <reason>`")
    for names, ids, label in ((("Phương án", "Options"), r"P\d+", "Options"), (("Trạng thái", "States"), None, "States")):
        body = section(doc, *names)
        if body is None:
            probs.append(f"{label}: section missing (templates/req.md)")
            continue
        head = next((split_cells(l) for l in body.splitlines() if l.strip().startswith("|")), [])
        if not head or not re.match(r"(Nguồn|Source)", head[-1], re.I):
            probs.append(f"{label}: the table needs a last column `Nguồn` (templates/req.md)")
            continue
        for r in rows(body):
            if r:
                r[0] = r[0].strip("*` ")
            if not r or (ids and not re.fullmatch(ids, r[0])) or r[0].startswith("<"):
                continue
            src = r[-1]
            if not src or src.startswith("<"):
                probs.append(f"{label}: {r[0]} has no source")
            elif not LEAD_ONLY.search(src):
                probs += source_problems(I, src, pack, f"{label} {r[0]}")
    return probs


def breadboard(doc):
    """{place id: (targets cell, set of rule IDs)} from the req.md breadboard."""
    out, last = {}, None
    for r in rows(section(doc, "Breadboard") or ""):
        if len(r) < 4 or r[0].startswith("<"):
            continue
        pid = r[0].split("·")[0].strip().strip("`*") or last
        if not pid:
            continue
        cell, rules = out.get(pid, ("", set()))
        out[pid] = (cell + " " + r[2], rules | set(re.findall(r"\bR-\d+[a-z]?\b", r[3])))
        last = pid
    return out


def in_step(I):
    """req.md and the storyboard say the same thing: the same places, the same links, the same rules per place.
    A Gate 2 change made in one of them only fails here."""
    doc = text(P(I, "req"))
    try:
        story = json.loads(text(P(I, "storyboard")))  # text() drops a BOM
    except ValueError:
        return ["storyboard.json is not JSON"]
    if not isinstance(story, dict):
        return ["storyboard.json: an object with `places` (format in the header of proto-gen.mjs)"]
    bb = breadboard(doc)
    if not bb:
        return ["req.md: the Breadboard has no place rows"]
    exempt = {m[0] for m in RULE.findall(doc) if re.search(r"no-proto:\s*\S", m[1])}
    places = {p.get("id"): p for p in story.get("places", []) if isinstance(p, dict)}
    probs = [f"place {x} is in the breadboard but not in the storyboard" for x in bb if x not in places]
    probs += [f"place {x} is in the storyboard but not in the req.md breadboard" for x in places if x not in bb]
    for pid in [x for x in bb if x in places]:
        cell, rules = bb[pid]
        want = {x for x in places if re.search(rf"(?<![\w-]){re.escape(x)}(?![\w-])", cell)} - {pid}
        markup = places[pid].get("html") or places[pid].get("markup") or ""
        if isinstance(markup, str) and markup.startswith("@"):
            markup = text(P(I, "storyboard").parent / markup[1:])
        found = json.dumps(places[pid], ensure_ascii=False).replace('\\"', '"') + markup
        have = {a or b for a, b in re.findall(r"""data-go=(?:"([^"]+)"|'([^']+)')""", found)}
        have |= set(re.findall(r'"go"\s*:\s*"([^"]+)"', found.replace("&quot;", '"')))  # a control inside a kit component
        have -= {pid}
        for x in sorted(want - have):
            probs.append(f"{pid}: the breadboard leads to {x}, the storyboard has no data-go to it")
        for x in sorted(have - want):
            probs.append(f"{pid}: the storyboard leads to {x}, the breadboard does not (add it to `Dẫn tới` or remove it)")
        shown = set(places[pid].get("rules") or [])
        for x in sorted((rules - shown) - exempt):
            probs.append(f"{pid}: rule {x} is on this place in the breadboard, not in the storyboard")
        for x in sorted(shown - rules):
            probs.append(f"{pid}: rule {x} is on this place in the storyboard, not in the breadboard")
    if layout2(I):
        probs += states_drawn(I, doc, places)
    probs += place_sources(I, story, pack_of(text(P(I, "discovery"))))
    return probs


STATES = (("empty", r"rỗng|trống|empty"), ("loading", r"tải|loading"), ("error", r"lỗi|error"), ("denied", r"quyền|denied|permission"),
          ("many", r"nhiều|many|long"))


def states_table(doc):
    """{place id: {state: cell}} from req.md's states table; a cell that says n/a, a dash or no-proto is left out."""
    head = next((split_cells(l) for l in (section(doc, "Trạng thái", "States") or "").splitlines() if l.strip().startswith("|")), [])
    cols = {i: key for i, h in enumerate(head) for key, pat in STATES if i and re.search(pat, h, re.I)}
    out = {}
    for r in rows(section(doc, "Trạng thái", "States") or ""):
        pid = r[0].split("·")[0].strip().strip("`*")
        for i, key in cols.items():
            cell = r[i].strip() if i < len(r) else ""
            if pid and cell and not re.match(r"(?i)(n/?a\b|[-–—]+$|none\b|không áp dụng\b)", cell) and "no-proto:" not in cell:
                out.setdefault(pid, {})[key] = cell
    return out


def states_drawn(I, doc, places):
    """Every state req.md describes is drawn on its place (`data-state`), and no place is still the script's draft."""
    probs, base = [], P(I, "storyboard").parent
    for pid, p in places.items():
        markup = p.get("html") or ""
        if isinstance(markup, str) and markup.startswith("@"):
            markup = text(base / markup[1:])
        if "<!-- fw-draft" in markup:
            probs.append(f"{pid}: still the draft of proto-draft.mjs: lay it out, then remove the fw-draft comment")
        have = set(re.findall(r"""data-state=["'](\w+)""", markup))
        for key, cell in states_table(doc).get(pid, {}).items():
            if key not in have:
                probs.append(f'{pid}: req.md has the state {key} ("{cell[:50]}"), the place does not draw it (data-state="{key}")')
    return probs


def place_sources(I, story, pack):
    """Every place says where it comes from. The first place is the real attach point: it cites what shows the screen
    as it is today (a screenshot in ref/, a discovery.md line, its code or a help page), not only req.md."""
    probs = []
    for i, p in enumerate(x for x in story.get("places", []) if isinstance(x, dict)):
        pid, src = p.get("id"), str(p.get("source") or "").strip()
        if not src:
            probs.append(f"{pid}: no `source` (prototype.md step 1: the screen today, or the req.md line of a new place)")
            continue
        probs += source_problems(I, src, pack, f"{pid} source")
        for ref in re.findall(r"\bref/[\w./-]+\.(?:png|jpe?g|webp)\b", src):
            if not (P(I, "ref").parent / ref).is_file():
                probs.append(f"{pid} source: {ref} does not exist")
        today = re.sub(r"\b(?:req|spec)\.md:\d+", "", src)
        if i == 0 and not (re.search(r"\b(?:discovery|raw)\.md:\d+|\bref/", today) or URL.search(today) or PATH.search(today)):
            probs.append(f"{pid}: the first place is the attach point as it is today: cite its screenshot in ref/, a discovery.md line, its code or a help page")
    return probs


def reviewed(I):
    """The newest design and concept reviews reviewed the files as they are now: a Gate 2 change needs a new round.
    After the last allowed round (r3), fixes of open findings are logged instead: a decisions.md line
    `After last review: <what changed> · req.md <fp> · prototype.html <fp>` with the current fingerprints."""
    probs, now = [], {P(I, "req").name: fingerprint(P(I, "req")), "prototype.html": fingerprint(P(I, "prototype"))}
    match = lambda line: all(re.search(rf"{re.escape(n)}\s+{fp}\b", line) for n, fp in now.items())
    logged = [l for l in text(P(I, "decisions")).splitlines() if re.search(r"After last review\s*:", l) and match(l)]  # a line or a table row
    for kind in ("design", "concept"):
        found = sorted(P(I, "review").glob(f"{kind}-r*.md"), key=lambda f: int(re.sub(r"\D", "", f.stem) or 0))
        if not found:
            probs.append(f"no review/{kind}-r<n>.md (A7)")
            continue
        lines = re.findall(r"^\W*Reviewed\s*:(.*)$", text(found[-1]), re.M)
        if lines and match(lines[-1]):
            continue
        if logged and int(re.sub(r"\D", "", found[-1].stem) or 0) >= 3:
            WARNINGS.append(f"{kind}: changed after the last review round, logged in decisions.md: list it at Gate 2")
        elif not lines:
            probs.append(f"review/{found[-1].name}: no `Reviewed:` line (the lead puts `phase-a.py stamp I` in the reviewer's prompt)")
        else:
            for n, fp in now.items():
                if not re.search(rf"{re.escape(n)}\s+{fp}\b", lines[-1]):
                    probs.append(f"review/{found[-1].name} reviewed another version of {n}: run a review round on the change")
    return probs


def before_these_checks(I, doc):
    """A wave that passed Gate 2 before req.md had `Built from:` keeps the rules it was approved under."""
    gate2 = re.search(r"^\W*G-2\b", text(P(I, "decisions")), re.M) or re.search(r"Gate 2[^\n]*\|\s*approved", text(I / "GATES.md"))
    return bool(gate2) and not re.search(r"^Built from\s*:", doc, re.M)


ITEM = re.compile(r"^\s*[-*]\s*\[([ xX])\]\s*(.+)$")
CHK_ID = re.compile(r"^\**(CHK-?\d+)\**\s*[·:.\-–]?\s*")
TESTS_PRODUCT = re.compile(r"^(?:verify|test|confirm|check|kiểm tra|xác minh|xác nhận)\w*\b", re.I)


def checklist_problems(I):
    """The requirement checklist (5.3, from Spec Kit): unit tests for the wording of spec.md. Items are questions about the
    writing, never product tests; ≥80% cite a spec line or `[Gap]`; every item is answered (`[x]`) or left `open: <why>`."""
    f = P(I, "checklists") / "requirements.md"
    rel = f.relative_to(I).as_posix()
    if not f.is_file():
        return [f"{rel} is missing: copy templates/checklist-requirements.md, adapt and answer every item (spec-phase.md, Behaviour spec)"]
    spec = text(P(I, "spec")).splitlines()
    items = [m.groups() for m in map(ITEM.match, text(f).splitlines()) if m]
    if not items:
        return [f"{rel}: no `- [ ] <question>` item"]
    probs, cited, still_open = [], 0, 0
    for i, (mark, body) in enumerate(items, 1):
        body = body.strip()
        m = CHK_ID.match(body)
        label, ask = (m.group(1), body[m.end():]) if m else (f"item {i}", body)
        start = TESTS_PRODUCT.match(ask)
        if start:
            probs.append(f"{rel}: {label} starts with `{start.group(0)}`: ask about the wording ('Is … defined?'), do not test the product")
        refs = re.findall(r"\bspec\.md:(\d+)", body)
        cited += bool(refs or re.search(r"\[Gap\]", body, re.I))
        probs += [f"{rel}: {label}: spec.md:{n} is not a line with content" for n in refs
                  if not 1 <= int(n) <= len(spec) or not spec[int(n) - 1].strip()]
        if mark == " ":
            if re.search(r"\b(?:open|còn mở)\s*:\s*\S", body, re.I):
                still_open += 1
            else:
                probs.append(f"{rel}: {label} is not answered: `[x]` when spec.md holds (fix the spec first), or `→ open: <why>`")
    if cited < 0.8 * len(items):
        probs.append(f"{rel}: {cited} of {len(items)} items cite `spec.md:<n>` or `[Gap]`; at least 80% must")
    if still_open:
        WARNINGS.append(f"{rel}: {still_open} item(s) open: list each in the plan check and the close report")
    return probs


def lint_concept(I):
    """The concept gate by script: the prototype is exactly what proto-gen makes from the storyboard, proto-check passed on
    it (with the pack's UX patterns when the pack has ux.md), and the concept reviews answer every UX pattern
    a script could not decide or never exercised (each pattern's newest answer across rounds counts)."""
    I = Path(I)
    probs = [f"req.md: {x}" for x in lint_req(I)]  # the gate re-checks A5: sources for every option, rule and state
    proto, story = P(I, "prototype"), P(I, "storyboard")
    if story.is_file():
        probs += in_step(I) + reviewed(I)
    if probs and before_these_checks(I, text(P(I, "req"))):
        WARNINGS.extend(probs)
        probs = []
    if not story.is_file() or not proto.is_file():
        return probs + ["storyboard.json and prototype.html are required (prototype.md)"]
    node = shutil.which("node")
    if not node:
        return probs + ["node not found: lint concept regenerates the prototype to compare"]
    if P(I, "canvas").is_dir() and '"design"' in text(story):  # drawn on a Claude Design canvas: the places are its artboards, read back
        r = subprocess.run([node, str(Path(__file__).with_name("proto-canvas.mjs")), "import", "--check", "--req", str(P(I, "req")),
                            "--canvas", str(P(I, "canvas")), "--out", str(story)], capture_output=True, text=True, encoding="utf-8")
        probs += ["canvas: " + x[2:] for x in r.stderr.splitlines() if x.startswith("- ")] or (["proto-canvas: " + r.stderr.strip()[-200:]] if r.returncode else [])
    tmp = proto.parent / ".prototype.regen.html"  # same folder: relative paths in the output stay the same
    try:
        cmd = [node, str(Path(__file__).with_name("proto-gen.mjs")), "--story", str(story), "--out", str(tmp)]
        for flag, key in (("--req", "req"), ("--intent", "intent")):
            if P(I, key).is_file():
                cmd += [flag, str(P(I, key))]
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8")
        if r.returncode:
            probs.append("proto-gen fails on the storyboard: " + (r.stdout + r.stderr).strip().splitlines()[-1])
        elif tmp.read_bytes() != proto.read_bytes():
            probs.append("prototype.html differs from what proto-gen makes from storyboard.json: edit the storyboard and regenerate")
    finally:
        tmp.unlink(missing_ok=True)
    pc = P(I, "review") / "proto-check.json"
    if not pc.is_file():
        return probs + ["review/proto-check.json missing: run proto-check (prototype.md step 3)"]
    res = json.loads(text(pc) or "{}")
    if not res.get("pass"):
        probs.append(f"proto-check did not pass ({len(res.get('problems', []))} problem(s))")
    if pc.stat().st_mtime < proto.stat().st_mtime:
        probs.append("proto-check.json is older than prototype.html: run proto-check again")
    try:
        data = json.loads(text(story))
    except ValueError:
        data = None
    pack = data.get("pack") if isinstance(data, dict) else None
    root = (story.parent / os.path.expanduser(pack)).resolve() if pack else None
    ux_file = next((d / "ux.md" for d in ([root, *root.parents][:3] if root else []) if (d / "ux.md").is_file()), None)
    ux = res.get("ux")
    if ux_file and ux_file.is_file() and not ux:
        probs.append(f"the pack has {ux_file.name}: run proto-check with --ux {ux_file}")
    if ux:
        need = {r["id"]: "review" for r in ux.get("review", [])}
        need.update({i: "not exercised" for i in ux.get("notExercised", [])})
        reviews = sorted(P(I, "review").glob("concept-r*.md"), key=lambda f: int(re.sub(r"\D", "", f.stem) or 0))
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
    doc = text(P(I, "intent"))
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


def opt(argv, name):
    return argv[argv.index(name) + 1] if name in argv and argv.index(name) + 1 < len(argv) else None


def main(argv):
    if len(argv) >= 2 and argv[0] == "stamp":
        print(stamp(argv[1]))
        return 0
    if len(argv) >= 2 and argv[0] == "card":
        print(card(argv[1]))
        return 0
    if len(argv) >= 2 and argv[0] == "map":
        return print_map(argv[1])
    today = datetime.date.fromisoformat(opt(argv, "--today")) if opt(argv, "--today") else None
    if len(argv) >= 3 and argv[:2] == ["lessons", "apply"]:
        probs, report = apply_lessons(argv[2], opt(argv, "--pack"), opt(argv, "--wave"), today)
        for line in probs or report:
            print(f"- {line}")
        return 1 if probs else 0
    if len(argv) >= 2 and argv[0] == "lessons":
        print(show_lessons(argv[1], opt(argv, "--request")))
        return 0
    if len(argv) < 3 or argv[0] != "lint" or argv[1] not in ("discovery", "intent", "req", "concept", "spec", "pack"):
        print(__doc__)
        return 2
    kind, target = argv[1], argv[2]
    pack = argv[argv.index("--pack") + 1] if "--pack" in argv else None
    probs = {"discovery": lambda: lint_discovery(target, pack), "intent": lambda: lint_intent(target), "req": lambda: lint_req(target),
             "concept": lambda: lint_concept(target), "spec": lambda: lint_spec(target),
             "pack": lambda: lint_pack(target, "--verify" in argv, [argv[i + 1] for i, a in enumerate(argv) if a == "--repo"],
                                       "--offline" in argv, today)}[kind]()
    if kind != "pack" and layout2(target):  # messages name the flat paths; give the layout-2 ones (layout.json)
        names = {"review/": "evidence/review/", "req.md": "concept/req.md", "storyboard.json": "concept/storyboard.json",
                 "prototype.html": "concept/prototype.html", "spec.md": "spec/spec.md", "discovery.md": "intent/discovery.md",
                 "decisions.md": "intent/decisions.md"}
        probs = [re.sub(r"(?<![\w/])(" + "|".join(map(re.escape, names)) + r")", lambda m: names[m.group(1)], x) for x in probs]
    for p in probs:
        print(f"- {p}")
    for w in WARNINGS:
        print(f"- warning: {w}")
    warn = f" ({len(WARNINGS)} warning(s))" if WARNINGS else ""
    print(f"phase-a lint {kind}: {'PASS' if not probs else f'{len(probs)} problem(s)'}{warn}")
    return 1 if probs else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[attr-defined]
    sys.exit(main(sys.argv[1:]))
