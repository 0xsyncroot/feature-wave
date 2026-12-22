#!/usr/bin/env python3
"""Install, upgrade, check, uninstall or restore a Feature Wave edition in a Claude Code config directory.

python install.py [install|check|uninstall|restore [STAMP]] [--target DIR] [--dry-run] [--force]
                  [--adopt] [--keep-legacy] [--no-claude-md]

Target: --target, else $CLAUDE_CONFIG_DIR, else ~/.claude. Windows 10/11, macOS and Linux. Python 3.9+, stdlib only.

What it owns, and nothing else:
- the files it copies, listed with their sha256 in <target>/feature-wave-version.json (the manifest);
- one block in <target>/CLAUDE.md between `<!-- feature-wave:start ... -->` and `<!-- feature-wave:end -->`.
  Text outside the block is kept byte for byte. The 4.x block (FEATURE_WAVE_WINDOWS_START/END) is replaced.
- On upgrade from 4.x or 5.0: files those versions shipped (legacy-files.txt), their launchers and their hooks.

A file of yours at a path the package ships (for example agents/code-reviewer.md) stops the install, unless
--adopt: then it is saved, replaced, and put back by uninstall.

Every change is a transaction: each path it overwrites or removes is first saved in
<target>/backups/feature-wave-<UTC stamp>/files/ and logged in journal.jsonl. An error rolls the change back;
`restore` undoes the last committed run (or the run you name). Nothing is deleted outright.
"""
import argparse
import datetime
import fnmatch
import hashlib
import json
import os
import platform
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
PAYLOAD = HERE / ".claude"
VERSION_FILE = "feature-wave-version.json"
SKILL_DIRS = ("skills/feature-wave", "skills/task-brief", "skills/acceptance-testing")
KEEP = {"node_modules", ".qa", "results", ".venv", "__pycache__"}  # local state inside skill dirs, never touched
# 4.x files outside the skill dirs. runtime/ (bundled Windows Python) and feature-wave-tools/ (Playwright) are kept.
LEGACY_PATHS = ("hooks/wave-spawn-guard.py", "fw", "fw.cmd", "fw-python.txt", "feature-wave-profiles")
LEGACY_HOOK_MARKERS = ("skills/feature-wave/scripts/fw", "wave-spawn-guard.py", ".claude/fw.cmd", ".claude/fw ")
SETTINGS = ("settings.json", "settings.local.json")
START_RE = re.compile(r"^<!-- feature-wave:start\b[^\r\n]*-->[ \t]*\r?$", re.M)
END_RE = re.compile(r"^<!-- feature-wave:end -->[ \t]*\r?$", re.M)
LEGACY_START_RE = re.compile(r"^<!-- FEATURE_WAVE_WINDOWS_START -->[ \t]*\r?$", re.M)
LEGACY_END_RE = re.compile(r"^<!-- FEATURE_WAVE_WINDOWS_END -->[ \t]*\r?$", re.M)


class Refused(Exception):
    """A precondition failed. Nothing was written."""


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def fsha(p: Path):
    return sha(p.read_bytes()) if p.is_file() else None


def edition_info():
    words = (HERE / "VERSION").read_text(encoding="utf8").split()
    return words[1], words[2]  # version, edition


def vtuple(v):
    return tuple(int(x) for x in re.findall(r"\d+", str(v or "0"))[:3])


def fold(rel: str) -> str:
    return rel.casefold() if sys.platform in ("win32", "darwin") else rel


def check_rel(target: Path, rel: str) -> str:
    """Reject manifest or journal paths that could point outside the target."""
    pure = rel.replace("\\", "/")
    if not pure or pure.startswith("/") or re.match(r"^[A-Za-z]:", pure) or ".." in pure.split("/"):
        raise Refused(f"unsafe path in the install records: {rel!r}")
    return pure


def legacy_patterns():
    f = HERE / "legacy-files.txt"
    if not f.exists():
        return []
    return [l.strip() for l in f.read_text(encoding="utf8").splitlines() if l.strip() and not l.startswith("#")]


def shipped_before(rel: str, patterns) -> bool:
    return any(fnmatch.fnmatchcase(rel, p) for p in patterns)


# ---------------------------------------------------------------- platform

def platform_info() -> dict:
    info = {"os": sys.platform, "python": sys.executable.replace("\\", "/"), "python_version": platform.python_version()}
    if sys.platform == "win32":
        build = sys.getwindowsversion().build
        info["name"] = f"Windows {'11' if build >= 22000 else '10'} (build {build})"
    elif sys.platform == "darwin":
        info["name"] = f"macOS {platform.mac_ver()[0]}"
    else:
        try:
            info["name"] = platform.freedesktop_os_release().get("PRETTY_NAME", "Linux")
        except (AttributeError, OSError):
            info["name"] = "Linux"
        if "microsoft" in platform.release().lower():
            info["name"] += " (WSL)"
    return info


