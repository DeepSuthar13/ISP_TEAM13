import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from loanguard import analysis, verdict  # noqa: E402

FIXTURES = ROOT / "tests" / "fixtures"
CONFIG = verdict.load_config(ROOT / "config" / "thresholds.json")


class FakeModel:
    def __init__(self, replies):
        self.replies = list(replies)
        self.prompts = []

    def __call__(self, prompt):
        self.prompts.append(prompt)
        return self.replies.pop(0)


class SkipRuleTests(unittest.TestCase):
    def test_no_concern_and_insufficient_evidence_never_call_the_model(self):
        for name in ("no_concern_clean.json", "insufficient_missing_month.json"):
            with self.subTest(fixture=name):
                borrower = verdict.load_borrower(FIXTURES / name)
                if name == "no_concern_clean.json":
                    borrower["missing_months_from_data_agent"] = ["2026-06"]
                fake = FakeModel([])
                result = analysis.analyze(borrower, CONFIG, fake)
                self.assertEqual(fake.prompts, [])
                self.assertEqual(result["reasons"], [])
                self.assertEqual(result["narrative"], "")


def valid_watch_reply(borrower):
    row_id = next(r["id"] for r in borrower["evidence_rows"]
                  if r["source"] == "gstr3b" and r["month"] == "2026-12")
    return json.dumps({
        "signals": ["gst_bank_gap"],
        "reasons": [{"reason": "client payment delay",
                     "signals": ["gst_bank_gap"], "evidence_ids": [row_id]}],
        "narrative": "GST sales exceeded bank credits by 20.0 percent over the last three months.",
    })


class ModelCallTests(unittest.TestCase):
    def test_watch_borrower_calls_the_model_once_with_borrower_input(self):
        borrower = verdict.load_borrower(FIXTURES / "watch_gst_gap.json")
        fake = FakeModel([valid_watch_reply(borrower)])
        result = analysis.analyze(borrower, CONFIG, fake)
        self.assertEqual(len(fake.prompts), 1)
        self.assertIn(borrower["borrower_id"], fake.prompts[0])
        self.assertEqual(result["verdict"], "watch")


class ValidReplyTests(unittest.TestCase):
    def test_valid_reply_is_accepted_with_status_complete(self):
        borrower = verdict.load_borrower(FIXTURES / "watch_gst_gap.json")
        fake = FakeModel([valid_watch_reply(borrower)])
        result = analysis.analyze(borrower, CONFIG, fake)
        self.assertEqual(result["status"], "complete")
        self.assertEqual(result["signals"], ["gst_bank_gap"])
        self.assertEqual(len(result["reasons"]), 1)
        self.assertIn("20.0", result["narrative"])


BAD_REPLIES = json.loads((ROOT / "tests" / "bad_replies" / "analysis_bad_replies.json").read_text())


def valid_concern_reply(borrower):
    late_id = next(r["id"] for r in borrower["evidence_rows"]
                   if r["source"] == "gstr3b" and r["month"] == "2026-12")
    gap = ["gst_bank_gap", "late_gst_filings"]
    return json.dumps({
        "signals": gap,
        "reasons": [{"reason": "client payment delay", "signals": gap, "evidence_ids": [late_id]}],
        "narrative": "GST sales exceeded bank credits by 20.0 percent over the last three months, and one GST return was filed late.",
    })


class RejectionRuleTests(unittest.TestCase):
    def test_each_bad_reply_is_rejected_and_the_retry_names_its_rule(self):
        borrower = verdict.load_borrower(FIXTURES / "concern_two_signals.json")
        valid = valid_concern_reply(borrower)
        for case in BAD_REPLIES:
            with self.subTest(rule=case["rule"]):
                bad = case["reply_raw"] if "reply_raw" in case else json.dumps(case["reply"])
                fake = FakeModel([bad, valid])
                result = analysis.analyze(borrower, CONFIG, fake)
                self.assertEqual(len(fake.prompts), 2, "a rejected reply must trigger one retry")
                self.assertIn(case["rule"], fake.prompts[1])
                self.assertEqual(result["status"], "complete")


class AnalysisFailedStatusTests(unittest.TestCase):
    def test_two_rejected_replies_give_status_analysis_failed(self):
        borrower = verdict.load_borrower(FIXTURES / "concern_two_signals.json")
        fake = FakeModel(["not json", "still not json"])
        result = analysis.analyze(borrower, CONFIG, fake)
        self.assertEqual(result["status"], "analysis failed")


