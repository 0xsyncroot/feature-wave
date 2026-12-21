#!/usr/bin/env python3
"""task-brief CLI: init | lint | seed | show.  Stdlib only; run with `python3 -I`.

  brief.py init <slug> [--root DIR]      create .wave/<slug>/{raw.md, task.md, judge/} (never overwrites)
  brief.py lint <slug|path> [--final]    deterministic checks; exit 1 on errors
  brief.py seed <slug> [--root DIR]      copy asks -> ASKS.md and keep-working -> STATUS.md of the wave
  brief.py show <slug|path>              5-line summary for the user
"""
import argparse, datetime, difflib, hashlib, os, re, subprocess, sys
from pathlib import Path

for _s in (sys.stdout, sys.stderr):  # Windows pipes default to cp1252; always emit UTF-8
    if hasattr(_s, "reconfigure"):
        _s.reconfigure(encoding="utf-8", errors="replace")

EDITION = "solo"  # set to "enterprise" by tools/build.py; never inferred from markdown

SKILL = Path(__file__).resolve().parent.parent
TEMPLATE = SKILL / "templates" / "task.md"
_LAYOUT = SKILL.parent / "feature-wave" / "layout.json"
LAYOUT = __import__("json").loads(_LAYOUT.read_text(encoding="utf-8")) if _LAYOUT.is_file() else None


def P(W, key, new=False):
    """A wave file by its role (feature-wave layout.json): flat before 5.3, in folders when W/LAYOUT holds 2."""
    f = Path(W) / "LAYOUT"
    v = "2" if new or (f.is_file() and f.read_text(encoding="utf-8").strip() == "2") else "1"
    flat = {"raw": "raw.md", "judge": "judge", "req": "req.md", "prototype": "prototype.html", "task": "task.md"}
    return Path(W) / (LAYOUT[v][key] if LAYOUT else flat[key])
SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,48}$")
SECTIONS = ["Goal", "Asks", "Current state", "Acceptance criteria", "Quality bar", "Constraints",
            "Keep working", "Non-goals", "Open decisions", "Assumptions", "Decisions", "Left to the build"]
ROUTES = ("direct", "feature-wave", "acceptance-testing")  # 5.3: two build routes and test-only; no S/M/L tiers
LEGACY_TIERS = {"direct", "S", "M", "L", "-"}  # an old brief may still carry `· Tier: X ·`; it is read and ignored
BUDGET = {"direct": 45, "acceptance-testing": 100, "feature-wave": 160}
ID_RE = re.compile(r"\b(AC|Q|C|K|NG)-\d+\b")
PLACEHOLDER_RE = re.compile(r"<(…|\.\.\.|n|slug|root|one sentence[^>]*|observable[^>]*|fact|file:line|command[^>]*|"
                            r"check with[^>]*|constraint|existing behaviour[^>]*|not in this task|reason|"
                            r"assumption[^>]*|decision|verbatim|time|what the build[^>]*|quality word|trigger|"
                            r"system|observable response|how|none \|[^>]*)>")
BANNED = re.compile(r"\b(TBD|TODO|\?\?\?|handle edge cases|appropriate(ly)?|as needed|etc\.?)\b|\?\?\?", re.I)
VAGUE = re.compile(r"\b(clean|fast|quick|secure|robust|optimal|optimi[sz]ed?|best|good|nice|proper(ly)?|correct(ly)?|"
                   r"scalable|modern|user[- ]friendly|intuitive|efficient|reasonable|"
                   r"tối ưu|sạch|chuẩn|tốt|hợp lý|nhanh|mượt|đẹp|hiện đại|dễ dùng|ổn định|đúng)\b", re.I)
EARS = re.compile(r"\b(shall|phải|sẽ)\b", re.I)


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def repo_root(arg_root):
    if arg_root:
        return Path(arg_root).resolve()
    try:
        out = subprocess.run(["git", "rev-parse", "--show-toplevel"], capture_output=True, text=True, timeout=10)
        if out.returncode == 0 and out.stdout.strip():
            return Path(out.stdout.strip())
    except Exception:
        pass
    return Path.cwd()


