#!/usr/bin/env python3
"""Living spec (5.3, after OpenSpec): how the product behaves today, one file per domain.

Where: `<pack>/specs/<domain>/spec.md` when discovery.md names a pack, else `<repo>/docs/specs/<domain>/spec.md`.
A wave reads it before code (`show`) and changes it only through deltas in its spec/spec.md (the build spec written
after Gate 2 from the approved concept/req.md), merged at wave close (`merge`).

In spec/spec.md (layout 2):
  Domain: <domain> · base: <fingerprint printed by `show`, or new>
  ### R-n · <EARS rule as approved> · nguồn: req.md:<n> [· delta: ADDED | MODIFIED <domain>-<k> | REMOVED <domain>-<k>]
  - Kịch bản: Cho …, khi …, thì …
A rule with no delta tag is ADDED. Only the rule and its scenarios enter the living spec. The living spec gives each rule a stable id `<domain>-<k>`; ids are never reused.

  living-spec.py merge W [--dry-run] [--root R] [--pack P]
      ADDED → appended with its scenarios and `source: wave <slug> <date>`; MODIFIED → replaced in place (id and earlier
      source lines kept); REMOVED → moved to `## Removed` with the date and wave. Nothing is deleted.
      Exit 1, nothing written: an unknown MODIFIED/REMOVED id, or a living spec changed since the wave read it.
      Idempotent: a wave already listed in `## History` adds nothing. Layout 1 waves: message, exit 0.
  living-spec.py show <domain> [--root R] [--pack P]
      Prints the path, the base fingerprint to copy into spec/spec.md, and the current rules.
"""
import argparse
import datetime
import hashlib
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
LAYOUT = json.loads((HERE / "layout.json").read_text(encoding="utf-8"))
TEMPLATE = HERE / "templates" / "living-spec.md"
DOMAIN = re.compile(r"^[a-z0-9][a-z0-9-]*$")
RULE = re.compile(r"^\s*(?:[-*]|#{2,4})\s*\**(R-\d+[a-z]?)\**\s*·?\s*(.*)$")
SCEN = re.compile(r"^\s*[-*]\s*\**(?:Kịch bản|Scenario)\b")
DELTA = re.compile(r"·\s*delta\s*:\s*(ADDED|MODIFIED|REMOVED)\b\s*([a-z0-9][a-z0-9-]*-\d+)?", re.I)
TAIL = re.compile(r"\s*·\s*(?:nguồn|source|LEAD|delta)\s*:.*$", re.I)
LIVING = re.compile(r"^- ([a-z0-9][a-z0-9-]*-\d+) · ")


def text(p):
    return Path(p).read_text(encoding="utf-8-sig") if Path(p).is_file() else ""


def fingerprint(path):
    """12 hex of sha256 over the file, like phase-a.py's fingerprint; `new` when the file does not exist."""
    return hashlib.sha256(text(path).encode("utf-8")).hexdigest()[:12] if Path(path).is_file() else "new"


def layout(W):
    f = Path(W) / "LAYOUT"
    return "2" if f.is_file() and f.read_text(encoding="utf-8").strip() == "2" else "1"


def P(W, key):
    return Path(W) / LAYOUT[layout(W)][key]


def home(p):
    p = p.strip().strip("`")
    return Path(p.replace("~", str(Path.home()), 1)) if p.startswith("~") else Path(p)


def pack_of(W):
    """Pack named on discovery.md's `Pack:` line (the intent folder named by raw.md's `See:` line, if any), or None."""
    m = re.search(r"^See:\s*(\S+)/raw\.md", text(P(W, "raw")), re.M)
    I = Path(m.group(1)) if m else Path(W)
    m = re.search(r"^Pack:\s*([^·\n]+)", text(P(I, "discovery")), re.M)
    p = m.group(1).strip().strip("`") if m else ""
    return None if not p or p.startswith("<") or p.lower() == "none" else home(p)


def where(domain, root=None, pack=None):
    base = home(str(pack)) / "specs" if pack else Path(root or ".").resolve() / "docs" / "specs"
    return base / domain / "spec.md"


