"""Rule-based stand-in for the LLM. FOR DEVELOPMENT AND TESTS ONLY: not an AI.

Lets the pipeline run end to end with no API key or network. It produces
answers in the same JSON shape the real agents must produce.
"""
import json


class OfflineLLM:
    def complete(self, *, role, system, user, model, max_tokens=0):
        payload = json.loads(user.split("\n\n")[0])
        return json.dumps(self._reader(payload) if role == "reader" else self._analyst(payload))

    def _reader(self, p):
        owners = [o.upper() for o in p["owner_other_companies"]]
        out = []
        for l in p["lines"]:
            d = l["description"].upper()
            if any(o in d for o in owners) and l["amount"] > 0:
                lab = "owner_other_company"
            elif "CASH DEP" in d:
                lab = "cash_deposit"
            elif "LOAN/EMI" in d:
                lab = "emi_paid"
            elif "GST PAYMENT" in d:
                lab = "tax"
            else:
                lab = "customer_payment" if l["amount"] > 0 else "other"
            out.append({"id": l["id"], "label": lab})
        return {"labels": out}

    def _analyst(self, p):
        f, ref = p["facts"], p["borrower_ref"]
        ws = {w["id"]: w for w in p["warnings"]}
        owner = p["labels"]["credits_by_type_lakh"]["owner_other_company"] if isinstance(p["labels"], dict) else 0
        reasons, changed, qs, parts = [], [], [], []
        if "sales_bank_gap" in ws:
            w = ws["sales_bank_gap"]
            r = "client payment delay" if owner == 0 else "cash-flow strain"
            reasons.append({"reason": r, "warning": "sales_bank_gap", "evidence_ids": w["evidence_ids"][:2]})
            changed.append(f"GST sales {f['gst_sales_lakh']} lakh vs bank credits {f['bank_credits_lakh']} lakh (gap {f['gap_pct']}%)")
            parts.append(f"{ref} reported GST sales {f['gap_pct']} percent higher than bank credits over {f['months']} months")
            qs.append(f"Your GST sales were {f['gst_sales_lakh']} lakh, but only {f['bank_credits_lakh']} lakh reached the bank. Are some customers paying late?")
        if "late_gst_filing" in ws:
            reasons.append({"reason": "filing or data error", "warning": "late_gst_filing",
                            "evidence_ids": ws["late_gst_filing"]["evidence_ids"]})
            changed.append(f"{f['late_gst_filings']} GST return filed late")
            parts.append(f"and filed {f['late_gst_filings']} GST return late")
            qs.append("Why was a GST return filed late?")
        if "bounced_emi" in ws:
            reasons.append({"reason": "cash-flow strain", "warning": "bounced_emi",
                            "evidence_ids": ws["bounced_emi"]["evidence_ids"]})
            changed.append(f"{f['bounced_emis']} EMI bounced")
            parts.append(f"with {f['bounced_emis']} EMI bounced")
            qs.append("What caused the bounced EMI?")
        if owner and isinstance(p["labels"], dict):
            lid = p["labels"]["owner_other_company_lines"][0]["id"]
            reasons = [x for x in reasons if x["reason"] != "cash-flow strain"] + [
                {"reason": "cash-flow strain", "warning": "sales_bank_gap", "evidence_ids": [lid]}]
            changed.append(f"{owner} lakh came from the owner's other company")
            qs.append(f"{owner} lakh came from the owner's other company. What was this payment for?")
        qs.append("Do you expect any large customer payments next month?")
        return {"ranked_warnings": list(ws), "reasons": reasons[:2],
                "explanation": " ".join(parts) + ".", 
                "report": {"one_line": "Sales look steady on paper, but less money is reaching the bank.",
                           "what_changed": changed, "questions": qs}}
