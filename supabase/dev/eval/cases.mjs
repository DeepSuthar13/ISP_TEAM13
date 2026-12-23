// LoanGuard's test set ("exam"): borrowers whose right answer we decided BEFORE running the AI.
//
// 5 come straight from the team's mock data (expected answers from sample-data/answer_key.json).
// The rest are copies of those borrowers with one or more known problems planted in their files:
// bounced EMIs, GST returns filed late or not at all, sales that never reach the bank, a draining
// balance, a falling credit score, a burst of new loan enquiries, missing files. The expected verdict
// for each is the team's judgement, written next to it with the reason. If you disagree with one,
// change it here before you run the exam, never after seeing the AI's answer.
//
// Every case also lists the problems that were planted (`planted`), so the exam can check whether
// the AI actually named them, not only whether it picked the right verdict.
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const mock = JSON.parse(readFileSync(join(here, '..', '..', '..', 'sample-data', 'mock.json'), 'utf8'))
const TABLES = ['gstr1_summary', 'gstr1_invoices', 'gstr3b', 'bank', 'cibil_accounts', 'cibil_monthly']
const MONTHS = ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']
const last = (k) => MONTHS.slice(-k)
const period = (m) => m.slice(5) + m.slice(0, 4) // '2026-09' -> '092026'
const r2 = (x) => Math.round(x * 100) / 100
const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)

// A copy of one mock borrower under a new id (every mention of the old id is renamed too).
function copy(base, id, name) {
  const pick = (rows) => rows.filter((r) => r.borrower_id === base)
  const b = { borrowers: [{ ...mock.borrowers.find((x) => x.borrower_id === base), name }], ...Object.fromEntries(TABLES.map((t) => [t, pick(mock[t])])) }
  const out = JSON.parse(JSON.stringify(b).replaceAll(base, id))
  out.borrowers[0].outstanding = out.borrowers[0].outstanding_as_on_2026_11_30
  return out
}

// Bank balances are a running total, so after any change they are worked out again from the opening balance.
function rebalance(b) {
  let bal = null
  for (const r of b.bank) { bal = bal == null ? r.balance : r2(bal + (r.credit || 0) - (r.debit || 0)); r.balance = bal }
}
const month = (r) => r.txn_date.slice(0, 7)
const isEmi = (r) => /^NACH DR\/EMI LOAN-/.test(r.narration)
const isTax = (r) => /^GST PAYMENT/.test(r.narration)
const isSale = (r) => r.credit && r.narration !== 'OPENING BALANCE'

// In month m, only `share` of the sales reach the account, and day-to-day payments (not the EMI or tax) shrink by the same amount.
function less(b, m, share) {
  const rows = b.bank.filter((r) => month(r) === m)
  const sales = rows.filter(isSale), costs = rows.filter((r) => r.debit && !isEmi(r) && !isTax(r))
  const cut = sales.reduce((s, r) => s + r.credit, 0) * (1 - share), spend = costs.reduce((s, r) => s + r.debit, 0)
  for (const r of sales) r.credit = r2(r.credit * share)
  const g = spend > 0 ? Math.max(0.05, 1 - cut / spend) : 1
  for (const r of costs) r.debit = r2(r.debit * g)
}

