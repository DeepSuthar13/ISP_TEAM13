// Reads the files an NBFC uploads for a borrower (CSV, one file per kind of data), checks every row, and builds the rows to store.
// Nothing is saved here: this only returns the clean rows, or every problem found (with file name and row number).
import { MONTHS } from './constants.js'

export const MAX_ROWS = 40000

/* ---------------- CSV reader (RFC 4180: quotes, commas and line breaks inside quotes) ---------------- */
export function parseCsv(text) {
  text = String(text ?? '').replace(/^\uFEFF/, '')
  const first = text.slice(0, text.search(/\r?\n|$/))
  const delim = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ','
  const rows = []
  let row = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += c
    } else if (c === '"' && cell === '') q = true
    else if (c === delim) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some((x) => x.trim() !== '')) rows.push(row)
      row = []
    } else cell += c
  }
  row.push(cell)
  if (row.some((x) => x.trim() !== '')) rows.push(row)
  return rows
}
const headerKey = (h) => String(h).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

/* ---------------- value readers: each returns the clean value, or throws a short message ---------------- */
const blank = (v) => v == null || String(v).trim() === ''
const DATE = (v) => {
  const s = String(v).trim()
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/)
  let y, mo, d
  if (m) [, y, mo, d] = m
  else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [, d, mo, y] = m // Indian style: day first
  else throw new Error(`"${s}" is not a date (use 2026-03-15 or 15/03/2026)`)
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  const t = new Date(iso + 'T00:00:00Z')
  if (Number.isNaN(+t) || t.toISOString().slice(0, 10) !== iso) throw new Error(`"${s}" is not a real date`)
  return iso
}
const NUM = (v) => {
  const n = Number(String(v).replace(/[₹,\s]/g, '').replace(/^\((.*)\)$/, '-$1'))
  if (!Number.isFinite(n)) throw new Error(`"${String(v).trim()}" is not a number`)
  return Math.round(n * 100) / 100
}
const INT = (v) => { const n = NUM(v); if (!Number.isInteger(n)) throw new Error(`"${String(v).trim()}" must be a whole number`); return n }
const PERIOD = (v) => {
  const s = String(v).trim()
  if (/^\d{6}$/.test(s) && +s.slice(0, 2) >= 1 && +s.slice(0, 2) <= 12) return s
  let m = s.match(/^(\d{4})-(\d{2})$/); if (m && +m[2] >= 1 && +m[2] <= 12) return m[2] + m[1]
  throw new Error(`"${s}" is not a return period (use MMYYYY, like 032026)`)
}
const MONTH = (v) => {
  const s = String(v).trim()
  let m = s.match(/^(\d{4})-(\d{2})(?:-\d{2})?$/); if (m && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${m[2]}`
  m = s.match(/^(\d{2})(\d{4})$/); if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${m[1]}`
  throw new Error(`"${s}" is not a month (use 2026-03)`)
}
const TEXT = (v) => String(v).trim()
const ENUM = (...ok) => (v) => { const s = String(v).trim().toUpperCase().replace(/[\s-]+/g, '_'); if (!ok.includes(s)) throw new Error(`"${String(v).trim()}" must be one of ${ok.join(', ')}`); return s }
const YN = (v) => { const s = String(v).trim().toUpperCase(); if (['Y', 'YES', 'PAID', 'TRUE', '1'].includes(s)) return 'Y'; if (['N', 'NO', 'UNPAID', 'RETURNED', 'FALSE', '0'].includes(s)) return 'N'; throw new Error(`"${String(v).trim()}" must be Y or N`) }
const SCORE = (v) => { const n = INT(v); if (n < 300 || n > 900) throw new Error(`score ${n} is outside 300 to 900`); return n }
const NONNEG = (v) => { const n = NUM(v); if (n < 0) throw new Error(`${n} cannot be negative`); return n }
const DPD = (v) => { const n = INT(v); if (n < 0 || n > 999) throw new Error(`days past due ${n} is not valid`); return n }

// col: [name, reader, required?, default]. `signature` columns tell us which kind of data a file holds.
const FILING = ['FILED', 'FILED_LATE', 'NOT_FILED']
export const SPECS = {
  gstr1_summary: {
    label: 'GST sales returns (GSTR-1 summary)', file: 'gstr1_summary.csv', signature: ['total_taxable_value', 'invoice_count', 'b2b_taxable'],
    cols: [['return_period', PERIOD, true], ['filing_status', ENUM(...FILING), true], ['filing_date', DATE], ['invoice_count', INT, false, 0],
      ['b2b_taxable', NONNEG, false, 0], ['b2c_taxable', NONNEG, false, 0], ['export_taxable', NONNEG, false, 0], ['total_taxable_value', NONNEG, 'unless_not_filed', 0],
      ['igst', NONNEG, false, 0], ['cgst', NONNEG, false, 0], ['sgst', NONNEG, false, 0], ['total_tax', NONNEG, false, 0]],
    example: [['032026', 'FILED', '2026-04-11', 24, 1500000, 100000, 0, 1600000, 0, 72000, 72000, 144000], ['042026', 'NOT_FILED', '', '', '', '', '', '', '', '', '', '']],
  },
  gstr1_invoices: {
    label: 'GST sales invoices (GSTR-1 invoice list)', file: 'gstr1_invoices.csv', signature: ['invoice_no'],
    cols: [['invoice_no', TEXT, true], ['invoice_date', DATE, true], ['supply_type', ENUM('B2B', 'B2C', 'EXPORT'), false, 'B2B'], ['buyer_name', TEXT, true], ['buyer_gstin', TEXT], ['place_of_supply', TEXT],
      ['taxable_value', NONNEG, true], ['igst', NONNEG, false, 0], ['cgst', NONNEG, false, 0], ['sgst', NONNEG, false, 0], ['invoice_value', NONNEG], ['return_period', PERIOD]],
    example: [['SGT/25-26/0001', '2026-03-05', 'B2B', 'Jai Hind Stores', '24ABCDE1234F1Z5', '24', 250000, 0, 6250, 6250, 262500, '032026']],
  },
  gstr3b: {
    label: 'GST payment returns (GSTR-3B)', file: 'gstr3b.csv', signature: ['outward_taxable_value', 'due_date', 'itc_claimed'],
    cols: [['return_period', PERIOD, true], ['filing_status', ENUM(...FILING), true], ['filing_date', DATE], ['due_date', DATE, true], ['outward_taxable_value', NONNEG, 'unless_not_filed', 0],
      ['igst', NONNEG, false, 0], ['cgst', NONNEG, false, 0], ['sgst', NONNEG, false, 0], ['itc_claimed', NONNEG, false, 0], ['tax_paid_cash', NONNEG, false, 0], ['late_fee', NONNEG, false, 0]],
    example: [['032026', 'FILED', '2026-04-19', '2026-04-20', 1600000, 0, 72000, 72000, 100000, 44000, 0]],
  },
  bank_statement: {
    label: 'Bank statement', file: 'bank_statement.csv', signature: ['narration'],
    cols: [['txn_date', DATE, true], ['narration', TEXT, true], ['mode', TEXT], ['reference', TEXT], ['debit', NONNEG], ['credit', NONNEG], ['balance', NUM, true], ['account_no', TEXT]],
    example: [['2026-03-03', 'IMPS/123456789012/JAI HIND STORES/SGT/25-26/0001', 'IMPS', '123456789012', '', 262500, 4500000, '507685370089'], ['2026-03-05', 'NACH DR/EMI LOAN', 'NACH', '', 185000, '', 4315000, '507685370089']],
  },
  cibil_accounts: {
    label: 'Credit report: loan accounts (CIBIL)', file: 'cibil_accounts.csv', signature: ['lender'],
    cols: [['report_date', DATE], ['cibil_score', SCORE, true], ['lender', TEXT, true], ['loan_type', TEXT], ['sanctioned', NONNEG], ['outstanding', NONNEG], ['emi', NONNEG], ['days_past_due', DPD, false, 0], ['status', TEXT], ['repayment_history_12m_dpd', TEXT]],
    example: [['2026-12-01', 762, 'Lender Bank (this loan)', 'Business term loan', 8000000, 4805184, 185000, 0, 'Standard', '000 000 000 000 000 000 000 000 000 000 000 000']],
  },
  cibil_monthly: {
    label: 'Credit report: month by month (CIBIL)', file: 'cibil_monthly.csv', signature: ['sma_status', 'days_past_due_month_end', 'this_bank_emi_paid'],
    cols: [['month', MONTH, true], ['cibil_score', SCORE, true], ['days_past_due_month_end', DPD, false, 0], ['sma_status', TEXT, false, 'Standard'], ['new_enquiries_in_month', INT, false, 0], ['enquiries_last_6m', INT, false, 0], ['this_bank_emi_paid', YN, false, 'Y']],
    example: [['2026-03', 750, 0, 'Standard', 0, 0, 'Y']],
  },
}
export const TABLE_ORDER = ['gstr1_summary', 'gstr1_invoices', 'gstr3b', 'bank_statement', 'cibil_accounts', 'cibil_monthly']

const csvCell = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
export const templates = () => TABLE_ORDER.map((t) => {
  const s = SPECS[t], cols = s.cols.map((c) => c[0])
  return { table: t, filename: s.file, label: s.label, columns: cols, required: s.cols.filter((c) => c[2] === true).map((c) => c[0]), csv: [cols, ...s.example].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n' }
})

// Which kind of data is this file? Decided by its column names (the file name is only a fallback).
export function detect(header, fileName = '') {
  const h = new Set(header)
  const hit = TABLE_ORDER.filter((t) => SPECS[t].signature.some((c) => h.has(c)))
  if (hit.length === 1) return hit[0]
  if (hit.length > 1) { const named = hit.find((t) => headerKey(fileName).includes(t.replace('_statement', ''))); if (named) return named; return hit.find((t) => SPECS[t].cols.filter((c) => c[2] === true).every((c) => h.has(c[0]))) || hit[0] }
  const named = TABLE_ORDER.find((t) => headerKey(fileName).includes(t.replace('_statement', '')))
  return named || null
}

const col = (n) => (n.length > 24 ? n.slice(0, 24) + '…' : n)

// files: [{ name, text }]. ctx: { borrowerId, gstin, pan }. Returns { ok, errors, warnings, tables, summary }.
export function readFiles(files, ctx) {
  const errors = [], warnings = []
  const add = (m) => { if (errors.length < 15) errors.push(m) }
  const tables = {}, summary = []
  if (!Array.isArray(files) || !files.length) return { ok: false, errors: ['Choose at least one file.'], warnings, tables, summary }
  let total = 0
  for (const f of files) {
    const name = String(f?.name || 'file').slice(0, 80)
    const grid = parseCsv(f?.text)
    if (grid.length < 2) { add(`${name}: the file is empty (it needs a header row and at least one row of data).`); continue }
    const header = grid[0].map(headerKey)
    const table = detect(header, name)
    if (!table) { add(`${name}: could not tell what this file holds. Download the templates to see the columns each file needs.`); continue }
    const spec = SPECS[table]
    const missing = spec.cols.filter((c) => c[2] === true && !header.includes(c[0])).map((c) => c[0])
    if (missing.length) { add(`${name} (read as ${spec.label}): the column${missing.length > 1 ? 's' : ''} ${missing.map(col).join(', ')} ${missing.length > 1 ? 'are' : 'is'} missing.`); continue }
    if (tables[table]) { add(`${name}: there is already another ${spec.label} file in this upload. Send one file per kind of data.`); continue }
    const idx = Object.fromEntries(spec.cols.map((c) => [c[0], header.indexOf(c[0])]))
    const rows = []
    grid.slice(1).forEach((cells, n) => {
      const at = `${name}, row ${n + 2}`
      const r = {}
      const get = (c) => (idx[c] >= 0 && !blank(cells[idx[c]]) ? cells[idx[c]] : null)
      const status = get('filing_status') ? String(get('filing_status')).trim().toUpperCase().replace(/[\s-]+/g, '_') : null
      for (const [c, read, req, dflt] of spec.cols) {
        const raw = get(c)
        if (raw == null) {
          if (req === true || (req === 'unless_not_filed' && status !== 'NOT_FILED')) { add(`${at}: "${c}" is empty.`); r[c] = undefined; continue }
          r[c] = dflt === undefined ? null : dflt
          continue
        }
        try { r[c] = read(raw) } catch (e) { add(`${at}: ${c}: ${e.message}.`); r[c] = undefined }
      }
      rows.push(r)
    })
    if (rows.some((r) => Object.values(r).includes(undefined))) continue
    total += rows.length
    if (total > MAX_ROWS) { add(`These files hold more than ${MAX_ROWS.toLocaleString('en-IN')} rows. Please upload fewer rows at a time.`); break }
    const built = build(table, rows, ctx, name, add, warnings)
    if (built) { tables[table] = built; summary.push({ file: name, table, label: spec.label, rows: rows.length }) }
  }
  return { ok: errors.length === 0, errors, warnings, tables: errors.length ? {} : tables, summary: errors.length ? [] : summary }
}

const inWindow = (m) => MONTHS.includes(m)
// Adds the ids and the borrower's own ids to each row, and checks the things only a whole file can show.
function build(table, rows, { borrowerId: bid, gstin, pan }, name, add, warnings) {
  const seen = new Set()
  const unique = (key, what) => { if (seen.has(key)) { add(`${name}: ${what} appears twice.`); return false } seen.add(key); return true }
  let outside = 0
  if (table === 'gstr1_summary' || table === 'gstr3b') {
    const tag = table === 'gstr3b' ? 'GSTR3B' : 'GSTR1'
    for (const r of rows) {
      if (!unique(r.return_period, `return period ${r.return_period}`)) return null
      if (!inWindow(r.return_period.slice(2) + '-' + r.return_period.slice(0, 2))) outside++
      Object.assign(r, { source_id: `${tag}-${bid}-${r.return_period}`, borrower_id: bid, gstin })
    }
  } else if (table === 'gstr1_invoices') {
    for (const r of rows) {
      if (!unique(r.invoice_no, `invoice number ${r.invoice_no}`)) return null
      r.return_period ||= r.invoice_date.slice(5, 7) + r.invoice_date.slice(0, 4)
      r.invoice_value ??= Math.round((r.taxable_value + r.igst + r.cgst + r.sgst) * 100) / 100
      if (!inWindow(r.invoice_date.slice(0, 7))) outside++
      Object.assign(r, { source_id: `GSTR1-INV-${bid}-${r.invoice_no.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')}`, borrower_id: bid, gstin })
    }
  } else if (table === 'bank_statement') {
    const lines = rows.map((r, i) => ({ r, i })).sort((a, b) => (a.r.txn_date < b.r.txn_date ? -1 : a.r.txn_date > b.r.txn_date ? 1 : a.i - b.i)).map((x) => x.r)
    const out = []
    let opening = lines.find((r) => /^OPENING BALANCE$/i.test(r.narration))
    if (!opening) { // the loan is judged on movements, so a statement without an opening line gets one worked out from its first transaction
      const f = lines[0]
      opening = { txn_date: f.txn_date.slice(0, 8) + '01', narration: 'OPENING BALANCE', mode: null, reference: null, debit: null, credit: null, balance: Math.round((f.balance - (f.credit || 0) + (f.debit || 0)) * 100) / 100, account_no: f.account_no }
      warnings.push(`${name}: there was no opening balance, so one was worked out from the first transaction.`)
    }
    out.push({ ...opening, narration: 'OPENING BALANCE', debit: null, credit: null })
    let prev = opening.balance, off = 0, n = 0, empty = 0
    for (const r of lines) {
      if (r === opening) continue
      n++
      const d = r.debit || 0, c = r.credit || 0
      if (d > 0 && c > 0) { add(`${name}: the line "${r.narration.slice(0, 40)}" on ${r.txn_date} has both a debit and a credit. A line has one or the other.`); return null }
      if (!d && !c) empty++
      if (Math.abs(prev - d + c - r.balance) > 1) off++
      prev = r.balance
      if (!inWindow(r.txn_date.slice(0, 7))) outside++
      out.push({ ...r, debit: d || null, credit: c || null })
    }
    const many = (x) => x >= 5 && x > lines.length * 0.02 // a stray line or two is normal in a real statement; only a pattern is worth a warning
    if (many(empty)) warnings.push(`${name}: ${empty} line${empty > 1 ? 's have' : ' has'} no amount. ${empty > 1 ? 'They are' : 'It is'} kept as a zero line.`)
    if (many(off)) warnings.push(`${name}: the balance does not follow the debits and credits on ${off} line${off > 1 ? 's' : ''}. Check that the file is in date order and complete.`)
    const acct = out.find((r) => r.account_no)?.account_no || null
    return finish(out, bid, acct, outside, name, warnings)
  } else if (table === 'cibil_accounts') {
    rows.forEach((r, i) => Object.assign(r, { source_id: `CIBIL-${bid}-ACC${i + 1}`, borrower_id: bid, pan }))
  } else if (table === 'cibil_monthly') {
    for (const r of rows) {
      if (!unique(r.month, `month ${r.month}`)) return null
      if (!inWindow(r.month)) outside++
      Object.assign(r, { source_id: `CIBIL-${bid}-${r.month}`, borrower_id: bid })
    }
  }
  if (outside) warnings.push(`${name}: ${outside} row${outside > 1 ? 's are' : ' is'} outside ${MONTHS[0]} to ${MONTHS[11]}. They are saved but the assessment only looks at that window.`)
  return rows
}
function finish(out, bid, acct, outside, name, warnings) {
  if (outside) warnings.push(`${name}: ${outside} line${outside > 1 ? 's are' : ' is'} outside ${MONTHS[0]} to ${MONTHS[11]}. They are saved but the assessment only looks at that window.`)
  return out.map((r, i) => ({ ...r, account_no: r.account_no || acct, source_id: `BANK-${bid}-${String(i).padStart(5, '0')}`, borrower_id: bid }))
}