def resolve(target, root=None):
    p = Path(target)
    if p.suffix == ".md" and p.exists():
        return p.resolve()
    if p.is_dir() and (p / "task.md").exists():
        return (p / "task.md").resolve()
    return repo_root(root) / ".wave" / target / "task.md"


def norm(s):
    s = s.replace("“", '"').replace("”", '"').replace("’", "'").replace("‘", "'")
    return re.sub(r"\s+", " ", s).strip().lower()


def words(s):
    return set(re.findall(r"\w{2,}", s.lower()))


def sections(text):
    out, cur = {}, None
    for line in text.splitlines():
        m = re.match(r"^##\s+(.+?)\s*(\(.*\))?\s*$", line)
        if m:
            cur = m.group(1).strip()
            out[cur] = []
        elif cur:
            out[cur].append(line)
    return out


def table_rows(lines, prefix):
    rows = []
    for line in lines:
        s = line.strip()
        if s.startswith("|") and re.match(r"^\|\s*" + prefix + r"\d+[a-z]?\s*\|", s):
            cells = [c.strip() for c in s.strip("|").split("|")]
            rows.append(cells)
    return rows


TRACE = r"(?:\s*(?:←|<-)[^|\n]*)?"  # `AC-3 ← R-2 |`: the req.md rule an acceptance criterion comes from


def id_rows(lines, prefix):
    rows = {}
    for line in lines:
        m = re.match(r"^\s*(" + prefix + r"-\d+)" + TRACE + r"\s*\|(.*)$", line)
        if m:
            rows[m.group(1)] = [c.strip() for c in m.group(2).split("|")]
    return rows


def lead_auto(route, tier):
    """`LEAD auto: <route>`; an old brief that still carries a Tier may say `LEAD auto: <tier>`."""
    names = [re.escape(route or "")] + ([re.escape(tier)] if tier else [])
    return "(?:" + "|".join(names) + ")"


def header(text):
    status = re.search(r"^STATUS:\s*(.+)$", text, re.M)
    route = re.search(r"^Route:\s*([^·\n]+?)\s*·\s*(?:Tier:\s*([^·\n]+?)\s*·\s*)?Destructive:\s*(\S+)", text, re.M)
    parts = tuple(g.strip() if g else None for g in route.groups()) if route else (None, None, None)
    return (status.group(1).strip() if status else None, *parts)


def cmd_init(a):
    if not SLUG_RE.match(a.slug):
        sys.exit("usage: brief.py init <kebab-slug>")
    root = repo_root(a.root)
    W = root / ".wave" / a.slug
    new = not (W / "task.md").exists() and not (W / "raw.md").exists() and LAYOUT is not None  # a new wave gets the 5.3 folders; an old one keeps its files
    if new and not (W / "LAYOUT").exists():
        W.mkdir(parents=True, exist_ok=True)
        (W / "LAYOUT").write_text("2\n", encoding="utf-8")
    P(W, "judge").mkdir(parents=True, exist_ok=True)
    P(W, "raw").parent.mkdir(parents=True, exist_ok=True)
    gd = root / ".wave" / ".gdignore"
    if not gd.exists():
        gd.write_text("", encoding="utf-8")
    try:
        if subprocess.run(["git", "-C", str(root), "rev-parse", "--git-dir"], capture_output=True, timeout=10).returncode == 0:
            ex = subprocess.run(["git", "-C", str(root), "rev-parse", "--git-path", "info/exclude"],
                                capture_output=True, text=True, timeout=10).stdout.strip()
            ex = Path(ex) if os.path.isabs(ex) else root / ex
            ex.parent.mkdir(parents=True, exist_ok=True)
            cur = ex.read_text(encoding="utf-8") if ex.exists() else ""
            if "/.wave/" not in cur.splitlines():
                ex.write_text(cur + ("" if cur.endswith("\n") or not cur else "\n") + "/.wave/\n", encoding="utf-8")
    except Exception as e:
        print(f"warn: git exclude not updated: {e}")
    raw = P(W, "raw")
    if not raw.exists():
        raw.write_text(f"# Raw request ({a.slug}) — verbatim, captured {now()}. Do not paraphrase.\n\n", encoding="utf-8")
    task = W / "task.md"
    if not task.exists():
        body = TEMPLATE.read_text(encoding="utf-8").replace("<slug>", a.slug).replace("<root>", str(root))
        body = body.replace("Raw request: raw.md · Judge: judge/",
                            f"Raw request: {raw.relative_to(W).as_posix()} · Judge: {P(W, 'judge').relative_to(W).as_posix()}/")
        task.write_text(body, encoding="utf-8")
    print(f"brief dir: {W}\n  {raw.relative_to(W).as_posix()}  (paste the request verbatim)\n  task.md (fill from the template)\n"
          f"  {P(W, 'judge').relative_to(W).as_posix()}/")


