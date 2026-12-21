"""Run with python3 -I evals/test_living_spec.py. Uses only disposable project folders."""

import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

# Test the shipped CLI: the built solo payload (run tools/build.py first), or FW_SKILL_DIR.
REPO = Path(__file__).resolve().parents[4]
SKILL = Path(os.environ.get("FW_SKILL_DIR") or REPO / "dist/solo/.claude/skills/feature-wave")
CLI = SKILL / "scripts/living-spec.py"
if not CLI.is_file():
    sys.exit(f"Build first: {CLI} is missing (python3 tools/build.py)")
SLUG = "refund-flow"

LIVING = """# Living spec: orders
How the product behaves today in orders.

## Requirements

- orders-1 · When a user opens an order, the system shall show its total.
  - Kịch bản: Cho đơn 100, khi mở đơn, thì thấy tổng 100
  - source: wave first 2026-11-01 (R-1)
- orders-2 · When a user cancels an order, the system shall ask to confirm.
  - Kịch bản: Cho đơn mở, khi bấm Huỷ, thì thấy hộp xác nhận
  - source: wave first 2026-11-01 (R-2)

## Removed

## History

- 2026-11-01 · wave first · base new · added 2, modified 0, removed 0
"""


def spec(domain_line, *rules):
    """spec/spec.md, the behaviour spec written after Gate 2: one `### R-n` section per approved rule."""
    return (
        "# Spec: refund\n"
        "Built from: req.md 000000000000 · prototype.html 000000000000\n"
        f"{domain_line}\n\n"
        "## Quy tắc\n\n" + "\n".join(rules) + "\n## Giữ nguyên\n- K-1 · none\n"
    )


ADD = ("### R-1 · When a user asks for a refund, the system shall show the refundable amount. · nguồn: req.md:3\n"
       "- Kịch bản: Cho đơn 100 đã trả, khi bấm Hoàn tiền, thì thấy số hoàn 100\n- Kiểm: AC-1 · e2e\n")
MOD = ("### R-2 · When a user opens an order, the system shall show its total and refunds. · nguồn: req.md:4 · delta: MODIFIED orders-1\n"
       "- Dữ liệu: refunds · số tiền · nguồn: orders.py:10\n"
       "- Kịch bản: Cho đơn 100 hoàn 20, khi mở đơn, thì thấy tổng 100 và hoàn 20\n")
REM = ("### R-3 · When a user cancels an order, the system shall cancel it at once. · nguồn: req.md:5 · delta: REMOVED orders-2\n"
       "- Kịch bản: Cho đơn mở, khi bấm Huỷ, thì đơn huỷ ngay\n")
OLD_FORM = ("- R-1 · When a user asks for a refund, the system shall show the refundable amount. · nguồn: intent.md:3\n"
            "  - Kịch bản: Cho đơn 100 đã trả, khi bấm Hoàn tiền, thì thấy số hoàn 100\n")


