"""Orchestration: data -> fixed rules -> agent 1 -> agent 2 -> result for the analyst."""
from . import agents
from .rules import evaluate, last_months

ORDER = {"concern": 0, "watch": 1, "insufficient evidence": 2, "no concern": 3}


def evidence_rows(data, ids, labels=None):
    """Resolve evidence IDs back to the original records (screen 9)."""
    labels = labels or {}
    gst = {g["id"]: g for g in data["gst"]}
    bank = {l["id"]: l for l in data["bank"]["lines"]}
    emi = {e["id"]: e for e in data["emi"]}
    rows = []
    for i in ids:
        if i in gst:
            g = gst[i]
            late = f" · filed {g['days_late']} days late" if g["days_late"] else " · on time"
            rows.append(dict(id=i, source="GST return (GSTR-3B)", month=g["period"], says=f"Sales Rs {g['sales']:,}{late}"))
        elif i in bank:
            l = bank[i]
            rows.append(dict(id=i, source="Bank statement", month=l["date"][:7],
                             says=f"{l['description']} · {l['amount']:+,}", label=labels.get(i)))
        elif i in emi:
            e = emi[i]
            rows.append(dict(id=i, source="NBFC loan system", month=e["period"],
                             says=f"EMI Rs {e['amount']:,} · {e['status']}"))
        elif i.startswith("bank-") and len(i) == 12:
            tot = sum(l["amount"] for l in data["bank"]["lines"] if l["type"] == "credit" and l["date"][:7] == i[5:])
            rows.append(dict(id=i, source="Bank statement (month total)", month=i[5:], says=f"Credits Rs {tot:,}"))
    return rows


def run_borrower(borrower_id, source, llm):
    data = source.fetch(borrower_id)
    p = data["profile"]
    rules = evaluate(data)
    res = {"borrower": p, "verdict": rules.verdict, "completeness": rules.completeness,
           "facts": rules.facts, "warnings": [w.__dict__ for w in rules.warnings],
           "reader": {"status": "not_run", "attempts": []},
           "analysis": {"status": "not_run", "attempts": [], "output": None}}
    if rules.verdict == "insufficient evidence":
        res["checks"], res["lines"] = [], []
        return res  # months missing: no AI agent runs
    months = last_months(data)
    labels, rlog = agents.run_reader(data, months, llm)  # agent 1 reads every borrower's bank lines
    res["reader"] = {"status": "accepted" if labels else "failed", "attempts": rlog}
    summary = agents.label_summary(data, months, labels) if labels else None
    res["labels"] = summary
    res["checks"] = [{"id": i, "value": v, "warn_at": t} for i, v, t in rules.checks]
    res["lines"] = [{**l, "label": (labels or {}).get(l["id"])} for l in agents.reader_lines(data, months)]
    if not rules.warnings:
        return res  # agent 2 runs only when there is at least one warning
    out, alog, inp = agents.run_analysis(data, rules, summary, llm)
    res["analysis"] = {"status": "accepted" if out else "failed", "attempts": alog, "output": out}
    ids = {e for w in rules.warnings for e in w.evidence_ids}
    if summary:
        ids |= {l["id"] for l in summary["owner_other_company_lines"]}
    res["evidence"] = evidence_rows(data, sorted(ids), labels)
    return res


def run_all(source, llm):
    results = [run_borrower(b["id"], source, llm) for b in source.list_borrowers()]
    return sorted(results, key=lambda r: (ORDER[r["verdict"]], -r["borrower"]["loan_lakh"]))
