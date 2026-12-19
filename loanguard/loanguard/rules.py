"""Fixed rules: numbers, warnings and the verdict. No AI anywhere in here."""
from dataclasses import dataclass, field

LAKH = 100_000
GAP_WARN_PCT = 15.0
LATE_WARN = 1
BOUNCE_WARN = 1
WINDOW = 3
VERDICT_WORDS = ("concern", "watch", "no concern", "insufficient evidence")


@dataclass
class Warning_:
    id: str
    text: str
    value: float
    evidence_ids: list


@dataclass
class RuleResult:
    verdict: str
    completeness: dict
    facts: dict = field(default_factory=dict)
    warnings: list = field(default_factory=list)
    checks: list = field(default_factory=list)  # every rule, flagged or not


def last_months(data, n=WINDOW):
    return sorted(g["period"] for g in data["gst"])[-n:]


def evaluate(data):
    months = last_months(data)
    all_months = sorted(g["period"] for g in data["gst"])
    comp = {"gst": len({g["period"] for g in data["gst"]}),
            "bank": len(data["bank"]["months_available"]),
            "emi": len({e["period"] for e in data["emi"]}), "expected": len(all_months)}
    if min(comp["gst"], comp["bank"], comp["emi"]) < comp["expected"]:
        return RuleResult("insufficient evidence", comp)

    gst = [g for g in data["gst"] if g["period"] in months]
    credits = [l for l in data["bank"]["lines"] if l["type"] == "credit" and l["date"][:7] in months]
    sales = sum(g["sales"] for g in gst)
    bank_total = sum(l["amount"] for l in credits)
    gap = round((sales - bank_total) / sales * 100, 1) if sales else 0.0
    late = [g for g in data["gst"] if g["days_late"] > 0 and g["period"] in months]
    bounced = [e for e in data["emi"] if e["status"] == "bounced" and e["period"] in months]

    facts = {"months": len(months), "gst_sales_rupees": sales, "gst_sales_lakh": round(sales / LAKH, 1),
             "bank_credits_rupees": bank_total, "bank_credits_lakh": round(bank_total / LAKH, 1),
             "gap_pct": gap, "late_gst_filings": len(late), "bounced_emis": len(bounced),
             "gap_warn_pct": GAP_WARN_PCT, "late_warn_at": LATE_WARN}
    gst_ids = [g["id"] for g in gst]
    month_ids = [f"bank-{m}" for m in months]
    warns = []
    if gap >= GAP_WARN_PCT:
        warns.append(Warning_("sales_bank_gap", f"GST sales exceed bank credits by {gap}%", gap, gst_ids + month_ids))
    if len(late) >= LATE_WARN:
        warns.append(Warning_("late_gst_filing", f"{len(late)} GST return(s) filed late", len(late), [g["id"] for g in late]))
    if len(bounced) >= BOUNCE_WARN:
        warns.append(Warning_("bounced_emi", f"{len(bounced)} EMI(s) bounced", len(bounced), [e["id"] for e in bounced]))
    verdict = "concern" if len(warns) >= 2 else "watch" if warns else "no concern"
    checks = [("sales_bank_gap", gap, GAP_WARN_PCT), ("late_gst_filing", len(late), LATE_WARN),
              ("bounced_emi", len(bounced), BOUNCE_WARN)]
    return RuleResult(verdict, comp, facts, warns, checks)