class LivingSpec(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.w = self.root / ".wave" / SLUG
        (self.w / "spec").mkdir(parents=True)
        (self.w / "intent").mkdir()
        (self.w / "LAYOUT").write_text("2\n")
        (self.w / "intent" / "discovery.md").write_text("# Discovery\nPack: none · Help sites searched: none\n")
        self.living = self.root / "docs" / "specs" / "orders" / "spec.md"

    def run_cli(self, *args):
        return subprocess.run([sys.executable, "-I", str(CLI), *args], capture_output=True, text=True, cwd=self.root)

    def seed(self):
        self.living.parent.mkdir(parents=True)
        self.living.write_text(LIVING)
        return self.run_cli("show", "orders", "--root", str(self.root))

    def base(self, shown):
        line = next(l for l in shown.stdout.splitlines() if l.startswith("Write in spec/spec.md: "))
        return line.split(": ", 1)[1]

    def write_spec(self, domain_line, *rules):
        (self.w / "spec" / "spec.md").write_text(spec(domain_line, *rules))

    def test_added_creates_living_spec(self):
        self.write_spec("Domain: orders · base: new", ADD)
        r = self.run_cli("merge", str(self.w))
        self.assertEqual(r.returncode, 0, r.stderr)
        doc = self.living.read_text()
        self.assertIn("- orders-1 · When a user asks for a refund, the system shall show the refundable amount.\n", doc)
        self.assertIn("  - Kịch bản: Cho đơn 100 đã trả, khi bấm Hoàn tiền, thì thấy số hoàn 100", doc)
        self.assertRegex(doc, rf"  - source: wave {SLUG} \d{{4}}-\d\d-\d\d \(R-1\)")
        self.assertNotIn("nguồn", doc)
        self.assertIn("# Living spec: orders", doc)

    def test_only_rule_and_scenarios_enter_the_living_spec(self):
        shown = self.seed()
        self.write_spec(self.base(shown), MOD)
        self.assertEqual(self.run_cli("merge", str(self.w)).returncode, 0)
        doc = self.living.read_text()
        self.assertIn("  - Kịch bản: Cho đơn 100 hoàn 20, khi mở đơn, thì thấy tổng 100 và hoàn 20", doc)
        self.assertNotIn("Dữ liệu", doc)
        self.assertNotIn("Kiểm", doc)

    def test_item_form_still_read(self):
        self.write_spec("Domain: orders · base: new", OLD_FORM)
        self.assertEqual(self.run_cli("merge", str(self.w)).returncode, 0)
        self.assertIn("  - Kịch bản: Cho đơn 100 đã trả", self.living.read_text())

    def test_modified_removed_added(self):
        shown = self.seed()
        self.assertIn(str(self.living), shown.stdout)
        self.assertIn("orders-2 · When a user cancels", shown.stdout)
        self.write_spec(self.base(shown), ADD, MOD, REM)
        r = self.run_cli("merge", str(self.w))
        self.assertEqual(r.returncode, 0, r.stderr)
        doc = self.living.read_text()
        req, removed = doc.split("## Removed")
        self.assertIn("- orders-1 · When a user opens an order, the system shall show its total and refunds.", req)
        self.assertIn("source: wave first 2026-11-01 (R-1)", req)
        self.assertRegex(req, rf"modified: wave {SLUG} \S+ \(R-2\)")
        self.assertNotIn("shall show its total.\n", req)
        self.assertIn("- orders-3 · When a user asks for a refund", req)
        self.assertNotIn("orders-2", req)
        self.assertIn("- orders-2 · When a user cancels an order, the system shall ask to confirm.", removed)
        self.assertRegex(removed, rf"removed: wave {SLUG} \S+ \(R-3\)")
        self.assertIn(f"wave {SLUG} · base", removed)

    def test_idempotent(self):
        self.write_spec(self.base(self.seed()), ADD, MOD)
        self.assertEqual(self.run_cli("merge", str(self.w)).returncode, 0)
        once = self.living.read_text()
        r = self.run_cli("merge", str(self.w))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("already merged", r.stdout)
        self.assertEqual(self.living.read_text(), once)

    def test_dry_run_writes_nothing(self):
        self.write_spec(self.base(self.seed()), ADD)
        r = self.run_cli("merge", str(self.w), "--dry-run")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("would write", r.stdout)
        self.assertEqual(self.living.read_text(), LIVING)

    def test_unknown_id_refused(self):
        bad = MOD.replace("MODIFIED orders-1", "MODIFIED orders-9")
        self.write_spec(self.base(self.seed()), ADD, bad)
        r = self.run_cli("merge", str(self.w))
        self.assertEqual(r.returncode, 1)
        self.assertIn("orders-9", r.stderr)
        self.assertEqual(self.living.read_text(), LIVING)

    def test_stale_fingerprint_refused(self):
        self.write_spec(self.base(self.seed()), ADD)
        self.living.write_text(LIVING.replace("ask to confirm", "ask twice"))
        r = self.run_cli("merge", str(self.w))
        self.assertEqual(r.returncode, 1)
        self.assertIn("changed since this wave read it", r.stderr)
        self.assertNotIn(SLUG, self.living.read_text())

    def test_missing_base_refused_when_living_exists(self):
        self.seed()
        self.write_spec("Domain: orders", ADD)
        r = self.run_cli("merge", str(self.w))
        self.assertEqual(r.returncode, 1)
        self.assertIn("base", r.stderr)

    def test_pack_location(self):
        pack = self.root / "pack"
        pack.mkdir()
        (self.w / "intent" / "discovery.md").write_text(f"# Discovery\nPack: {pack} · Help sites searched: none\n")
        self.write_spec("Domain: orders · base: new", ADD)
        r = self.run_cli("merge", str(self.w))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertTrue((pack / "specs" / "orders" / "spec.md").is_file())
        self.assertFalse(self.living.exists())
        shown = self.run_cli("show", "orders", "--pack", str(pack))
        self.assertIn("orders-1 · When a user asks for a refund", shown.stdout)

    def test_domain_defaults_to_slug(self):
        (self.w / "spec" / "spec.md").write_text(spec("", ADD))
        self.assertEqual(self.run_cli("merge", str(self.w)).returncode, 0)
        self.assertTrue((self.root / "docs" / "specs" / SLUG / "spec.md").is_file())

    def test_layout1_wave(self):
        (self.w / "LAYOUT").unlink()
        (self.w / "req.md").write_text(spec("Domain: orders · base: new", ADD))
        r = self.run_cli("merge", str(self.w))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("layout 1 waves have no living-spec merge", r.stdout)
        self.assertFalse((self.root / "docs").exists())


if __name__ == "__main__":
    unittest.main(verbosity=1)