def fingerprint(p):
    """Same as phase-a.py fingerprint: 12 hex of sha256 over the file without its `Status:` lines."""
    lines = p.read_text(encoding="utf-8-sig").splitlines() if p.is_file() else []
    body = "\n".join(l for l in lines if not (p.suffix == ".md" and re.match(r"\s*Status\s*:", l)))
    return hashlib.sha256(body.encode("utf-8")).hexdigest()[:12]


def concept_problems(path, text):
    """Phase A: task.md names the req.md and prototype.html approved at Gate 2 (the `Concept:` line of
    `phase-a.py stamp I`), they have not changed since, and every req.md rule is an acceptance criterion or a non-goal."""
    m = re.search(r"^Concept:\s*(.+?)\s*·\s*(?:req|spec)\.md\s+([0-9a-f]{12})\s*·\s*prototype\.html\s+([0-9a-f]{12})\s*$", text, re.M)
    if not m:
        return ["Phase A brief needs the `Concept:` line that `phase-a.py stamp <intent dir>` prints after Gate 2"]
    root = path.resolve().parents[2] if path.resolve().parent.parent.name == ".wave" else Path.cwd()
    I = Path(m.group(1)) if Path(m.group(1)).is_absolute() else root / m.group(1)
    if not P(I, "req").is_file():
        return [f"Concept: {m.group(1)}/{LAYOUT and P(I, 'req').relative_to(I).as_posix()} not found (the path is relative to the repo root)"]
    if not P(I, "prototype").is_file():  # the fingerprint of a missing file is the empty hash: never a proof of review
        return [f"Concept: {m.group(1)}/{P(I, 'prototype').relative_to(I).as_posix()} not found: Gate 2 approves a prototype "
                "(prototype.md); a wave without one has no Concept line to give"]
    errs = [f"Concept: {name} changed after Gate 2 approved it. A requirement change goes through front.md \"Feedback at Gate 2\" "
            f"(req.md, storyboard, prototype, a review round, a new Gate 2 record); then compile task.md again"
            for name, fp in ((P(I, "req").name, m.group(2)), ("prototype.html", m.group(3))) if fingerprint(P(I, "req" if name != "prototype.html" else "prototype")) != fp]
    rules = re.findall(r"^\s*[-*]\s*\**(R-\d+[a-z]?)\b", P(I, "req").read_text(encoding="utf-8-sig"), re.M)
    rows = re.findall(r"^\s*\|?\s*((?:AC|NG)-\d+)" + TRACE + r"\s*\|.*$", text, re.M)
    lines = [l for l in text.splitlines() if re.match(r"^\s*\|?\s*(?:AC|NG)-\d+\b", l)]
    cited = {r for l in lines for r in re.findall(r"\bR-\d+[a-z]?\b", l)}
    errs += [f"{r} of req.md has no acceptance criterion: map it `AC-n ← {r}`, or make it a non-goal with why" for r in rules if r not in cited]
    errs += [f"task.md cites {r}, which req.md does not have" for r in sorted(cited - set(rules))]
    return errs if rows else errs + ["no acceptance criteria"]