class FailedResultContentTests(unittest.TestCase):
    def test_failed_result_keeps_verdict_and_flags_but_no_reasons_or_narrative(self):
        borrower = verdict.load_borrower(FIXTURES / "concern_two_signals.json")
        expected = verdict.evaluate(borrower, CONFIG)
        fake = FakeModel(["not json", "still not json"])
        result = analysis.analyze(borrower, CONFIG, fake)
        self.assertEqual(result["status"], "analysis failed")
        self.assertEqual(result["verdict"], expected["verdict"])
        self.assertEqual(result["flagged"], expected["flagged"])
        self.assertEqual(result["reasons"], [])
        self.assertEqual(result["narrative"], "")


class FailureLogTests(unittest.TestCase):
    def test_each_saved_bad_reply_logs_one_json_line_naming_its_rule(self):
        borrower = verdict.load_borrower(FIXTURES / "concern_two_signals.json")
        valid = valid_concern_reply(borrower)
        for case in BAD_REPLIES:
            with self.subTest(rule=case["rule"]):
                bad = case["reply_raw"] if "reply_raw" in case else json.dumps(case["reply"])
                lines = []
                analysis.analyze(borrower, CONFIG, FakeModel([bad, valid]), log_line=lines.append)
                self.assertEqual(len(lines), 1)
                record = json.loads(lines[0])
                self.assertEqual(record["rule"], case["rule"])
                self.assertEqual(record["borrower_id"], borrower["borrower_id"])
                self.assertEqual(record["attempt"], 1)

    def test_two_rejections_log_two_lines_with_attempt_numbers(self):
        borrower = verdict.load_borrower(FIXTURES / "concern_two_signals.json")
        lines = []
        analysis.analyze(borrower, CONFIG, FakeModel(["not json", "still not json"]),
                         log_line=lines.append)
        records = [json.loads(line) for line in lines]
        self.assertEqual([r["attempt"] for r in records], [1, 2])
        self.assertEqual({r["rule"] for r in records}, {"unparseable_output"})
        self.assertTrue(all("\n" not in line for line in lines))


class SecondRejectionTests(unittest.TestCase):
    def test_second_rejection_gives_analysis_failed_and_no_rejected_content(self):
        borrower = verdict.load_borrower(FIXTURES / "concern_two_signals.json")
        marker = "SECRET-REJECTED-TEXT"
        bad = json.dumps({"signals": ["gst_bank_gap", "late_gst_filings"],
                          "reasons": [{"reason": marker, "signals": ["gst_bank_gap"],
                                       "evidence_ids": []}],
                          "narrative": marker})
        fake = FakeModel([bad, bad])
        result = analysis.analyze(borrower, CONFIG, fake)
        self.assertNotEqual(result["status"], "complete")
        self.assertEqual(result["reasons"], [])
        self.assertEqual(result["narrative"], "")
        self.assertNotIn(marker, json.dumps(result))

    def test_a_rejected_second_reply_does_not_trigger_a_third_call(self):
        borrower = verdict.load_borrower(FIXTURES / "concern_two_signals.json")
        fake = FakeModel(["not json", "still not json", "a third reply"])
        analysis.analyze(borrower, CONFIG, fake)
        self.assertEqual(len(fake.prompts), 2)
        self.assertEqual(len(fake.replies), 1, "the third reply must never be requested")


class FileLogWriterTests(unittest.TestCase):
    def test_writer_appends_one_json_line_per_call_to_the_log_file(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            log_path = Path(tmp) / "logs" / "analysis_failures.jsonl"
            writer = analysis.make_file_writer(log_path)
            writer('{"attempt": 1, "borrower_id": "B-002", "rule": "unparseable_output"}')
            writer('{"attempt": 2, "borrower_id": "B-002", "rule": "unparseable_output"}')
            lines = log_path.read_text().splitlines()
            self.assertEqual([json.loads(line)["attempt"] for line in lines], [1, 2])

    def test_default_log_path_is_logs_analysis_failures_jsonl(self):
        self.assertEqual(analysis.DEFAULT_LOG_PATH, Path("logs") / "analysis_failures.jsonl")


class CleanFixtureSkipTests(unittest.TestCase):
    def test_no_concern_clean_fixture_never_calls_the_model(self):
        borrower = verdict.load_borrower(FIXTURES / "no_concern_clean.json")
        fake = FakeModel([])
        result = analysis.analyze(borrower, CONFIG, fake)
        self.assertEqual(result["verdict"], "no concern")
        self.assertEqual(fake.prompts, [])


if __name__ == "__main__":
    unittest.main()
