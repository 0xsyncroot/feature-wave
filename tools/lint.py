#!/usr/bin/env python3
"""Maintainer lint for the Feature Wave source tree (not installed).

Checks a built edition directory (dist/<edition>/.claude):
  1. No product/domain words in shared skill files (product knowledge belongs in packs).
  2. Line budgets for the Phase A files and SKILL.md.
  3. Every relative markdown link in feature-wave/*.md and task-brief/SKILL.md resolves.
  4. gates.md declares the expected edition.
Usage: python3 tools/lint.py dist/solo/.claude solo
"""
import re
import sys
from pathlib import Path

DOMAIN = re.compile(
    r"\b(payroll|salary|excel|bảng lương|tiền lương|thực lĩnh|phụ cấp)\b", re.I
)
# Optional local list of private product/project names (one per line, git-ignored): tools/private-terms.txt
_TERMS = Path(__file__).with_name("private-terms.txt")
PRIVATE_TERMS = [t.strip() for t in _TERMS.read_text(encoding="utf8").splitlines() if t.strip() and not t.startswith("#")] if _TERMS.exists() else []
BUDGET = {"SKILL.md": 90, "front.md": 130, "prototype.md": 45, "prototype-use.md": 40, "prototype-canvas.md": 30, "packs.md": 50, "gates.md": 80}
# Files carried from the 3.x base keep their own history; only the files written for Phase A must be domain-free.
PHASE_A = ["SKILL.md", "front.md", "prototype.md", "prototype-use.md", "packs.md", "gates.md", "design-gate.md", "ask-sources.md",
           "templates/intent.md", "templates/req.md", "templates/decisions.md",
           "templates/prototype-shell.html", "templates/kit-runtime.js", "scripts/proto-check.mjs",
           "scripts/proto-kit.mjs", "scripts/proto-walk.mjs", "scripts/proto-draft.mjs", "scripts/proto-canvas.mjs", "scripts/req-read.mjs", "prototype-canvas.md",
           "default-ui/tokens.css", "default-ui/components.css", "default-ui/components.md", "default-ui/STANDARD.md", "default-ui/fonts.css", "default-ui/fonts/OFL.txt",
           "default-ui/icons/icons.json", "default-ui/icons/LICENSE.txt", "scripts/default-ui.mjs", "scripts/wave-guard.sh"]


def main(root: Path, edition: str) -> int:
    errs = []
    fw = root / "skills" / "feature-wave"
    for rel in PHASE_A:
        p = fw / rel
        if not p.exists():
            errs.append(f"missing {p}")
            continue
        for n, line in enumerate(p.read_text(encoding="utf8").splitlines(), 1):
            if DOMAIN.search(line) or (PRIVATE_TERMS and re.search("|".join(map(re.escape, PRIVATE_TERMS)), line, re.I)):
                errs.append(f"domain word in {rel}:{n}: {line.strip()[:80]}")
    for name, limit in BUDGET.items():
        p = fw / name
        if p.exists():
            n = sum(1 for l in p.read_text(encoding="utf8").splitlines() if l.strip())
            if n > limit:
                errs.append(f"{name}: {n} non-empty lines > budget {limit}")
    docs = list(fw.glob("*.md")) + [root / "skills" / "task-brief" / "SKILL.md"]
    for p in docs:
        for target in re.findall(r"\]\(([^)#\s]+)\)", p.read_text(encoding="utf8")):
            if "://" in target or target.startswith("${"):
                continue
            if not (p.parent / target).exists():
                errs.append(f"broken link in {p.name}: {target}")
    if edition == "enterprise":
        private = re.compile("|".join([r"/root/", r"/home/[a-z]"] + [re.escape(t) for t in PRIVATE_TERMS]), re.I)
        for f in root.rglob("*"):
            if f.is_file() and f.suffix in {".md", ".json", ".py", ".sh", ".mjs", ".yml", ".txt", ".cjs", ".html"}:
                for n, line in enumerate(f.read_text(encoding="utf8", errors="replace").splitlines(), 1):
                    if private.search(line):
                        errs.append(f"private reference {f.relative_to(root)}:{n}: {line.strip()[:70]}")
    gates = (fw / "gates.md").read_text(encoding="utf8") if (fw / "gates.md").exists() else ""
    if f"Edition: **{edition}**" not in gates:
        errs.append(f"gates.md is not the {edition} edition")
    for e in errs:
        print("ERROR", e)
    print(f"lint {edition}: {'PASS' if not errs else 'FAIL'} ({len(errs)} errors)")
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main(Path(sys.argv[1]), sys.argv[2]))
