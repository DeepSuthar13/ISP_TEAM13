"""Code-side borrower checks: evidence IDs, signal flags and verdict."""

import json
from pathlib import Path


def load_borrower(path):
    """Load a borrower file and assign each evidence row a stable ID."""
    borrower = json.loads(Path(path).read_text())
    position = {}
    for row in borrower["evidence_rows"]:
        source = row["source"]
        position[source] = position.get(source, 0) + 1
        row["id"] = f"{source}-{row['month']}-{position[source]:02d}"
    return borrower


def load_config(path):
    return json.loads(Path(path).read_text())


def _months_ending(latest, count):
    year, month = map(int, latest.split("-"))
    out = []
    for back in range(count - 1, -1, -1):
        total = year * 12 + (month - 1) - back
        out.append(f"{total // 12:04d}-{total % 12 + 1:02d}")
    return out


def evaluate(borrower, config):
    """Code decides flagged signals and the verdict; no model is involved."""
    rows = borrower["evidence_rows"]
    latest = max(row["month"] for row in rows)
    lookback = _months_ending(latest, config["lookback_months"])
    baseline = _months_ending(latest, config["baseline_months"])

    window = [row for row in rows if row["month"] in lookback]
    sales = [r for r in window if r["source"] == "gstr3b"]
    bank = [r for r in window if r["source"] == "bank"]
    total_sales = sum(r["sales"] for r in sales)
    total_credits = sum(r["credits"] for r in bank)
    gap_percent = (total_sales - total_credits) / total_sales * 100 if total_sales else 0

    signals = config["signals"]
    flagged = []
    if gap_percent >= signals["gst_bank_gap"]["threshold_percent"]:
        flagged.append({"signal": "gst_bank_gap", "evidence_ids": [r["id"] for r in sales + bank]})
    late = [r for r in sales if r["late_filing"]]
    if len(late) >= signals["late_gst_filings"]["threshold_count"]:
        flagged.append({"signal": "late_gst_filings", "evidence_ids": [r["id"] for r in late]})
    bounced = [r for r in bank if r["bounced_emis"]]
    if len(bounced) >= signals["bounced_emis"]["threshold_count"]:
        flagged.append({"signal": "bounced_emis", "evidence_ids": [r["id"] for r in bounced]})

    present = {row["month"] for row in rows}
    gap_months = [m for m in baseline if m not in present]
    if gap_months or borrower.get("missing_months_from_data_agent"):
        return {"verdict": "insufficient evidence", "flagged": flagged, "figures": {}}

    level = {0: "no concern", 1: "watch"}.get(len(flagged), "concern")
    figures = {
        "gst_bank_gap_percent": f"{gap_percent:.1f}",
        "late_gst_filings_count": str(len(late)),
        "bounced_emis_count": str(len(bounced)),
    }
    return {"verdict": level, "flagged": flagged, "figures": figures}
