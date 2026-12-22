#!/usr/bin/env python3
"""wave-guard.sh, the PreToolUse hook: refuses a script inside a 5.3 wave, lets everything else pass, never breaks a session."""
import json
import os
import re
import subprocess
import tempfile
import unittest
from pathlib import Path

# Test the shipped files: the built solo payload (run tools/build.py first), or FW_SKILL_DIR.
REPO = Path(__file__).resolve().parents[4]
SKILL = Path(os.environ.get("FW_SKILL_DIR") or REPO / "dist/solo/.claude/skills/feature-wave")
GUARD = SKILL / "scripts/wave-guard.sh"
AGENTS = SKILL.parents[1] / "agents"


class Guard(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.R = Path(tmp.name) / "a repo"
        (self.R / ".wave/x").mkdir(parents=True)
        (self.R / ".wave/x/LAYOUT").write_text("2\n")

    def call(self, path, content="x", raw=None):
        body = raw if raw is not None else json.dumps({"hook_event_name": "PreToolUse", "tool_name": "Write",
                                                       "tool_input": {"file_path": str(path), "content": content}}, separators=(",", ":"))
        return subprocess.run(["sh", str(GUARD)], input=body, capture_output=True, text=True)

    def test_script_in_a_wave_is_refused_with_its_place(self):
        for ext in json.loads((SKILL / "layout.json").read_text(encoding="utf-8"))["script_ext"]:
            r = self.call(self.R / f".wave/x/evidence/probe{ext}")
            self.assertEqual(r.returncode, 2, ext)
        self.assertIn(f"{self.R}/.qa/x/probes/", r.stderr)

    def test_everything_else_passes(self):
        (self.R / ".wave/old").mkdir()
        for path in (".wave/x/intent/raw.md", ".wave/x/evidence/shot.png", ".qa/x/probes/me/probe.mjs", "src/app.ts", ".wave/old/probe.mjs",
                     ".wave/x/work/wt/me/src/app.ts", ".wave/x/concept/places/list.js", ".wave/readme.js"):
            r = self.call(self.R / path)
            self.assertEqual((r.returncode, r.stderr), (0, ""), path)

    def test_a_path_inside_the_content_does_not_count(self):
        r = self.call(self.R / ".wave/x/intent/raw.md", content=f'{{"file_path":"{self.R}/.wave/x/probe.mjs"}}')
        self.assertEqual(r.returncode, 0)

    def test_unclear_input_never_blocks(self):
        for raw in ("", "not json", "{}", '{"tool_input":{}}'):
            self.assertEqual(self.call("", raw=raw).returncode, 0)

    def test_windows_path(self):
        body = json.dumps({"tool_input": {"file_path": str(self.R / ".wave/x/probe.mjs").replace("/", "\\")}})
        self.assertEqual(self.call("", raw=body).returncode, 2)

    def test_registered_command_passes_when_the_skill_is_gone(self):
        """The skill folder was deleted by hand: the hook in the agent files must not stop their work."""
        files = [f for f in AGENTS.glob("*.md") if "wave-guard.sh" in f.read_text(encoding="utf-8")]
        self.assertGreaterEqual(len(files), 11)
        for f in files:
            cmd = re.search(r"command: '(.+)'", f.read_text(encoding="utf-8")).group(1)
            r = subprocess.run(["sh", "-c", cmd], input="{}", capture_output=True, text=True, env={"PATH": "/usr/bin:/bin", "HOME": str(self.R)})
            self.assertEqual((r.returncode, r.stderr), (0, ""), f.name)


if __name__ == "__main__":
    unittest.main()
