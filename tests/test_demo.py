import io
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import demo  # noqa: E402


class DemoOutputTests(unittest.TestCase):
    def setUp(self):
        buffer = io.StringIO()
        demo.main(buffer)
        self.text = buffer.getvalue()

    def test_prints_each_fixture_with_its_verdict(self):
        for fixture, verdict in [
            ("no_concern_clean", "no concern"),
            ("watch_gst_gap", "watch"),
            ("concern_two_signals", "concern"),
            ("insufficient_missing_month", "insufficient evidence"),
        ]:
            with self.subTest(fixture=fixture):
                self.assertIn(f"FIXTURE: {fixture}", self.text)
                self.assertIn(f"verdict: {verdict}", self.text)

    def test_concern_case_shows_labelled_test_reply_and_output(self):
        self.assertIn("TEST REPLY", self.text)
        self.assertIn("not a live model", self.text)
        self.assertIn("reasons", self.text)
        self.assertIn("narrative", self.text)

    def test_bad_reply_case_shows_rule_retry_failure_and_log_line(self):
        self.assertIn("rejected by rule: reason_cites_no_evidence", self.text)
        self.assertIn("analysis failed", self.text)
        bad_section = self.text.split("3. REJECTED REPLY")[1].split("4. RETRY THEN VALID")[0]
        log_lines = [line for line in bad_section.splitlines() if line.startswith('{"attempt"')]
        self.assertEqual(len(log_lines), 2)
        records = [json.loads(line) for line in log_lines]
        self.assertEqual([r["attempt"] for r in records], [1, 2])
        self.assertTrue(all(r["rule"] == "reason_cites_no_evidence" for r in records))


class RetryThenValidTests(unittest.TestCase):
    def setUp(self):
        buffer = io.StringIO()
        demo.main(buffer)
        self.text = buffer.getvalue()
        self.section = self.text.split("4. RETRY THEN VALID")[1]

    def test_section_shows_a_rejected_first_reply_and_a_valid_second_reply(self):
        self.assertIn("rejected by rule: reason_cites_no_evidence", self.section)
        self.assertIn("status: complete", self.section)
        self.assertIn("TEST REPLIES", self.section)

    def test_section_logs_exactly_one_line_for_attempt_1(self):
        log_lines = [line for line in self.section.splitlines() if line.startswith('{"attempt"')]
        self.assertEqual([json.loads(line)["attempt"] for line in log_lines], [1])


if __name__ == "__main__":
    unittest.main()