def enterprise_final(path, text, route, front, front_yes, ui_yes, status):
    """Enterprise: Phase A needs the PO's Gate 2 merge; Front must be explicit; UI changes are Phase A."""
    errs = []
    if route in ("feature-wave", "direct") and not front:
        errs.append("--final (enterprise): add 'Front: yes|no' — Phase A scope must be explicit")
    if ui_yes and not front_yes and route != "acceptance-testing":
        errs.append("--final (enterprise): UI: yes is user-visible — Front: yes (Phase A, PO gates)")
    if front_yes:
        if not (re.fullmatch(r"APPROVED \([^,\n]+, PO [^:\n\"]+ merge (?:https?://\S+|[0-9a-f]{7,40})\)", status)
                or re.fullmatch(r'APPROVED \([^,\n]+, PO [^:\n"“]+ in session: ["“].+["”]\)', status)):
            errs.append("--final (enterprise): Phase A brief needs 'APPROVED (<time>, PO <name> merge <PR link or sha>)' as read on the Gate 2 PR,"
                        " or 'APPROVED (<time>, PO <name> in session: \"<words>\")' with no intents repo; never LEAD auto")
    elif route == "feature-wave" and not re.fullmatch(r"APPROVED \([^,\n]+, LEAD auto: (?:feature-wave|[SML])\)", status):
        errs.append("--final (enterprise): Front: no feature-wave briefs use 'LEAD auto: feature-wave'; the plan self-check is recorded in W/GATES.md")
    return errs