def windows_checks(target: Path) -> list:
    out, env = [], {}
    try:
        data = json.loads((target / "settings.json").read_text(encoding="utf-8-sig"))
        env = data.get("env", {}) if isinstance(data, dict) else {}
    except (OSError, ValueError):
        pass
    bash = env.get("CLAUDE_CODE_GIT_BASH_PATH") or os.environ.get("CLAUDE_CODE_GIT_BASH_PATH")
    cands = [bash] if bash else [r"C:\Program Files\Git\bin\bash.exe", r"C:\Program Files (x86)\Git\bin\bash.exe"]
    found = next((c for c in cands if c and Path(c).is_file()), None)
    out.append(("ok", f"Git Bash: {found}") if found else
               ("warn", "Git Bash not found. Install Git for Windows; Claude Code runs commands in Git Bash."))
    try:
        import winreg  # noqa: windows only
        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, r"SYSTEM\CurrentControlSet\Control\FileSystem") as k:
            on = winreg.QueryValueEx(k, "LongPathsEnabled")[0] == 1
        out.append(("ok", "Long paths enabled") if on else
                   ("warn", "Long paths are off; Playwright under .qa/node_modules can exceed 260 characters."))
    except OSError:
        out.append(("warn", "Could not read LongPathsEnabled."))
    return out


# ---------------------------------------------------------------- state

def load_state(target: Path) -> dict:
    p = target / VERSION_FILE
    if not p.exists():
        return {}
    try:
        data = json.loads(p.read_text(encoding="utf-8-sig"))
    except ValueError:
        return {"corrupt": True}
    except OSError as e:
        raise Refused(f"cannot read {p}: {e}")
    if not isinstance(data, dict):
        return {"corrupt": True}
    for key in ("files", "preexisting"):
        if not isinstance(data.get(key, {}), dict):
            data[key] = {}
    for rel in list(data.get("files", {})) + list(data.get("preexisting", {})):
        check_rel(target, rel)
    return data


def payload_files() -> dict:
    return {p.relative_to(PAYLOAD).as_posix(): p for p in sorted(PAYLOAD.rglob("*"))
            if p.is_file() and "__pycache__" not in p.parts}


def installed_skill_files(target: Path) -> list:
    out = []
    for top in SKILL_DIRS:
        d = target / top
        if d.is_dir():
            for f in d.rglob("*"):
                if f.is_file() and not (KEEP & set(f.relative_to(target).parts)):
                    out.append(f.relative_to(target).as_posix())
    return sorted(out)


def legacy_present(target: Path) -> list:
    return [rel for rel in LEGACY_PATHS if (target / rel).exists()]


def had_feature_wave(target: Path, state: dict) -> bool:
    return bool(state) or bool(legacy_present(target)) or (target / "skills/feature-wave/SKILL.md").is_file()


# ---------------------------------------------------------------- text files (CLAUDE.md, settings)

def read_text_file(p: Path):
    """Return (text, bom, newline). Text keeps its original line endings."""
    if not p.exists():
        return None, False, "\n"
    try:
        raw = p.read_bytes()
    except OSError as e:
        raise Refused(f"cannot read {p}: {e}")
    bom = raw.startswith(b"\xef\xbb\xbf")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise Refused(f"{p} is not UTF-8. Convert it, or use --no-claude-md.")
    crlf = text.count("\r\n")
    newline = "\r\n" if crlf and crlf >= (text.count("\n") - crlf) else "\n"
    return text, bom, newline


def encode_text(text: str, bom: bool) -> bytes:
    return (b"\xef\xbb\xbf" if bom else b"") + text.encode("utf8")


def find_block(text: str):
    """(kind, start, end, body) of the managed block; end excludes the end marker's newline.
    Raises Refused when markers are broken, so a bad file is never rewritten."""
    found = []
    for kind, sre, ere in (("current", START_RE, END_RE), ("legacy", LEGACY_START_RE, LEGACY_END_RE)):
        starts, ends = list(sre.finditer(text)), list(ere.finditer(text))
        if not starts and not ends:
            continue
        line = lambda m: text.count("\n", 0, m.start()) + 1
        if len(starts) != 1 or len(ends) != 1 or ends[0].start() < starts[0].end():
            where = ", ".join(f"line {line(m)}" for m in starts + ends)
            raise Refused(f"CLAUDE.md has broken Feature Wave markers ({kind}: {where}). "
                          "Fix them by hand, or run with --no-claude-md.")
        s, e = starts[0], ends[0]
        body = text[s.end():e.start()].replace("\r\n", "\n").strip("\n")
        found.append((kind, s.start(), e.end() - (1 if text[e.end() - 1:e.end()] == "\r" else 0), body))
    if len(found) > 1:
        raise Refused("CLAUDE.md has both a 4.x and a 5.x Feature Wave block. Remove one by hand.")
    return found[0] if found else (None, -1, -1, None)


