"""Builds data/LoanGuard_mock_data.xlsx: made-up MSME borrower data for 12 months (Dec-2025 .. Nov-2026).
Every name, GSTIN, PAN and account is fictional. Run: python3 data/generate_mock.py"""
import random, os, datetime as dt
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter

random.seed(2026)
HERE = os.path.dirname(os.path.abspath(__file__))
D = dt.date
MONTHS = [(2025, 12)] + [(2026, m) for m in range(1, 12)]          # k = 0..11
START, END, ASOF = D(2025, 12, 1), D(2026, 11, 30), D(2026, 12, 1)
UP = "ABCDEFGHJKLMNPQRSTUVWXYZ"

def nxt(y, m): return (y + (m == 12), 1 if m == 12 else m + 1)
def mend(y, m):
    ny, nm = nxt(y, m); return D(ny, nm, 1) - dt.timedelta(days=1)
def sma(dpd): return "Standard" if dpd == 0 else "SMA-0" if dpd <= 30 else "SMA-1" if dpd <= 60 else "SMA-2" if dpd <= 90 else "NPA"
def fy(d): return "25-26" if d < D(2026, 4, 1) else "26-27"
def ref(n=11): return "".join(random.choices("0123456789", k=n))

BUYERS = ["Rajesh Traders","Metro Retail Pvt Ltd","Sun Enterprises","Bharat Distributors","Om Sales Corporation","Global Exim LLP","Krishna Wholesale","Anand Brothers","Lakshmi Agencies","Vijay Industries","Sai Trading Co","Shivam Enterprises","Navkar Fabrics","Ambica Sales","Jai Hind Stores","Modern Mart Pvt Ltd","Priya Distributors","Kaveri Traders","Apex Supplies","Royal Merchants","Sagar Impex","Tulsi Wholesalers","Balaji Retail Chain","Deepak & Sons","Gokul Agencies","Hari Om Traders","Ishwar Industries","Jyoti Enterprises","Kalpana Stores","Mahalaxmi Traders"]
SUPPLIERS = ["Raw Material Co","National Metals Ltd","Prime Packaging","Ganga Chemicals","Unity Logistics","Star Components","Western Yarn Mills","Eastern Paper Mart","Tech Parts India","Sri Ram Fuels"]

B = [
 dict(id="B001", name="Shree Ganesh Textiles", city="Surat", st="24", sector="Textile trading", loan=8_000_000, rate=11.0, tenure=84, emi=185_000,
      base=3_200_000, trend=0.010, ratio=0.97, spend=0.97, late=[], missed=[], bounce=[], gst_mismatch=[], taxr=0.05, export=True,
      s_start=750, s_final=762, enq=[0,0,1,0,0,0], init="SGT"),
 dict(id="B002", name="Patel Auto Components", city="Rajkot", st="24", sector="Auto parts manufacturing", loan=15_000_000, rate=11.5, tenure=84, emi=340_000,
      base=5_100_000, trend=-0.035, ratio=0.93, spend=1.12, late=[6, 7], missed=[9, 10], bounce=[10, 11], gst_mismatch=[], taxr=0.18, export=True,
      s_start=735, s_final=668, enq=[0,0,1,1,1,1], init="PAC"),
 dict(id="B003", name="Mehta Agro Foods", city="Nashik", st="27", sector="Food processing", loan=22_000_000, rate=10.5, tenure=84, emi=450_000,
      base=6_000_000, trend=0.005, ratio=0.55, spend=0.98, late=[], missed=[], bounce=[], gst_mismatch=[], taxr=0.12, export=True,
      s_start=718, s_final=715, enq=[1,1,1,1,1,1], init="MAF"),
 dict(id="B004", name="Khan Steel Fabricators", city="Indore", st="23", sector="Steel fabrication", loan=30_000_000, rate=11.75, tenure=96, emi=620_000,
      base=7_500_000, trend=-0.015, ratio=0.90, spend=1.12, late=[], missed=[], bounce=[9, 10, 11], gst_mismatch=[8, 9, 10, 11], taxr=0.18, export=False,
      s_start=712, s_final=631, enq=[1,1,2,2,2,1], init="KSF"),
 dict(id="B005", name="Iyer Digital Print Studio", city="Pune", st="27", sector="Printing services", loan=6_000_000, rate=12.0, tenure=60, emi=140_000,
      base=1_800_000, trend=0.0, ratio=0.95, spend=1.0, late=[4, 9], missed=[], bounce=[], gst_mismatch=[], taxr=0.18, export=False,
      s_start=730, s_final=734, enq=[0,1,0,1,0,0], init="IDP"),
]
MON_NAME = lambda k: f"{MONTHS[k][0]}-{MONTHS[k][1]:02d}"

