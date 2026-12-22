#!/usr/bin/env python3
"""Scenario tests for dist/<edition>/install.py. Run after tools/build.py:  python3 tools/test_install.py
Each scenario uses a throwaway config dir and compares file trees (sha256) before and after.
Runs on Linux, macOS and Windows (the symlink scenario is skipped where symlinks need admin rights)."""
import hashlib
import json
import shutil
import re
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOLO, ENT = ROOT / "dist" / "solo" / "install.py", ROOT / "dist" / "enterprise" / "install.py"
USER_TEXT = "# My rules\r\n\r\nKeep answers short.\r\n"
fails = []


def run(inst, target, *args, env=None):
    r = subprocess.run([sys.executable, "-I", str(inst), *args, "--target", str(target)], capture_output=True,
                       text=True, encoding="utf8", errors="replace", env={**os.environ, **(env or {})})
    return r.returncode, r.stdout + r.stderr


def tree(target):
    return {p.relative_to(target).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
            for p in sorted(target.rglob("*")) if p.is_file() and p.relative_to(target).parts[0] != "backups"}


def check(name, cond, detail=""):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond:
        fails.append(name)
        print("     " + str(detail).strip().replace("\n", "\n     ")[:1500])


def legacy_4x(t):
    (t / "skills/feature-wave/scripts").mkdir(parents=True)
    (t / "skills/feature-wave/scripts/fwlive.py").write_text("old")
    (t / "skills/feature-wave/scripts/fwgate.py").write_text("old gate")
    (t / "skills/feature-wave/.qa").mkdir()
    (t / "skills/feature-wave/.qa/keep.txt").write_text("local state")
    (t / "skills/feature-wave/.git").mkdir()
    (t / "skills/feature-wave/.git/HEAD").write_text("ref: refs/heads/main")
    (t / "skills/feature-wave/my-notes.md").write_text("mine")
    (t / "skills/acceptance-testing/node_modules/x").mkdir(parents=True)
    (t / "skills/acceptance-testing/node_modules/x/i.js").write_text("dep")
    (t / "hooks").mkdir()
    (t / "hooks/wave-spawn-guard.py").write_text("old hook")
    (t / "hooks/mine.py").write_text("user hook")
    (t / "fw.cmd").write_text("old")
    (t / "feature-wave-profiles/demo").mkdir(parents=True)
    (t / "feature-wave-profiles/demo/profile.json").write_text("{}")
    (t / "runtime/py").mkdir(parents=True)
    (t / "runtime/py/python.exe").write_text("bin")
    (t / "packs/demo").mkdir(parents=True)
    (t / "packs/demo/README.md").write_text("pack")
    (t / "feature-wave-version.json").write_text(json.dumps({"package": "feature-wave", "version": "4.2.4"}))
    (t / "settings.json").write_text(json.dumps({"env": {"A": "1"}, "hooks": {
        "UserPromptSubmit": [{"hooks": [{"type": "command", "command": "C:/py/python.exe C:/Users/u/.claude/skills/feature-wave/scripts/fwgate.py"},
                                        {"type": "command", "command": "echo mine"},
                                        {"type": "command", "command": "npx tsc --noEmit fwhatever"}]}],
        "PreToolUse": [{"matcher": "Agent|Task", "hooks": [{"type": "command", "command": "python -I hooks/wave-spawn-guard.py"}]}]}},
        indent=4))
    (t / "CLAUDE.md").write_bytes(("\ufeff" + USER_TEXT + "\r\n<!-- FEATURE_WAVE_WINDOWS_START -->\r\n## Feature Wave 4.2.4\r\n- dashboard\r\n"
                                   "<!-- FEATURE_WAVE_WINDOWS_END -->\r\n\r\n## After\r\nMore of mine.\r\n").encode("utf8"))


