"""Demo: fixtures, verdicts, the Analysis agent's output, and one rejected-reply case.

The model replies below are canned TEST REPLIES, not output from a live model.
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from loanguard import analysis, verdict  # noqa: E402

FIXTURES = ROOT / "tests" / "fixtures"
CONFIG = verdict.load_config(ROOT / "config" / "thresholds.json")

FIXTURE_NAMES = [
    "no_concern_clean",
    "watch_gst_gap",
    "concern_two_signals",
    "insufficient_missing_month",
]


class FakeModel:
    """Stands in for the live model. Records the prompts it receives."""

    def __init__(self, replies):
        self.replies = list(replies)
        self.prompts = []

    def __call__(self, prompt):
        self.prompts.append(prompt)
        return self.replies.pop(0)


def _heading(out, title):
    out.write("\n" + "=" * 72 + "\n" + title + "\n" + "=" * 72 + "\n")


def _late_row_id(borrower):
    return next(r["id"] for r in borrower["evidence_rows"]
                if r["source"] == "gstr3b" and r["month"] == "2026-12")


def canned_concern_reply(borrower):
    gap = ["gst_bank_gap", "late_gst_filings"]
    return json.dumps({
        "signals": gap,
        "reasons": [{"reason": "client payment delay", "signals": gap,
                     "evidence_ids": [_late_row_id(borrower)]}],
        "narrative": ("GST sales exceeded bank credits by 20.0 percent over the last "
                      "three months, and one GST return was filed late."),
    }, indent=2)


def canned_bad_reply(borrower):
    gap = ["gst_bank_gap", "late_gst_filings"]
    return json.dumps({
        "signals": gap,
        "reasons": [{"reason": "client payment delay", "signals": gap, "evidence_ids": []}],
        "narrative": "GST sales exceeded bank credits by 20.0 percent over the last three months.",
    })


def _print_fixtures(out):
    _heading(out, "1. FIXTURE VERDICTS (code computes these, no model involved)")
    for name in FIXTURE_NAMES:
        borrower = verdict.load_borrower(FIXTURES / f"{name}.json")
        result = verdict.evaluate(borrower, CONFIG)
        flagged = [f["signal"] for f in result["flagged"]] or ["none"]
        out.write(f"\nFIXTURE: {name}\n")
        out.write(f"  borrower: {borrower['borrower_id']} (reporting month {borrower['reporting_month']})\n")
        out.write(f"  verdict: {result['verdict']}\n")
        out.write(f"  flagged signals: {', '.join(flagged)}\n")


def _print_concern_case(out):
    borrower = verdict.load_borrower(FIXTURES / "concern_two_signals.json")
    code = verdict.evaluate(borrower, CONFIG)
    fake = FakeModel([canned_concern_reply(borrower)])
    result = analysis.analyze(borrower, CONFIG, fake)

    _heading(out, "2. CONCERN CASE: agent input and output (TEST REPLY, not a live model)")
    out.write(f"\nINPUT SUMMARY\n")
    out.write(f"  borrower: {borrower['borrower_id']}\n")
    out.write(f"  code verdict: {code['verdict']}\n")
    out.write(f"  flagged signals: {', '.join(f['signal'] for f in code['flagged'])}\n")
    out.write(f"  evidence rows supplied: {len(borrower['evidence_rows'])}\n")
    out.write(f"  supplied figures: {json.dumps(code['figures'])}\n")
    out.write(f"\nTEST REPLY (canned for this demo, not a live model)\n")
    out.write(f"  model called: {len(fake.prompts)} time(s)\n")
    out.write(f"\nOUTPUT\n")
    out.write(f"  status: {result['status']}\n")
    out.write(f"  ordered signals: {', '.join(result['signals'])}\n")
    out.write("  reasons:\n")
    for r in result["reasons"]:
        out.write(f"    - {r['reason']} (signals: {', '.join(r['signals'])}; "
                  f"evidence IDs: {', '.join(r['evidence_ids'])})\n")
    out.write(f"  narrative: {result['narrative']}\n")


def _print_bad_reply_case(out):
    borrower = verdict.load_borrower(FIXTURES / "concern_two_signals.json")
    log_lines = []
    fake = FakeModel([canned_bad_reply(borrower), canned_bad_reply(borrower)])
    result = analysis.analyze(borrower, CONFIG, fake, log_line=log_lines.append)

    _heading(out, "3. REJECTED REPLY: rule, retry, failure, and log (TEST REPLIES, not a live model)")
    out.write("\nATTEMPT 1 (canned bad reply: a reason with no evidence IDs)\n")
    out.write("  rejected by rule: reason_cites_no_evidence\n")
    out.write("\nRETRY (the prompt names the broken rule)\n")
    retry_rule = json.loads(fake.prompts[1])["previous_reply_broke_rule"]
    out.write(f"  prompt says previous reply broke rule: {retry_rule}\n")
    out.write("  ATTEMPT 2 (canned bad reply again): rejected by rule: reason_cites_no_evidence\n")
    out.write("\nRESULT\n")
    out.write(f"  status: {result['status']}\n")
    out.write(f"  code verdict kept: {result['verdict']}\n")
    out.write(f"  flagged signals kept: {', '.join(f['signal'] for f in result['flagged'])}\n")
    out.write(f"  reasons: {result['reasons']}  narrative: {result['narrative']!r}\n")
    out.write("\nJSON LOG LINES (one per rejected reply)\n")
    for line in log_lines:
        out.write(line + "\n")


def _print_retry_then_valid_case(out):
    borrower = verdict.load_borrower(FIXTURES / "concern_two_signals.json")
    log_lines = []
    fake = FakeModel([canned_bad_reply(borrower), canned_concern_reply(borrower)])
    result = analysis.analyze(borrower, CONFIG, fake, log_line=log_lines.append)

    _heading(out, "4. RETRY THEN VALID: first reply rejected, second reply accepted "
                  "(TEST REPLIES, not a live model)")
    out.write("\nATTEMPT 1 (canned bad reply: a reason with no evidence IDs)\n")
    out.write("  rejected by rule: reason_cites_no_evidence\n")
    out.write("\nRETRY (the prompt names the broken rule)\n")
    out.write(f"  prompt says previous reply broke rule: "
              f"{json.loads(fake.prompts[1])['previous_reply_broke_rule']}\n")
    out.write("\nATTEMPT 2 (canned valid reply): accepted\n")
    out.write(f"\nRESULT\n  status: {result['status']}\n")
    out.write(f"  ordered signals: {', '.join(result['signals'])}\n")
    out.write(f"  reasons: {len(result['reasons'])}  narrative: {result['narrative']}\n")
    out.write("\nJSON LOG LINES (one per rejected reply)\n")
    for line in log_lines:
        out.write(line + "\n")


def main(out=None):
    out = out or sys.stdout
    _print_fixtures(out)
    _print_concern_case(out)
    _print_bad_reply_case(out)
    _print_retry_then_valid_case(out)


if __name__ == "__main__":
    main()
