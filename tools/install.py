#!/usr/bin/env python3
"""Install a Feature Wave edition into the Claude configuration directory.

python install.py [--target DIR] [--dry-run] [--clean-legacy]

- Target: --target, else $CLAUDE_CONFIG_DIR, else ~/.claude (works on Windows, macOS, Linux).
- Backs up the skills and agents it will overwrite to <target>/backups/feature-wave-<time>.zip first.
- Copies files over the existing ones; files it does not ship (eval results, local notes) are kept.
- --clean-legacy (upgrading from 4.x): moves files of skills/feature-wave, task-brief, acceptance-testing that this
  edition does not ship, and hooks/wave-spawn-guard.py, into <target>/backups/feature-wave-legacy-<time>/ (nothing is
  deleted), and removes the 4.x hooks (fwlive dashboard, fwgate, wave-spawn-guard) from settings.json after copying it there.
- Never edits CLAUDE.md: the edition's CLAUDE-snippet.md (if any) is printed for you to paste.
Standard library only.
"""
import argparse
import datetime
import json
import os
import shutil
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
PAYLOAD = HERE / ".claude"
SKILLS = ("skills/feature-wave", "skills/task-brief", "skills/acceptance-testing")
LEGACY_FILES = ("hooks/wave-spawn-guard.py",)
LEGACY_HOOK_MARKERS = ("feature-wave/scripts/fw", "feature-wave\\scripts\\fw", "wave-spawn-guard.py")
KEEP = ("node_modules", ".qa", "results")


def clean_legacy(target: Path, shipped: set, stamp: str) -> None:
    """Move 4.x leftovers into a backup folder and drop their hooks from settings.json."""
    dest = target / "backups" / f"feature-wave-legacy-{stamp}"
    moved = 0
    for top in SKILLS:
        d = target / top
        if not d.exists():
            continue
        for f in sorted(d.rglob("*"), reverse=True):
            rel = f.relative_to(target).as_posix()
            if any(k in f.parts for k in KEEP) or "__pycache__" in f.parts:
                continue
            if f.is_file() and rel not in shipped:
                (dest / rel).parent.mkdir(parents=True, exist_ok=True)
                shutil.move(str(f), str(dest / rel))
                moved += 1
            elif f.is_dir() and not any(f.iterdir()):
                f.rmdir()
    for rel in LEGACY_FILES:
        f = target / rel
        if f.exists():
            (dest / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(f), str(dest / rel))
            moved += 1
    print(f"legacy files moved: {moved} → {dest}")
    s = target / "settings.json"
    if s.exists():
        dest.mkdir(parents=True, exist_ok=True)
        shutil.copy2(s, dest / "settings.json")
        data = json.loads(s.read_text(encoding="utf8"))
        hooks, removed = data.get("hooks", {}), 0
        for ev in list(hooks):
            groups = []
            for g in hooks[ev]:
                keep = [h for h in g.get("hooks", []) if not any(m in h.get("command", "") for m in LEGACY_HOOK_MARKERS)]
                removed += len(g.get("hooks", [])) - len(keep)
                if keep:
                    groups.append({**g, "hooks": keep})
            if groups:
                hooks[ev] = groups
            else:
                del hooks[ev]
        if not hooks and "hooks" in data:
            del data["hooks"]
        s.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf8")
        print(f"settings.json: removed {removed} legacy hooks (copy in {dest})")


def main() -> int:
    for stream in (sys.stdout, sys.stderr):  # Windows pipes default to cp1252; never die on a printed arrow
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    ap = argparse.ArgumentParser()
    ap.add_argument("--target")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--clean-legacy", action="store_true")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    target = Path(a.target or os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude").expanduser()
    files = [p for p in PAYLOAD.rglob("*") if p.is_file()]
    edition = (HERE / "VERSION").read_text().split()[-1]
    vf = target / "feature-wave-version.json"
    old = json.loads(vf.read_text()).get("edition") if vf.exists() else None
    if old and old != edition and not a.force:
        print(f"refused: {target} has the {old} edition; installing {edition} over it changes every gate rule. Use --force to replace it.")
        return 1
    if edition == "enterprise" and target != Path.home() / ".claude":
        home_vf = Path.home() / ".claude" / "feature-wave-version.json"
        if home_vf.exists() and json.loads(home_vf.read_text()).get("edition", "solo") != "enterprise":
            print("warning: ~/.claude holds another Feature Wave edition; skills there may shadow this install. Use one edition per machine user.")
    print(f"Edition: {(HERE / 'VERSION').read_text().strip()}  →  {target}")
    existing = [target / p.relative_to(PAYLOAD) for p in files if (target / p.relative_to(PAYLOAD)).exists()]
    if a.dry_run:
        print(f"dry run: {len(files)} files, {len(existing)} would be overwritten")
        return 0
    stamp = datetime.datetime.now().strftime("%Y%m%dT%H%M%S")
    if existing:
        bdir = target / "backups"
        bdir.mkdir(parents=True, exist_ok=True)
        bzip = bdir / f"feature-wave-{stamp}.zip"
        with zipfile.ZipFile(bzip, "w", zipfile.ZIP_DEFLATED) as z:
            for top in SKILLS:
                d = target / top
                if d.exists():
                    for f in d.rglob("*"):
                        if f.is_file() and "__pycache__" not in f.parts and "node_modules" not in f.parts:
                            z.write(f, f.relative_to(target))
            for p in existing:
                if p.parts[-2] == "agents":
                    z.write(p, p.relative_to(target))
        print(f"backup: {bzip}")
    for src in files:
        dst = target / src.relative_to(PAYLOAD)
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
    print(f"installed {len(files)} files")
    vf.write_text(json.dumps({"package": "feature-wave", "version": (HERE / "VERSION").read_text().split()[1], "edition": edition}) + "\n")
    if a.clean_legacy:
        clean_legacy(target, {p.relative_to(PAYLOAD).as_posix() for p in files}, stamp)
    snippet = HERE / "CLAUDE-snippet.md"
    if snippet.exists():
        print(f"\nAdd this to your project or organisation CLAUDE.md (not done automatically):\n  {snippet}")
    print("Restart Claude Code to load the new skills.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
