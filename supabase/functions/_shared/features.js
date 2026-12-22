// Facts the analyst sees. Everything here is plain arithmetic done by code, so the AI never has to calculate.
// This file only counts. Guideline limits live in guidelines.js; the verdict is the analyst agent's job.
import { LAKH, MONTHS, periodToMonth, monthLabel } from './constants.js'

export const INFLOW_LABELS = ['customer_payment', 'pos_upi_settlement', 'cash_deposit', 'owner_or_related_inflow', 'loan_or_other_inflow']
export const OUTFLOW_LABELS = ['emi_paid', 'emi_returned', 'other_loan_emi', 'tax_payment', 'supplier_payment', 'salary', 'rent', 'utilities', 'operating_expense', 'owner_or_related_outflow']
export const LABELS = [...INFLOW_LABELS, ...OUTFLOW_LABELS, 'other']
export const SALES_LIKE = ['customer_payment', 'pos_upi_settlement', 'cash_deposit']
export const NON_SALES = ['owner_or_related_inflow', 'loan_or_other_inflow']

const r2 = (x) => (x == null ? null : +x.toFixed(2))
const lk = (x) => (x == null ? null : r2(x / LAKH))
const pct = (a, b) => (b ? +((a / b) * 100).toFixed(1) : null)
const days = (a, b) => Math.round((new Date(a) - new Date(b)) / 86400000)

export function bankLines(b) {
  return b.bank
    .filter((r) => r.narration !== 'OPENING BALANCE')
    .map((r) => ({
      id: r.source_id, date: r.txn_date, month: r.txn_date.slice(0, 7), dir: r.credit != null ? 'credit' : 'debit',
      amount: r.credit ?? r.debit ?? 0, narration: r.narration, mode: r.mode, balance: r.balance,
    }))
}

export function knownCustomers(b) {
  return [...new Set(b.invoices.map((i) => i.buyer_name))].filter((n) => !/^unregistered/i.test(n)).sort()
}

const sum = (xs) => xs.reduce((a, x) => a + (x || 0), 0)

