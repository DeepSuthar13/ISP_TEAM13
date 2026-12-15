import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from loanguard import verdict  # noqa: E402

FIXTURES = ROOT / "tests" / "fixtures"


class EvidenceIdTests(unittest.TestCase):
    def test_every_evidence_row_has_a_stable_code_assigned_id(self):
        path = FIXTURES / "concern_two_signals.json"
        first = verdict.load_borrower(path)
        second = verdict.load_borrower(path)

        ids = [row["id"] for row in first["evidence_rows"]]
        self.assertTrue(all(ids), "every row needs an id")
        self.assertEqual(len(ids), len(set(ids)), "ids must be unique")
        self.assertEqual(ids, [row["id"] for row in second["evidence_rows"]],
                         "ids must be stable across loads")


CONFIG = ROOT / "config" / "thresholds.json"

EXPECTED = {
    "no_concern_clean.json": "no concern",
    "watch_gst_gap.json": "watch",
    "concern_two_signals.json": "concern",
    "insufficient_missing_month.json": "insufficient evidence",
}


class FixtureVerdictTests(unittest.TestCase):
    def test_each_fixture_gives_its_expected_verdict(self):
        for name, expected in EXPECTED.items():
            with self.subTest(fixture=name):
                borrower = verdict.load_borrower(FIXTURES / name)
                result = verdict.evaluate(borrower, verdict.load_config(CONFIG))
                self.assertEqual(result["verdict"], expected)


class DataAgentMissingMonthTests(unittest.TestCase):
    def test_missing_months_from_data_agent_give_insufficient_evidence(self):
        borrower = verdict.load_borrower(FIXTURES / "no_concern_clean.json")
        borrower["missing_months_from_data_agent"] = ["2026-06"]
        result = verdict.evaluate(borrower, verdict.load_config(CONFIG))
        self.assertEqual(result["verdict"], "insufficient evidence")
        self.assertEqual(result["flagged"], [])


class RuleTests(unittest.TestCase):
    def setUp(self):
        self.config = verdict.load_config(CONFIG)

    def test_three_signals_still_give_concern(self):
        borrower = verdict.load_borrower(FIXTURES / "concern_two_signals.json")
        for row in borrower["evidence_rows"]:
            if row["source"] == "bank" and row["month"] == "2026-12":
                row["bounced_emis"] = 1
        result = verdict.evaluate(borrower, self.config)
        self.assertEqual(len(result["flagged"]), 3)
        self.assertEqual(result["verdict"], "concern")

    def test_flagged_signals_with_a_gap_give_insufficient_evidence(self):
        borrower = verdict.load_borrower(FIXTURES / "insufficient_missing_month.json")
        result = verdict.evaluate(borrower, self.config)
        self.assertTrue(result["flagged"], "fixture must have flagged signals")
        self.assertEqual(result["verdict"], "insufficient evidence")

    def test_every_threshold_is_marked_made_up_not_validated(self):
        self.assertEqual(self.config["status"], "made-up, not validated")
        for name, signal in self.config["signals"].items():
            with self.subTest(signal=name):
                self.assertEqual(signal["note"], "made-up, not validated")

    def test_verdict_module_does_not_load_the_model_module(self):
        import subprocess
        code = "import loanguard.verdict, sys; print('loanguard.model' in sys.modules)"
        out = subprocess.run([sys.executable, "-c", code], cwd=ROOT,
                             capture_output=True, text=True, check=True)
        self.assertEqual(out.stdout.strip(), "False")


class ReportingMonthTests(unittest.TestCase):
    def test_trailing_gap_after_the_last_rows_gives_insufficient_evidence(self):
        borrower = verdict.load_borrower(FIXTURES / "no_concern_clean.json")
        borrower["reporting_month"] = "2027-01"
        result = verdict.evaluate(borrower, verdict.load_config(CONFIG))
        self.assertEqual(result["verdict"], "insufficient evidence")


class WindowConfigTests(unittest.TestCase):
    def test_baseline_length_comes_from_config(self):
        borrower = verdict.load_borrower(FIXTURES / "no_concern_clean.json")
        borrower["evidence_rows"] = [r for r in borrower["evidence_rows"] if r["month"] != "2026-01"]
        config = verdict.load_config(CONFIG)
        self.assertEqual(verdict.evaluate(borrower, config)["verdict"], "insufficient evidence")
        config["baseline_months"] = 6
        self.assertEqual(verdict.evaluate(borrower, config)["verdict"], "no concern")


if __name__ == "__main__":
    unittest.main()
