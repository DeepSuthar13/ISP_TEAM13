// Rule-based assessment: used only when the AI could not give a valid answer. It is plain if/else on the
// guideline checks and the data, and every result is labelled "rule-based". It is NOT the AI agent.
import { guidelineChecks } from './guidelines.js'

export function ruleAssessment(facts, evidence = []) {
  const lineIds = evidence.filter((e) => e.kind === 'bank_line').map((e) => e.id)
  const checks = guidelineChecks(facts).map((c) => (/returned unpaid/.test(c.check) && lineIds.length ? { ...c, evidence_ids: lineIds } : c))
  const hit = checks.filter((c) => c.tripped)
  const concern = hit.filter((c) => c.level === 'concern'), watch = hit.filter((c) => c.level === 'watch')
  const gaps = []
  const missing = (k, label) => { const ms = facts.months.filter(k).map((m) => m.month); if (ms.length) gaps.push(`${label} missing for ${ms.join(', ')}`) }
  missing((m) => m.bank.lines === 0, 'Bank statement'); missing((m) => !m.cibil, 'Credit bureau data')
  missing((m) => m.gstr1.status === 'NOT_FILED', 'GSTR-1 not filed:')

  const noBank = facts.months.filter((m) => m.bank.lines === 0).length, noCibil = facts.months.filter((m) => !m.cibil).length
  let verdict
  if (noBank >= 3 || noCibil >= 3) verdict = 'insufficient data'
  else if (concern.length >= 1 || watch.length >= 3) verdict = 'concerning'
  else if (watch.length >= 1) verdict = 'suspicious'
  else verdict = 'safe'

  const sev = (c) => (c.level === 'concern' ? 'high' : 'medium')
  const detail = (c) => `${c.check}: ${c.value} (limit ${c.limit}).`
  const key_signals = hit.sort((a, b) => (b.level === 'concern') - (a.level === 'concern')).slice(0, 5).map((c) => ({ signal: c.check, detail: detail(c), severity: sev(c), evidence_ids: c.evidence_ids }))
  const headline = verdict === 'safe' ? 'No guideline check is tripped and the numbers hold together.'
    : verdict === 'insufficient data' ? 'Too much data is missing to judge this borrower.'
    : `${hit.length} guideline check${hit.length > 1 ? 's' : ''} tripped: ${hit.slice(0, 2).map((c) => c.check).join('; ')}.`
  return {
    verdict, confidence: 0.5, headline,
    explanation: `Rule-based result. ${hit.length ? hit.map(detail).join(' ') : 'None of the guideline checks is tripped.'}`.split(/\s+/).slice(0, 80).join(' '),
    key_signals,
    possible_reasons: [],
    reassuring_factors: checks.filter((c) => !c.tripped && c.value !== 'no data').slice(0, 4).map((c) => `Not tripped: ${c.check} (${c.value}).`),
    data_gaps: gaps,
    source: 'rules',
  }
}
