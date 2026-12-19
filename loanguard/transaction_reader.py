"""Transaction Reader (agent 1): gives every bank line exactly one label.

Simple rules label the clear lines. Credits the rules cannot place go to a
classifier, which can be a free open model or nothing at all (AI off). Amounts
always stay with this code, so no model can change a number. A safety check
confirms that every line has one allowed label and that the labelled credits
add up to the bank total.

The owner's other companies are matched here, on the machine that holds the
real names. If a classifier is a hosted service, the caller must hide names
before the text leaves; the local classifier below never sends anything out.

Input (one borrower, made-up data in the prototype):
    {"borrower_id": "B-003",
     "related_parties": ["Shah Trading Pvt Ltd"],
     "bank_lines": [{"id": "bank-2026-12-03", "date": "2026-12-14",
                     "desc": "IMPS/SHAH TRADING/TRF",
                     "amount": 200000, "type": "credit"}, ...]}
"""
from __future__ import annotations

import difflib
import re
from typing import Callable

CREDIT_LABELS = ("customer_payment", "cash_deposit", "owner_company", "other")
DEBIT_LABELS = ("emi", "tax", "other")
LABELS = ("customer_payment", "cash_deposit", "owner_company", "emi", "tax", "other")

MIN_CONFIDENCE = 0.7
MAX_ATTEMPTS = 2  # one try and one retry

# A classifier takes [{"id": ..., "text": ...}] and the allowed labels, and
# returns {id: (label, confidence)}. It never receives amounts.
Classifier = Callable[[list, tuple], dict]

_COMPANY_WORDS = {"PVT", "PRIVATE", "LTD", "LIMITED", "LLP", "CO", "COMPANY", "INC", "OPC"}
_CASH = re.compile(r"\bCASH\s+(DEP|DEPOSIT)\b|\bCDM\b")
_EMI = re.compile(r"\b(EMI|LOAN)\b")
_TAX = re.compile(r"\b(GST|CBIC|TDS|ITD|CHALLAN|TAX)\b")
_METHOD = re.compile(r"\b(NEFT|RTGS|IMPS|UPI)\b")
_SALE_WORD = re.compile(r"\b(INV|INVOICE|ORDER|BILL)\b")
_NAME_MATCH = 0.85


class TransactionReaderError(ValueError):
    """The input is malformed, or a safety check failed."""


def normalise(text: str) -> str:
    """Capitals, symbols replaced by spaces, extra spaces removed."""
    return " ".join(re.sub(r"[^A-Z0-9]+", " ", str(text).upper()).split())


def _name_tokens(text: str) -> list:
    return [t for t in normalise(text).split() if t not in _COMPANY_WORDS]


def matches_related_party(desc: str, related_parties) -> bool:
    """True if the bank line names one of the owner's other companies.

    Company words (Pvt, Ltd) are ignored and small spelling differences are
    allowed, so "SHAH TRADING" matches "Shah Trading Pvt Ltd".
    """
    line = _name_tokens(desc)
    for party in related_parties or []:
        want = _name_tokens(party)
        if not want or len(" ".join(want)) < 4:
            continue
        size = len(want)
        for start in range(0, len(line) - size + 1):
            window = " ".join(line[start:start + size])
            if difflib.SequenceMatcher(None, window, " ".join(want)).ratio() >= _NAME_MATCH:
                return True
    return False


def rule_label(line: dict, related_parties) -> str | None:
    """Label from the rules, or None when the rules cannot place the line."""
    text = normalise(line["desc"])
    if line["type"] == "debit":
        if _EMI.search(text):
            return "emi"
        if _TAX.search(text):
            return "tax"
        return "other"  # money going out does not feed the warning signs
    if _CASH.search(text):
        return "cash_deposit"
    if matches_related_party(line["desc"], related_parties):
        return "owner_company"
    if _METHOD.search(text) and _SALE_WORD.search(text):
        return "customer_payment"
    return None


def _validate_input(borrower: dict) -> list:
    lines = borrower.get("bank_lines")
    if not isinstance(lines, list) or not lines:
        raise TransactionReaderError("bank_lines must be a non-empty list")
    seen = set()
    for line in lines:
        for key in ("id", "desc", "amount", "type"):
            if key not in line:
                raise TransactionReaderError(f"bank line is missing '{key}'")
        if line["id"] in seen:
            raise TransactionReaderError(f"duplicate line id {line['id']}")
        seen.add(line["id"])
        if line["type"] not in ("credit", "debit"):
            raise TransactionReaderError(f"line {line['id']}: type must be credit or debit")
        amount = line["amount"]
        if not isinstance(amount, int) or isinstance(amount, bool) or amount <= 0:
            raise TransactionReaderError(f"line {line['id']}: amount must be a positive whole number")
    return lines


def _valid_reply(reply) -> bool:
    return (
        isinstance(reply, (tuple, list)) and len(reply) == 2
        and reply[0] in CREDIT_LABELS
        and isinstance(reply[1], (int, float)) and not isinstance(reply[1], bool)
        and 0 <= reply[1] <= 1
    )