sheets = {k: [] for k in ["Borrowers","GSTR1_Invoices","GSTR1_Summary","GSTR3B","Bank_Statement","CIBIL_Accounts","CIBIL_Monthly","Answer_Key"]}
HEAD = {
 "Borrowers": ["borrower_id","name","gstin","pan","city","state_code","sector","loan_sanctioned","interest_rate_pct","tenure_months","emi","outstanding_as_on_2026_11_30","data_as_on"],
 "GSTR1_Invoices": ["source_id","borrower_id","gstin","return_period","invoice_no","invoice_date","supply_type","buyer_name","buyer_gstin","place_of_supply","taxable_value","igst","cgst","sgst","invoice_value"],
 "GSTR1_Summary": ["source_id","borrower_id","gstin","return_period","filing_status","filing_date","invoice_count","b2b_taxable","b2c_taxable","export_taxable","total_taxable_value","igst","cgst","sgst","total_tax"],
 "GSTR3B": ["source_id","borrower_id","gstin","return_period","filing_status","filing_date","due_date","outward_taxable_value","igst","cgst","sgst","itc_claimed","tax_paid_cash","late_fee"],
 "Bank_Statement": ["source_id","borrower_id","account_no","txn_date","narration","mode","reference","debit","credit","balance"],
 "CIBIL_Accounts": ["source_id","borrower_id","pan","report_date","cibil_score","lender","loan_type","sanctioned","outstanding","emi","days_past_due","status","repayment_history_12m_dpd"],
 "CIBIL_Monthly": ["source_id","borrower_id","month","cibil_score","days_past_due_month_end","sma_status","new_enquiries_in_month","enquiries_last_6m","this_bank_emi_paid"],
 "Answer_Key": ["borrower_id","month","expected_signal","detail"],
}
summary_info = {}

