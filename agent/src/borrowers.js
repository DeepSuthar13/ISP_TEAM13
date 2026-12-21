// Adding borrowers to an NBFC's workspace: the add form, the sample-data generator and the file import.
// In real use the NBFC's loan system and the Account Aggregator supply this. Here, a form, a file and a generator stand in for that feed.
import { randomInt } from 'node:crypto'
import { TABLES } from './store.js'
import { DATA, PERIOD, MONTHS } from './data.js'

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/
const PAN = /^[A-Z]{5}\d{4}[A-Z]$/
const LAKH = 100000

// Sample data is made by copying one of the five hand-made borrowers and rescaling it to the new loan.
export const PROFILES = {
  healthy: { template: 'B001', label: 'Healthy business', blurb: 'Steady sales, filings on time, EMIs paid.' },
  mixed: { template: 'B005', label: 'Mixed signals', blurb: 'Some things do not quite add up.' },
  stressed: { template: 'B004', label: 'Under stress', blurb: 'Returned EMIs, falling balance, weaker credit score.' },
}

const str = (v) => String(v ?? '').trim()
const num = (v) => (v === '' || v == null ? NaN : Number(String(v).replace(/,/g, '')))
const rnd = (chars, n) => Array.from({ length: n }, () => chars[randomInt(chars.length)]).join('')
const LET = 'ABCDEFGHJKLMNPQRSTUVWXYZ', DIG = '0123456789'
export const makePan = () => rnd(LET, 5) + rnd(DIG, 4) + rnd(LET, 1)
export const makeGstin = (pan, state = '27') => state + pan + '1Z' + rnd(LET + DIG, 1)
const emiFor = (p, ratePct, months) => { const r = ratePct / 1200; return Math.round(r ? (p * r * (1 + r) ** months) / ((1 + r) ** months - 1) : p / months) }

