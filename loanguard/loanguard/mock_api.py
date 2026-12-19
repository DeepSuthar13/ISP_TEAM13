"""Mock Account Aggregator / GST / NBFC-loan-system API.

Serves made-up data in the shape a real provider returns, so the connector in
`datasource.py` can later be pointed at a real API without touching the agents.

Endpoints (JSON):
  GET /borrowers
  GET /borrowers/{id}            profile
  GET /borrowers/{id}/gst        GSTR-3B returns, 12 months
  GET /borrowers/{id}/bank       bank statement lines (+ months available)
  GET /borrowers/{id}/emi        EMI records from the NBFC's loan system
"""
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

LAKH = 100_000
CHECK_MONTH = "2026-12"
MONTHS = [f"2026-{m:02d}" for m in range(1, 13)]
LAST3 = ["2026-10", "2026-11", "2026-12"]

# Recent-quarter story per borrower. Months not listed use clean defaults
# (bank credits == GST sales, everything on time).
SPECS = {
    "B-003": dict(name="Shree Textiles", business="Cloth trader", city="Surat", loan_lakh=50,
                  account="XXXX7890", owner_companies=["Shah Trading"], emi=110_000, base_sales=10.0,
                  credits={"2026-10": dict(customer=7.0, cash=1.0), "2026-11": dict(customer=6.5, cash=0.5),
                           "2026-12": dict(customer=6.0, cash=1.0, owner=2.0)},
                  late_gst=["2026-12"], bounced=[], missing_bank=[]),
    "B-005": dict(name="Kiran Auto Parts", business="Auto parts dealer", city="Rajkot", loan_lakh=80,
                  account="XXXX4412", owner_companies=["Kiran Motors"], emi=150_000, base_sales=12.0,
                  credits={m: dict(customer=8.0, cash=1.333) for m in LAST3},
                  late_gst=[], bounced=["2026-12"], missing_bank=[]),
    "B-002": dict(name="Om Packaging", business="Packaging supplier", city="Vadodara", loan_lakh=35,
                  account="XXXX2208", owner_companies=["Om Print Works"], emi=70_000, base_sales=9.0,
                  credits={"2026-10": dict(customer=7.5), "2026-11": dict(customer=7.0), "2026-12": dict(customer=7.5)},
                  late_gst=[], bounced=[], missing_bank=[]),
    "B-004": dict(name="Navkar Foods", business="Food processor", city="Anand", loan_lakh=20,
                  account="XXXX9031", owner_companies=[], emi=45_000, base_sales=5.0,
                  credits={"2026-10": dict(customer=5.0)},
                  late_gst=[], bounced=[], missing_bank=["2026-11", "2026-12"]),
    "B-001": dict(name="Sai Electricals", business="Electrical wholesaler", city="Ahmedabad", loan_lakh=15,
                  account="XXXX1175", owner_companies=[], emi=32_000, base_sales=6.0,
                  credits={m: dict(customer=5.8) for m in LAST3},
                  late_gst=[], bounced=[], missing_bank=[]),
}

CUSTOMERS = ["MEHTA FABRICS", "RAJ GARMENTS", "PATEL TRADERS", "JAIN & SONS", "DESAI ENTERPRISE"]


def _split(total, n):
    part = total // n
    return [part] * (n - 1) + [total - part * (n - 1)]


def _gst(spec, bid):
    out = []
    for m in MONTHS:
        sales = int(round(spec["sales"].get(m, spec["base_sales"]) * LAKH))
        late = m in spec["late_gst"]
        day = 29 if late else 10
        out.append({"id": f"gstr3b-{m}-{day:02d}", "return": "GSTR-3B", "period": m, "sales": sales,
                    "due_on": f"{m}-20", "filed_on": f"{m}-{day:02d}", "days_late": 9 if late else 0})
    return out


def _bank(spec, bid):
    lines, months = [], []
    for m in MONTHS:
        if m in spec["missing_bank"]:
            continue
        months.append(m)
        mix = spec["credits"].get(m) or dict(customer=spec["sales"].get(m, spec["base_sales"]))
        seq, day = 0, 2

        def add(desc, amount, kind):
            nonlocal seq, day
            seq += 1
            day = min(28, day + 1)
            lines.append({"id": f"bank-{m}-{seq:02d}", "date": f"{m}-{day:02d}", "description": desc,
                          "amount": amount, "type": kind})

        for i, amt in enumerate(_split(int(round(mix.get("customer", 0) * LAKH)), 4)):
            c = CUSTOMERS[i % len(CUSTOMERS)]
            add(f"NEFT/{c}/INV {200 + seq}" if i % 2 == 0 else f"UPI/{c}/ORDER {80 + seq}", amt, "credit")
        if mix.get("cash"):
            add(f"CASH DEP {spec['city'].upper()} BR", int(round(mix["cash"] * LAKH)), "credit")
        if mix.get("owner"):
            add(f"IMPS/{spec['owner_companies'][0].upper()}/TRF", int(round(mix["owner"] * LAKH)), "credit")
        add("ACH/NBFC LOAN/EMI", -spec["emi"], "debit")
        add("NEFT/SUPPLIER ENTERPRISES/PO 17", -int(spec["base_sales"] * LAKH * 0.4), "debit")
        add("GST PAYMENT CPIN", -int(spec["base_sales"] * LAKH * 0.03), "debit")
    return {"months_available": months, "lines": lines}


def _emi(spec, bid):
    return [{"id": f"emi-{m}", "period": m, "amount": spec["emi"],
             "status": "bounced" if m in spec["bounced"] else "paid",
             "paid_on": None if m in spec["bounced"] else f"{m}-05"} for m in MONTHS]


def build():
    db = {}
    for bid, s in SPECS.items():
        s = dict(s)
        s["sales"] = {}
        db[bid] = {
            "profile": {"id": bid, "name": s["name"], "business": s["business"], "city": s["city"],
                        "loan_lakh": s["loan_lakh"], "account": s["account"],
                        "owner_companies": s["owner_companies"], "check_month": CHECK_MONTH},
            "gst": _gst(s, bid), "bank": _bank(s, bid), "emi": _emi(s, bid)}
    return db


class _Handler(BaseHTTPRequestHandler):
    db = build()

    def do_GET(self):
        parts = [p for p in self.path.split("?")[0].split("/") if p]
        body, code = None, 200
        if parts == ["borrowers"]:
            body = [d["profile"] for d in self.db.values()]
        elif len(parts) >= 2 and parts[0] == "borrowers" and parts[1] in self.db:
            d = self.db[parts[1]]
            if len(parts) == 2:
                body = d["profile"]
            elif len(parts) == 3 and parts[2] in ("gst", "bank", "emi"):
                body = d[parts[2]]
        if body is None:
            body, code = {"error": "not found"}, 404
        raw = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, *a):
        pass


def serve(port=8765, background=False):
    """Start the mock API. With background=True returns (server, base_url)."""
    srv = ThreadingHTTPServer(("127.0.0.1", port), _Handler)
    if background:
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        return srv, f"http://127.0.0.1:{srv.server_address[1]}"
    srv.serve_forever()