for bi, b in enumerate(B):
    bid = b["id"]
    pan = "".join(random.choices(UP, k=5)) + str(random.randint(1000, 9999)) + random.choice(UP)
    gstin = f"{b['st']}{pan}1Z{random.choice(UP)}"
    acct = f"50{random.randint(10**9, 10**10-1)}"
    buyers = [(n, f"{random.choice([b['st']]*3+['24','27','29','33','07'])}{''.join(random.choices(UP,k=5))}{random.randint(1000,9999)}{random.choice(UP)}1Z{random.choice(UP)}")
              for n in random.sample(BUYERS, 9)]
    sups = random.sample(SUPPLIERS, 4)
    seq = {"25-26": 0, "26-27": 0}

    # ---------- invoices (Nov-25 included only to generate receipts that land in Dec-25)
    inv, credits = [], []                     # credits: (date, amount, narration, mode, ref)
    for k in range(-1, 12):
        y, m = (2025, 11) if k == -1 else MONTHS[k]
        sales = b["base"] * (1 + b["trend"]) ** max(k, 0) * random.uniform(.93, 1.07)
        n = random.randint(14, 24); w = [random.lognormvariate(0, .6) for _ in range(n)]; s = sum(w)
        for wi in sorted(w, key=lambda _: random.random()):
            amt = round(sales * wi / s, 2); day = random.randint(1, 28); idate = D(y, m, day)
            r = random.random()
            typ = "B2B" if r < .78 else "B2C" if (r < .92 or not b["export"]) else "EXPORT"
            seq[fy(idate)] += 1
            no = f"{b['init']}/{fy(idate)}/{seq[fy(idate)]:04d}"
            if typ == "B2C": bn, bg, pos = "Unregistered customers", "", b["st"]
            else:
                bn, bg = random.choice(buyers); pos = "96" if typ == "EXPORT" else bg[:2]
            tax = 0.0 if typ == "EXPORT" else round(amt * b["taxr"], 2)
            inter = typ == "B2B" and pos != b["st"]
            igst = tax if inter else 0.0; cg = 0.0 if inter else round(tax / 2, 2)
            inv.append(dict(k=k, no=no, date=idate, typ=typ, bn=bn, bg=bg, pos=pos, tx=amt, igst=igst, cgst=cg, sgst=cg, val=round(amt + tax, 2)))
    for x in inv:
        if x["typ"] == "B2C":
            continue
        if random.random() < min(b["ratio"], .995):
            lag = random.randint(20, 60) if x["typ"] == "EXPORT" else random.randint(8, 42)
            pd_ = x["date"] + dt.timedelta(days=lag)
            amt = x["val"] if random.random() > .08 else round(x["val"] * random.uniform(.6, .9), 2)
            mode = "RTGS" if amt >= 200000 and random.random() < .6 else random.choices(["NEFT","IMPS","UPI","CHQ"], [55, 12, 13, 20])[0]
            if mode == "UPI" and amt > 100000: mode = "NEFT"
            tag = f"/{x['no']}" if random.random() < .6 else ""
            bn = x["bn"].upper()
            nar = {"NEFT": f"NEFT/N{ref()}/{bn}{tag}", "RTGS": f"RTGS/R{ref()}/{bn}{tag}", "IMPS": f"IMPS/{ref(12)}/{bn}{tag}",
                   "UPI": f"UPI/{ref(12)}/{bn}/PAYMENT{tag}", "CHQ": f"CHQ DEP {random.randint(100000,999999)}/{bn}{tag}"}[mode]
            credits.append((pd_, amt, nar, mode, nar.split("/")[1] if "/" in nar else ""))
    for k in range(-1, 12):                                    # B2C card/UPI settlements, 4 a month
        y, m = (2025, 11) if k == -1 else MONTHS[k]
        tot = sum(x["val"] for x in inv if x["k"] == k and x["typ"] == "B2C") * min(1, b["ratio"] + .1)
        for day in (7, 14, 21, 28):
            credits.append((D(y, m, day), round(tot / 4 * random.uniform(.85, 1.15), 2), f"UPI/POS SETTLEMENT/{ref(10)}", "UPI", ref(10)))
    credits = [c for c in credits if START <= c[0] <= END]

    # ---------- GSTR-1 / GSTR-3B
    outward, tax_paid_cash = {}, {}
    for k, (y, m) in enumerate(MONTHS):
        per = f"{m:02d}{y}"; ny, nm = nxt(y, m)
        notf = k in b["missed"]
        rows = [x for x in inv if x["k"] == k]
        g1d = D(ny, nm, random.randint(8, 11))
        sid1 = f"GSTR1-{bid}-{per}"
        if notf:
            sheets["GSTR1_Summary"].append([sid1, bid, gstin, per, "NOT_FILED", None, None, None, None, None, None, None, None, None, None])
        else:
            for x in sorted(rows, key=lambda z: z["date"]):
                sheets["GSTR1_Invoices"].append([f"GSTR1-INV-{bid}-{x['no'].replace('/','-')}", bid, gstin, per, x["no"], x["date"], x["typ"], x["bn"], x["bg"] or None, x["pos"], x["tx"], x["igst"], x["cgst"], x["sgst"], x["val"]])
            sm = lambda t, f: round(sum(z[f] for z in rows if z["typ"] == t), 2)
            tt = round(sum(z["tx"] for z in rows), 2); ig = round(sum(z["igst"] for z in rows), 2); cg = round(sum(z["cgst"] for z in rows), 2)
            sheets["GSTR1_Summary"].append([sid1, bid, gstin, per, "FILED", g1d, len(rows), sm("B2B","tx"), sm("B2C","tx"), sm("EXPORT","tx"), tt, ig, cg, cg, round(ig + 2 * cg, 2)])
        # 3B
        due = D(ny, nm, 20); sid3 = f"GSTR3B-{bid}-{per}"
        if notf:
            sheets["GSTR3B"].append([sid3, bid, gstin, per, "NOT_FILED", None, due, None, None, None, None, None, None, None]); continue
        f = .88 if k in b["gst_mismatch"] else 1.0
        tt3, ig3, cg3 = round(tt * f, 2), round(ig * f, 2), round(cg * f, 2)
        tax = ig3 + 2 * cg3; itc = round(tax * random.uniform(.55, .75), 2); cash = round(tax - itc, 2)
        if k in b["late"]: st, fd = "FILED_LATE", D(ny, nm, random.randint(26, 28))
        else: st, fd = "FILED", D(ny, nm, random.randint(14, 18))
        fee = round(50 * (fd - due).days, 2) if st == "FILED_LATE" else 0
        sheets["GSTR3B"].append([sid3, bid, gstin, per, st, fd, due, tt3, ig3, cg3, cg3, itc, cash, fee])
        outward[k] = tt3; tax_paid_cash[fd] = (cash + fee, per)

    # ---------- bank statement, built chronologically
    bal = round(b["base"] * 1.3, 2); no_ = 0
    bank = []
    def post(d, nar, mode, rf, dr, cr):
        nonlocal_bal[0] = round(nonlocal_bal[0] - dr + cr, 2); cnt[0] += 1
        bank.append([f"BANK-{bid}-{cnt[0]:05d}", bid, acct, d, nar, mode, rf, round(dr, 2) or None, round(cr, 2) or None, nonlocal_bal[0]])
    nonlocal_bal, cnt = [bal], [0]
    bank.append([f"BANK-{bid}-00000", bid, acct, START, "OPENING BALANCE", "", "", None, None, bal])
    for k, (y, m) in enumerate(MONTHS):
        mcr = [c for c in credits if c[0].year == y and c[0].month == m]
        tot_cr = sum(c[1] for c in mcr)
        gst_out = [(d_, v[0], v[1]) for d_, v in tax_paid_cash.items() if d_.year == y and d_.month == m and d_ <= END]
        out = max(b["spend"] * tot_cr - b["emi"] - sum(g[1] for g in gst_out), .2 * tot_cr)
        ev = [(c[0], 1, "CR", c) for c in mcr]
        for g in gst_out: ev.append((g[0], 1, "GST", g))
        ev.append((D(y, m, 5), 2, "EMI", None))
        for _ in range(random.randint(2, 4)): ev.append((D(y, m, random.randint(2, 27)), 1, "SUP", out * .6 / 3))
        ev += [(D(y, m, 28), 1, "SAL", out * .24), (D(y, m, 10), 1, "RENT", out * .05), (D(y, m, 15), 1, "ELEC", out * .03)]
        for _ in range(3): ev.append((D(y, m, random.randint(1, 28)), 1, "MISC", out * .08 / 3))
        floor = 20_000 if k in b["bounce"] else b["emi"] * 1.2
        for d_, _, kind, p in sorted(ev, key=lambda e: (e[0], e[1])):
            B_ = nonlocal_bal[0]
            if kind == "CR": post(d_, p[2], p[3], p[4], 0, p[1])
            elif kind == "GST":
                post(d_, f"GST PAYMENT/CASH LEDGER/{p[2]}/CIN{ref(9)}", "NETBANK", ref(9), p[1], 0)
            elif kind == "EMI":
                if k in b["bounce"]:
                    if B_ >= b["emi"]:
                        post(D(y, m, 4), f"CHQ PAID {random.randint(100000,999999)}/{sups[0].upper()}/ADVANCE", "CHQ", ref(6), B_ - b["emi"] * .35, 0)
                    post(d_, f"NACH RETURN CHG/EMI LOAN-{bid}/INSUFFICIENT FUNDS", "NACH", ref(9), 696.2, 0)
                else: post(d_, f"NACH DR/EMI LOAN-{bid}/{(MON_NAME(k))}", "NACH", ref(9), b["emi"], 0)
            else:
                amt = round(p * random.uniform(.9, 1.1), 2)
                amt = min(amt, max(0, B_ - floor))
                if amt < 1000: continue
                if kind == "SUP":
                    s_ = random.choice(sups).upper(); md = random.choice(["NEFT", "RTGS", "CHQ"]) if amt > 200000 else random.choice(["NEFT", "IMPS", "CHQ"])
                    nar = f"{md}/{ref()}/{s_}" if md != "CHQ" else f"CHQ PAID {random.randint(100000,999999)}/{s_}"
                    post(d_, nar, md, ref(10), amt, 0)
                elif kind == "SAL": post(d_, "NEFT/SALARY BATCH/PAYROLL", "NEFT", ref(10), amt, 0)
                elif kind == "RENT": post(d_, "NEFT/RENT/PREMISES LANDLORD", "NEFT", ref(10), amt, 0)
                elif kind == "ELEC": post(d_, "BILLPAY/ELECTRICITY BOARD", "BILLPAY", ref(10), amt, 0)
                else: post(d_, random.choice(["UPI/FUEL STATION", "UPI/COURIER SERVICES", "UPI/TRAVEL EXPENSE", "POS/OFFICE SUPPLIES"]), "UPI", ref(12), amt, 0)
    sheets["Bank_Statement"] += bank

    # ---------- CIBIL
    dpds, scores, enqm = [], [], [0] * 6 + b["enq"]
    streak = 0; out_amt = b["loan"] * .8; r = b["rate"] / 1200; hist = []
    for k in range(12):
        streak = streak + 1 if k in b["bounce"] else 0
        dpd = 0 if streak == 0 else 25 + 30 * (streak - 1)
        sc = round(b["s_start"] + (b["s_final"] - b["s_start"]) * k / 11 + (random.uniform(-2, 2) if k not in (0, 11) else 0))
        if k not in b["bounce"]: out_amt -= max(0, b["emi"] - out_amt * r)
        e6 = sum(enqm[max(0, k - 5):k + 1]); dpds.append(dpd)
        sheets["CIBIL_Monthly"].append([f"CIBIL-{bid}-{MON_NAME(k)}", bid, MON_NAME(k), sc, dpd, sma(dpd), enqm[k], e6, "N" if k in b["bounce"] else "Y"])
    hist = " ".join(f"{x:03d}" for x in dpds)
    sheets["CIBIL_Accounts"].append([f"CIBIL-{bid}-ACC1", bid, pan, ASOF, sheets["CIBIL_Monthly"][-1][3], "Lender Bank (this loan)", "Business term loan", b["loan"], round(out_amt), b["emi"], dpds[-1], sma(dpds[-1]), hist])
    nbfc_dpd = 15 if dpds[-1] >= 55 else 0
    sheets["CIBIL_Accounts"].append([f"CIBIL-{bid}-ACC2", bid, pan, ASOF, sheets["CIBIL_Monthly"][-1][3], "Fictional NBFC Ltd", "Vehicle loan", 1_200_000, 700_000, 28_000, nbfc_dpd, sma(nbfc_dpd), " ".join(["000"] * 9 + ["000", "000", f"{nbfc_dpd:03d}"])])
    sheets["Borrowers"].append([bid, b["name"], gstin, pan, b["city"], b["st"], b["sector"], b["loan"], b["rate"], b["tenure"], b["emi"], round(out_amt), ASOF])

    # ---------- answer key (for the team, not the agent)
    bk = {}
    for rw in bank[1:]:
        if rw[8]: bk[rw[3].strftime("%Y-%m")] = bk.get(rw[3].strftime("%Y-%m"), 0) + rw[8]
    key = sheets["Answer_Key"]
    for k in b["missed"]: key.append([bid, MON_NAME(k), "GSTR-3B/GSTR-1 not filed", "Return period not filed; bank credits continue"])
    for k in b["late"]: key.append([bid, MON_NAME(k), "GSTR-3B filed late", "Filed after the 20th with late fee"])
    for k in b["bounce"]: key.append([bid, MON_NAME(k), "EMI bounced", f"NACH return charge in bank statement; CIBIL DPD {dpds[k]} ({sma(dpds[k])})"])
    for k in b["gst_mismatch"]: key.append([bid, MON_NAME(k), "GSTR-3B outward value lower than GSTR-1", "3B understates by ~12% versus GSTR-1"])
    g1v = {k: next((r_[10] for r_ in sheets["GSTR1_Summary"] if r_[0] == f"GSTR1-{bid}-{MONTHS[k][1]:02d}{MONTHS[k][0]}" and r_[10]), None) for k in range(12)}
    gaps = [k for k in range(12) if g1v[k] and bk.get(MON_NAME(k), 0) < .75 * g1v[k]]
    if bid == "B003": key.append([bid, "2025-12 .. 2026-11", "Bank credits far below GST sales", f"Annual bank credits are {sum(bk.values())/sum(v for v in g1v.values() if v):.0%} of GST taxable sales; {len(gaps)} of 12 months under 75%"])
    if bid in ("B002", "B004"):
        bals = [r_[9] for r_ in bank[1:]]
        key.append([bid, "2025-12 .. 2026-11", "Balance falling", f"Opening ₹{bank[0][9]:,.0f} to closing ₹{bals[-1]:,.0f}"])
    if bid == "B002": key.append([bid, "2025-12 .. 2026-11", "GST sales falling", f"Sales fell ~{1 - g1v[8]/g1v[0]:.0%} from Dec-25 to Aug-26"])
    if bid == "B004": key.append([bid, "2026-06 .. 2026-11", "Credit enquiry surge", f"{sum(b['enq'])} enquiries in last 6 months; CIBIL fell {b['s_start']}→{b['s_final']}"])
    if bid == "B001": key.append([bid, "2025-12 .. 2026-11", "No alert expected", "Healthy borrower: control case"])
    if bid == "B005": key.append([bid, "2025-12 .. 2026-11", "Low-severity only", "Two late GSTR-3B filings; no alert beyond a watch note"])