def check_labelled(input_lines: list, labelled: list) -> dict:
    """Safety checks on the finished labelling. Each value is True when it passes."""
    allowed = {"credit": CREDIT_LABELS, "debit": DEBIT_LABELS}
    by_id = {line["id"]: line for line in labelled}
    every_line_once = (
        len(labelled) == len(input_lines) == len(by_id)
        and set(by_id) == {line["id"] for line in input_lines}
    )
    labels_valid = all(line.get("label") in allowed[line["type"]] for line in labelled)
    amounts_unchanged = every_line_once and all(
        by_id[line["id"]]["amount"] == line["amount"] for line in input_lines
    )
    bank_credits = sum(line["amount"] for line in input_lines if line["type"] == "credit")
    labelled_credits = sum(line["amount"] for line in labelled if line["type"] == "credit")
    return {
        "every_line_once": every_line_once,
        "labels_valid": labels_valid,
        "amounts_unchanged": amounts_unchanged,
        "credits_add_up": bank_credits == labelled_credits,
    }


def read_transactions(borrower: dict, classifier: Classifier | None = None,
                      min_confidence: float = MIN_CONFIDENCE) -> dict:
    """Label every bank line of one borrower.

    classifier=None means AI off: credits the rules cannot place become
    "other" and are listed for the analyst to review.
    """
    lines = _validate_input(borrower)
    parties = borrower.get("related_parties") or []

    labelled = {}
    unclear = []
    for line in lines:
        label = rule_label(line, parties)
        if label is None:
            unclear.append(line)
        else:
            labelled[line["id"]] = {**line, "label": label, "source": "rule",
                                    "confidence": None, "needs_review": False}

    attempts = 0
    pending = list(unclear)
    accepted = {}
    classifier_errors = []
    while classifier is not None and pending and attempts < MAX_ATTEMPTS:
        attempts += 1
        items = [{"id": line["id"], "text": normalise(line["desc"])} for line in pending]
        try:
            reply = classifier(items, CREDIT_LABELS)
        except Exception as error:  # a model call can fail; the retry covers it
            classifier_errors.append(str(error))
            reply = {}
        reply = reply if isinstance(reply, dict) else {}
        still_pending = []
        for line in pending:
            answer = reply.get(line["id"])
            if _valid_reply(answer):
                accepted[line["id"]] = (answer[0], float(answer[1]))
            else:
                still_pending.append(line)
        pending = still_pending

    for line in unclear:
        if line["id"] in accepted:
            label, confidence = accepted[line["id"]]
            if confidence >= min_confidence:
                labelled[line["id"]] = {**line, "label": label, "source": "model",
                                        "confidence": confidence, "needs_review": False}
            else:
                labelled[line["id"]] = {**line, "label": "other", "source": "model",
                                        "confidence": confidence, "needs_review": True}
        else:
            labelled[line["id"]] = {**line, "label": "other", "source": "fallback",
                                    "confidence": None, "needs_review": True}

    result_lines = [labelled[line["id"]] for line in lines]
    checks = check_labelled(lines, result_lines)
    failed = [name for name, ok in checks.items() if not ok]
    if failed:
        raise TransactionReaderError("safety check failed: " + ", ".join(failed))

    credit_totals = {label: 0 for label in CREDIT_LABELS}
    debit_totals = {label: 0 for label in DEBIT_LABELS}
    for line in result_lines:
        totals = credit_totals if line["type"] == "credit" else debit_totals
        totals[line["label"]] += line["amount"]
    review = [line["id"] for line in result_lines if line["needs_review"]]
    return {
        "borrower_id": borrower.get("borrower_id"),
        "status": "accepted_with_review" if review else "accepted",
        "attempts": attempts,
        "lines": result_lines,
        "credit_totals": credit_totals,
        "debit_totals": debit_totals,
        "credit_total": sum(credit_totals.values()),
        "needs_review": review,
        "classifier_errors": classifier_errors,
        "checks": checks,
    }


_DESCRIPTIONS = {
    "customer_payment": "a payment from a customer for goods or services",
    "cash_deposit": "cash deposited at a bank branch",
    "owner_company": "a transfer from another company of the business owner",
    "other": "some other kind of money received",
}


class ZeroShotClassifier:
    """Free open model from Hugging Face, run on your own machine.

    Needs `pip install transformers torch`. The first run downloads the model.
    Nothing is sent to a hosted service, so the text stays on your machine.
    """

    def __init__(self, model: str = "facebook/bart-large-mnli", pipeline_fn=None):
        self.model = model
        self._pipe = pipeline_fn

    def _pipeline(self):
        if self._pipe is None:
            from transformers import pipeline  # imported here so tests need no model
            self._pipe = pipeline("zero-shot-classification", model=self.model)
        return self._pipe

    def __call__(self, lines: list, labels: tuple) -> dict:
        pipe = self._pipeline()
        by_description = {_DESCRIPTIONS[label]: label for label in labels}
        answers = {}
        for line in lines:
            result = pipe(line["text"], candidate_labels=list(by_description))
            top = result["labels"][0]
            if top in by_description:
                answers[line["id"]] = (by_description[top], float(result["scores"][0]))
        return answers
