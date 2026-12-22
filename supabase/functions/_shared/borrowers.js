// The "add borrower" form. In real use the NBFC's loan system supplies these loan terms; here an officer types them.
// The borrower's GST, bank and credit-bureau data come as files (see ingest.js).
import { MONTHS, periodToMonth } from './constants.js'

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/
const PAN = /^[A-Z]{5}\d{4}[A-Z]$/
const LAKH = 100000

const str = (v) => String(v ?? '').trim()
const num = (v) => (v === '' || v == null ? NaN : Number(String(v).replace(/,/g, '')))
const emiFor = (p, ratePct, months) => { const r = ratePct / 1200; return Math.round(r ? (p * r * (1 + r) ** months) / ((1 + r) ** months - 1) : p / months) }

// Checks what the officer typed. Amounts are typed in ₹ lakh. City, sector, PAN and GSTIN may be left blank.
export function readForm(f = {}) {
  const errors = []
  const name = str(f.name), city = str(f.city) || null, sector = str(f.sector) || null
  if (name.length < 2 || name.length > 80) errors.push('Enter the business name (2 to 80 characters).')
  const pan = str(f.pan).toUpperCase() || null, gstin = str(f.gstin).toUpperCase() || null
  if (pan && !PAN.test(pan)) errors.push('PAN must look like ABCDE1234F.')
  if (gstin && !GSTIN.test(gstin)) errors.push('GSTIN must have 15 characters, like 24ABCDE1234F1Z5.')
  if (pan && gstin && PAN.test(pan) && GSTIN.test(gstin) && gstin.slice(2, 12) !== pan) errors.push('The GSTIN does not contain this PAN. Check both.')
  const loan = num(f.loan_lakh) * LAKH, rate = num(f.interest_rate_pct), tenure = Math.round(num(f.tenure_months))
  if (!(loan >= 1 * LAKH && loan <= 500 * LAKH)) errors.push('Loan amount must be between 1 and 500 lakh.')
  if (!(rate >= 1 && rate <= 40)) errors.push('Interest rate must be between 1 and 40 per cent.')
  if (!(tenure >= 6 && tenure <= 360)) errors.push('Tenure must be between 6 and 360 months.')
  let emi = num(f.emi), out = num(f.outstanding_lakh) * LAKH
  if (errors.length) return { ok: false, errors }
  if (!(emi > 0)) emi = emiFor(loan, rate, tenure)
  if (!(out > 0)) out = loan
  if (out > loan) return { ok: false, errors: ['Outstanding amount cannot be more than the loan amount.'] }
  return { ok: true, value: { name, city, sector, pan, gstin, loan_sanctioned: Math.round(loan), interest_rate_pct: rate, tenure_months: tenure, emi: Math.round(emi), outstanding: Math.round(out) } }
}

// How much of the 12-month window has any data at all (for "waiting for data" / "limited history").
export function historyMonths(b) {
  const seen = new Set()
  for (const r of b.gstr1) seen.add(periodToMonth(r.return_period))
  for (const r of b.gstr3b) seen.add(periodToMonth(r.return_period))
  for (const r of b.cibil_monthly) seen.add(r.month)
  for (const r of b.bank) if (r.narration !== 'OPENING BALANCE' && r.txn_date) seen.add(r.txn_date.slice(0, 7))
  return MONTHS.filter((m) => seen.has(m)).length
}
export const FULL_MONTHS = 6 // fewer than this = "limited history"
