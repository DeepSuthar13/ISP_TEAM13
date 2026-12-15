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
        borrower = verdict.load_borrower(FIXTURES / "concern_two_flags.json")
        valid = valid_concern_reply(borrower)
        for case in BAD_REPLIES:
            with self.subTest(rule=case["rule"]):
                bad = case["reply_raw"] if "reply_raw" in case else json.dumps(case["reply"])
                fake = FakeModel([bad, valid])
                result = analysis.analyze(borrower, CONFIG, fake)
                self.assertEqual(len(fake.prompts), 2, "a rejected reply must trigger one retry")
                self.assertIn(case["rule"], fake.prompts[1])
                self.assertEqual(result["status"], "complete")


class SecondRejectionTests(unittest.TestCase):
    def test_second_rejection_gives_not_complete_and_no_rejected_content(self):
        borrower = verdict.load_borrower(FIXTURES / "concern_two_flags.json")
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
        borrower = verdict.load_borrower(FIXTURES / "concern_two_flags.json")
        fake = FakeModel(["not json", "still not json", "a third reply"])
        analysis.analyze(borrower, CONFIG, fake)
        self.assertEqual(len(fake.prompts), 2)
        self.assertEqual(len(fake.replies), 1, "the third reply must never be requested")


if __name__ == "__main__":
    unittest.main()
