"""Combine the per-borrower mock files into one Excel workbook: data/mock_data_all.xlsx"""
import csv, json, glob, os
from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter

here = os.path.dirname(os.path.abspath(__file__)); mock = os.path.join(here, "mock")
wb = Workbook(); wb.remove(wb.active)

def num(v):
    try: return float(v) if "." in v else int(v)
    except (ValueError, TypeError): return v

def sheet(name, head, rows):
    ws = wb.create_sheet(name); ws.append(head)
    for c in ws[1]: c.font = Font(bold=True)
    for r in rows: ws.append(r)
    ws.freeze_panes = "A2"
    for i, h in enumerate(head, 1):
        w = max(len(str(h)), *(len(str(r[i-1])) for r in rows[:200])) if rows else len(h)
        ws.column_dimensions[get_column_letter(i)].width = min(w + 2, 45)

index = json.load(open(f"{mock}/index.json"))
sheet("Borrowers", list(index[0].keys()), [list(x.values()) for x in index])

for sheet_name, fname in [("GSTR-1", "gstr1_monthly.csv"), ("GSTR-3B", "gstr3b_monthly.csv"), ("Bank Statement", "bank_statement.csv")]:
    rows, head = [], None
    for b in index:
        folder = glob.glob(f"{mock}/{b['id']}_*")[0]
        r = list(csv.reader(open(f"{folder}/{fname}")))
        head = ["borrower_id", "borrower_name"] + r[0]
        rows += [[b["id"], b["name"]] + [num(v) if h not in ("gstin","return_period","txn_id","reference","description","date","status","filing_date") else v for h, v in zip(r[0], row)] for row in r[1:]]
    sheet(sheet_name, head, rows)

rows = []
for b in index:
    c = json.load(open(glob.glob(f"{mock}/{b['id']}_*")[0] + "/cibil.json"))
    for a in c["active_accounts"]:
        rows.append([c["borrower_id"], c["name"], c["pan"], c["report_date"], c["cibil_score"], c["enquiries_last_6_months"],
                     c["written_off_accounts"], c["suit_filed"], a["lender"], a["type"], a["sanctioned"], a["emi"], a["days_past_due"], a["status"]])
sheet("CIBIL", ["borrower_id","borrower_name","pan","report_date","cibil_score","enquiries_last_6_months","written_off_accounts","suit_filed",
                "lender","loan_type","sanctioned","emi","days_past_due","status"], rows)
wb.save(f"{here}/mock_data_all.xlsx"); print("saved")
