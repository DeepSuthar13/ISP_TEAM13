"""Convert data/LoanGuard_mock_data.xlsx into data/mock.json (what the agent reads)
and data/answer_key.json (for scoring only: the agent never loads this file).
Run:  python scripts/xlsx_to_json.py     (needs: pip install openpyxl)
"""
import json, datetime, pathlib, openpyxl

root = pathlib.Path(__file__).resolve().parent.parent / 'data'
wb = openpyxl.load_workbook(root / 'LoanGuard_mock_data.xlsx', data_only=True)

def clean(v):
    if isinstance(v, datetime.datetime): return v.date().isoformat()
    if isinstance(v, float): return round(v, 2)
    return v

def table(name):
    ws = wb[name]
    rows = ws.iter_rows(values_only=True)
    head = next(rows)
    return [{h: clean(v) for h, v in zip(head, r)} for r in rows if any(x is not None for x in r)]

out = {
    'borrowers': table('Borrowers'),
    'gstr1_summary': table('GSTR1_Summary'),
    'gstr1_invoices': table('GSTR1_Invoices'),
    'gstr3b': table('GSTR3B'),
    'bank': table('Bank_Statement'),
    'cibil_accounts': table('CIBIL_Accounts'),
    'cibil_monthly': table('CIBIL_Monthly'),
}
(root / 'mock.json').write_text(json.dumps(out, separators=(',', ':')), encoding='utf-8')
(root / 'answer_key.json').write_text(json.dumps(table('Answer_Key'), indent=1), encoding='utf-8')
print({k: len(v) for k, v in out.items()})