def main():
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)

        # --- fresh install, no-op reinstall
        t = tmp / "fresh"
        code, out = run(SOLO, t)
        st = json.loads((t / "feature-wave-version.json").read_text())
        check("fresh install exits 0 and writes a manifest", code == 0 and len(st["files"]) > 50, out)
        md = (t / "CLAUDE.md").read_text()
        check("fresh install creates CLAUDE.md with one managed block",
              md.count("<!-- feature-wave:start") == 1 and md.count("<!-- feature-wave:end -->") == 1, md)
        code, out = run(SOLO, t, "check")
        check("check is clean after install", code == 0 and "FAIL" not in out, out)
        before = tree(t)
        code, out = run(SOLO, t)
        check("reinstall of the same version changes nothing and makes no backup",
              code == 0 and "Already up to date" in out and tree(t) == before and len(list((t / "backups").iterdir())) == 1, out)

        # --- your own file at a shipped path
        t = tmp / "conflict"
        (t / "agents").mkdir(parents=True)
        (t / "agents/code-reviewer.md").write_text("my own reviewer")
        pre = tree(t)
        code, out = run(SOLO, t)
        check("your own agent at a shipped path: refused, nothing written",
              code == 2 and "agents/code-reviewer.md" in out and tree(t) == pre, out)
        code, out = run(SOLO, t, "--adopt")
        check("--adopt replaces it", code == 0 and (t / "agents/code-reviewer.md").read_text() != "my own reviewer", out)
        code, out = run(SOLO, t, "uninstall")
        check("uninstall puts your own file back", code == 0 and (t / "agents/code-reviewer.md").read_text() == "my own reviewer"
              and tree(t) == pre, out + json.dumps(tree(t))[:400])

        # --- existing CLAUDE.md: mixed newlines kept, uninstall gives the exact bytes back
        t = tmp / "user-md"
        t.mkdir()
        orig = ("\ufeff" + USER_TEXT + "mixed LF line\nend").encode("utf8")
        (t / "CLAUDE.md").write_bytes(orig)
        run(SOLO, t)
        raw = (t / "CLAUDE.md").read_bytes()
        check("existing CLAUDE.md keeps BOM, every byte of user text, and its own newline style",
              raw.startswith(orig) and b"\r\n<!-- feature-wave:end -->\r\n" in raw, raw[:300].decode("utf8", "replace"))
        run(SOLO, t, "uninstall")
        check("uninstall returns CLAUDE.md byte for byte", (t / "CLAUDE.md").read_bytes() == orig, str((t / "CLAUDE.md").read_bytes()[:300]))

        # --- upgrade from 4.x
        t = tmp / "legacy"
        t.mkdir()
        legacy_4x(t)
        pre = tree(t)
        code, out = run(SOLO, t, "--dry-run")
        check("dry run changes nothing and lists what it would remove", code == 0 and tree(t) == pre
              and "remove skills/feature-wave/scripts/fwlive.py" in out and "move 4.x fw.cmd" in out, out)
        code, out = run(SOLO, t)
        md = (t / "CLAUDE.md").read_bytes().decode("utf-8-sig")
        check("4.x upgrade replaces the 4.x block in place and keeps user text",
              code == 0 and "FEATURE_WAVE_WINDOWS" not in md and "dashboard" not in md and md.startswith(USER_TEXT)
              and md.index("feature-wave:start") < md.index("## After"), out + md)
        raw_s = (t / "settings.json").read_text()
        s = json.loads(raw_s)
        cmds = [h["command"] for g in s.get("hooks", {}).values() for x in g for h in x["hooks"]]
        check("4.x hooks removed; user hooks (even ones containing 'fw'), env and 4-space indent kept",
              cmds == ["echo mine", "npx tsc --noEmit fwhatever"] and s["env"] == {"A": "1"} and '\n    "env"' in raw_s, raw_s)
        gone = ["skills/feature-wave/scripts/fwlive.py", "skills/feature-wave/scripts/fwgate.py", "hooks/wave-spawn-guard.py",
                "fw.cmd", "feature-wave-profiles/demo/profile.json"]
        kept = ["skills/feature-wave/.qa/keep.txt", "skills/feature-wave/.git/HEAD", "skills/feature-wave/my-notes.md",
                "skills/acceptance-testing/node_modules/x/i.js", "hooks/mine.py", "runtime/py/python.exe", "packs/demo/README.md"]
        check("4.x files moved; your notes, .git, .qa, node_modules, runtime and packs kept",
              all(not (t / g).exists() for g in gone) and all((t / k).exists() for k in kept)
              and "left in place, not from Feature Wave: skills/feature-wave/my-notes.md" in out,
              "\n".join(f"{p}: {(t / p).exists()}" for p in gone + kept) + out)
        code, out = run(SOLO, t, "restore")
        check("restore after the upgrade returns the exact 4.x state", code == 0 and tree(t) == pre, out)

        t = tmp / "keep-legacy"
        t.mkdir()
        legacy_4x(t)
        code, out = run(SOLO, t, "--keep-legacy")
        s = json.loads((t / "settings.json").read_text())
        cmds = " ".join(h["command"] for g in s["hooks"].values() for x in g for h in x["hooks"])
        check("--keep-legacy keeps 4.x hooks AND the scripts they call",
              code == 0 and "fwgate.py" in cmds and (t / "skills/feature-wave/scripts/fwgate.py").exists()
              and (t / "hooks/wave-spawn-guard.py").exists(), out)

        # --- upgrade within 5.x
        t = tmp / "edits"
        run(SOLO, t)
        st = json.loads((t / "feature-wave-version.json").read_text())
        st["files"]["skills/feature-wave/obsolete.md"] = "0" * 64
        (t / "skills/feature-wave/obsolete.md").write_text("from an older 5.x")
        (t / "feature-wave-version.json").write_text(json.dumps(st))
        (t / "skills/feature-wave/front.md").write_text("my edit")
        code, out = run(SOLO, t)
        check("upgrade removes files the new version no longer ships", not (t / "skills/feature-wave/obsolete.md").exists(), out)
        check("upgrade reports a hand-edited skill file", "you edited skills/feature-wave/front.md" in out, out)
        md = (t / "CLAUDE.md").read_text()
        (t / "CLAUDE.md").write_text(md.replace("- Report in the conversation", "- My own line\n- Report in the conversation"))
        pre = tree(t)
        code, out = run(SOLO, t)
        check("hand-edited block: refused, nothing changed", code == 2 and "edited by hand" in out and tree(t) == pre, out)
        code, out = run(SOLO, t, "--force")
        check("--force replaces a hand-edited block", code == 0 and "My own line" not in (t / "CLAUDE.md").read_text(), out)
        st = json.loads((t / "feature-wave-version.json").read_text())
        st["version"] = "9.0.0"
        (t / "feature-wave-version.json").write_text(json.dumps(st))
        pre = tree(t)
        code, out = run(SOLO, t)
        check("downgrade refused without --force", code == 2 and "newer than this package" in out and tree(t) == pre, out)
        st["files"]["../outside.txt"] = "0" * 64
        (t / "feature-wave-version.json").write_text(json.dumps(st))
        code, out = run(SOLO, t, "--force")
        check("a manifest path outside the target is refused", code == 2 and "unsafe path" in out, out)

        t = tmp / "broken"
        t.mkdir()
        (t / "CLAUDE.md").write_text("x\n<!-- feature-wave:start version=5 -->\nno end\n")
        pre = tree(t)
        code, out = run(SOLO, t)
        check("broken markers: refused, nothing written", code == 2 and "broken" in out and tree(t) == pre, out)

        # --- editions
        t = tmp / "edition"
        run(SOLO, t)
        pre = tree(t)
        code, out = run(ENT, t)
        check("other edition refused without --force", code == 2 and tree(t) == pre, out)
        code, out = run(ENT, t, "--force")
        st = json.loads((t / "feature-wave-version.json").read_text())
        extra = [r for r in tree(t) if r.startswith(("skills/", "agents/")) and r not in st["files"]]
        solo_only = [r for r in pre if r.startswith("skills/") and r not in st["files"]]
        check("--force switches edition and drops solo-only files", code == 0 and st["edition"] == "enterprise"
              and not extra and solo_only and "enterprise edition" in (t / "CLAUDE.md").read_text(), out + str(extra))
        check("enterprise prints the CLAUDE.md snippet text, not a cache path",
              "FEATURE_WAVE_ENTERPRISE_START" in out and "Roles: PO:" in out and "paste the block below" in out, out)

        # --- uninstall / restore
        t = tmp / "uninstall"
        t.mkdir()
        (t / "CLAUDE.md").write_text("mine\n")
        (t / "packs/p").mkdir(parents=True)
        (t / "packs/p/a.md").write_text("pack")
        first = tree(t)
        run(SOLO, t)
        pre = tree(t)
        code, out = run(SOLO, t, "uninstall")
        check("uninstall leaves exactly what was there before install", code == 0 and tree(t) == first, out)
        code, out = run(SOLO, t, "restore")
        check("restore undoes uninstall exactly", code == 0 and tree(t) == pre, out)

        # --- skills deleted by hand: no hook breaks, check reports it, uninstall still cleans everything
        t = tmp / "deleted-by-hand"
        t.mkdir()
        (t / "CLAUDE.md").write_text("mine\n")
        (t / "settings.json").write_text(json.dumps({"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "echo mine"}]}]}}))
        first = tree(t)
        run(SOLO, t)
        check("5.x writes no hook into settings.json", not (t / "hooks").exists() and (t / "settings.json").read_bytes() == json.dumps(
            {"hooks": {"PreToolUse": [{"matcher": "Bash", "hooks": [{"type": "command", "command": "echo mine"}]}]}}).encode())
        shutil.rmtree(t / "skills/feature-wave")
        shutil.rmtree(t / "skills/task-brief")
        cmds = [m for f in t.rglob("*.md") for m in re.findall(r"^\s+command: '(.+)'$", f.read_text(encoding="utf-8").split("\n---", 1)[0], re.M)]
        left = [subprocess.run(["sh", "-c", c], input="{}", capture_output=True, text=True, env={**os.environ, "CLAUDE_CONFIG_DIR": str(t)}) for c in set(cmds)]
        check("the hooks in the agent files pass in silence once the skill folder is gone",
              len(cmds) >= 11 and all(r.returncode == 0 and not r.stdout + r.stderr for r in left), [str(r) for r in left])
        code, out = run(SOLO, t, "check")
        check("check fails and names the missing skill files", code == 1 and "missing" in out and "skills/" in out, out)
        code, out = run(SOLO, t, "uninstall")
        check("uninstall after a manual delete leaves exactly what was there before install", code == 0 and tree(t) == first, out)

        # --- 4.x hooks whose files were deleted by hand are removed from settings, the user's hook stays
        t = tmp / "legacy-deleted"
        t.mkdir()
        legacy_4x(t)
        shutil.rmtree(t / "skills/feature-wave")
        (t / "hooks/wave-spawn-guard.py").unlink()
        code, out = run(SOLO, t)
        cmds = json.dumps(json.loads((t / "settings.json").read_text(encoding="utf-8-sig")).get("hooks", {}))
        check("stale 4.x hooks to deleted files are removed; the user's hooks stay",
              code == 0 and "fwgate" not in cmds and "wave-spawn-guard" not in cmds and "echo mine" in cmds, out[-600:] + cmds)

        # --- real failure inside the transaction
        t = tmp / "rollback"
        t.mkdir()
        legacy_4x(t)
        pre = tree(t)
        code, out = run(SOLO, t, env={"FW_TEST_FAIL_AFTER_WRITE": "1"})
        stray = [p for p in t.rglob("*.fw-tmp")]
        check("failure after every write rolls back to the exact tree, no temp files",
              code == 1 and "Rolled back" in out and tree(t) == pre and not stray, out[-600:])
        code, out = run(SOLO, t, "restore")
        check("restore ignores the rolled-back run", code == 2 and "No committed" in out and tree(t) == pre, out)

        # --- symlinked CLAUDE.md (dotfiles)
        t = tmp / "symlink"
        t.mkdir()
        dot = tmp / "dotfiles-CLAUDE.md"
        dot.write_text("dotfiles\n")
        try:
            os.symlink(dot, t / "CLAUDE.md")
        except OSError:
            print("SKIP symlinked CLAUDE.md (symlinks need admin rights here)")
        else:
            run(SOLO, t)
            check("symlinked CLAUDE.md stays a link; the block lands in the linked file",
                  (t / "CLAUDE.md").is_symlink() and "feature-wave:start" in dot.read_text())
            run(SOLO, t, "uninstall")
            check("uninstall through the link restores the linked file", (t / "CLAUDE.md").is_symlink() and dot.read_text() == "dotfiles\n",
                  dot.read_text())

    print(f"\n{'ALL PASS' if not fails else f'{len(fails)} FAILED'}")
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