def render_block(version: str, edition: str, info: dict) -> str:
    tpl = (HERE / "claude-block.md").read_text(encoding="utf8").strip("\n")
    py = info["python"] if sys.platform == "win32" else "python3"
    lines = [f"- Python for the skill scripts: `{py}`."]
    if sys.platform == "win32":  # python3 is missing or the Microsoft Store stub on most Windows machines
        lines[0] = (f"- Python for the skill scripts: `{py}`. Where a skill says `python3 -I`, run `{py} -I` "
                    "instead; do not try `python3` first.")
    if sys.platform == "win32":
        lines.append(f"- {info['name'].split(' (')[0]}: Claude Code runs commands in Git Bash. "
                     "Command equivalents: `~/.claude/skills/feature-wave/windows.md`.")
    return tpl.replace("{{version}}", version).replace("{{edition}}", edition).replace("{{platform}}", "\n".join(lines))


def plan_claude_md(target: Path, state: dict, body: str, version: str, edition: str, force: bool):
    """Return (new_bytes or None, note, record)."""
    p = target / "CLAUDE.md"
    text, bom, nl = read_text_file(p)
    old_rec = state.get("claude_md") or {}
    head = (f"<!-- feature-wave:start version={version} edition={edition} · managed by the Feature Wave installer: "
            "edits inside this block are replaced on upgrade; put your own rules outside it -->")
    rec = {"sha": sha(body.encode("utf8")), "created": old_rec.get("created", False), "sep": old_rec.get("sep")}
    if text is None:
        nl = "\r\n" if sys.platform == "win32" else "\n"
        block = nl.join([head, *body.split("\n"), "<!-- feature-wave:end -->"])
        return encode_text(block + nl, False), "created with the managed block", {**rec, "created": True, "sep": ""}
    block = nl.join([head, *body.split("\n"), "<!-- feature-wave:end -->"])
    kind, s, e, old_body = find_block(text)
    if kind is None:
        sep = "" if not text or text.endswith(nl + nl) else (nl if text.endswith(("\n", "\r\n")) else nl + nl)
        return encode_text(text + sep + block + nl, bom), "managed block appended at the end", {**rec, "sep": sep}
    if kind == "current" and old_body == body:
        return None, "managed block is current", {**rec, **{k: v for k, v in old_rec.items() if k in ("created", "sep")}}
    if kind == "current" and old_rec.get("sha") and sha(old_body.encode("utf8")) != old_rec["sha"] and not force:
        raise Refused("The Feature Wave block in CLAUDE.md was edited by hand. Move your lines outside the block, "
                      "or run again with --force (the edited block is saved in the backup).")
    note = "4.x block replaced" if kind == "legacy" else "managed block updated"
    return encode_text(text[:s] + block + text[e:], bom), note, rec


def remove_claude_md_block(target: Path, rec: dict):
    """Return (bytes, delete_file) or None when there is no block."""
    text, bom, nl = read_text_file(target / "CLAUDE.md")
    if text is None:
        return None
    kind, s, e, _ = find_block(text)
    if kind is None:
        return None
    before, after = text[:s], text[e:]
    for ending in ("\r\n", "\n"):
        if after.startswith(ending):
            after = after[len(ending):]
            break
    sep = rec.get("sep")
    if sep and before.endswith(sep):
        before = before[:-len(sep)]
    rest = before + after
    return encode_text(rest, bom), bool(rec.get("created")) and not rest.strip()


def plan_settings(target: Path, removed: set, keep_legacy: bool) -> dict:
    """{name: (bytes, n_hooks_removed)} for settings files whose hooks point at Feature Wave 4.x or at removed files."""
    out = {}
    if keep_legacy:
        return out
    for name in SETTINGS:
        p = target / name
        if not p.exists():
            continue
        text, bom, nl = read_text_file(p)
        try:
            data = json.loads(text)
        except ValueError:
            raise Refused(f"{p} is not valid JSON. Fix it first; the installer will not rewrite it.")
        if not isinstance(data, dict) or not isinstance(data.get("hooks", {}), dict):
            continue
        hooks, n = data.get("hooks", {}), 0
        paths = [r for r in removed if "/" in r]  # bare names like `fw` would match unrelated commands

        def stale(h):
            cmd = str(h.get("command", "")).replace("\\", "/") + " " if isinstance(h, dict) else ""
            return any(m in cmd for m in LEGACY_HOOK_MARKERS) or any(r in cmd for r in paths)
        for ev in list(hooks):
            if not isinstance(hooks[ev], list):
                continue
            groups = []
            for g in hooks[ev]:
                if not isinstance(g, dict) or not isinstance(g.get("hooks"), list):
                    groups.append(g)
                    continue
                keep = [h for h in g["hooks"] if not stale(h)]
                n += len(g["hooks"]) - len(keep)
                if keep:
                    groups.append({**g, "hooks": keep})
            if groups:
                hooks[ev] = groups
            else:
                del hooks[ev]
        if not n:
            continue
        if not hooks:
            data.pop("hooks", None)
        m = re.search(r"\n([ \t]+)\S", text)
        indent = m.group(1) if m else 2
        out[name] = (encode_text(json.dumps(data, indent=indent, ensure_ascii=False).replace("\n", nl) + nl, bom), n)
    return out


