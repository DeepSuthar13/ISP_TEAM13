// Loads the team's mock data (data/mock.json, converted from LoanGuard_mock_data.xlsx).
// The workbook's answer-sheet tab is deliberately NOT converted into mock.json: the agent must never see it.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const dir = dirname(fileURLToPath(import.meta.url))
export const DATA = JSON.parse(readFileSync(join(dir, '..', 'data', 'mock.json'), 'utf8'))

export const LAKH = 100000
export const PERIOD = { from: '2025-12', to: '2026-11', check: '2026-12', data_arrived: '2026-12-01' }
export const MONTHS = ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']

// GST return periods look like "122025" (MMYYYY); the rest of the code uses "2025-12".
export const periodToMonth = (p) => `${String(p).slice(2)}-${String(p).slice(0, 2)}`
export const monthLabel = (m) => new Date(m + '-15').toLocaleString('en-IN', { month: 'short', year: 'numeric' })

export function listBorrowerIds(data = DATA) {
  return data.borrowers.map((b) => b.borrower_id)
}

// Everything we hold about one borrower, grouped for easy use.
export function getBorrower(id, data = DATA) {
  const p = data.borrowers.find((b) => b.borrower_id === id)
  if (!p) return null
  const by = (rows) => rows.filter((r) => r.borrower_id === id)
  return {
    id,
    name: p.name,
    city: p.city,
    sector: p.sector,
    gstin: p.gstin,
    data_source: p.data_source || null,
    loan: {
      sanctioned: p.loan_sanctioned,
      interest_pct: p.interest_rate_pct,
      tenure_months: p.tenure_months,
      emi: p.emi,
      outstanding: p.outstanding_as_on_2026_11_30,
    },
    gstr1: by(data.gstr1_summary),
    invoices: by(data.gstr1_invoices),
    gstr3b: by(data.gstr3b),
    bank: by(data.bank),
    cibil_accounts: by(data.cibil_accounts),
    cibil_monthly: by(data.cibil_monthly),
  }
}
