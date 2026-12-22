// One-off: writes the demo CSV files in supabase/sample-files/ from the team's original mock data (sample-data/mock.json).
// Three borrowers are included so a demo can show a healthy, a mixed and a stressed business. Run:  node scripts/make-sample-files.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { SPECS, TABLE_ORDER } from '../../functions/_shared/ingest.js'

const here = dirname(fileURLToPath(import.meta.url))
const mock = JSON.parse(readFileSync(join(here, '..', '..', '..', 'sample-data', 'mock.json'), 'utf8'))
const out = join(here, '..', '..', 'sample-files')
const WHO = { healthy: 'B001', mixed: 'B005', stressed: 'B004' }
const KEY = { bank_statement: 'bank' }
const cell = (v) => { const s = v == null ? '' : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
const lines = []
for (const [name, id] of Object.entries(WHO)) {
  const b = mock.borrowers.find((x) => x.borrower_id === id)
  mkdirSync(join(out, name), { recursive: true })
  for (const t of TABLE_ORDER) {
    const cols = SPECS[t].cols.map((c) => c[0])
    const rows = mock[KEY[t] || t].filter((r) => r.borrower_id === id)
    writeFileSync(join(out, name, SPECS[t].file), [cols, ...rows.map((r) => cols.map((c) => r[c]))].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n')
  }
  lines.push(`| ${name} | ${(b.loan_sanctioned / 1e5).toFixed(0)} | ${b.interest_rate_pct} | ${b.tenure_months} | ${b.emi} | ${(b.outstanding_as_on_2026_11_30 / 1e5).toFixed(2)} |`)
}
writeFileSync(join(out, 'README.md'), `# Sample files for a demo

Each folder holds the six files LoanGuard accepts for one borrower (CSV, comma separated). They were made from the team's original
mock data. Use them to show "add a borrower, upload their files" without any real data.

1. Sign in as an NBFC admin and open **Add borrower**.
2. Type the loan terms from the table (the borrower can have any name).
3. Choose **all six files in one folder at once** and press Save.

| Folder | Loan (₹ lakh) | Interest % | Tenure (months) | EMI (₹) | Outstanding (₹ lakh) |
|---|---|---|---|---|---|
${lines.join('\n')}

The files can also be added later from the borrower's "waiting for data" page, and a file replaces the earlier one of the same kind.
Column rules for each file are in the downloadable templates on the Add borrower page.
`)
console.log('written to', out)