def lint(path, final=False):
    errs, warns = [], []
    if not path.exists():
        return [f"{path} not found"], []
    text = path.read_text(encoding="utf-8")
    raw_path = P(path.parent, "raw")
    raw = raw_path.read_text(encoding="utf-8") if raw_path.exists() else ""
    ptr = re.match(r"\s*See:\s*(\S+)\s*$", raw)
    if ptr:  # one-line pointer to the committed request (enterprise: I/raw.md), never two copies
        tgt = Path(ptr.group(1)).expanduser()
        tgt = tgt if tgt.is_absolute() else (path.parent / tgt).resolve()
        raw = tgt.read_text(encoding="utf-8") if tgt.is_file() else ""
    raw_user = re.split(r"^##\s+Lead notes\b.*$", raw, maxsplit=1, flags=re.M)[0]  # lead annotations are not the user's words
    raw_body = "\n".join(l for l in raw_user.splitlines() if not l.startswith("# Raw request"))
    if not raw_body.strip():
        errs.append("raw.md is missing or empty — capture the request verbatim first")
    status, route, tier, destructive = header(text)
    if not status:
        errs.append("missing 'STATUS:' line")
    if not route:
        errs.append("missing 'Route: … · Destructive: …' line")
    else:
        if route not in ROUTES:
            errs.append(f"Route '{route}' not one of {sorted(ROUTES)}")
        elif tier is not None and tier not in LEGACY_TIERS:
            errs.append(f"Tier '{tier}' is not a known old tier; drop the Tier field (5.3 has routes only)")
        if destructive not in ("yes", "no"):
            errs.append(f"Destructive must be yes|no, got '{destructive}'")
    # Origin / Need / Run: a lead-proposed task must cite evidence that the work is wanted; demos run throwaway.
    lead_notes = raw[len(raw_user):]
    proposed = bool(re.search(r"lead proposal:\s*yes|\bproposal\b|đề xuất của lead", lead_notes, re.I))
    trial = bool(re.search(r"\b(demo|trial)\b|chạy thử|thử nghiệm", raw_user, re.I))  # the user's words only
    org = re.search(r"^Origin:\s*(.+)$", text, re.M)
    if not org:
        if proposed:
            errs.append("raw.md Lead notes say the lead proposed this work: add 'Origin: lead proposal · Need: <file:line | USER (<time>): \"<words>\"> · Run: real|throwaway'")
        else:
            warns.append("missing 'Origin: user · Run: real|throwaway' line")
    else:
        o = org.group(1)
        run = re.search(r"Run:\s*(\S+)", o)
        if not run or run.group(1) not in ("real", "throwaway"):
            errs.append("Origin line needs 'Run: real' or 'Run: throwaway'")
        elif trial and run.group(1) != "throwaway":
            warns.append("the request mentions demo/trial: confirm 'Run: real' is meant (a throwaway trial runs in a detached worktree)")
        if o.startswith("lead proposal"):
            need = re.search(r"Need:\s*(.+?)(?:\s*·\s*Run:|$)", o)
            nv = need.group(1).strip() if need else ""
            if not nv or nv.lower().startswith(("none", "n/a", "-")):
                errs.append("lead proposal without evidence of need: cite file:line, an issue/URL or the user's words — or tell the user no real work was found")
            elif not re.search(r"\S+:\d+|https?://|USER \([^)]*\):\s*\"[^\"]+\"", nv):
                errs.append(f"Need must cite file:line, a URL or USER (<time>): \"<words>\", got '{nv[:60]}'")
        elif proposed:
            errs.append("raw.md Lead notes say the lead proposed this work, but Origin is not 'lead proposal'")
    ui = re.search(r"^UI:\s*(\S+)\s*·\s*Design:\s*(.+)$", text, re.M)
    if not ui:
        errs.append("missing 'UI: yes|no · Design: n/a | provided <ref> | system <path> | needed' line")
    else:
        uiv, design = ui.group(1), ui.group(2).strip()
        kind = design.split()[0] if design else ""
        if uiv not in ("yes", "no"):
            errs.append(f"UI must be yes|no, got '{uiv}'")
        if "|" in design or kind not in ("n/a", "provided", "system", "needed"):
            errs.append(f"Design must be one of n/a | provided <ref> | system <path> | needed, got '{design[:60]}'")
        elif uiv == "yes" and kind == "n/a":
            errs.append("UI: yes needs a design source (provided / system / needed) — see feature-wave design-gate.md")
        elif kind in ("provided", "system") and len(design.split()) < 2:
            errs.append(f"Design: {kind} needs a reference (url, file or path)")
        elif uiv == "no" and kind != "n/a":
            warns.append("Design source given but UI: no — is this UI work?")
        if uiv == "yes" and not re.search(r"(visual|screen|màn hình|viewport|390|1440|design|thiết kế|giao diện)", "\n".join(
                sec_l for k in ("Acceptance criteria", "Quality bar") for sec_l in sections(text).get(k, [])), re.I):
            warns.append("UI: yes but no AC/Q names screens, viewports or the design")
    sec = sections(text)
    for s in SECTIONS:
        if s not in sec:
            errs.append(f"missing section '## {s}'")
    defined = set()
    for key, pre in (("Acceptance criteria", "AC"), ("Quality bar", "Q"), ("Constraints", "C"),
                     ("Keep working", "K"), ("Non-goals", "NG")):
        defined |= set(id_rows(sec.get(key, []), pre))
    # Goal
    goal = [l for l in sec.get("Goal", []) if l.strip()]
    if not goal:
        errs.append("Goal is empty")
    elif len(goal) > 3:
        warns.append("Goal should be one sentence")
    # Asks
    asks = table_rows(sec.get("Asks", []), "A")
    if not asks:
        errs.append("no ask rows (| A1 | \"verbatim\" | … | AC-1 |)")
    nraw = norm(raw_body)
    verb_texts = []
    for cells in asks:
        if len(cells) < 4:
            errs.append(f"{cells[0]}: ask row needs 4 cells (ID | Verbatim | Done looks like | Covered by)")
            continue
        aid, verb, done, cov = cells[:4]
        v = verb.strip().strip('"“”').strip()
        if not v or PLACEHOLDER_RE.search(verb):
            errs.append(f"{aid}: verbatim cell is empty or a placeholder")
        else:
            for piece in re.split(r"\s*(?:…|\.\.\.)\s*", v):
                if len(piece) >= 3 and norm(piece) not in nraw:
                    errs.append(f"{aid}: verbatim fragment not found in raw.md: \"{piece[:70]}\"")
            verb_texts += [norm(x) for x in re.split(r"\s*(?:…|\.\.\.)\s*", v) if x]
        ids = set(m.group(0) for m in ID_RE.finditer(cov))
        is_open = bool(re.search(r"\bOPEN\b", cov))
        if is_open and "[NEEDS CLARIFICATION" not in text:
            errs.append(f"{aid}: covered by OPEN but no [NEEDS CLARIFICATION] open decision exists")
        if is_open and final:
            errs.append(f"{aid}: --final: still OPEN — map it to AC/Q/C/K/NG after the answer")
        if not ids and not is_open:
            errs.append(f"{aid}: 'Covered by' has no AC-/Q-/C-/K-/NG- id (or OPEN while its meaning is an open decision)")
        for i in sorted(ids - defined):
            errs.append(f"{aid}: covered by {i}, which is not defined")
        if not done or PLACEHOLDER_RE.search(done):
            errs.append(f"{aid}: 'Done looks like' is empty")
    # raw clauses no ask or quote covers (heuristic for ask fidelity; quote context clauses under Current state)
    if raw_body and verb_texts:
        sources = verb_texts + [norm(q) for q in re.findall(r'["\u201c]([^"\u201d\n]{3,})["\u201d]', text)]
        def covered(c):
            nc = norm(c)
            for src in sources:
                if nc in src or src in nc:
                    return True
                m = difflib.SequenceMatcher(None, nc, src, autojunk=False).find_longest_match(0, len(nc), 0, len(src))
                if m.size >= 0.6 * len(nc):
                    return True
            return False
        clauses = [c.strip() for c in re.split(r"[\n.;!?,]|->|→|\s-\s|•", raw_body)
                   if len(words(c)) >= 3 and not re.fullmatch(r"\S+", c.strip())]
        missed = [c for c in clauses if not covered(c)]
        for c in missed[:8]:
            warns.append(f"raw clause not quoted by any ask or Current state line: \"{c[:90]}\"")
        if len(missed) > 8:
            warns.append(f"… and {len(missed) - 8} more uncovered raw clauses")
    # ACs
    acs = id_rows(sec.get("Acceptance criteria", []), "AC")
    if route and route != "acceptance-testing" and not acs:
        errs.append("no acceptance criteria (AC-1 | EARS | verify: … | P0)")
    has_p0 = False
    for aid, cells in acs.items():
        body = cells[0] if cells else ""
        rest = " | ".join(cells[1:])
        if "verify:" not in rest or re.search(r"verify:\s*(<|$|\|)", rest):
            errs.append(f"{aid}: needs 'verify: <command or manual steps>'")
        pr = re.search(r"\bP([0-2])\b", rest)
        if not pr:
            errs.append(f"{aid}: needs a priority P0|P1|P2")
        elif pr.group(1) == "0":
            has_p0 = True
        if not EARS.search(body):
            warns.append(f"{aid}: not EARS-shaped (When/While/If …, the <system> shall …)")
        vm = VAGUE.search(body)
        if vm and not re.search(r"\d", body):
            warns.append(f"{aid}: vague word '{vm.group(0)}' without a number")
        if re.search(r"verify:\s*(check|review|read) (the )?code", rest, re.I):
            errs.append(f"{aid}: 'check the code' is not a runtime verify step")
    if acs and not has_p0:
        warns.append("no P0 acceptance criterion — which AC is the user's main scenario?")
    for qid, cells in id_rows(sec.get("Quality bar", []), "Q").items():
        line = " | ".join(cells)
        if not re.search(r"→|->", line):
            errs.append(f"{qid}: needs '\"word\" → measurable check'")
        if not re.search(r"verify:|assumption", line, re.I):
            errs.append(f"{qid}: needs 'verify:' or an explicit assumption")
    for kid, cells in id_rows(sec.get("Keep working", []), "K").items():
        if "verify:" not in " | ".join(cells):
            warns.append(f"{kid}: keep-working item without 'verify:'")
    for nid, cells in id_rows(sec.get("Non-goals", []), "NG").items():
        if "why:" not in " | ".join(cells):
            warns.append(f"{nid}: non-goal without 'why:'")
    # placeholders, banned words, provenance (verbatim cells excluded)
    asks_lines = set(l for l in sec.get("Asks", []))
    for n, line in enumerate(text.splitlines(), 1):
        if line in asks_lines or line.startswith(("Route:", "UI:")):
            continue
        if PLACEHOLDER_RE.search(line):
            errs.append(f"line {n}: template placeholder left: {line.strip()[:80]}")
        m = BANNED.search(line)
        if m and "NEEDS CLARIFICATION" not in line:
            errs.append(f"line {n}: placeholder word '{m.group(0)}': {line.strip()[:80]}")
    for did, cells in id_rows(sec.get("Decisions", []), "D").items():
        line = " | ".join(cells)
        if "USER" in line and not re.search(r"USER[^|]*[\"“].+[\"”]", line):
            errs.append(f"{did}: USER decision without the user's verbatim words in quotes")
    open_marks = text.count("[NEEDS CLARIFICATION")
    if open_marks > 4:
        warns.append(f"{open_marks} open questions (>4): split the request or decide some as LEAD assumptions")
    lines = len([l for l in text.splitlines() if l.strip()])
    if route in BUDGET and lines > BUDGET[route]:
        warns.append(f"{lines} non-empty lines > budget {BUDGET[route]} for route {route}")
    if re.search(r"^```", text, re.M):
        warns.append("code block in the brief — altitude: WHAT/WHY only, move HOW to the build")
    if final:
        front = re.search(r"^\s*front:\s*(\S+)", text, re.M | re.I)
        front_yes = bool(front and front.group(1).lower().startswith("yes"))
        ui_yes = bool(re.search(r"^\s*UI:\s*yes", text, re.M | re.I))
        if not status or not status.startswith("APPROVED"):
            errs.append("--final: STATUS must start with 'APPROVED ('")
        elif len(re.findall(r"^STATUS:", text, re.M)) != 1 or len(re.findall(r"^Route:", text, re.M)) != 1:
            errs.append("--final: use a single STATUS and Route")
        elif EDITION == "enterprise":
            errs += enterprise_final(path, text, route, front, front_yes, ui_yes, status)
        elif front_yes and destructive == "yes":
            if not re.fullmatch(r'APPROVED \([^,\n]+, USER: ["“].+["”]\)', status):
                errs.append("--final: destructive work needs the user's own words: 'APPROVED (<time>, USER: \"<reply>\")'; "
                            "the Phase A self-check does not approve destructive steps")
        elif front_yes:
            if not (re.fullmatch(r'APPROVED \([^,\n]+, USER: ["“].+["”]\)', status)
                    or re.fullmatch(r"APPROVED \([^,\n]+, LEAD self-check: [^\n)]+\)", status)):
                errs.append("--final: Phase A brief needs USER: \"<reply>\" or 'LEAD self-check: <evidence>', never LEAD auto")
        elif not re.fullmatch(r'APPROVED \([^,\n]+, USER: ["“].+["”]\)', status):
            if destructive == "yes" or re.search(r"^Review: manual$", text, re.M) or not re.fullmatch(r"APPROVED \([^,\n]+, LEAD auto: " + lead_auto(route, tier) + r"\)", status):
                errs.append(f"--final: need a real USER quote or 'LEAD auto: {route}' for non-destructive work")
        if open_marks:
            errs.append(f"--final: {open_marks} [NEEDS CLARIFICATION] marker(s) left")
        if front_yes and route == "feature-wave":
            errs += [f"--final: {x}" for x in concept_problems(path, text)]
    asks = len(re.findall(r"^\|\s*A\d+\s*\|", text, re.M))
    if asks > 8:
        warns.append(f"{asks} asks in one brief (>8): run the split check — ≥3 deliverables become separate briefs")
    return errs, warns


