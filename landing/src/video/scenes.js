// Turns a borrower's saved assessment into the scenes of a short narrated video. No AI call: every word and number
// comes from the assessment and the computed figures already stored for the borrower.

export const TONE = {
  concerning: { c: '#e8590c', soft: '#fff0e6', palette: 'saffron' },
  suspicious: { c: '#f08c00', soft: '#fff6e0', palette: 'saffron' },
  safe: { c: '#12b886', soft: '#e6fbf3', palette: 'teal' },
  'insufficient data': { c: '#7c8a99', soft: '#eef2f6', palette: 'indigo' },
}

const L = (x) => (x == null || isNaN(x) ? null : `₹${(+x).toLocaleString('en-IN', { maximumFractionDigits: 1 })} lakh`)
const ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth']
// what the voice reads: "₹18.2 lakh" becomes "18.2 lakh rupees"
export const speakable = (s) => s.replace(/₹\s?([\d.,]+)\s?lakh/g, '$1 lakh rupees').replace(/₹\s?([\d.,]+)/g, '$1 rupees').replace(/→/g, 'to').replace(/GSTR-?(\d)B?/gi, (m) => m.split('').join(' '))
const dur = (text) => Math.min(12, Math.max(4.8, text.split(/\s+/).length / 2.5 + 1.4))

export function iconFor(text = '') {
  const t = text.toLowerCase()
  if (/emi|instal|bounce|return/.test(t)) return '↩️'
  if (/gst|gstr|filing|sales/.test(t)) return '🧾'
  if (/score|cibil|credit report|enquir/.test(t)) return '📉'
  if (/balance|cash|liquid/.test(t)) return '💧'
  if (/owner|related|director|other compan/.test(t)) return '🔁'
  if (/missing|gap|data/.test(t)) return '🧩'
  return '⚠️'
}

export function buildScenes(result) {
  const a = result.agent, f = result.facts || {}, b = result.borrower || {}
  const w = f.windows?.full_12_months || {}, tr = f.trends || {}
  const out = []
  const add = (kind, sub, data = {}) => out.push({ kind, sub, say: speakable(sub), d: dur(sub), ...data })

  add('intro', `Here is why ${b.name} was rated ${a.verdict}. ${a.headline}`, { b })

  const months = (f.months || []).map((m) => ({ m: m.month, g: m.gstr1?.taxable_lakh, c: m.bank?.credits_lakh, bal: m.bank?.closing_balance_lakh }))
  if (months.some((m) => m.g != null) && months.some((m) => m.c != null)) {
    const g = L(w.gstr1_taxable_lakh), c = L(w.bank_credits_in_months_with_gstr1_lakh)
    const line = g && c ? `Over 12 months the GST returns show sales of ${g}, while the bank received ${c} in the same months${w.bank_credits_vs_gstr1_pct != null ? `, which is ${w.bank_credits_vs_gstr1_pct}% of sales` : ''}.` : 'Here are the GST sales and the money that reached the bank, month by month.'
    add('chart', line, { months, pct: w.bank_credits_vs_gstr1_pct })
  }

  ;(a.key_signals || []).slice(0, 5).forEach((s, i) => add('signal', `${ORD[i]} warning sign: ${s.signal}. ${s.detail}`, { s, i }))

  const hasScore = tr.cibil_score_first != null && tr.cibil_score_last != null
  const hasBal = tr.opening_balance_lakh != null && tr.closing_balance_lakh != null
  if (hasScore || hasBal) {
    const parts = []
    if (hasScore) parts.push(`The credit score went from ${tr.cibil_score_first} to ${tr.cibil_score_last}`)
    if (hasBal) parts.push(`${hasScore ? 'and' : 'The'} bank balance went from ${L(tr.opening_balance_lakh)} to ${L(tr.closing_balance_lakh)}`)
    add('trend', parts.join(', ') + '.', { tr, hasScore, hasBal })
  }
  if (a.reassuring_factors?.length) add('good', `On the positive side: ${a.reassuring_factors.slice(0, 3).join('. ')}.`, { items: a.reassuring_factors.slice(0, 3) })
  if (a.data_gaps?.length) add('gaps', `Some data is missing: ${a.data_gaps.slice(0, 3).join('. ')}.`, { items: a.data_gaps.slice(0, 3) })
  add('close', 'LoanGuard has laid out the evidence. Every number links back to its source. The decision on this loan is yours.')

  let t = 0
  for (const s of out) { s.t0 = t; t += s.d }
  return { scenes: out, total: t }
}
