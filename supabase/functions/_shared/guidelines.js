import { ENV } from './env.js'
// Guideline checks set by the credit team. They are HINTS for the Analysis agent, not the verdict:
// code only says whether each limit is crossed; the AI weighs them with everything else and may disagree.
// Edit LIMITS to change them.
// Off by default: the Analysis agent judges on its own. Turn on with GUIDELINES=on (a Supabase secret, or supabase/dev/.env).
export const guidelinesOn = (env = ENV()) => String(env.GUIDELINES || '').toLowerCase() === 'on'

export const LIMITS = {
  emi_days_past_due: 90,          // loan instalment this many days overdue or more
  emi_returned_6m: 2,             // returned (bounced) instalments in the last 6 months
  gstr3b_late_6m: 1,              // late GSTR-3B filings in the last 6 months
  gst_not_filed_6m: 1,            // GSTR-1 or GSTR-3B not filed at all in the last 6 months
  bank_vs_gst_min_pct: 80,        // bank credits below this % of GST sales (12 months)
  gstr3b_below_gstr1_pct: 5,      // GSTR-3B sales below GSTR-1 by more than this %
  balance_fall_pct: 50,           // bank balance fell by more than this % over the year
  cibil_drop_points: 50,          // credit score fell by this many points or more
}

export function guidelineChecks(facts) {
  const m = facts.months, last = m[m.length - 1], w6 = facts.windows.last_6_months, w12 = facts.windows.full_12_months, t = facts.trends
  const dpd = last.cibil?.days_past_due ?? null
  const cibilDrop = t.cibil_score_first != null && t.cibil_score_last != null ? t.cibil_score_first - t.cibil_score_last : null
  const ids = (f) => m.slice(-6).map(f).filter(Boolean)
  const L = LIMITS
  const c = (check, level, tripped, value, limit, evidence_ids = []) => ({ check, level, tripped, value, limit, evidence_ids })
  return [
    c(`Loan instalment ${L.emi_days_past_due}+ days overdue`, 'concern', dpd != null && dpd >= L.emi_days_past_due, dpd == null ? 'no data' : `${dpd} days`, `${L.emi_days_past_due} days`, [last.ids.cibil].filter(Boolean)),
    c(`${L.emi_returned_6m}+ instalments returned unpaid in last 6 months`, 'concern', (w6.emi_returned_count ?? 0) >= L.emi_returned_6m, w6.emi_returned_count ?? 'no data', `${L.emi_returned_6m}`, ids((x) => x.ids.bank_month)),
    c('GST return not filed in last 6 months', 'concern', w6.gstr1_not_filed + w6.gstr3b_not_filed >= L.gst_not_filed_6m, w6.gstr1_not_filed + w6.gstr3b_not_filed, `${L.gst_not_filed_6m}`, ids((x) => x.ids.gstr3b)),
    c('GSTR-3B filed late in last 6 months', 'watch', w6.gstr3b_late_filings >= L.gstr3b_late_6m, w6.gstr3b_late_filings, `${L.gstr3b_late_6m}`, ids((x) => x.ids.gstr3b)),
    c(`Bank credits below ${L.bank_vs_gst_min_pct}% of GST sales (12 months)`, 'watch', w12.bank_credits_vs_gstr1_pct != null && w12.bank_credits_vs_gstr1_pct < L.bank_vs_gst_min_pct, w12.bank_credits_vs_gstr1_pct == null ? 'no data' : `${w12.bank_credits_vs_gstr1_pct}%`, `${L.bank_vs_gst_min_pct}%`),
    c(`GSTR-3B sales more than ${L.gstr3b_below_gstr1_pct}% below GSTR-1 (6 months)`, 'watch', w6.gstr3b_below_gstr1_pct != null && w6.gstr3b_below_gstr1_pct > L.gstr3b_below_gstr1_pct, w6.gstr3b_below_gstr1_pct == null ? 'no data' : `${w6.gstr3b_below_gstr1_pct}%`, `${L.gstr3b_below_gstr1_pct}%`),
    c(`Bank balance fell more than ${L.balance_fall_pct}% over the year`, 'watch', t.balance_change_pct != null && t.balance_change_pct < -L.balance_fall_pct, t.balance_change_pct == null ? 'no data' : `${t.balance_change_pct}%`, `-${L.balance_fall_pct}%`),
    c(`Credit score fell ${L.cibil_drop_points}+ points`, 'watch', cibilDrop != null && cibilDrop >= L.cibil_drop_points, cibilDrop == null ? 'no data' : `${cibilDrop} points`, `${L.cibil_drop_points} points`),
  ]
}