def blocks(doc):
    """{section name: [(id or None, [lines])]} of a living spec; a block is a `- <id> · ` line and its indented lines."""
    out, sec = {}, None
    for line in doc.splitlines():
        if line.startswith("## "):
            sec = line[3:].strip()
            out.setdefault(sec, [])
        elif sec is None:
            continue
        elif LIVING.match(line):
            out[sec].append((LIVING.match(line).group(1), [line]))
        elif line.startswith((" ", "\t")) and line.strip() and out[sec] and out[sec][-1][0]:
            out[sec][-1][1].append(line)
        elif line.strip():
            out[sec].append((None, [line]))
    return out


def wave_rules(doc):
    """[(R-n, op, target id, rule text, [scenario lines])] from spec/spec.md: one `### R-n · …` section per rule, its
    `- Kịch bản:` lines the scenarios (other lines of the section stay in the wave). `- R-n · …` items with indented
    scenarios are read the same way when the file has no R-n heading."""
    heads = any(RULE.match(l) and l.startswith("#") for l in doc.splitlines())
    out, cur = [], None
    for line in doc.splitlines():
        m = RULE.match(line)
        if m and (line.startswith("#") if heads else not line.startswith((" ", "\t", "#"))):
            body = m.group(2)
            d = DELTA.search(body)
            op, tgt = (d.group(1).upper(), d.group(2)) if d else ("ADDED", None)
            cur = (m.group(1), op, tgt, TAIL.sub("", body).strip(), [])
            out.append(cur)
        elif heads:
            if line.startswith("#"):
                cur = None
            elif cur and SCEN.match(line):
                cur[4].append("  - " + line.strip()[1:].strip())
        elif cur and line.startswith((" ", "\t")) and line.strip():
            cur[4].append("  " + line.strip())
        elif line.strip():
            cur = None
    return out


def render(doc_blocks, head):
    lines = head[:]
    for sec, items in doc_blocks.items():
        lines += ["", f"## {sec}"]
        if items:
            lines.append("")
        for _, ls in items:
            lines += ls
    return "\n".join(lines).rstrip() + "\n"


