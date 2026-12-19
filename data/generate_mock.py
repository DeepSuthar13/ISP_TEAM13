"""Generate made-up MSME borrower data (GSTR-1, GSTR-3B, bank statement, CIBIL).
All names, GSTINs, PANs and accounts are fictional. Run: python3 data/generate_mock.py"""
import csv, json, random, os
from datetime import date, timedelta

random.seed(13)
OUT = os.path.join(os.path.dirname(__file__), "mock")
MONTHS = [(2025, 12)] + [(2026, m) for m in range(1, 12)]  # Dec-25 .. Nov-26

# scenario knobs per borrower
B = [
 dict(id="B001", spend=0.97, name="Shree Ganesh Textiles", city="Surat", state="24", sector="Textile trading",
      loan=8_000_000, emi=185_000, base=3_200_000, trend=0.01, credit_ratio=0.97, late_gst=[], missed_gst=[],
      bounces=[], bal0=0, cibil=762, dpd=0, enq=1, story="Healthy: steady sales, GST on time, bank credits match GST sales."),
 dict(id="B002", spend=1.12, name="Patel Auto Components", city="Rajkot", state="24", sector="Auto parts manufacturing",
      loan=15_000_000, emi=340_000, base=5_100_000, trend=-0.035, credit_ratio=0.92, late_gst=[7, 8], missed_gst=[9, 10],
      bounces=[9, 10], bal0=0, cibil=688, dpd=35, enq=4, story="Stress: sales falling, GSTR-3B late then missed for 2 months, EMI bounced twice (SMA-1)."),
 dict(id="B003", spend=0.98, name="Mehta Agro Foods", city="Nashik", state="27", sector="Food processing",
      loan=22_000_000, emi=450_000, base=6_000_000, trend=0.005, credit_ratio=0.55, late_gst=[], missed_gst=[],
      bounces=[], bal0=0, cibil=715, dpd=0, enq=6, story="Red flag: GST sales look healthy but bank credits are ~55% of them (possible inflated turnover / circular billing)."),
 dict(id="B004", spend=1.12, name="Khan Steel Fabricators", city="Indore", state="23", sector="Steel fabrication",
      loan=30_000_000, emi=620_000, base=7_500_000, trend=-0.015, credit_ratio=0.9, late_gst=[], missed_gst=[],
      bounces=[11], bal0=0, cibil=641, dpd=65, enq=9, story="Stress: balance draining ~60% in 11 months, many new credit enquiries, EMI bounced (SMA-2 range)."),
 dict(id="B005", spend=1.0, name="Iyer Digital Print Studio", city="Pune", state="27", sector="Printing services",
      loan=6_000_000, emi=140_000, base=1_800_000, trend=0.0, credit_ratio=0.94, late_gst=[4, 9], missed_gst=[],
      bounces=[], bal0=0, cibil=734, dpd=0, enq=2, story="Mild: two late GSTR-3B filings, otherwise steady. Should mostly not alert."),
]

def d(y, m, day): return date(y, m, min(day, 28))
def nxt(y, m): return (y + (m == 12), 1 if m == 12 else m + 1)
def gstin(b, i): return f"{b['state']}{'ABCDE'[i]}{'XYZPQ'[i]}FM{1000+i*111}K1Z{i+3}"   # fictional

def write(path, rows, head):
    with open(path, "w", newline="") as f:
        w = csv.writer(f); w.writerow(head); w.writerows(rows)

