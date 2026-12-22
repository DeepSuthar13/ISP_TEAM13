import { getBorrower, listBorrowerIds, PERIOD } from './data.js'
import { computeFacts, buildEvidence, LABELS } from './features.js'
import { readTransactions } from './reader.js'
import { readByPatterns } from './patterns.js'
import { ruleAssessment } from './fallback.js'
import { guidelineChecks, guidelinesOn } from './guidelines.js'
import { buildCaseFile, analyse, citableIds } from './analyst.js'
import { historyMonths, FULL_MONTHS } from './borrowers.js'

const summary = (p) => p && ({ name: p.name, model: p.model, effort: p.effort ?? null })

// What the "Data received" screen shows: raw numbers only. Nothing is judged here and no AI has run.
export function dataReceived(id, data) {
  const b = getBorrower(id, data)
  if (!b) return null
  const f = computeFacts(b)
  const complete = (n) => `${n} of 12`
  const w = f.windows.last_3_months
  return {
    borrower: profile(b), period: PERIOD,
    sources: [
      { name: 'GST returns', note: 'GSTR-1 and GSTR-3B: sales reported to the tax department', from: 'Account Aggregator, with the borrower\'s consent', months: complete(f.months.filter((m) => m.gstr1.status !== 'NOT_FILED' && m.gstr3b.status !== 'NOT_FILED').length), missing: f.months.filter((m) => m.gstr1.status === 'NOT_FILED' || m.gstr3b.status === 'NOT_FILED').map((m) => m.month) },
      { name: 'Bank statements', note: `Every credit and debit (${Math.max(0, b.bank.length - 1)} lines in 12 months)`, from: 'Account Aggregator, with the borrower\'s consent', months: complete(f.months.filter((m) => m.bank.lines > 0).length), missing: f.months.filter((m) => m.bank.lines === 0).map((m) => m.month) },
      { name: 'Credit bureau', note: 'CIBIL score, days past due, enquiries', from: 'Credit bureau, with the borrower\'s consent', months: complete(f.months.filter((m) => m.cibil).length), missing: f.months.filter((m) => !m.cibil).map((m) => m.month) },
    ],
    key_numbers: {
      window: w.months, gstr1_taxable_lakh: w.gstr1_taxable_lakh, bank_credits_lakh: w.bank_credits_lakh,
      gstr3b_late: w.gstr3b_late_filings, gstr3b_not_filed: w.gstr3b_not_filed,
      cibil_score: f.trends.cibil_score_last, days_past_due: f.months[11].cibil?.days_past_due ?? null,
    },
    months: f.months.map((m) => ({ month: m.month, gstr1_lakh: m.gstr1.taxable_lakh, gstr3b_lakh: m.gstr3b.outward_taxable_lakh, gstr3b_status: m.gstr3b.status, days_late: m.gstr3b.days_late, bank_credits_lakh: m.bank.credits_lakh, closing_balance_lakh: m.bank.closing_balance_lakh, cibil: m.cibil })),
  }
}

// waiting = nothing received yet; limited = fewer than 6 months of data; ready = enough history for a full assessment.
export const dataStatus = (b) => { const n = historyMonths(b); return { history_months: n, data_status: n === 0 ? 'waiting' : n < FULL_MONTHS ? 'limited' : 'ready' } }
const profile = (b) => ({ id: b.id, name: b.name, city: b.city, sector: b.sector, loan_lakh: +(b.loan.sanctioned / 100000).toFixed(1), emi_lakh: +(b.loan.emi / 100000).toFixed(2), data_source: b.data_source, ...dataStatus(b) })

export function listBorrowers(data) {
  return listBorrowerIds(data).map((id) => { const d = dataReceived(id, data); return { ...d.borrower, key_numbers: d.key_numbers, sources: d.sources.map((s) => ({ name: s.name, months: s.months })) } })
}