/* ---------- the problems that can be planted ---------- */
const plant = {
  // EMIs of this loan returned unpaid in these months; the credit report shows the days past due growing
  bounce(b, months, { cured = false } = {}) {
    let n = 0
    for (const m of MONTHS) {
      const emi = b.bank.find((r) => isEmi(r) && month(r) === m)
      const c = b.cibil_monthly.find((r) => r.month === m)
      if (months.includes(m)) {
        n++
        Object.assign(emi, { narration: `NACH RETURN CHG/EMI LOAN-${b.borrowers[0].borrower_id}/INSUFFICIENT FUNDS`, debit: 696.2 })
        Object.assign(c, { this_bank_emi_paid: 'N', days_past_due_month_end: n * 30 - 5, sma_status: n === 1 ? 'SMA-0' : n === 2 ? 'SMA-1' : 'SMA-2' })
      } else if (n && cured) { Object.assign(c, { days_past_due_month_end: 0, sma_status: 'Standard' }); n = 0 }
    }
    const acc = b.cibil_accounts.find((a) => /this loan/.test(a.lender))
    const dpd = b.cibil_monthly.at(-1).days_past_due_month_end
    Object.assign(acc, { days_past_due: dpd, status: dpd > 60 ? 'SMA-2' : dpd > 30 ? 'SMA-1' : dpd > 0 ? 'SMA-0' : 'Standard' })
    rebalance(b)
  },
  // the credit score falls (or rises) steadily over the year by this many points
  score(b, points) {
    b.cibil_monthly.forEach((r, i) => { r.cibil_score = Math.round(r.cibil_score - (points * i) / 11) })
    for (const a of b.cibil_accounts) a.cibil_score = b.cibil_monthly.at(-1).cibil_score
  },
  // GSTR-3B filed after the due date, with a late fee
  late(b, months) {
    for (const r of b.gstr3b) if (months.includes(r.return_period.slice(2) + '-' + r.return_period.slice(0, 2)) && r.filing_status !== 'NOT_FILED') Object.assign(r, { filing_status: 'FILED_LATE', filing_date: addDays(r.due_date, 9), late_fee: 450 })
  },
  // GSTR-1 and GSTR-3B not filed at all for these months
  missed(b, months) {
    const ps = months.map(period)
    for (const r of b.gstr1_summary) if (ps.includes(r.return_period)) Object.assign(r, { filing_status: 'NOT_FILED', filing_date: null, invoice_count: null, b2b_taxable: null, b2c_taxable: null, export_taxable: null, total_taxable_value: null, igst: null, cgst: null, sgst: null, total_tax: null })
    for (const r of b.gstr3b) if (ps.includes(r.return_period)) Object.assign(r, { filing_status: 'NOT_FILED', filing_date: null, outward_taxable_value: null, igst: null, cgst: null, sgst: null, itc_claimed: null, tax_paid_cash: null, late_fee: null })
    b.gstr1_invoices = b.gstr1_invoices.filter((r) => !ps.includes(r.return_period))
  },
  // only this share of the sales reported to GST ever reaches this bank account (the rest goes elsewhere)
  // (the business also pays that much less from this account, so the balance does not change because of it)
  divert(b, share) {
    for (const m of MONTHS) less(b, m, share)
    rebalance(b)
  },
  // money is taken out to the owner's family every month, so the balance ends this share lower
  drain(b, share) {
    rebalance(b)
    const start = b.bank[0].balance, end = b.bank.at(-1).balance
    const each = r2((end - start * (1 - share)) / 12)
    if (each <= 0) return
    for (const m of MONTHS) {
      const at = b.bank.findLastIndex((r) => month(r) <= m)
      b.bank.splice(at + 1, 0, { source_id: `${b.bank[0].source_id.slice(0, -5)}X${m.slice(2).replace('-', '')}`, borrower_id: b.bank[0].borrower_id, account_no: b.bank[0].account_no, txn_date: `${m}-26`, narration: 'IMPS/OWNER TRANSFER/FAMILY ACCOUNT', mode: 'IMPS', reference: null, debit: each, credit: null, balance: 0 })
    }
    rebalance(b)
    const low = Math.min(...b.bank.map((r) => r.balance))
    if (low < 0) { b.bank[0].balance = r2(b.bank[0].balance - low + 50000); rebalance(b) } // never overdrawn
  },
  // sales shrink steadily over the last six months, to this share of normal in the last month (GST and bank agree)
  shrink(b, share, k = 6) {
    const f = Object.fromEntries(last(k).map((m, i) => [m, 1 - ((1 - share) * (i + 1)) / k]))
    const scale = (r, m, keys) => { if (f[m] && r.filing_status !== 'NOT_FILED') for (const k of keys) if (r[k] != null) r[k] = r2(r[k] * f[m]) }
    const pm = (p) => p.slice(2) + '-' + p.slice(0, 2)
    for (const r of b.gstr1_summary) scale(r, pm(r.return_period), ['b2b_taxable', 'b2c_taxable', 'export_taxable', 'total_taxable_value', 'igst', 'cgst', 'sgst', 'total_tax'])
    for (const r of b.gstr1_invoices) scale(r, pm(r.return_period), ['taxable_value', 'igst', 'cgst', 'sgst', 'invoice_value'])
    for (const r of b.gstr3b) scale(r, pm(r.return_period), ['outward_taxable_value', 'igst', 'cgst', 'sgst', 'itc_claimed', 'tax_paid_cash'])
    for (const r of b.bank) if (f[month(r)] && (isSale(r) || (r.debit && !isEmi(r)))) { if (r.credit) r.credit = r2(r.credit * f[month(r)]); else r.debit = r2(r.debit * f[month(r)]) }
    rebalance(b)
  },
  // GSTR-3B (the return tax is paid on) shows sales this share lower than GSTR-1
  under(b, months, share) {
    for (const r of b.gstr3b) if (months.map(period).includes(r.return_period) && r.outward_taxable_value != null) for (const k of ['outward_taxable_value', 'igst', 'cgst', 'sgst', 'tax_paid_cash']) r[k] = r2(r[k] * (1 - share))
  },
  // a burst of new loan enquiries in the last six months
  enquiries(b, total) {
    last(6).forEach((m, i) => { const r = b.cibil_monthly.find((x) => x.month === m); r.new_enquiries_in_month = i < 2 ? 0 : Math.ceil(total / 4); r.enquiries_last_6m = Math.min(total, Math.ceil(total / 4) * Math.max(0, i - 1)) })
  },
  // a dip in two months that the rest of the year makes up (seasonal, not a problem)
  dip(b, months, share) {
    for (const m of months) {
      for (const r of b.gstr1_summary.concat(b.gstr3b)) if (r.return_period === period(m) && r.filing_status !== 'NOT_FILED') for (const k of ['b2b_taxable', 'b2c_taxable', 'total_taxable_value', 'outward_taxable_value', 'igst', 'cgst', 'sgst', 'total_tax', 'tax_paid_cash']) if (r[k] != null) r[k] = r2(r[k] * share)
      for (const r of b.gstr1_invoices) if (r.return_period === period(m)) for (const k of ['taxable_value', 'igst', 'cgst', 'sgst', 'invoice_value']) r[k] = r2(r[k] * share)
      less(b, m, share)
    }
    rebalance(b)
  },
  // a whole kind of file was never received
  drop(b, ...tables) { for (const t of tables) b[t] = [] },
  // only the last k months of every file were received
  short(b, k) {
    const keep = last(k), pm = (p) => p.slice(2) + '-' + p.slice(0, 2)
    b.gstr1_summary = b.gstr1_summary.filter((r) => keep.includes(pm(r.return_period)))
    b.gstr3b = b.gstr3b.filter((r) => keep.includes(pm(r.return_period)))
    b.gstr1_invoices = b.gstr1_invoices.filter((r) => keep.includes(pm(r.return_period)))
    b.cibil_monthly = b.cibil_monthly.filter((r) => keep.includes(r.month))
    const opening = b.bank[0], rest = b.bank.filter((r) => r !== opening && keep.includes(month(r)))
    const before = b.bank[b.bank.indexOf(rest[0]) - 1]
    b.bank = [{ ...opening, txn_date: `${keep[0]}-01`, balance: before.balance }, ...rest]
  },
}

