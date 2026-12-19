#!/usr/bin/env python3
"""Build dist/<edition>/ from base (3.x build machinery) + core (Phase A) + editions/<edition>.

python3 tools/build.py [solo|enterprise ...]   (default: both)
Then run tools/lint.py on each result. Output: dist/<edition>/ and dist/feature-wave-<version>-<edition>.zip
"""
import shutil
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VERSION = "5.1.1"


def overlay(src: Path, dst: Path) -> None:
    if not src.exists():
        return
    for f in src.rglob("*"):
        if f.is_file() and "__pycache__" not in f.parts:
            out = dst / f.relative_to(src)
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(f, out)


# Private history from the author's machine must not ship to other organisations.
DROP = ["skills/feature-wave/evals", "skills/task-brief/evals", "skills/acceptance-testing/evals"]
SCRUB = {
    "skills/feature-wave/team-protocol.md": [(r"^Distilled from real team runs \([^)]*\)\.", "Distilled from real multi-agent team runs.")],
    "skills/feature-wave/design-gate.md": [(r"^Why: the user's verdicts on UI waves[^\n]*", "Why: approved designs were often built differently, because no one exported them as images, builders re-interpreted a text design, the visual audit checked rules instead of likeness, and tests used short fixtures. This gate makes the approved design a contract with images and checks the build against them, screen by screen, on real data."),
                                           (r"\(e\.g\. Fable\)", "")],
    "skills/task-brief/SKILL.md": [(r"^Why this exists \(measured on this machine, 2026-11\):[^\n]*", "Why this exists: short multi-ask requests with vague quality words and no thresholds led to misread premises and expensive rework; single-file bugs went through full agent teams.")],
}


def sanitize(payload: Path) -> None:
    import re
    for rel in DROP:
        d = payload / rel
        if d.exists():
            shutil.rmtree(d)
    for rel, rules in SCRUB.items():
        f = payload / rel
        text = f.read_text(encoding="utf8")
        for pat, rep in rules:
            text, n = re.subn(pat, rep, text, flags=re.M)
            if not n:
                raise SystemExit(f"sanitize: pattern not found in {rel}: {pat}")
        f.write_text(text, encoding="utf8")


def build(edition: str) -> Path:
    out = ROOT / "dist" / edition
    if out.exists():
        shutil.rmtree(out)
    payload = out / ".claude"
    layers = [ROOT / "base", ROOT / "core", ROOT / "editions" / edition]
    seen = {}
    for layer in layers[:2]:  # an edition may override a file on purpose; base and core may not (5.0 shipped a stale copy)
        for f in layer.rglob("*"):
            if f.is_file() and "__pycache__" not in f.parts:
                rel = f.relative_to(layer).as_posix()
                if rel in seen:
                    raise SystemExit(f"build: {rel} exists in base/ and core/; keep one source")
                seen[rel] = layer
    overlay(ROOT / "base", payload)
    overlay(ROOT / "core", payload)
    overlay(ROOT / "editions" / edition, payload)
    for rel in ("skills/feature-wave/scripts/wave", "skills/task-brief/scripts/brief.py"):
        f = payload / rel
        t = f.read_text(encoding="utf8")
        if 'EDITION = "solo"' not in t:
            raise SystemExit(f"build: edition constant missing in {rel}")
        f.write_text(t.replace('EDITION = "solo"', f'EDITION = "{edition}"', 1), encoding="utf8")
    if edition == "enterprise":
        sanitize(payload)
    for name in ("CLAUDE-snippet.md", "claude-block.md"):  # installer inputs, not files for ~/.claude
        if (payload / name).exists():
            shutil.move(payload / name, out / name)
    if not (out / "claude-block.md").exists():
        raise SystemExit(f"build: editions/{edition}/claude-block.md missing")
    shutil.copy2(ROOT / "tools" / "install.py", out / "install.py")
    shutil.copy2(ROOT / "tools" / "legacy-files.txt", out / "legacy-files.txt")
    shutil.copy2(ROOT / "README.md", out / "README.md")
    (out / "VERSION").write_text(f"feature-wave {VERSION} {edition}\n")
    z = ROOT / "dist" / f"feature-wave-{VERSION}-{edition}.zip"
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in out.rglob("*"):
            if f.is_file():
                zf.write(f, Path(f"feature-wave-{VERSION}-{edition}") / f.relative_to(out))
    print(f"built {out} and {z.name}")
    return out


if __name__ == "__main__":
    for ed in sys.argv[1:] or ["enterprise", "solo"]:
        build(ed)