// providers = { reader, analyst }
export async function runAnalysis(id, providers, { data, onProgress = () => {} } = {}) {
  const t0 = Date.now()
  const b = getBorrower(id, data)
  if (!b) throw new Error(`Unknown borrower ${id}`)
  const { reader, analyst } = providers
  const before = { reader: { ...reader.stats }, analyst: { ...analyst.stats } }
  const extra = { calls: 0, input_tokens: 0, output_tokens: 0 } // what backup AIs used
  const usage = () => ({
    reader: { calls: reader.stats.calls - before.reader.calls, input_tokens: reader.stats.input_tokens - before.reader.input_tokens, output_tokens: reader.stats.output_tokens - before.reader.output_tokens },
    analyst: { calls: analyst.stats.calls - before.analyst.calls + extra.calls, input_tokens: analyst.stats.input_tokens - before.analyst.input_tokens + extra.input_tokens, output_tokens: analyst.stats.output_tokens - before.analyst.output_tokens + extra.output_tokens },
  })
  const trace = []
  if (dataStatus(b).data_status === 'waiting') throw new Error('No data has been received for this borrower yet.')
  const result = { borrower: profile(b), period: PERIOD, providers: { reader: summary(reader), analyst: summary(analyst) } }
  if (reader.name === 'mock') result.notice = 'Mock provider: offline demo mode. These are not real AI results.'

  onProgress({ stage: 'reader', done: 0, total: 12 })
  const read = reader.name === 'patterns' ? readByPatterns(b, onProgress) : await readTransactions(reader, b, trace, onProgress)
  if (!read.ok) return { ...result, status: 'analysis_failed', failed_agent: 1, reason: `The Transaction Reader could not label ${read.month}'s bank lines after 2 attempts: ${read.errors.join('; ')}`, trace, usage: usage(), duration_ms: Date.now() - t0 }

  const facts = computeFacts(b, read.labels)
  const evidence = buildEvidence(b, facts, read.labels)
  const lineCount = read.lines.length
  const creditsTotal = read.lines.filter((l) => l.dir === 'credit').reduce((a, l) => a + l.amount, 0)
  const labelledCredits = read.lines.filter((l) => l.dir === 'credit' && read.labels.has(l.id)).reduce((a, l) => a + l.amount, 0)
  Object.assign(result, {
    facts, evidence, ...(guidelinesOn() ? { guidelines: guidelineChecks(facts) } : {}),
    reader: { lines: read.lines.map(({ id, date, month, dir, amount, narration, label }) => ({ id, date, month, dir, amount, narration, label })), labels: LABELS,
      safety: { attempts: read.attempts, lines: lineCount, every_line_once: read.lines.every((l) => read.labels.has(l.id)), credits_total: creditsTotal, credits_labelled: labelledCredits } },
  })

  onProgress({ stage: 'analyst' })
  const caseFile = buildCaseFile(b, facts, evidence)
  // The main AI first; if it fails or keeps breaking the rules, each backup AI (LLM_BACKUP) gets a full try in turn.
  const ais = [analyst, ...(analyst.backups || [])]
  const failures = []
  let out = null, used = analyst
  for (const [i, p] of ais.entries()) {
    if (i > 0) { onProgress({ stage: 'analyst', backup: `${p.name} · ${p.model}` }); console.log(`  Main AI failed; trying backup AI ${i}: ${p.name} (${p.model})`) }
    const before = { ...p.stats }
    try { out = await analyse(p, caseFile, citableIds(facts, evidence), trace) }
    catch (e) { out = { ok: false, errors: [e.message] } }
    if (p !== analyst) for (const k of ['calls', 'input_tokens', 'output_tokens']) extra[k] += p.stats[k] - before[k]
    if (out.ok) { used = p; break }
    failures.push({ provider: p.name, model: p.model, error: out.errors.join('; ').slice(0, 400) })
  }
  if (failures.length && out.ok) Object.assign(result, { providers: { ...result.providers, analyst: summary(used) }, backup_used: { ...summary(used), after: failures } })
  if (!out.ok) {
    // Every AI failed: show the rule-based assessment, clearly labelled, and keep the reasons.
    const agent = ruleAssessment(facts, evidence)
    return { ...result, status: 'ok', engine: 'rules', ai_failure: failures.map((f) => `${f.provider} (${f.model}): ${f.error}`).join(' | '), ai_failures: failures, agent, safety: { attempts: 0, warnings: [] }, trace, usage: usage(), duration_ms: Date.now() - t0 }
  }

  return { ...result, status: 'ok', engine: 'ai', agent: out.analysis, safety: { attempts: out.attempts, warnings: out.warnings }, trace, usage: usage(), duration_ms: Date.now() - t0 }
}