// labels: Map(line id -> label) from the Transaction Reader, or null when it has not run.
export function computeFacts(b, labels = null) {
  const lines = bankLines(b)
  const opening = b.bank.find((r) => r.narration === 'OPENING BALANCE')
  const months = MONTHS.map((m) => {
    const g1 = b.gstr1.find((r) => periodToMonth(r.return_period) === m)
    const g3 = b.gstr3b.find((r) => periodToMonth(r.return_period) === m)
    const cm = b.cibil_monthly.find((r) => r.month === m)
    const ls = lines.filter((l) => l.month === m)
    const credits = sum(ls.filter((l) => l.dir === 'credit').map((l) => l.amount))
    const debits = sum(ls.filter((l) => l.dir === 'debit').map((l) => l.amount))
    const bal = ls.map((l) => l.balance)
    const by = {}
    if (labels) for (const l of ls) { const lab = labels.get(l.id) || 'unlabelled'; by[lab] = (by[lab] || 0) + l.amount }
    const g1v = g1 && g1.filing_status !== 'NOT_FILED' ? g1.total_taxable_value : null
    const g3v = g3 && g3.filing_status !== 'NOT_FILED' ? g3.outward_taxable_value : null
    const salesLike = labels ? sum(SALES_LIKE.map((k) => by[k])) : null
    const nonSales = labels ? sum(NON_SALES.map((k) => by[k])) : null
    return {
      month: m,
      gstr1: { status: g1?.filing_status ?? 'MISSING', filed_on: g1?.filing_date ?? null, taxable_lakh: lk(g1v), invoices: g1?.invoice_count ?? null },
      gstr3b: {
        status: g3?.filing_status ?? 'MISSING', filed_on: g3?.filing_date ?? null, due_on: g3?.due_date ?? null,
        days_late: g3?.filing_date && g3?.due_date ? Math.max(0, days(g3.filing_date, g3.due_date)) : null,
        outward_taxable_lakh: lk(g3v), tax_paid_cash_lakh: lk(g3?.tax_paid_cash), itc_claimed_lakh: lk(g3?.itc_claimed), late_fee_rupees: g3?.late_fee ?? null,
      },
      gstr3b_below_gstr1_pct: g1v && g3v != null ? pct(g1v - g3v, g1v) : null,
      bank: {
        lines: ls.length, credits_lakh: lk(credits), debits_lakh: lk(debits),
        closing_balance_lakh: bal.length ? lk(bal[bal.length - 1]) : null, lowest_balance_lakh: bal.length ? lk(Math.min(...bal)) : null,
        ...(labels ? {
          by_label_lakh: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, lk(v)])),
          sales_like_credits_lakh: lk(salesLike), non_sales_credits_lakh: lk(nonSales),
          emi_paid_count: ls.filter((l) => labels.get(l.id) === 'emi_paid').length,
          emi_returned_count: ls.filter((l) => labels.get(l.id) === 'emi_returned').length,
        } : {}),
      },
      credits_vs_gstr1_pct: g1v ? pct(credits, g1v) : null,
      ...(labels ? { sales_like_credits_vs_gstr1_pct: g1v ? pct(salesLike, g1v) : null } : {}),
      cibil: cm ? { score: cm.cibil_score, days_past_due: cm.days_past_due_month_end, sma: cm.sma_status, new_enquiries: cm.new_enquiries_in_month, enquiries_last_6m: cm.enquiries_last_6m, this_bank_emi_paid: cm.this_bank_emi_paid } : null,
      ids: { gstr1: g1?.source_id ?? null, gstr3b: g3?.source_id ?? null, cibil: cm?.source_id ?? null, bank_month: `BANKMONTH-${b.id}-${m}` },
    }
  })

  const win = (n) => {
    const ms = months.slice(-n)
    const cmp = ms.filter((x) => x.gstr1.taxable_lakh != null) // months where a GSTR-1 exists, so ratios compare like with like
    const g1 = sum(cmp.map((x) => x.gstr1.taxable_lakh)), g3 = sum(ms.filter((x) => x.gstr3b.outward_taxable_lakh != null && x.gstr1.taxable_lakh != null).map((x) => x.gstr3b.outward_taxable_lakh))
    const g1for3 = sum(ms.filter((x) => x.gstr3b.outward_taxable_lakh != null && x.gstr1.taxable_lakh != null).map((x) => x.gstr1.taxable_lakh))
    const crAll = sum(ms.map((x) => x.bank.credits_lakh)), cr = sum(cmp.map((x) => x.bank.credits_lakh))
    const sl = labels ? sum(cmp.map((x) => x.bank.sales_like_credits_lakh)) : null
    const nsAll = labels ? sum(ms.map((x) => x.bank.non_sales_credits_lakh)) : null
    return {
      months: `${ms[0].month} to ${ms[ms.length - 1].month}`,
      months_with_gstr1_filed: cmp.length,
      gstr1_taxable_lakh: r2(g1), gstr3b_outward_lakh: r2(sum(ms.map((x) => x.gstr3b.outward_taxable_lakh))),
      bank_credits_lakh: r2(crAll), bank_credits_in_months_with_gstr1_lakh: r2(cr),
      bank_credits_vs_gstr1_pct: g1 ? pct(cr, g1) : null,
      ...(labels ? { sales_like_credits_lakh: r2(sl), non_sales_credits_lakh: r2(nsAll), sales_like_credits_vs_gstr1_pct: g1 ? pct(sl, g1) : null,
        emi_paid_count: sum(ms.map((x) => x.bank.emi_paid_count)), emi_returned_count: sum(ms.map((x) => x.bank.emi_returned_count)) } : {}),
      gstr3b_below_gstr1_pct: g1for3 ? pct(g1for3 - g3, g1for3) : null,
      // monthly averages, so the AI can quote them instead of working them out (a figure it calculates itself is rejected)
      avg_monthly_gstr1_lakh: cmp.length ? r2(g1 / cmp.length) : null,
      avg_monthly_bank_credits_lakh: r2(crAll / ms.length),
      ...(labels ? { avg_monthly_sales_like_credits_lakh: cmp.length ? r2(sl / cmp.length) : null } : {}),
      gstr3b_late_filings: ms.filter((x) => x.gstr3b.status === 'FILED_LATE').length,
      gstr3b_not_filed: ms.filter((x) => x.gstr3b.status === 'NOT_FILED').length,
      gstr1_not_filed: ms.filter((x) => x.gstr1.status === 'NOT_FILED').length,
    }
  }

  const first3 = months.slice(0, 3), last3 = months.slice(-3)
  const avg = (ms, f) => { const v = ms.map(f).filter((x) => x != null); return v.length ? sum(v) / v.length : null }
  const g1a = avg(first3, (x) => x.gstr1.taxable_lakh), g1b = avg(last3, (x) => x.gstr1.taxable_lakh)
  const cra = avg(first3, (x) => x.bank.credits_lakh), crb = avg(last3, (x) => x.bank.credits_lakh)
  const openBal = opening?.balance ?? null, closeBal = lines.length ? lines[lines.length - 1].balance : null
  const cib = months.map((x) => x.cibil).filter(Boolean)

  return {
    data_period: `${months[0].month} to ${months[months.length - 1].month}`,
    loan: { sanctioned_lakh: lk(b.loan.sanctioned), outstanding_lakh: lk(b.loan.outstanding), emi_lakh: lk(b.loan.emi), tenure_months: b.loan.tenure_months, interest_pct: b.loan.interest_pct },
    months,
    windows: { last_3_months: win(3), last_6_months: win(6), full_12_months: win(12) },
    trends: {
      gstr1_avg_first_3_months_lakh: r2(g1a), gstr1_avg_last_3_months_lakh: r2(g1b), gstr1_change_first_to_last_3_months_pct: g1a ? pct(g1b - g1a, g1a) : null,
      bank_credits_avg_first_3_months_lakh: r2(cra), bank_credits_avg_last_3_months_lakh: r2(crb), bank_credits_change_first_to_last_3_months_pct: cra ? pct(crb - cra, cra) : null,
      opening_balance_lakh: lk(openBal), closing_balance_lakh: lk(closeBal), balance_change_pct: openBal ? pct(closeBal - openBal, openBal) : null,
      cibil_score_first: cib[0]?.score ?? null, cibil_score_last: cib[cib.length - 1]?.score ?? null,
    },
    cibil_accounts: b.cibil_accounts.map((a) => ({
      id: a.source_id, this_bank: /this loan/i.test(a.lender), loan_type: a.loan_type, sanctioned_lakh: lk(a.sanctioned), outstanding_lakh: lk(a.outstanding),
      emi_lakh: lk(a.emi), days_past_due: a.days_past_due, status: a.status, repayment_history_12m: a.repayment_history_12m_dpd,
    })),
    labelled: !!labels,
  }
}