# ---------------------------------------------------------------- transaction

def retry(fn, *args):
    """Windows: antivirus and indexers hold files for a moment. Retry briefly on PermissionError."""
    for i in range(5):
        try:
            return fn(*args)
        except PermissionError:
            if sys.platform != "win32" or i == 4:
                raise
            time.sleep(0.2 * (i + 1))


def new_stamp() -> str:
    now = datetime.datetime.now(datetime.timezone.utc)
    return now.strftime("%Y%m%dT%H%M%S") + f"{now.microsecond // 1000:03d}Z"


class Tx:
    """Saves every path before its first change; rollback() and `restore` put them back."""

    def __init__(self, target: Path, command: str):
        self.target = target
        self.stamp = new_stamp()
        self.dir = target / "backups" / f"feature-wave-{self.stamp}"
        self.dir.mkdir(parents=True)
        self.journal = self.dir / "journal.jsonl"
        self.seen = {}
        self._log({"op": "begin", "command": command, "time": self.stamp})

    def _log(self, rec):
        with self.journal.open("a", encoding="utf8") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            f.flush()

    def _save(self, rel: str):
        if rel in self.seen:
            return
        p = self.target / rel
        rec = {"rel": rel}
        if p.is_symlink():
            rec["link"] = os.readlink(p)
        if p.is_file():
            dst = self.dir / "files" / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            retry(shutil.copy2, p, dst)
            rec["op"] = "saved"
        else:
            rec["op"] = "created"
        self.seen[rel] = rec
        self._log(rec)

    def _put(self, p: Path, writer):
        """Write via a temp file next to the real file (through a symlink, so dotfile links keep working)."""
        real = p.resolve() if p.is_symlink() else p
        real.parent.mkdir(parents=True, exist_ok=True)
        tmp = real.with_name(real.name + ".fw-tmp")
        try:
            writer(tmp)
            retry(os.replace, tmp, real)
        finally:
            if tmp.is_file():
                tmp.unlink()

    def write(self, rel: str, data: bytes):
        self._save(rel)
        self._put(self.target / rel, lambda t: t.write_bytes(data))

    def copy(self, rel: str, src: Path):
        self._save(rel)
        self._put(self.target / rel, lambda t: shutil.copy2(src, t))

    def remove(self, rel: str):
        p = self.target / rel
        if not (p.is_file() or p.is_symlink()):
            return
        self._save(rel)
        retry(p.unlink)
        prune(p.parent, self.target)

    def rollback(self) -> list:
        failed = []
        for rel, rec in reversed(list(self.seen.items())):
            try:
                put_back(self.target, self.dir, rec)
            except OSError as e:
                failed.append(f"{rel}: {e}")
        self._log({"op": "rolled-back", "failed": failed})
        return failed

    def commit(self, summary: dict):
        self._log({"op": "commit", **summary})


def put_back(target: Path, bdir: Path, rec: dict):
    p = target / rec["rel"]
    if rec["op"] == "created":
        if p.is_file() or p.is_symlink():
            retry(p.unlink)
            prune(p.parent, target)
        return
    if rec.get("link") and not p.is_symlink():
        if p.exists():
            retry(p.unlink)
        p.parent.mkdir(parents=True, exist_ok=True)
        os.symlink(rec["link"], p)
    real = p.resolve() if p.is_symlink() else p
    real.parent.mkdir(parents=True, exist_ok=True)
    retry(shutil.copy2, bdir / "files" / rec["rel"], real)


def prune(d: Path, root: Path):
    while d != root and d.is_dir() and not any(d.iterdir()):
        d.rmdir()
        d = d.parent


def run_tx(target: Path, command: str, steps, summary: dict):
    """Apply steps(tx) as one transaction. Returns the Tx, or None after a rollback."""
    tx = Tx(target, command)
    try:
        steps(tx)
    except BaseException as e:
        failed = tx.rollback()
        print(f"FAILED: {e}", file=sys.stderr)
        if failed:
            print("Rollback could not put back:\n  " + "\n  ".join(failed)
                  + f"\nClose Claude Code and run: npx feature-wave restore {tx.stamp}", file=sys.stderr)
        else:
            print("Rolled back. Nothing changed.", file=sys.stderr)
        return None
    tx.commit(summary)
    return tx


