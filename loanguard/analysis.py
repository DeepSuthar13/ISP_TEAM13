"""Analysis agent.

Code decides the flagged signals and the verdict. The model only explains.
One model call per borrower, made only for "watch" and "concern".
"""

import json
import re
from datetime import datetime, timezone
from pathlib import Path

from . import model as _model

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CONFIG = ROOT / "config" / "thresholds.json"
DEFAULT_LOG = ROOT / "logs" / "analysis.jsonl"

NO_MODEL_VERDICTS = ("no concern", "insufficient evidence")
REPLY_KEYS = {"warning_signs", "reasons", "narrative"}
MAX_ATTEMPTS = 2


class RuleFailure(Exception):
    def __init__(self, rule, detail):
        super().__init__(f"{rule}: {detail}")
        self.rule = rule
        self.detail = detail


def load_config(path=DEFAULT_CONFIG):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def load_borrower(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _latest_figure(borrower, signal):
    for fig in borrower["figures"]:
        if fig["signal"] == signal and fig["window"] == "latest3":
            return fig
    raise ValueError(f"{borrower['borrower_id']}: no latest3 figure for {signal}")


def compute_flags(borrower, config):
    """Return flagged signals in config order. Flagged means value >= threshold."""
    flagged = []
    for signal, spec in config["signals"].items():
        if float(_latest_figure(borrower, signal)["value"]) >= spec["threshold"]:
            flagged.append(signal)
    return flagged


def compute_verdict(borrower, flagged, config):
    window = borrower["months"][-config["missing_month_window_months"]:]
    if set(borrower.get("missing_months", [])) & set(window):
        return "insufficient evidence"
    if not flagged:
        return "no concern"
    if len(flagged) == 1:
        return "watch"
    return "concern"


def build_prompt(borrower, verdict, flagged, config, failure=None):
    payload = {
        "verdict": verdict,
        "flagged_signals": flagged,
        "thresholds": {
            s: {
                "label": config["signals"][s]["label"],
                "threshold": config["signals"][s]["threshold"],
                "unit": config["signals"][s]["unit"],
                "status": config["status"],
            }
            for s in flagged
        },
        "figures": borrower["figures"],
        "evidence_rows": borrower["evidence_rows"],
        "reason_vocabulary": config["reason_vocabulary"],
    }
    text = (
        "You explain a credit early-warning result. Code has already decided the "
        "verdict and the flagged signals. You may not change them.\n"
        "Reply with one JSON object and nothing else, with exactly these keys:\n"
        '{"warning_signs": [{"signal": "<flagged signal>", "evidence_ids": ["<id>"]}], '
        '"reasons": [{"reason": "<from reason_vocabulary>", "signals": ["<flagged signal>"]}], '
        '"narrative": "<text>"}\n'
        "Rules:\n"
        "- warning_signs lists every flagged signal exactly once, most important first.\n"
        "- Cite only evidence_ids and figures from the input. Copy every number exactly.\n"
        "- Give at most two reasons. Each reason cites at least one flagged signal.\n"
        "- The narrative is at most 80 words. Do not state a verdict label "
        "(no concern, watch, concern, insufficient evidence). Mention only flagged signals.\n"
        "- Reasons are possibilities, never facts.\n"
    )
    if failure is not None:
        text += (
            f"\nYour previous reply was rejected for rule '{failure.rule}': "
            f"{failure.detail}. Fix that and reply again.\n"
        )
    return text + "\nInput:\n" + json.dumps(payload, indent=2)


def validate_reply(text, borrower, flagged, config):
    """Return the parsed reply, or raise RuleFailure naming the first rule broken."""
    try:
        reply = json.loads(text)
    except (json.JSONDecodeError, TypeError) as exc:
        raise RuleFailure("not_json", str(exc))

    if not isinstance(reply, dict) or set(reply) != REPLY_KEYS:
        raise RuleFailure("wrong_keys", f"keys must be exactly {sorted(REPLY_KEYS)}")

    ws = reply["warning_signs"]
    if not isinstance(ws, list) or not all(isinstance(w, dict) for w in ws):
        raise RuleFailure("bad_shape", "warning_signs must be a list of objects")
    names = [w.get("signal") for w in ws]
    if len(names) != len(set(names)) or set(names) != set(flagged):
        raise RuleFailure(
            "warning_signs_not_flagged_set",
            f"warning_signs names {names}, flagged signals are {flagged}",
        )

    supplied_ids = {r["id"] for r in borrower["evidence_rows"]}
    for w in ws:
        ids = w.get("evidence_ids")
        if not isinstance(ids, list) or not ids:
            raise RuleFailure("empty_evidence", f"no evidence_ids for {w.get('signal')}")
        for i in ids:
            if i not in supplied_ids:
                raise RuleFailure("unknown_evidence_id", f"{i} was not in the input")

    reasons = reply["reasons"]
    if not isinstance(reasons, list) or not all(isinstance(r, dict) for r in reasons):
        raise RuleFailure("bad_shape", "reasons must be a list of objects")
    if len(reasons) > config["max_reasons"]:
        raise RuleFailure("too_many_reasons", f"{len(reasons)} reasons, max {config['max_reasons']}")
    if flagged and not reasons:
        raise RuleFailure("missing_reason", "at least one reason is required when signals are flagged")
    for r in reasons:
        if r.get("reason") not in config["reason_vocabulary"]:
            raise RuleFailure("reason_outside_vocabulary", f"'{r.get('reason')}' is not in the list")
        sigs = r.get("signals")
        if not isinstance(sigs, list) or not sigs or not set(sigs) <= set(flagged):
            raise RuleFailure(
                "reason_cites_unflagged_signal",
                f"reason '{r.get('reason')}' cites {sigs}, flagged are {flagged}",
            )

    narrative = reply["narrative"]
    if not isinstance(narrative, str):
        raise RuleFailure("bad_shape", "narrative must be a string")
    if len(narrative.split()) > config["narrative_max_words"]:
        raise RuleFailure("narrative_too_long", f"more than {config['narrative_max_words']} words")
    for label in config["verdict_labels"]:
        if re.search(rf"\b{re.escape(label)}\b", narrative, re.IGNORECASE):
            raise RuleFailure("verdict_label_in_narrative", f"narrative contains '{label}'")
    for signal, spec in config["signals"].items():
        if signal not in flagged and spec["label"].lower() in narrative.lower():
            raise RuleFailure("unflagged_signal_named", f"narrative names unflagged '{spec['label']}'")
    supplied_values = {str(f["value"]) for f in borrower["figures"]}
    for number in re.findall(r"\d+(?:\.\d+)?", narrative):
        if number not in supplied_values:
            raise RuleFailure("unsupplied_figure", f"{number} was not supplied")

    return reply


def _log(log_path, record):
    log_path.parent.mkdir(parents=True, exist_ok=True)
    record = {"ts": datetime.now(timezone.utc).isoformat(timespec="seconds"), **record}
    with open(log_path, "a", encoding="utf-8") as f:
        f.write(json.dumps(record, sort_keys=True) + "\n")


def analyze(borrower, config=None, model_fn=None, log_path=None):
    config = config or load_config()
    model_fn = model_fn or _model.call_model
    log_path = Path(log_path) if log_path else DEFAULT_LOG

    flagged = compute_flags(borrower, config)
    verdict = compute_verdict(borrower, flagged, config)
    result = {
        "borrower_id": borrower["borrower_id"],
        "verdict": verdict,
        "flagged_signals": flagged,
        "model_called": False,
        "failed_rules": [],
    }

    if verdict in NO_MODEL_VERDICTS:
        return {**result, "status": "complete", "warning_signs": [], "reasons": [], "narrative": ""}

    failure = None
    for attempt in range(1, MAX_ATTEMPTS + 1):
        prompt = build_prompt(borrower, verdict, flagged, config, failure)
        result["model_called"] = True
        text = model_fn(prompt)
        try:
            reply = validate_reply(text, borrower, flagged, config)
        except RuleFailure as exc:
            failure = exc
            result["failed_rules"].append(exc.rule)
            _log(log_path, {
                "borrower_id": borrower["borrower_id"],
                "attempt": attempt,
                "rule": exc.rule,
                "detail": exc.detail,
            })
            continue
        return {
            **result,
            "status": "complete",
            "warning_signs": reply["warning_signs"],
            "reasons": reply["reasons"],
            "narrative": reply["narrative"],
        }

    # Both attempts broke a rule. Keep what code produced; drop everything the model wrote.
    code_ws = []
    evidence_rows = []
    for signal in flagged:
        ids = _latest_figure(borrower, signal)["evidence_ids"]
        code_ws.append({"signal": signal, "evidence_ids": ids})
        evidence_rows.extend(r for r in borrower["evidence_rows"] if r["id"] in ids)
    return {
        **result,
        "status": "analysis failed",
        "warning_signs": code_ws,
        "evidence_rows": evidence_rows,
        "reasons": [],
        "narrative": "",
    }