def merge(W, dry=False, root=None, pack=None, today=None):
    """Returns (exit code, report lines)."""
    W = Path(W).resolve()
    if layout(W) != "2":
        return 0, ["layout 1 waves have no living-spec merge"]
    spec = P(W, "spec")
    doc = text(spec)
    if not doc:
        return 1, [f"{spec} is missing"]
    slug, today = W.name, today or datetime.date.today().isoformat()
    m = re.search(r"^Domain:\s*([^\s·]+)", doc, re.M)
    domain = m.group(1).strip("`") if m else slug
    if not DOMAIN.match(domain):
        return 1, [f"Domain `{domain}`: use lower-case letters, digits and hyphens"]
    b = re.search(r"^Domain:.*\bbase:\s*`?([0-9a-f]{12}|new)\b", doc, re.M)
    if root is None:
        root = W.parents[1] if W.parent.name == ".wave" else Path.cwd()
    pack = pack or pack_of(W)
    path = where(domain, root, pack)
    living = text(path)
    if re.search(rf"^- \S+ · wave {re.escape(slug)} · ", living, re.M):
        return 0, [f"{path}: wave {slug} already merged; nothing to add"]
    now = fingerprint(path)
    if not b and now != "new":
        return 1, [f"{path} exists ({now}) but spec/spec.md has no `Domain: {domain} · base: <fingerprint>` line; read it "
                   f"with `living-spec.py show {domain}`, reconcile the rules, then record the base"]
    if b and b.group(1) != now:
        return 1, [f"{path} changed since this wave read it (base {b.group(1)}, now {now}); read it again with "
                   f"`living-spec.py show {domain}`, reconcile the rules, then update the base"]
    rules = wave_rules(doc)
    if not rules:
        return 1, [f"{spec}: no `- R-n · …` rule"]
    if living:
        head = living.split("\n## ", 1)[0].rstrip("\n").splitlines()
        secs = blocks(living)
    else:
        tpl = text(TEMPLATE).replace("<domain>", domain)
        head = tpl.split("\n## ", 1)[0].rstrip("\n").splitlines()
        secs = {}
    for s in ("Requirements", "Removed", "History"):
        secs.setdefault(s, [])
    order = ("Requirements", "Removed", "History")
    secs = {s: secs[s] for s in order} | {k: v for k, v in secs.items() if k not in order}
    req = secs["Requirements"]
    index = {rid: i for i, (rid, _) in enumerate(req) if rid}
    probs, seen = [], set()
    for rid, op, tgt, _, _ in rules:
        if tgt and tgt in seen:
            probs.append(f"{rid}: {tgt} is the target of another rule of this wave; one delta per living rule")
        seen.add(tgt)
        if op != "ADDED" and not tgt:
            probs.append(f"{rid}: `delta: {op}` needs the living rule id, e.g. `delta: {op} {domain}-1`")
        elif op != "ADDED" and tgt not in index:
            gone = any(r == tgt for r, _ in secs["Removed"])
            probs.append(f"{rid}: {op} {tgt}: no such rule in {path}" + (" (it was removed earlier)" if gone else ""))
    if probs:
        return 1, probs
    used = [int(r.rsplit("-", 1)[1]) for s in ("Requirements", "Removed") for r, _ in secs[s] if r and r.startswith(domain + "-")]
    nxt = max(used, default=0) + 1
    stamp = f"wave {slug} {today}"
    report, counts, removed = [], {"ADDED": 0, "MODIFIED": 0, "REMOVED": 0}, []
    for rid, op, tgt, body, sub in rules:
        counts[op] += 1
        if op == "ADDED":
            new = f"{domain}-{nxt}"
            nxt += 1
            req.append((new, [f"- {new} · {body}", *sub, f"  - source: {stamp} ({rid})"]))
            report.append(f"added {new} ← {rid}")
        elif op == "MODIFIED":
            old = req[index[tgt]][1]
            kept = [l for l in old[1:] if re.match(r"\s+-\s*(source|modified):", l)]
            req[index[tgt]] = (tgt, [f"- {tgt} · {body}", *sub, *kept, f"  - modified: {stamp} ({rid})"])
            report.append(f"modified {tgt} ← {rid}")
        else:
            removed.append(tgt)
            ls = req[index[tgt]][1]
            secs["Removed"].append((tgt, [*ls, f"  - removed: {stamp} ({rid}): {body}"]))
            report.append(f"removed {tgt} ← {rid} (moved to ## Removed)")
    secs["Requirements"] = [x for x in req if x[0] not in removed]
    hist = f"- {today} · wave {slug} · base {now} · added {counts['ADDED']}, modified {counts['MODIFIED']}, removed {counts['REMOVED']}"
    secs["History"].append((None, [hist]))
    if not dry:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(render(secs, head), encoding="utf-8")
    verb = "would write" if dry else "wrote"
    return 0, [f"{verb} {path} ({len(report)} change(s), fingerprint {fingerprint(path) if not dry else 'unchanged'})", *report]


def show(domain, root=None, pack=None):
    if not DOMAIN.match(domain):
        return 1, [f"Domain `{domain}`: use lower-case letters, digits and hyphens"]
    path = where(domain, root, pack)
    fp = fingerprint(path)
    out = [f"Living spec: {path}", f"Write in spec/spec.md: Domain: {domain} · base: {fp}"]
    if fp == "new":
        return 0, out + ["(none yet: every rule of this wave is ADDED)"]
    req = blocks(text(path)).get("Requirements", [])
    out.append(f"Rules ({sum(1 for r, _ in req if r)}); MODIFIED/REMOVED in spec/spec.md cite these ids:")
    for _, ls in req:
        out += ls
    return 0, out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n", 1)[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    m = sub.add_parser("merge", help="merge the deltas of wave W into the living spec (wave close)")
    m.add_argument("W")
    m.add_argument("--dry-run", action="store_true")
    s = sub.add_parser("show", help="print a domain's living spec for Phase A to read before code")
    s.add_argument("domain")
    for p in (m, s):
        p.add_argument("--root", help="repository root (default: the folder holding .wave/, else the current folder)")
        p.add_argument("--pack", help="pack folder (default for merge: discovery.md's `Pack:` line)")
    a = ap.parse_args(argv)
    if a.cmd == "merge":
        code, lines = merge(a.W, a.dry_run, a.root, a.pack)
    else:
        code, lines = show(a.domain, a.root, a.pack)
    print("\n".join(lines), file=sys.stderr if code else sys.stdout)
    return code


if __name__ == "__main__":
    sys.exit(main())