# ---------------------------------------------------------------- install / upgrade

def plan_install(target: Path, a) -> dict:
    version, edition = edition_info()
    state = load_state(target)
    if state.get("corrupt"):
        raise Refused(f"{target / VERSION_FILE} is not valid JSON. Move it away and run again.")
    old_v, old_ed = state.get("version"), state.get("edition")
    if old_v and vtuple(old_v) > vtuple(version) and not a.force:
        raise Refused(f"{target} has Feature Wave {old_v}, newer than this package ({version}). "
                      "Run `npx feature-wave@latest`, or use --force to downgrade.")
    if old_ed and old_ed != edition and not a.force:
        raise Refused(f"{target} has the {old_ed} edition. Installing {edition} over it changes every gate rule; "
                      "use --force to replace it.")
    files, manifest = payload_files(), state.get("files") or {}
    prior = had_feature_wave(target, state)
    patterns = legacy_patterns()
    pre = dict(state.get("preexisting") or {})
    plan = {"version": version, "edition": edition, "from": old_v, "copy": [], "same": 0, "remove": [],
            "restore_orig": [], "left": [], "modified": [], "conflicts": [], "adopt": [], "warn": [], "files": {}}
    for rel, src in files.items():
        new, cur = fsha(src), fsha(target / rel)
        plan["files"][rel] = new
        if cur == new:
            plan["same"] += 1
            continue
        if cur is not None and rel not in manifest and rel not in pre:
            if not (prior and shipped_before(rel, patterns + list(files))):
                plan["conflicts"].append(rel)  # a file of the user's at a path we ship
                continue
        plan["copy"].append((rel, src, "new" if cur is None else "update"))
        if cur and manifest.get(rel) and cur != manifest[rel]:
            plan["modified"].append(rel)
    if plan["conflicts"]:
        if not a.adopt:
            raise Refused("These files are yours, not Feature Wave's, and the package ships the same paths:\n  "
                          + "\n  ".join(plan["conflicts"])
                          + "\nRename them, or run with --adopt (they are saved, replaced, and put back by uninstall).")
        plan["adopt"] = plan["conflicts"]
        plan["copy"] += [(r, files[r], "adopt") for r in plan["conflicts"]]
    shipped_fold = {fold(r) for r in files}
    for rel in manifest:
        if rel in files or fold(rel) in shipped_fold or not (target / rel).is_file():
            continue  # still shipped (case-only renames included) or already gone
        if rel in pre:
            plan["restore_orig"].append((rel, pre[rel]))
        else:
            plan["remove"].append((rel, "no longer shipped"))
    if not manifest and prior and not a.keep_legacy:
        for rel in installed_skill_files(target):
            if rel in files or fold(rel) in shipped_fold:
                continue
            if shipped_before(rel, patterns):
                plan["remove"].append((rel, "shipped by an older version"))
            else:
                plan["left"].append(rel)
    plan["legacy"] = []
    if not a.keep_legacy:
        for rel in legacy_present(target):
            p = target / rel
            plan["legacy"] += [f.relative_to(target).as_posix() for f in p.rglob("*") if f.is_file()] if p.is_dir() else [rel]
    removed = {r for r, _ in plan["remove"]} | set(plan["legacy"])
    plan["settings"] = plan_settings(target, removed, a.keep_legacy)
    plan["claude_md"], plan["claude_note"], plan["claude_rec"] = None, "skipped (--no-claude-md)", state.get("claude_md")
    if not a.no_claude_md:
        body = render_block(version, edition, platform_info())
        plan["claude_md"], plan["claude_note"], plan["claude_rec"] = plan_claude_md(target, state, body, version, edition, a.force)
    plan["preexisting"] = {r: s for r, s in pre.items() if r in files}
    if old_v and vtuple(old_v) < (5,):
        plan["warn"].append(f"upgrading from {old_v}: files and hooks of 4.x move to the backup (--keep-legacy skips this)")
    return plan