// Records the analyst may cite (plus what the UI shows on the Evidence tab).
// `text` is built by code from numbers and labels only: free text from bank narrations never reaches the analyst.
export function buildEvidence(b, facts, labels = null) {
  const out = []
  for (const m of facts.months) {
    const L = monthLabel(m.month)
    if (m.ids.gstr1) out.push({ id: m.ids.gstr1, kind: 'gstr1', month: m.month, source: 'GST return (GSTR-1)',
      text: m.gstr1.status === 'NOT_FILED' ? `GSTR-1 ${L}: not filed` : `GSTR-1 ${L}: sales ₹${m.gstr1.taxable_lakh} lakh in ${m.gstr1.invoices} invoices, ${m.gstr1.status === 'FILED_LATE' ? 'filed late' : 'filed ' + m.gstr1.filed_on}` })
    if (m.ids.gstr3b) out.push({ id: m.ids.gstr3b, kind: 'gstr3b', month: m.month, source: 'GST return (GSTR-3B)',
      text: m.gstr3b.status === 'NOT_FILED' ? `GSTR-3B ${L}: not filed` : `GSTR-3B ${L}: sales ₹${m.gstr3b.outward_taxable_lakh} lakh, ${m.gstr3b.status === 'FILED_LATE' ? m.gstr3b.days_late + ' days late, late fee ₹' + m.gstr3b.late_fee_rupees : 'filed on time'}` })
    out.push({ id: m.ids.bank_month, kind: 'bank_month', month: m.month, source: 'Bank statement (month total)',
      text: `Bank ${L}: ${m.bank.lines} lines, credits ₹${m.bank.credits_lakh} lakh, debits ₹${m.bank.debits_lakh} lakh, closing balance ₹${m.bank.closing_balance_lakh} lakh` })
    if (m.ids.cibil && m.cibil) out.push({ id: m.ids.cibil, kind: 'cibil_month', month: m.month, source: 'Credit bureau (CIBIL)',
      text: `CIBIL ${L}: score ${m.cibil.score}, ${m.cibil.days_past_due} days past due (${m.cibil.sma}), ${m.cibil.new_enquiries} new enquiries, this bank's EMI paid: ${m.cibil.this_bank_emi_paid}` })
  }
  for (const a of facts.cibil_accounts) out.push({ id: a.id, kind: 'cibil_account', month: '2026-12', source: 'Credit bureau (CIBIL)',
    text: `${a.this_bank ? 'This loan' : 'Other lender'}: ${a.loan_type}, outstanding ₹${a.outstanding_lakh} lakh, ${a.days_past_due} days past due, ${a.status}` })
  if (labels) {
    for (const l of bankLines(b)) if (labels.get(l.id) === 'emi_returned')
      out.push({ id: l.id, kind: 'bank_line', month: l.month, source: 'Bank statement', text: `${l.date}: loan instalment returned unpaid, charge ₹${(l.amount / LAKH).toFixed(2)} lakh` })
  }
  return out
}