index = []
for i, b in enumerate(B):
    folder = os.path.join(OUT, f"{b['id']}_{b['name'].split()[0]}"); os.makedirs(folder, exist_ok=True)
    gst = gstin(b, i); g1, g3, bank = [], [], []
    bal = b["base"] * 1.3; txn = 0
    for k, (y, m) in enumerate(MONTHS):
        period = f"{m:02d}{y}"
        sales = b["base"] * (1 + b["trend"]) ** k * random.uniform(0.92, 1.08)
        b2b = round(sales * random.uniform(.72, .85)); b2c = round(sales * random.uniform(.1, .2)); exp = round(sales - b2b - b2c)
        taxable = b2b + b2c + exp; igst_share = random.uniform(.2, .4)
        tax = round((b2b + b2c) * 0.18)
        ny, nm = nxt(y, m)
        g1_date = d(ny, nm, random.randint(8, 11))
        # GSTR-1 filed on time unless GST is missed
        g1.append([gst, period, b2b, b2c, exp, taxable, tax, round(tax*igst_share), round(tax*(1-igst_share)/2), round(tax*(1-igst_share)/2),
                   "NOT_FILED" if k in b["missed_gst"] else "FILED", "" if k in b["missed_gst"] else g1_date.isoformat()])
        itc = round(tax * random.uniform(.55, .75)); cash = tax - itc
        if k in b["missed_gst"]: status, fdate = "NOT_FILED", ""
        elif k in b["late_gst"]: status, fdate = "FILED_LATE", d(ny, nm, random.randint(26, 28)).isoformat()
        else: status, fdate = "FILED", d(ny, nm, random.randint(17, 20)).isoformat()
        g3.append([gst, period, taxable, round(tax*igst_share), round(tax*(1-igst_share)/2), round(tax*(1-igst_share)/2), itc, cash,
                   status, fdate, 0 if status != "FILED_LATE" else round(cash*0.002*random.randint(5, 9))])
        # ---- bank txns for this month
        inflow = (b2b + b2c + exp) * b["credit_ratio"]
        parts = random.randint(6, 9); cuts = sorted(random.random() for _ in range(parts - 1))
        shares = [y2 - x2 for x2, y2 in zip([0] + cuts, cuts + [1])]
        ev = []
        for sh in shares:
            ev.append((random.randint(2, 27), f"NEFT CR {random.choice(['RAJ TRADERS','METRO RETAIL','SUN ENTERPRISE','BHARAT DIST','OM SALES','GLOBAL EXIM'])}", 0, inflow * sh, ""))
        # costs scale with cash coming in; 'burn' > 0 drains the account over time
        spend = inflow * b["spend"] - b["emi"] - (cash if status != "NOT_FILED" else 0)
        ev.append((random.randint(3, 6), "NEFT DR RAW MATERIAL SUPPLIER", spend * .65, 0, ""))
        ev.append((random.randint(7, 9), "NEFT DR SALARY BATCH", spend * .25, 0, ""))
        ev.append((random.randint(10, 12), "RENT/UTILITIES", spend * .10, 0, ""))
        if status != "NOT_FILED": ev.append((19, "GST PAYMENT (GSTIN CASH LEDGER)", cash, 0, ""))
        if k in b["bounces"]:
            ev += [(5, "EMI RETURN - INSUFFICIENT FUNDS", 0, 0, "ECS RTN"), (5, "RETURN CHARGES + GST", 590, 0, "")]
        else:
            ev.append((5, "EMI AUTO-DEBIT", b["emi"], 0, f"LOAN-{b['id']}"))
        for day, desc, dr, cr, ref in sorted(ev, key=lambda e: e[0]):
            bal += cr - dr; txn += 1
            bank.append([d(y, m, day).isoformat(), f"TXN{txn:05d}", desc, ref, round(dr, 2) or "", round(cr, 2) or "", round(bal, 2)])
    write(f"{folder}/gstr1_monthly.csv", g1, ["gstin","return_period","b2b_taxable","b2c_taxable","export_taxable","total_taxable_value","total_tax","igst","cgst","sgst","status","filing_date"])
    write(f"{folder}/gstr3b_monthly.csv", g3, ["gstin","return_period","outward_taxable_value","igst","cgst","sgst","itc_claimed","tax_paid_cash","status","filing_date","late_fee"])
    write(f"{folder}/bank_statement.csv", bank, ["date","txn_id","description","reference","debit","credit","balance"])
    cibil = dict(borrower_id=b["id"], name=b["name"], pan=f"ABCDE{1000+i}F".upper(), report_date="2026-12-01", cibil_score=b["cibil"],
        active_accounts=[dict(lender="This Bank (fictional)", type="Business term loan", sanctioned=b["loan"], emi=b["emi"], days_past_due=b["dpd"], status="Standard" if b["dpd"] < 30 else "SMA-1" if b["dpd"] < 60 else "SMA-2"),
                         dict(lender="Fictional NBFC Ltd", type="Vehicle loan", sanctioned=1_200_000, emi=28_000, days_past_due=0 if b["dpd"] < 60 else 15, status="Standard")],
        enquiries_last_6_months=b["enq"], written_off_accounts=0, suit_filed=False)
    json.dump(cibil, open(f"{folder}/cibil.json", "w"), indent=2)
    index.append(dict(id=b["id"], name=b["name"], gstin=gst, city=b["city"], sector=b["sector"], sanctioned_loan=b["loan"], emi=b["emi"], cibil=b["cibil"], story=b["story"]))
json.dump(index, open(f"{OUT}/index.json", "w"), indent=2)
print("done")
