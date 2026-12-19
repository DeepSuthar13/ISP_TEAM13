import { parseJson } from './llm.js'
import { READER_SYSTEM } from './prompts.js'
import { validateReader } from './validate.js'
import { bankLines, knownCustomers } from './features.js'
import { MONTHS } from './data.js'

// Agent 1 (Transaction Reader): labels each bank line, one month at a time so a bad answer only costs one small retry.
// It never sets a verdict. Returns labels for every line, or ok:false when a month could not be labelled twice.
export async function readTransactions(provider, borrower, trace, onProgress = () => {}) {
  const all = bankLines(borrower)
  const customers = knownCustomers(borrower)
  const batches = MONTHS.map((m) => ({ month: m, lines: all.filter((l) => l.month === m) })).filter((b) => b.lines.length)
  const labels = new Map()
  let maxAttempt = 1, done = 0, failed = null

  const runBatch = async ({ month, lines }) => {
    const payload = lines.map((l) => ({ id: l.id, date: l.date, dir: l.dir, amount: l.amount, mode: l.mode, narration: l.narration }))
    const base = `Label every bank line below.\n${JSON.stringify({ known_customers: customers, lines: payload })}`
    let feedback = '', errors = []
    for (let attempt = 1; attempt <= 2; attempt++) {
      const user = base + (feedback ? `\n\nYour previous answer was rejected: ${feedback}\nFix these problems and answer again.` : '')
      let parsed
      try {
        parsed = parseJson(await provider.chat({ task: 'reader', system: READER_SYSTEM, user, maxTokens: 6000, temperature: 0 }))
        errors = validateReader(parsed, lines)
      } catch (e) { errors = [e.message] }
      trace.push({ step: 'reader', month, attempt, ok: errors.length === 0, errors })
      if (!errors.length) {
        for (const r of parsed.labels) labels.set(r.id, r.label)
        maxAttempt = Math.max(maxAttempt, attempt)
        onProgress({ stage: 'reader', done: ++done, total: batches.length })
        return
      }
      feedback = errors.join('; ')
    }
    failed = failed || { month, errors }
  }

  // small pool: 4 months at a time
  const queue = [...batches]
  await Promise.all(Array.from({ length: Math.min(Number(process.env.READER_PARALLEL) || (provider.name === 'anthropic' ? 4 : 1), queue.length) }, async () => { while (queue.length && !failed) await runBatch(queue.shift()) }))
  if (failed) return { ok: false, errors: failed.errors, month: failed.month, labels, attempts: 2 }
  return { ok: true, labels, attempts: maxAttempt, lines: all.map((l) => ({ ...l, label: labels.get(l.id) })) }
}
