"""Analysis entry point: the Analysis agent explains flagged signals; code owns the verdict and checks."""

import json
import re
from pathlib import Path

from . import verdict as _verdict

SKIP_VERDICTS = ("no concern", "insufficient evidence")
REASON_LIST = ("seasonal dip", "client payment delay", "cash-flow strain",
               "filing or data error", "unexplained")
VERDICT_LABELS = ("no concern", "watch", "concern", "insufficient evidence")
MAX_REASONS = 2
MAX_WORDS = 80
ANALYSIS_FAILED = "analysis failed"
DEFAULT_LOG_PATH = Path("logs") / "analysis_failures.jsonl"


def analyze(borrower, config, call_model, log_line=None):
    result = _verdict.evaluate(borrower, config)
    out = {
        "verdict": result["verdict"],
        "flagged": result["flagged"],
        "status": "complete",
        "signals": [],
        "reasons": [],
        "narrative": "",
    }
    if result["verdict"] in SKIP_VERDICTS:
        return out

    context = {
        "borrower_id": borrower["borrower_id"],
        "verdict": result["verdict"],
        "flagged": result["flagged"],
        "flagged_names": [f["signal"] for f in result["flagged"]],
        "figures": result["figures"],
        "evidence_ids": [row["id"] for row in borrower["evidence_rows"]],
    }
    rule = None
    for attempt in range(1, 3):
        text = call_model(_build_prompt(context, rule))
        rule = validate_reply(text, context)
        if rule is not None and log_line is not None:
            log_line(json.dumps({"borrower_id": borrower["borrower_id"],
                                 "attempt": attempt, "rule": rule}, sort_keys=True))
        if rule is None:
            reply = json.loads(text)
            out.update(signals=reply["signals"], reasons=reply["reasons"],
                       narrative=reply["narrative"])
            return out

    return {"verdict": result["verdict"], "flagged": result["flagged"],
            "status": ANALYSIS_FAILED, "signals": [], "reasons": [], "narrative": ""}


def make_file_writer(path=DEFAULT_LOG_PATH):
    """Return a log writer that appends each line to a JSON Lines file."""
    log_path = Path(path)

    def write(line):
        log_path.parent.mkdir(parents=True, exist_ok=True)
        with log_path.open("a", encoding="utf-8") as handle:
            handle.write(line + "\n")

    return write


def _build_prompt(context, broken_rule):
    body = {"task": "explain flagged signals", **context}
    if broken_rule:
        body["previous_reply_broke_rule"] = broken_rule
    return json.dumps(body)


def validate_reply(text, context):
    """Return the name of the first broken rule, or None if the reply is valid."""
    try:
        reply = json.loads(text)
        signals, reasons, narrative = reply["signals"], reply["reasons"], reply["narrative"]
    except (ValueError, KeyError, TypeError):
        return "unparseable_output"
    if not (isinstance(signals, list) and all(isinstance(s, str) for s in signals)):
        return "unparseable_output"
    if not (isinstance(reasons, list) and all(isinstance(r, dict) for r in reasons)):
        return "unparseable_output"
    if not isinstance(narrative, str):
        return "unparseable_output"
    for r in reasons:
        cited = r.get("signals", [])
        evidence = r.get("evidence_ids", [])
        if not (isinstance(r.get("reason"), str) and isinstance(cited, list)
                and isinstance(evidence, list)
                and all(isinstance(x, str) for x in cited + evidence)):
            return "unparseable_output"

    flagged = context["flagged_names"]
    if sorted(signals) != sorted(flagged):
        return "wrong_signal_list"
    if len(reasons) > MAX_REASONS:
        return "too_many_reasons"
    if flagged and not reasons:
        return "no_reason_when_flagged"
    for r in reasons:
        if r.get("reason") not in REASON_LIST:
            return "reason_outside_list"
        cited = r.get("signals", [])
        if not cited:
            return "reason_cites_no_flagged_signal"
        if not r.get("evidence_ids"):
            return "reason_cites_no_evidence"
        if any(s not in flagged for s in cited):
            return "unflagged_signal_cited"
        if any(e not in context["evidence_ids"] for e in r.get("evidence_ids", [])):
            return "unknown_evidence_id"

    if len(narrative.split()) > MAX_WORDS:
        return "narrative_too_long"
    lowered = narrative.lower()
    if any(re.search(rf"\b{re.escape(label)}\b", lowered) for label in VERDICT_LABELS):
        return "verdict_label_in_narrative"
    supplied = set(context["figures"].values())
    if any(n not in supplied for n in re.findall(r"\d+(?:\.\d+)?", narrative)):
        return "figure_not_supplied"
    return None
