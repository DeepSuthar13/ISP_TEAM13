import { parseJson } from './llm.js'
import { ANALYST_SYSTEM, GUIDELINES_NOTE } from './prompts.js'
import { guidelineChecks, guidelinesOn } from './guidelines.js'
import { allowedNumbers, validateAnalysis } from './validate.js'
import { historyMonths } from './borrowers.js'

// Agent 2 (Analysis): what it receives. No names, no narrations. Guideline checks are hints, never a verdict.
export function buildCaseFile(borrower, facts, evidence) {
  return {
    borrower_ref: borrower.id,
    sector: borrower.sector,
    check_date: '2026-12-01 (data arrived through the Account Aggregator)',
    loan: facts.loan,
    data_period: facts.data_period,
    months_with_any_data: historyMonths(borrower),
    months: facts.months,
    windows: facts.windows,
    trends: facts.trends,
    cibil_accounts: facts.cibil_accounts,
    ...(guidelinesOn() ? { guideline_checks: guidelineChecks(facts) } : {}),
    extra_evidence: evidence.filter((e) => e.kind === 'bank_line').map(({ id, kind, month, text }) => ({ id, kind, month, text })),
  }
}

export function citableIds(facts, evidence) {
  const ids = new Set(evidence.map((e) => e.id))
  for (const m of facts.months) Object.values(m.ids).forEach((id) => id && ids.add(id))
  return ids
}

export async function analyse(provider, caseFile, ids, trace) {
  const allowed = allowedNumbers(caseFile)
  // An average or total the AI works out from the data is fair, even though it is not written in the data:
  // each window's totals divided by its months, and each month's figure summed over the window.
  for (const [n, w] of Object.entries({ 3: caseFile.windows?.last_3_months, 6: caseFile.windows?.last_6_months, 12: caseFile.windows?.full_12_months })) {
    for (const [k, v] of Object.entries(w || {})) if (typeof v === 'number' && /_lakh$/.test(k)) for (const d of new Set([+n, w.months_with_gstr1_filed].filter(Boolean))) { const x = v / d; allowed.add(+x.toFixed(2)); allowed.add(+x.toFixed(1)); allowed.add(Math.round(x)) }
  }
  const base = `Assess this borrower.\n<case_file>${JSON.stringify(caseFile)}</case_file>`
  let feedback = '', last = null
  for (let attempt = 1; attempt <= 2; attempt++) {
    const user = base + (feedback ? `\n\nYour previous answer broke these rules: ${feedback}\nFix them and answer again.` : '')
    let parsed = null, res, reply
    // the service itself failed (out of quota, down, bad key): asking again is pointless, so hand over to the backup AI
    try { reply = await provider.chat({ task: 'analyst', system: guidelinesOn() ? ANALYST_SYSTEM + '\n\n' + GUIDELINES_NOTE : ANALYST_SYSTEM, user, maxTokens: 12000, temperature: 0.2 }) }
    catch (e) { trace.push({ step: 'analyst', attempt, ok: false, errors: [e.message], warnings: [] }); return { ok: false, attempts: attempt, errors: [e.message] } }
    try {
      parsed = parseJson(reply)
      res = validateAnalysis(parsed, { evidenceIds: ids, allowed })
    } catch (e) {
      res = { errors: [e.message], warnings: [] }
    }
    trace.push({ step: 'analyst', attempt, ok: res.errors.length === 0, errors: res.errors, warnings: res.warnings })
    if (!res.errors.length) return { ok: true, attempts: attempt, analysis: parsed, warnings: res.warnings }
    feedback = res.errors.join('; ')
    last = res
  }
  return { ok: false, attempts: 2, errors: last.errors }
}