// What the AI must mention for each planted problem (checked against its key signals).
export const FINDS = {
  bounce: /bounc|return|unpaid|overdue|past due|dpd|missed (emi|instal)|sma/i,
  late: /late/i,
  missed: /not filed|unfiled|non-?fil|missing (gst|return)|did not file|no (gst )?return/i,
  divert: /bank credit|below (the )?gst|banked|bank .*(lower|less|short|below)|credits .*gst|gap between/i,
  drain: /balance/i,
  score: /cibil|credit score|bureau score|score/i,
  enquiries: /enquir|inquir/i,
  under: /3b/i,
  shrink: /sales|turnover|revenue|declin|fall|shrink|drop/i,
}

/* ---------- the cases ---------- */
// [id, name, base borrower, expected verdict, why, planted problems: [kind, ...arguments]]
const CASES = [
  // the team's own mock borrowers, as they are
  ['B001', 'Shree Ganesh Textiles', 'B001', 'safe', 'Control case in the answer key: no alert expected.', []],
  ['B005', 'Iyer Digital Print Studio', 'B005', 'safe', 'Answer key: two late GSTR-3B filings only, "no alert beyond a watch note".', []],
  ['B003', 'Mehta Agro Foods', 'B003', 'suspicious', 'Answer key: bank credits are 59% of GST sales; nothing else is wrong yet.', []],
  ['B002', 'Patel Auto Components', 'B002', 'concerning', 'Answer key: returns not filed, EMIs bounced, balance and sales falling.', []],
  ['B004', 'Khan Steel Fabricators', 'B004', 'concerning', 'Answer key: three EMIs bounced, GSTR-3B below GSTR-1, balance nearly gone, score down 81.', []],

  // safe: healthy businesses with small, explainable oddities
  ['E01', 'Anand Kitchenware', 'B001', 'safe', 'One late GSTR-3B nine months ago; everything else healthy.', [['late', ['2026-02']]]],
  ['E02', 'Sagar Paper Mills', 'B001', 'safe', 'Sales dipped 25% in two months and recovered; seasonal.', [['dip', ['2026-06', '2026-07'], 0.75]]],
  ['E03', 'Vora Hardware', 'B001', 'safe', 'Credit score down 15 points over a year: noise.', [['score', 15]]],
  ['E04', 'Lakshmi Tiles', 'B001', 'safe', 'Balance down about 25% over the year while everything else is healthy.', [['drain', 0.25]]],
  ['E05', 'Kiran Optics', 'B001', 'safe', 'About 90% of GST sales reach the bank: normal timing gap.', [['divert', 0.9]]],
  ['E06', 'Gupta Printers', 'B005', 'safe', 'Seasonal dip in two months on top of a healthy business.', [['dip', ['2026-03', '2026-04'], 0.7]]],
  ['E07', 'Desai Electricals', 'B001', 'safe', 'One late return and a 10-point score wobble.', [['late', ['2026-01']], ['score', 10]]],

  // suspicious: one thing does not add up, or is starting to go wrong
  ['E11', 'Nair Spices', 'B001', 'suspicious', 'Only about 60% of GST sales reach the bank.', [['divert', 0.6]]],
  ['E12', 'Bhatt Ceramics', 'B001', 'suspicious', 'Three GSTR-3B returns filed late in the last six months.', [['late', ['2026-07', '2026-09', '2026-11']]]],
  ['E13', 'Rao Pharma Distributors', 'B001', 'suspicious', 'Credit score down 65 points over the year; EMIs still paid.', [['score', 65]]],
  ['E14', 'Joshi Garments', 'B001', 'suspicious', 'Eight new loan enquiries in four months: looking for credit elsewhere.', [['enquiries', 8]]],
  ['E15', 'Shetty Foods', 'B001', 'suspicious', 'Balance drained by about 70% through transfers to the owner.', [['drain', 0.7]]],
  ['E16', 'Kulkarni Auto Parts', 'B001', 'suspicious', 'GSTR-3B 12% below GSTR-1 for four months: tax paid on less than reported.', [['under', ['2026-08', '2026-09', '2026-10', '2026-11'], 0.12]]],
  ['E17', 'Pillai Traders', 'B001', 'suspicious', 'Sales shrinking to 60% over six months; still paying.', [['shrink', 0.6]]],
  ['E18', 'Menon Packaging', 'B005', 'suspicious', 'Only about 60% of GST sales reach the bank.', [['divert', 0.55]]],
  ['E19', 'Chopra Furnishings', 'B005', 'suspicious', 'Balance drained by about 70%.', [['drain', 0.7]]],
  ['E20', 'Reddy Agro', 'B001', 'suspicious', 'One month of GST returns not filed, last month.', [['missed', ['2026-11']]]],
  ['E21', 'Saxena Textiles', 'B001', 'suspicious', 'One EMI bounced four months ago, then paid up; nothing since.', [['bounce', ['2026-07'], { cured: true }]]],

  // concerning: real stress, repayment at risk
  ['E31', 'Thakur Steel', 'B001', 'concerning', 'EMIs returned unpaid in each of the last three months.', [['bounce', last(3)]]],
  ['E32', 'Bose Plastics', 'B005', 'concerning', 'Two EMIs bounced and the score down 60 points.', [['bounce', last(2)], ['score', 60]]],
  ['E33', 'Yadav Logistics', 'B001', 'concerning', 'Three months of GST returns missing and two EMIs bounced.', [['missed', last(3)], ['bounce', last(2)]]],
  ['E34', 'Mishra Electronics', 'B001', 'concerning', 'Sales not reaching the bank, balance drained, score falling: together.', [['divert', 0.55], ['drain', 0.8], ['score', 55]]],
  ['E35', 'Banerjee Foods', 'B001', 'concerning', 'Sales halved over six months and two EMIs bounced.', [['shrink', 0.5], ['bounce', last(2)]]],
  ['E36', 'Iqbal Fabrics', 'B005', 'concerning', 'GSTR-3B 15% below GSTR-1, two months not filed, nine enquiries.', [['under', ['2026-07', '2026-08', '2026-09'], 0.15], ['missed', last(2)], ['enquiries', 9]]],
  ['E37', 'Kapoor Engineering', 'B001', 'concerning', 'Three bounced EMIs and the balance nearly emptied.', [['bounce', last(3)], ['drain', 0.85]]],
  ['E38', 'Fernandes Exports', 'B001', 'concerning', 'Sales down to 55%, balance drained, score down 70, the last EMI bounced.', [['shrink', 0.55], ['drain', 0.85], ['score', 70], ['bounce', last(1)]]],

  // insufficient data: too little received to judge fairly
  ['E41', 'Agarwal Trading', 'B001', 'insufficient data', 'No bank statement received at all.', [['drop', 'bank']]],
  ['E42', 'Sinha Agro', 'B003', 'insufficient data', 'No bank statement received at all.', [['drop', 'bank']]],
  ['E43', 'Jain Polymers', 'B001', 'insufficient data', 'Only the last three months of every file received.', [['short', 3]]],
  ['E44', 'Dutta Leather', 'B001', 'insufficient data', 'Only the bank statement: no GST returns and no credit report.', [['drop', 'gstr1_summary', 'gstr1_invoices', 'gstr3b', 'cibil_accounts', 'cibil_monthly']]],
]

// Builds the exam: one data set (the same shape as mock.json) and the list of cases.
export function buildExam() {
  const data = Object.fromEntries([['borrowers', []], ...TABLES.map((t) => [t, []])])
  const cases = []
  for (const [id, name, base, expected, why, planted] of CASES) {
    const b = id === base ? copy(base, base, name) : copy(base, id, name)
    for (const [kind, ...args] of planted) plant[kind](b, ...args)
    for (const t of ['borrowers', ...TABLES]) data[t].push(...b[t])
    cases.push({ id, name, base, expected, why, planted: planted.map((p) => p[0]).filter((k) => FINDS[k]) })
  }
  return { data, cases }
}