def print_plan(plan: dict, target: Path):
    new = sum(1 for c in plan["copy"] if c[2] == "new")
    print(f"Feature Wave {plan['version']} {plan['edition']}  ->  {target}"
          + (f"  (upgrade from {plan['from']})" if plan["from"] else "  (new install)"))
    print(f"  files: {new} new, {len(plan['copy']) - new} updated, {plan['same']} unchanged, "
          f"{len(plan['remove']) + len(plan['restore_orig'])} removed, {len(plan['legacy'])} 4.x leftovers moved")
    for rel, why in plan["remove"]:
        print(f"  - remove {rel} ({why})")
    for rel, _ in plan["restore_orig"]:
        print(f"  - put back your own {rel}")
    for rel in sorted({"/".join(r.split("/")[:2]) if r.startswith("feature-wave-profiles/") else r for r in plan["legacy"]}):
        print(f"  - move 4.x {rel} to the backup")
    for rel in plan["adopt"]:
        print(f"  - adopt your {rel}: saved to the backup, replaced, put back by uninstall")
    for rel in plan["modified"]:
        print(f"  note: you edited {rel}; your copy goes to the backup")
    for rel in plan["left"]:
        print(f"  note: left in place, not from Feature Wave: {rel}")
    print(f"  CLAUDE.md: {plan['claude_note']}")
    for name, (_, n) in plan["settings"].items():
        print(f"  {name}: {n} Feature Wave 4.x hooks removed")
    for w in plan["warn"]:
        print(f"  note: {w}")


def cmd_install(target: Path, a) -> int:
    plan = plan_install(target, a)
    print_plan(plan, target)
    st = load_state(target)
    if (not plan["copy"] and not plan["remove"] and not plan["restore_orig"] and not plan["legacy"]
            and not plan["settings"] and plan["claude_md"] is None and st.get("files") == plan["files"]
            and st.get("edition") == plan["edition"] and st.get("version") == plan["version"]):
        print("Already up to date. Nothing changed.")
        return 0
    if a.dry_run:
        print("dry run: nothing changed")
        return 0
    target.mkdir(parents=True, exist_ok=True)

    def steps(tx):
        for rel, stamp in plan["restore_orig"]:
            orig = target / "backups" / f"feature-wave-{stamp}" / "files" / rel
            tx.copy(rel, orig) if orig.is_file() else tx.remove(rel)
        for rel, _ in plan["remove"]:  # removals first: a case-only rename must not delete the new file
            tx.remove(rel)
        for rel in plan["legacy"]:
            tx.remove(rel)
        for rel, src, _ in plan["copy"]:
            tx.copy(rel, src)
        for name, (data, _) in plan["settings"].items():
            tx.write(name, data)
        if plan["claude_md"] is not None:
            tx.write("CLAUDE.md", plan["claude_md"])
        pre = {**plan["preexisting"], **{r: tx.stamp for r in plan["adopt"]}}
        state = {"package": "feature-wave", "version": plan["version"], "edition": plan["edition"],
                 "installed": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
                 "platform": platform_info()["name"], "claude_md": plan["claude_rec"], "preexisting": pre,
                 "files": plan["files"]}
        tx.write(VERSION_FILE, (json.dumps(state, indent=1) + "\n").encode("utf8"))
        if os.environ.get("FW_TEST_FAIL_AFTER_WRITE"):  # test hook: prove rollback after every step ran
            raise RuntimeError("test failure after all writes")

    tx = run_tx(target, "install", steps, {"version": plan["version"], "edition": plan["edition"]})
    if tx is None:
        return 1
    print(f"backup: {tx.dir}")
    snippet = HERE / "CLAUDE-snippet.md"
    if snippet.exists():  # print the text: under npx, HERE is a cache folder that npm may clear
        print("\nEnterprise: paste the block below into the product (or organisation) CLAUDE.md and fill in every <...>.")
        print("Same text: https://github.com/0xsyncroot/sdlc-native-wave/blob/main/editions/enterprise/CLAUDE-snippet.md\n")
        print(snippet.read_text(encoding="utf8").strip("\n") + "\n")
    print("Done. Restart Claude Code to load the skills. Undo: npx feature-wave restore. Check: npx feature-wave check")
    return 0


# ---------------------------------------------------------------- uninstall / restore / check

def cmd_uninstall(target: Path, a) -> int:
    state = load_state(target)
    if state.get("corrupt"):
        raise Refused(f"{target / VERSION_FILE} is not valid JSON. Move it away and run again.")
    manifest, pre = state.get("files") or {}, state.get("preexisting") or {}
    if manifest:
        files = [r for r in manifest if (target / r).is_file() and r not in pre]
        left = []
    else:  # no manifest: remove only files identical to what this package ships
        ship = payload_files()
        files = [r for r, src in ship.items() if fsha(target / r) == fsha(src)]
        left = [r for r in ship if (target / r).is_file() and r not in files]
    claude = None if a.no_claude_md else remove_claude_md_block(target, state.get("claude_md") or {})
    print(f"Uninstall Feature Wave from {target}: {len(files)} files, {len(pre)} of yours put back"
          + (", the CLAUDE.md block" if claude else "") + ". Packs, .qa and node_modules stay.")
    for r in left:
        print(f"  note: left in place, differs from this package: {r}")
    if a.dry_run:
        print("dry run: nothing changed")
        return 0

    def steps(tx):
        for r in files:
            tx.remove(r)
        for r, stamp in pre.items():
            orig = target / "backups" / f"feature-wave-{stamp}" / "files" / r
            tx.copy(r, orig) if orig.is_file() else tx.remove(r)
        if claude:
            data, delete = claude
            tx.remove("CLAUDE.md") if delete else tx.write("CLAUDE.md", data)
        tx.remove(VERSION_FILE)

    tx = run_tx(target, "uninstall", steps, {"uninstalled": True})
    if tx is None:
        return 1
    print(f"backup: {tx.dir}  (undo: npx feature-wave restore {tx.stamp})")
    return 0