def cmd_lint(a):
    path = resolve(a.target, a.root)
    errs, warns = lint(path, a.final)
    for e in errs:
        print(f"ERROR {e}")
    for w in warns:
        print(f"warn  {w}")
    print(f"{path}: {len(errs)} error(s), {len(warns)} warning(s)")
    sys.exit(1 if errs else 0)


def cmd_show(a):
    path = resolve(a.target, a.root)
    text = path.read_text(encoding="utf-8")
    sec = sections(text)
    status, route, tier, destructive = header(text)
    goal = " ".join(l.strip() for l in sec.get("Goal", []) if l.strip())
    asks = table_rows(sec.get("Asks", []), "A")
    cnt = {k: len(id_rows(sec.get(s, []), k)) for k, s in
           (("AC", "Acceptance criteria"), ("Q", "Quality bar"), ("C", "Constraints"), ("K", "Keep working"), ("NG", "Non-goals"))}
    print(f"Goal: {goal}")
    print(f"Route: {route} · Destructive: {destructive} · STATUS: {status}")
    print(f"Asks: {len(asks)} → " + ", ".join(f"{c[0]}→{c[3]}" for c in asks if len(c) >= 4))
    print("Counts: " + " · ".join(f"{k} {v}" for k, v in cnt.items()))
    print(f"Open decisions: {text.count('[NEEDS CLARIFICATION')} · Assumptions: "
          f"{len([l for l in sec.get('Assumptions', []) if l.strip().startswith('-')])}")


