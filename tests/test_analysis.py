import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from loanguard import analysis  # noqa: E402

FIXTURES = sorted((ROOT / "tests" / "fixtures").glob("*.json"))
BAD_REPLIES = json.loads((ROOT / "tests" / "bad_replies" / "bad_replies.json").read_text(encoding="utf-8"))


def load(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def fixture_by_name(name):
    for path in FIXTURES:
        if load(path)["name"] == name:
            return load(path)
    raise KeyError(name)


class FakeModel:
    """Returns the scripted replies in order; repeats the last one. Fails if called with none left."""

    def __init__(self, replies):
        self.replies = list(replies)
        self.prompts = []

    def __call__(self, prompt):
        self.prompts.append(prompt)
        if not self.replies:
            raise AssertionError("model must not be called for this borrower")
        reply = self.replies.pop(0) if len(self.replies) > 1 else self.replies[0]
        return reply if isinstance(reply, str) else json.dumps(reply)


class AnalysisTests(unittest.TestCase):
    def setUp(self):
        self.config = analysis.load_config()
        self.tmp = tempfile.TemporaryDirectory()
        self.log = Path(self.tmp.name) / "analysis.jsonl"

    def tearDown(self):
        self.tmp.cleanup()

    def run_fixture(self, fx, model):
        return analysis.analyze(fx, self.config, model_fn=model, log_path=self.log)

    def test_fixtures_give_expected_verdict_and_status(self):
        for path in FIXTURES:
            fx = load(path)
            with self.subTest(fixture=fx["name"]):
                replies = [fx["good_reply"]] if "good_reply" in fx else []
                result = self.run_fixture(fx, FakeModel(replies))
                self.assertEqual(result["verdict"], fx["expected_verdict"])
                self.assertEqual(result["status"], fx["expected_status"])
                self.assertEqual(result["model_called"], fx["expected_model_called"])
                self.assertEqual(result["failed_rules"], [])

    def test_good_replies_pass_for_watch_and_concern(self):
        for name in ("watch_gst_gap", "concern_two_flags"):
            fx = fixture_by_name(name)
            with self.subTest(fixture=name):
                result = self.run_fixture(fx, FakeModel([fx["good_reply"]]))
                self.assertEqual(result["status"], "complete")
                self.assertEqual(result["narrative"], fx["good_reply"]["narrative"])

    def test_no_model_call_for_no_concern_and_insufficient_evidence(self):
        for name in ("no_concern_clean", "insufficient_missing_month"):
            fx = fixture_by_name(name)
            with self.subTest(fixture=name):
                result = self.run_fixture(fx, FakeModel([]))  # any call raises
                self.assertFalse(result["model_called"])
                self.assertEqual(result["reasons"], [])
                self.assertEqual(result["narrative"], "")
                self.assertEqual(result["warning_signs"], [])

    def test_bad_replies_fail_after_retry_and_keep_code_results(self):
        for case in BAD_REPLIES:
            with self.subTest(case=case["name"]):
                fx = fixture_by_name(case["fixture"])
                model = FakeModel([case["reply"]])  # same bad reply both attempts
                result = self.run_fixture(fx, model)
                self.assertEqual(result["status"], "analysis failed")
                self.assertEqual(result["failed_rules"], [case["expected_rule"]] * 2)
                self.assertEqual(result["reasons"], [])
                self.assertEqual(result["narrative"], "")
                self.assertEqual(result["verdict"], fx["expected_verdict"])
                self.assertEqual(
                    [w["signal"] for w in result["warning_signs"]],
                    result["flagged_signals"],
                )
                self.assertEqual(len(model.prompts), 2)
                self.assertIn(f"'{case['expected_rule']}'", model.prompts[1])

    def test_failures_are_logged_with_rule_name(self):
        case = BAD_REPLIES[0]
        self.run_fixture(fixture_by_name(case["fixture"]), FakeModel([case["reply"]]))
        lines = [json.loads(line) for line in self.log.read_text(encoding="utf-8").splitlines()]
        self.assertEqual([line["rule"] for line in lines], [case["expected_rule"]] * 2)
        self.assertEqual([line["attempt"] for line in lines], [1, 2])

    def test_retry_recovers_after_one_bad_reply(self):
        fx = fixture_by_name("watch_gst_gap")
        bad = next(c for c in BAD_REPLIES if c["name"] == "verdict_label_in_narrative")["reply"]
        model = FakeModel([bad, fx["good_reply"]])
        result = self.run_fixture(fx, model)
        self.assertEqual(result["status"], "complete")
        self.assertEqual(result["failed_rules"], ["verdict_label_in_narrative"])
        self.assertEqual(result["narrative"], fx["good_reply"]["narrative"])
        self.assertIn("'verdict_label_in_narrative'", model.prompts[1])

    def test_missing_month_window_drives_insufficient_verdict(self):
        fx = fixture_by_name("watch_gst_gap")
        fx["missing_months"] = ["2026-06"]
        self.assertEqual(
            analysis.compute_verdict(fx, analysis.compute_flags(fx, self.config), self.config),
            "insufficient evidence",
        )


if __name__ == "__main__":
    unittest.main()