def read_journal(d: Path) -> list:
    recs = []
    for line in (d / "journal.jsonl").read_text(encoding="utf8", errors="replace").splitlines():
        try:
            recs.append(json.loads(line))
        except ValueError:
            break  # torn last line after a crash
    return recs


def cmd_restore(target: Path, a) -> int:
    root = target / "backups"
    runs = sorted(d for d in root.glob("feature-wave-2*") if (d / "journal.jsonl").is_file()) if root.is_dir() else []
    if a.stamp:
        runs = [d for d in runs if d.name == f"feature-wave-{a.stamp}"]
        if not runs:
            raise Refused(f"No Feature Wave backup {a.stamp} in {root}.")
    else:  # default: the last run that committed and was not rolled back
        ok = lambda recs: any(r.get("op") == "commit" for r in recs) and not any(r.get("op") == "rolled-back" for r in recs)
        runs = [d for d in runs if ok(read_journal(d))]
        if not runs:
            raise Refused(f"No committed Feature Wave run to undo in {root}.")
    src = runs[-1]
    recs = read_journal(src)
    ops = [r for r in recs if r.get("op") in ("saved", "created")]
    for r in ops:
        check_rel(target, r["rel"])
    print(f"Restore {src.name} (before its {recs[0].get('command') if recs else '?'}): {len(ops)} paths -> {target}")
    if a.dry_run:
        print("dry run: nothing changed")
        return 0

    def steps(tx):
        for r in reversed(ops):
            if r["op"] == "created":
                tx.remove(r["rel"])
            else:
                tx._save(r["rel"])
                put_back(target, src, r)

    tx = run_tx(target, f"restore {src.name}", steps, {"restored": src.name})
    if tx is None:
        return 1
    print(f"restored. The state before this restore is in {tx.dir}")
    return 0


def cmd_check(target: Path, a) -> int:
    version, edition = edition_info()
    info = platform_info()
    rows = [("ok", f"Platform: {info['name']}, Python {info['python_version']} ({info['python']})")]
    if sys.platform == "win32":
        rows += windows_checks(target)
    try:
        state = load_state(target)
    except Refused as e:
        state = {"corrupt": True}
        rows.append(("fail", str(e)))
    if not state:
        rows.append(("fail", f"Feature Wave is not installed in {target}"))
    elif state.get("corrupt"):
        rows.append(("fail", f"{VERSION_FILE} is not valid"))
    else:
        v, ed = state.get("version"), state.get("edition")
        same = v == version and ed == edition
        rows.append(("ok" if same else "warn", f"Installed: {v} {ed}" + ("" if same else f"; this package is {version} {edition}")))
        manifest = state.get("files") or {}
        missing = [r for r in manifest if not (target / r).is_file()]
        changed = [r for r in manifest if r not in missing and fsha(target / r) != manifest[r]]
        if not manifest:
            rows.append(("warn", "No file manifest (installed by 5.0.0 or earlier); run install to adopt the files"))
        else:
            rows.append(("fail" if missing else "ok", f"Files: {len(manifest) - len(missing)}/{len(manifest)} present"
                         + (f"; missing e.g. {missing[0]}" if missing else "")))
        if changed:
            rows.append(("warn", f"{len(changed)} files differ from the install, e.g. {changed[0]}"))
    try:
        text, _, _ = read_text_file(target / "CLAUDE.md")
        kind, _, _, body = find_block(text) if text is not None else (None, 0, 0, None)
        rec = (state.get("claude_md") or {}) if isinstance(state, dict) else {}
        if kind == "legacy":
            rows.append(("fail", "CLAUDE.md still has the 4.x block; run install to replace it"))
        elif kind is None:
            rows.append(("warn", "CLAUDE.md has no Feature Wave block; run install"))
        elif rec.get("sha") and sha(body.encode("utf8")) != rec["sha"]:
            rows.append(("warn", "The CLAUDE.md block was edited by hand; install will refuse without --force"))
        else:
            rows.append(("ok", "CLAUDE.md block present"))
    except Refused as e:
        rows.append(("fail", str(e)))
    left = legacy_present(target)
    if left:
        rows.append(("warn", "4.x leftovers: " + ", ".join(left) + " (install moves them to a backup)"))
    if (target / "runtime").is_dir():
        rows.append(("ok", "Kept from 4.x: runtime/ (bundled Python, used when no other Python is found)"))
    try:
        for name, (_, n) in plan_settings(target, set(), False).items():
            rows.append(("fail", f"{name} has {n} Feature Wave 4.x hooks; run install to remove them"))
    except Refused as e:
        rows.append(("fail", str(e)))
    rows.append(claude_code_row(target))
    rows.append(pyyaml_row(target))
    packs = sorted(p.name for p in (target / "packs").iterdir() if p.is_dir()) if (target / "packs").is_dir() else []
    rows.append(("ok", "Product packs: " + (", ".join(packs) if packs else "none")))
    mark = {"ok": "OK  ", "warn": "WARN", "fail": "FAIL"}
    for lvl, msg in rows:
        print(f"{mark[lvl]}  {msg}")
    return 1 if any(l == "fail" for l, _ in rows) else 0


