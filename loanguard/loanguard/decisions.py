"""Append-only decision log: a person decides, LoanGuard only records."""
import json
import time

DECISIONS = ["dismiss", "watch_list", "call_borrower", "escalate", "request_limit_change"]


def record(path, *, borrower_id, month, decision, note, user, role="analyst"):
    if decision not in DECISIONS:
        raise ValueError(f"decision must be one of {DECISIONS}")
    if not note or not note.strip():
        raise ValueError("a short note is required")
    entry = {"borrower_id": borrower_id, "month": month, "decision": decision, "note": note.strip(),
             "user": user, "role": role, "at": time.strftime("%Y-%m-%dT%H:%M:%S%z")}
    with open(path, "a") as f:  # append only; no edit/delete API
        f.write(json.dumps(entry) + "\n")
    return entry


def history(path):
    try:
        return [json.loads(l) for l in open(path)]
    except FileNotFoundError:
        return []
