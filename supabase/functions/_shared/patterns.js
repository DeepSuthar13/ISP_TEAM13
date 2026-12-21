// Transaction Reader without an AI call: labels each bank line from the way banks write them.
// Works offline and never rate-limits. Set READER=ai to use an AI model for this step instead.
import { bankLines, knownCustomers } from './features.js'

const up = (s) => String(s || '').toUpperCase()
const INVOICE_REF = /\/[A-Z]{2,5}\/\d{2}-\d{2}\/\d+/ // e.g. /SGT/25-26/0020: a GST invoice number in the narration

export function classifyLine(l, customers) {
  const n = up(l.narration)
  if (l.dir === 'credit') {
    if (n.includes('POS SETTLEMENT')) return 'pos_upi_settlement'
    if (/^CASH (DEP|DEPOSIT)/.test(n)) return 'cash_deposit'
    if (/OWNER|DIRECTOR|PROMOTER|PROPRIETOR|PARTNER|CAPITAL|RELATED|DRAWING/.test(n)) return 'owner_or_related_inflow'
    if (/LOAN|DISBURS|ODCC|OVERDRAFT|CREDIT LINE/.test(n)) return 'loan_or_other_inflow'
    if (customers.some((c) => n.includes(c)) || INVOICE_REF.test(n)) return 'customer_payment'
    return 'other'
  }
  if (n.includes('NACH RETURN') || /RETURN CHG|INSUFFICIENT FUNDS/.test(n)) return 'emi_returned'
  if (/NACH DR.*EMI|\/EMI LOAN/.test(n)) return 'emi_paid'
  if (/^NACH DR/.test(n) || /LOAN (REPAY|EMI)/.test(n)) return 'other_loan_emi'
  if (/GST PAYMENT|GST CASH|TDS|INCOME TAX|CHALLAN|TAX PAYMENT/.test(n)) return 'tax_payment'
  if (n.includes('SALARY') || n.includes('PAYROLL')) return 'salary'
  if (/\bRENT\b/.test(n)) return 'rent'
  if (/ELECTRICITY|BILLPAY|WATER BOARD|TELEPHONE|BROADBAND|GAS BILL/.test(n)) return 'utilities'
  if (/OWNER|DIRECTOR|PROMOTER|PROPRIETOR|PARTNER|DRAWING|SELF TRANSFER|PERSONAL/.test(n)) return 'owner_or_related_outflow'
  if (/TRAVEL|FUEL STATION|OFFICE|COURIER|STATIONERY|ADVERTIS|INTERNET|REPAIR/.test(n)) return 'operating_expense'
  if (/^(NEFT|RTGS|IMPS|CHQ PAID|UPI)/.test(n) && !n.includes('POS SETTLEMENT')) return 'supplier_payment'
  return 'other'
}

// Same result shape as readTransactions (reader.js).
export function readByPatterns(borrower, onProgress = () => {}) {
  const customers = knownCustomers(borrower).map(up)
  const all = bankLines(borrower)
  const labels = new Map(all.map((l) => [l.id, classifyLine(l, customers)]))
  onProgress({ stage: 'reader', done: 12, total: 12 })
  return { ok: true, labels, attempts: 1, lines: all.map((l) => ({ ...l, label: labels.get(l.id) })) }
}

export const patternProvider = () => ({ name: 'patterns', model: 'built-in patterns (no AI call)', role: 'reader', stats: { calls: 0, input_tokens: 0, output_tokens: 0 } })