def pyyaml_row(target: Path):
    """acceptance-testing's qa.py needs PyYAML, from this Python or from the skill's own .venv."""
    venv = target / "skills/acceptance-testing/.venv"
    py = venv / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
    if py.exists():
        return ("ok", "PyYAML: acceptance-testing uses its own .venv")
    try:
        import yaml  # noqa: F401
        return ("ok", "PyYAML available for acceptance-testing")
    except ImportError:
        base = Path(sys.executable).as_posix() if os.name == "nt" else "python3"  # no python3 on many Windows machines
        return ("warn", f"PyYAML missing (acceptance-testing needs it). Once: {base} -m venv {venv.as_posix()} && {py.as_posix()} -m pip install pyyaml")


def claude_code_row(target: Path):
    """Compare the local Claude Code with the version this package was last checked against (maintenance trigger)."""
    try:
        m = json.loads((target / "skills/feature-wave/policy.json").read_text(encoding="utf-8")).get("maintenance", {})
    except (OSError, ValueError):
        m = {}
    exe = shutil.which("claude")
    if not exe:
        return ("warn", "Claude Code not found on PATH")
    try:
        out = subprocess.run([exe, "--version"], capture_output=True, text=True, timeout=20).stdout
    except (OSError, subprocess.SubprocessError):
        return ("warn", "Claude Code did not answer --version")
    have = re.search(r"(\d+)\.(\d+)\.(\d+)", out)
    checked = re.search(r"(\d+)\.(\d+)\.(\d+)", m.get("claude_code_checked", ""))
    if not have or not checked:
        return ("ok", f"Claude Code {out.strip()[:40]}")
    h, c = tuple(map(int, have.groups())), tuple(map(int, checked.groups()))
    text = f"Claude Code {have.group(0)} (package checked against {checked.group(0)} on {m.get('checked_on', '?')})"
    if h > c and (h[:2] != c[:2] or h[2] - c[2] >= m.get("recheck_after_releases", 25)):
        return ("warn", text + ": update Feature Wave; if already latest, run the maintenance check: https://github.com/0xsyncroot/sdlc-native-wave/blob/main/MAINTENANCE.md")
    return ("ok", text)


def main() -> int:
    for stream in (sys.stdout, sys.stderr):  # Windows pipes default to cp1252; never die on a printed character
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")
    if sys.version_info < (3, 9):
        print("Feature Wave needs Python 3.9 or newer.", file=sys.stderr)
        return 2
    ap = argparse.ArgumentParser(description="Feature Wave installer")
    ap.add_argument("command", nargs="?", default="install",
                    choices=["install", "upgrade", "check", "doctor", "uninstall", "restore"])
    ap.add_argument("stamp", nargs="?", help="restore: backup stamp (default: the last committed run)")
    ap.add_argument("--target")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--force", action="store_true", help="replace another edition, downgrade, or replace a hand-edited CLAUDE.md block")
    ap.add_argument("--adopt", action="store_true", help="replace your own files at paths the package ships (put back by uninstall)")
    ap.add_argument("--keep-legacy", action="store_true", help="leave 4.x/5.0 leftovers and their hooks in place")
    ap.add_argument("--no-claude-md", action="store_true", help="do not touch CLAUDE.md")
    ap.add_argument("--clean-legacy", action="store_true", help=argparse.SUPPRESS)  # 5.0.0 flag; now the default
    a = ap.parse_args()
    if a.stamp and a.command != "restore":
        ap.error("a stamp is only valid with restore")
    raw = a.target or os.environ.get("CLAUDE_CONFIG_DIR") or str(Path.home() / ".claude")
    target = Path(os.path.expandvars(raw)).expanduser().absolute()
    run = {"install": cmd_install, "upgrade": cmd_install, "check": cmd_check, "doctor": cmd_check,
           "uninstall": cmd_uninstall, "restore": cmd_restore}[a.command]
    try:
        return run(target, a)
    except Refused as e:
        print(f"refused: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