DICT = [
 ("Borrowers","*","One row per borrower. All identifiers are fictional."),
 ("GSTR1_Invoices","source_id","Unique id of the invoice line. Cite this in memos."),
 ("GSTR1_Invoices","supply_type","B2B = registered buyer; B2C = unregistered buyers; EXPORT = zero-rated."),
 ("GSTR1_Invoices","invoice_value","taxable_value + tax. Months where GSTR-1 was NOT_FILED have no invoice rows."),
 ("GSTR1_Summary","*","Monthly GSTR-1 totals; equals the sum of that month's invoice rows."),
 ("GSTR3B","filing_status","FILED, FILED_LATE (after due_date) or NOT_FILED."),
 ("GSTR3B","itc_claimed / tax_paid_cash","Input tax credit used and tax paid in cash for the month."),
 ("Bank_Statement","narration","Raw bank narration. Customer receipts contain the buyer name and often the invoice number."),
 ("Bank_Statement","balance","Running balance after the row. First row is the opening balance on 2025-12-01."),
 ("Bank_Statement","NACH RETURN CHG","A narration with this text means the EMI was returned for insufficient funds."),
 ("CIBIL_Accounts","*","Credit report as on 2026-12-01: this loan and one NBFC loan."),
 ("CIBIL_Monthly","*","Month-end score, days past due, SMA status and enquiry counts."),
 ("Answer_Key","*","What the data was built to show. For the team's testing only. Do NOT give this sheet to the agent."),
]
wb = Workbook(); wb.remove(wb.active)
def make(name, head, rows):
    ws = wb.create_sheet(name); ws.append(head)
    for c in ws[1]: c.font = Font(bold=True, color="FFFFFF"); c.fill = PatternFill("solid", fgColor="1F3864")
    for r_ in rows: ws.append(r_)
    ws.freeze_panes = "A2"; ws.auto_filter.ref = ws.dimensions
    for i, h in enumerate(head, 1):
        w = max([len(str(h))] + [len(str(r_[i-1])) for r_ in rows[:300] if r_[i-1] is not None] + [8])
        ws.column_dimensions[get_column_letter(i)].width = min(w + 2, 60)
        for cell in ws.iter_cols(min_col=i, max_col=i, min_row=2):
            for c in cell:
                if isinstance(c.value, dt.date): c.number_format = "yyyy-mm-dd"
                elif isinstance(c.value, float) or (isinstance(c.value, int) and h in ("debit","credit","balance","taxable_value","invoice_value","emi","loan_sanctioned","outstanding")): c.number_format = "#,##0.00"
make("Data_Dictionary", ["sheet","column","description"], [list(x) for x in DICT])
for n in ["Borrowers","GSTR1_Invoices","GSTR1_Summary","GSTR3B","Bank_Statement","CIBIL_Accounts","CIBIL_Monthly","Answer_Key"]:
    make(n, HEAD[n], sheets[n])
out = os.path.join(HERE, "LoanGuard_mock_data.xlsx"); wb.save(out)
print({n: len(r) for n, r in sheets.items()})
