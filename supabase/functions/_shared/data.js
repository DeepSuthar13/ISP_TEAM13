// Turns the rows read from the database into one borrower's file, grouped for easy use.
// `data` has one list per table: borrowers, gstr1_summary, gstr1_invoices, gstr3b, bank (= bank_statement),
// cibil_accounts, cibil_monthly. Numbers are real numbers and dates are 'YYYY-MM-DD' text (see db.js).
export { LAKH, PERIOD, MONTHS, periodToMonth, monthLabel } from './constants.js'

export const listBorrowerIds = (data) => data.borrowers.map((b) => b.borrower_id)

export function getBorrower(id, data) {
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
      outstanding: p.outstanding,
    },
    gstr1: by(data.gstr1_summary),
    invoices: by(data.gstr1_invoices),
    gstr3b: by(data.gstr3b),
    bank: by(data.bank),
    cibil_accounts: by(data.cibil_accounts),
    cibil_monthly: by(data.cibil_monthly),
  }
}