// Checks what the officer typed. Amounts are typed in ₹ lakh.
export function readForm(f = {}, { allowBlankIds = false } = {}) {
  const errors = []
  const name = str(f.name), city = str(f.city), sector = str(f.sector)
  if (name.length < 2 || name.length > 80) errors.push('Enter the business name (2 to 80 characters).')
  if (!city) errors.push('Enter the city.')
  if (!sector) errors.push('Enter the sector, for example "Food processing".')
  let pan = str(f.pan).toUpperCase(), gstin = str(f.gstin).toUpperCase()
  if (!allowBlankIds || pan) if (!PAN.test(pan)) errors.push('PAN must look like ABCDE1234F.')
  if (!allowBlankIds || gstin) if (!GSTIN.test(gstin)) errors.push('GSTIN must have 15 characters, like 24ABCDE1234F1Z5.')
  if (PAN.test(pan) && GSTIN.test(gstin) && gstin.slice(2, 12) !== pan) errors.push('The GSTIN does not contain this PAN. Check both.')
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

export function borrowerRow(id, v) {
  const pan = v.pan || makePan(), gstin = v.gstin || makeGstin(pan)
  return { borrower_id: id, name: v.name, gstin, pan, city: v.city, state_code: gstin.slice(0, 2), sector: v.sector, loan_sanctioned: v.loan_sanctioned, interest_rate_pct: v.interest_rate_pct, tenure_months: v.tenure_months, emi: v.emi, outstanding_as_on_2026_11_30: v.outstanding, data_as_on: PERIOD.data_arrived }
}

const MONEY = {
  gstr1_summary: ['b2b_taxable', 'b2c_taxable', 'export_taxable', 'total_taxable_value', 'igst', 'cgst', 'sgst', 'total_tax'],
  gstr1_invoices: ['taxable_value', 'igst', 'cgst', 'sgst', 'invoice_value'],
  gstr3b: ['outward_taxable_value', 'igst', 'cgst', 'sgst', 'itc_claimed', 'tax_paid_cash'],
  bank: ['debit', 'credit', 'balance'],
  cibil_accounts: ['sanctioned', 'outstanding', 'emi'],
}
const r2 = (x) => Math.round(x * 100) / 100

// Sample rows for a borrower row that is already built. Returns the data tables only (not the borrower row).
export function sampleData(profile, row, base = DATA) {
  const p = PROFILES[profile]
  if (!p) throw new Error(`Unknown sample type "${profile}". Use ${Object.keys(PROFILES).join(', ')}.`)
  const tpl = base.borrowers.find((b) => b.borrower_id === p.template)
  if (!tpl) throw new Error('The sample borrowers are not available in this installation.')
  const k = Math.min(10, Math.max(0.1, row.emi / tpl.emi))
  const account = rnd(DIG, 12)
  const swap = (s) => s.split(tpl.borrower_id).join(row.borrower_id).split(tpl.gstin).join(row.gstin).split(tpl.pan).join(row.pan).split(tpl.account_no || '\u0000').join(account)
  const out = {}
  for (const t of TABLES.filter((x) => x !== 'borrowers')) {
    out[t] = base[t].filter((r) => r.borrower_id === tpl.borrower_id).map((r) => {
      const c = {}
      for (const [key, v] of Object.entries(r)) c[key] = typeof v === 'string' ? swap(v) : v
      for (const key of MONEY[t] || []) if (typeof c[key] === 'number') c[key] = r2(r[key] * k)
      if (c.account_no) c.account_no = account
      c.borrower_id = row.borrower_id
      return c
    })
  }
  // The row for this very loan in the credit report must match the loan on file.
  for (const a of out.cibil_accounts) if (/this loan/i.test(a.lender)) { a.sanctioned = row.loan_sanctioned; a.outstanding = row.outstanding_as_on_2026_11_30; a.emi = row.emi }
  return out
}

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
const REQUIRED = {
  borrowers: ['borrower_id', 'name', 'gstin', 'pan', 'city', 'sector', 'loan_sanctioned', 'interest_rate_pct', 'tenure_months', 'emi', 'outstanding_as_on_2026_11_30'],
  gstr1_summary: ['borrower_id', 'source_id', 'return_period', 'filing_status', 'total_taxable_value'],
  gstr1_invoices: ['borrower_id', 'source_id', 'invoice_no', 'buyer_name', 'taxable_value'],
  gstr3b: ['borrower_id', 'source_id', 'return_period', 'filing_status'],
  bank: ['borrower_id', 'source_id', 'txn_date', 'narration'],
  cibil_accounts: ['borrower_id', 'source_id', 'cibil_score', 'lender'],
  cibil_monthly: ['borrower_id', 'source_id', 'month', 'cibil_score'],
}

// Checks a data file before anything is saved. Returns every problem found (the first 12), or the clean pack.
export function readPack(pack, existingIds = new Set()) {
  const errors = []
  const add = (m) => { if (errors.length < 12) errors.push(m) }
  if (!pack || typeof pack !== 'object' || Array.isArray(pack)) return { ok: false, errors: ['The file must be a LoanGuard data file (a JSON object with a "borrowers" list). Download the template to see the layout.'] }
  const out = {}
  for (const t of TABLES) {
    const rows = pack[t] ?? []
    if (!Array.isArray(rows)) { add(`"${t}" must be a list.`); continue }
    out[t] = rows
    rows.forEach((r, i) => {
      if (!r || typeof r !== 'object') return add(`${t} row ${i + 1} is not a record.`)
      for (const f of REQUIRED[t]) if (r[f] == null || r[f] === '') add(`${t} row ${i + 1}: "${f}" is missing.`)
      for (const f of MONEY[t] || []) if (r[f] != null && typeof r[f] !== 'number') add(`${t} row ${i + 1}: "${f}" must be a number.`)
    })
  }
  if (errors.length) return { ok: false, errors }
  const ids = new Set()
  for (const b of out.borrowers) {
    const id = String(b.borrower_id)
    if (!/^[A-Za-z0-9_-]{1,20}$/.test(id)) add(`Borrower id "${id}" may only use letters, numbers, - and _ (max 20).`)
    if (ids.has(id)) add(`Borrower id ${id} appears twice in the file.`)
    if (existingIds.has(id)) add(`Borrower id ${id} already exists in your workspace.`)
    ids.add(id)
    if (!GSTIN.test(String(b.gstin))) add(`${id}: GSTIN "${b.gstin}" is not in the right format.`)
    if (!PAN.test(String(b.pan))) add(`${id}: PAN "${b.pan}" is not in the right format.`)
    for (const f of ['loan_sanctioned', 'interest_rate_pct', 'tenure_months', 'emi', 'outstanding_as_on_2026_11_30']) if (!(Number(b[f]) > 0)) add(`${id}: "${f}" must be a number above zero.`)
  }
  for (const t of TABLES.filter((x) => x !== 'borrowers')) for (const r of out[t]) if (!ids.has(String(r.borrower_id))) { add(`${t}: a row refers to borrower "${r.borrower_id}", who is not in this file.`); break }
  for (const r of out.bank) if (!isDate(r.txn_date)) { add(`bank: "${r.txn_date}" is not a date like 2026-03-15.`); break }
  if (errors.length) return { ok: false, errors }
  const total = TABLES.reduce((a, t) => a + out[t].length, 0)
  if (total > 60000) return { ok: false, errors: ['The file is too large for the demo (more than 60,000 rows).'] }
  return { ok: true, pack: out }
}

// A small example file for the download button: one sample borrower, trimmed to its first rows, so people can see every column.
export function template(base = DATA) {
  const id = 'B900', tpl = base.borrowers[0]
  const row = borrowerRow(id, { name: 'Example Traders (replace me)', city: 'Pune', sector: 'Trading', pan: 'ABCDE1234F', gstin: '27ABCDE1234F1Z5', loan_sanctioned: 5000000, interest_rate_pct: 11, tenure_months: 60, emi: 108000, outstanding: 4200000 })
  const s = sampleData('healthy', row, base)
  const keep = (rows, n) => rows.slice(0, n)
  return {
    _readme: 'LoanGuard data file. Replace the example rows with your own. Dates are YYYY-MM-DD, return periods are MMYYYY, amounts are in rupees. Real files hold 12 months (Dec 2025 to Nov 2026) per borrower. Each table is a list; every row needs the same borrower_id.',
    borrowers: [row],
    gstr1_summary: keep(s.gstr1_summary, 2), gstr1_invoices: keep(s.gstr1_invoices, 2), gstr3b: keep(s.gstr3b, 2),
    bank: keep(s.bank, 4), cibil_accounts: keep(s.cibil_accounts, 2), cibil_monthly: keep(s.cibil_monthly, 2),
  }
}

// How much of the 12-month window has any data at all (for "waiting for data" / "limited history").
export function historyMonths(b) {
  const seen = new Set()
  for (const r of b.gstr1) seen.add(`${r.return_period.slice(2)}-${r.return_period.slice(0, 2)}`)
  for (const r of b.gstr3b) seen.add(`${r.return_period.slice(2)}-${r.return_period.slice(0, 2)}`)
  for (const r of b.cibil_monthly) seen.add(r.month)
  for (const r of b.bank) if (r.narration !== 'OPENING BALANCE' && r.txn_date) seen.add(r.txn_date.slice(0, 7))
  return MONTHS.filter((m) => seen.has(m)).length
}
export const FULL_MONTHS = 6 // fewer than this = "limited history"