def cmd_seed(a):
    path = resolve(a.target, a.root)
    W = path.parent
    text = path.read_text(encoding="utf-8")
    sec = sections(text)
    t = now()
    asks = table_rows(sec.get("Asks", []), "A")
    asks_md = W / "ASKS.md"
    if asks_md.exists():
        cur = asks_md.read_text(encoding="utf-8")
        if "<the user's ask, verbatim>" in cur:
            rows = "\n".join(f"- {c[0]} · {t} · {c[1]} · open · brief: {c[3]}" for c in asks if len(c) >= 4)
            cur = re.sub(r"^- A1 · .*<the user's ask, verbatim>.*$", lambda _: rows, cur, flags=re.M)
            asks_md.write_text(cur, encoding="utf-8")
            print(f"ASKS.md seeded with {len(asks)} asks")
        else:
            print("ASKS.md already has asks — not touched")
    else:
        print("ASKS.md not found (run wave-init.sh first) — skipped")
    st = W / "STATUS.md"
    keeps = id_rows(sec.get("Keep working", []), "K")
    if st.exists() and keeps:
        cur = st.read_text(encoding="utf-8")
        if re.search(r"^- K1 …$", cur, re.M):
            rows = "\n".join(f"- {k} · " + " · ".join(v) for k, v in keeps.items())
            st.write_text(re.sub(r"^- K1 …$", lambda _: rows, cur, flags=re.M), encoding="utf-8")
            print(f"STATUS.md keep-working seeded with {len(keeps)} items")
        else:
            print("STATUS.md keep-working list already filled — not touched")


def cmd_concept(a):
    path = resolve(a.target, a.root)
    errs = concept_problems(path, path.read_text(encoding="utf-8"))
    print("\n".join(f"- {x}" for x in errs) or "concept: PASS")
    sys.exit(1 if errs else 0)


def main():
    p = argparse.ArgumentParser(prog="brief.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = p.add_subparsers(dest="cmd", required=True)
    s = sp.add_parser("init"); s.add_argument("slug"); s.add_argument("--root"); s.set_defaults(f=cmd_init)
    s = sp.add_parser("lint"); s.add_argument("target"); s.add_argument("--final", action="store_true"); s.add_argument("--root"); s.set_defaults(f=cmd_lint)
    s = sp.add_parser("concept", help="the approved req.md and prototype.html are unchanged and every rule is covered")
    s.add_argument("target"); s.add_argument("--root"); s.set_defaults(f=cmd_concept)
    s = sp.add_parser("seed"); s.add_argument("target"); s.add_argument("--root"); s.set_defaults(f=cmd_seed)
    s = sp.add_parser("show"); s.add_argument("target"); s.add_argument("--root"); s.set_defaults(f=cmd_show)
    a = p.parse_args()
    a.f(a)


if __name__ == "__main__":
    main()
