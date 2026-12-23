// LoanGuard's exam: runs the real assessment on every test borrower in cases.mjs and grades it.
//
//   cd supabase/dev
//   node eval/run.mjs                 the AI set up in .env (LLM_PROVIDER and its key): costs tokens
//   node eval/run.mjs --rules         the built-in rule-based quick check only: free, no AI
//   node eval/run.mjs --only E11,E31  just these cases (a quick try; the website number is not updated)
//   node eval/run.mjs --pause 6       wait 6 seconds between borrowers (free tiers allow few requests a minute)
//
// It writes eval/results/<date>-<engine>.md and .json, and, after a full run with a real AI,
// landing/src/data/accuracy.json: the line the website shows. Never edit that file by hand.
import { writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadEnv } from '../server.mjs'
import { buildExam, FINDS } from './cases.mjs'
import { rupees, PRICES, CHECKED, USD_TO_INR } from './prices.mjs'

const here = dirname(fileURLToPath(import.meta.url))
loadEnv()
const S = '../../functions/_shared/'
const { getProviders } = await import(S + 'llm.js')
const { runAnalysis } = await import(S + 'pipeline.js')
const { getBorrower } = await import(S + 'data.js')
const { computeFacts } = await import(S + 'features.js')
const { readByPatterns } = await import(S + 'patterns.js')
const { ruleAssessment } = await import(S + 'fallback.js')

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null }
const rulesOnly = process.argv.includes('--rules')
const only = arg('--only')?.split(',').map((x) => x.trim().toUpperCase())
const pause = Number(arg('--pause') ?? 4)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const { data, cases: all } = buildExam()
const cases = only ? all.filter((c) => only.includes(c.id)) : all
if (!cases.length) { console.error('No such cases.'); process.exit(1) }

let providers = null
if (!rulesOnly) {
  providers = getProviders(process.env)
  if (!providers) { console.error('No AI is set up. Put LLM_PROVIDER and its key in supabase/dev/.env, or run with --rules.'); process.exit(1) }
}
const engine = rulesOnly ? 'rules' : providers.analyst.name
const model = rulesOnly ? 'patterns' : providers.analyst.model
const mock = engine === 'mock'
console.log(`LoanGuard exam: ${cases.length} borrowers, ${rulesOnly ? 'rule-based quick check (no AI)' : `${engine} · ${model}`}${mock ? ' (MOCK: not a real AI, the score means nothing)' : ''}\n`)

const ALERT = ['suspicious', 'concerning']
const rows = []
for (const [n, c] of cases.entries()) {
  const t0 = Date.now()
  let verdict = null, answeredBy = engine, text = '', usage = null, cost = 0, error = null
  try {
    if (rulesOnly) {
      const b = getBorrower(c.id, data), f = computeFacts(b, readByPatterns(b, () => {}).labels), a = ruleAssessment(f, [])
      verdict = a.verdict; text = JSON.stringify(a.key_signals || [])
    } else {
      const r = await runAnalysis(c.id, providers, { data })
      if (r.status !== 'ok') throw new Error(r.reason || 'The assessment failed')
      verdict = r.agent.verdict
      answeredBy = r.engine === 'rules' ? 'quick check (every AI failed)' : (r.providers.analyst.model || engine)
      text = [r.agent.headline, r.agent.explanation, ...(r.agent.key_signals || []).map((s) => `${s.signal} ${s.detail}`)].join(' ')
      usage = r.usage
      const reader = r.providers.reader?.model || 'patterns', analyst = r.providers.analyst?.model
      const a = rupees(reader, usage.reader.input_tokens, usage.reader.output_tokens), b = rupees(analyst, usage.analyst.input_tokens, usage.analyst.output_tokens)
      cost = a == null || b == null ? null : a + b
    }
  } catch (e) { error = e.message.slice(0, 300) }
  const found = c.planted.filter((k) => FINDS[k].test(text))
  const row = { id: c.id, name: c.name, expected: c.expected, verdict, right: verdict === c.expected, answered_by: answeredBy, found, planted: c.planted, why: c.why, seconds: +((Date.now() - t0) / 1000).toFixed(1), usage, rupees: cost, error }
  rows.push(row)
  console.log(`${String(n + 1).padStart(2)}/${cases.length} ${c.id.padEnd(4)} expected ${c.expected.padEnd(17)} got ${String(verdict ?? 'ERROR').padEnd(17)} ${row.right ? 'RIGHT' : 'wrong'}${c.planted.length ? `  named ${found.length}/${c.planted.length} problems` : ''}${error ? '  ' + error : ''}`)
  if (!rulesOnly && !mock && n < cases.length - 1) await sleep(pause * 1000)
}

/* ---------- the numbers ---------- */
const pct = (a, b) => (b ? Math.round((100 * a) / b) : null)
const ran = rows.filter((r) => r.verdict)
const byAi = rulesOnly ? ran : ran.filter((r) => !r.answered_by.startsWith('quick check'))
const right = ran.filter((r) => r.right).length
const problems = ran.filter((r) => ALERT.includes(r.expected))
const caught = problems.filter((r) => ALERT.includes(r.verdict)).length
const healthy = ran.filter((r) => r.expected === 'safe')
const falseAlarms = healthy.filter((r) => ALERT.includes(r.verdict)).length
const missedSerious = ran.filter((r) => r.expected === 'concerning' && r.verdict === 'safe').length
const planted = ran.reduce((s, r) => s + r.planted.length, 0), named = ran.reduce((s, r) => s + r.found.length, 0)
const priced = ran.filter((r) => r.rupees != null)
const perCase = priced.length ? priced.reduce((s, r) => s + r.rupees, 0) / priced.length : null
const tokens = (r) => r.usage ? r.usage.reader.input_tokens + r.usage.analyst.input_tokens + r.usage.reader.output_tokens + r.usage.analyst.output_tokens : 0
const avg = (f) => (ran.length ? ran.reduce((s, r) => s + f(r), 0) / ran.length : 0)
const V = ['safe', 'suspicious', 'concerning', 'insufficient data']
const matrix = V.map((e) => [e, ...V.map((g) => ran.filter((r) => r.expected === e && r.verdict === g).length), rows.filter((r) => r.expected === e && !r.verdict).length])

const summary = {
  date: new Date().toISOString().slice(0, 10), engine, model, mock,
  cases: rows.length, answered: ran.length, answered_by_ai: byAi.length, errors: rows.length - ran.length,
  right, right_pct: pct(right, rows.length),
  problems: problems.length, caught, caught_pct: pct(caught, problems.length),
  healthy: healthy.length, false_alarms: falseAlarms, missed_serious: missedSerious,
  planted, named, named_pct: pct(named, planted),
  seconds_per_case: +avg((r) => r.seconds).toFixed(1), tokens_per_case: Math.round(avg(tokens)),
  rupees_per_case: perCase == null ? null : +perCase.toFixed(3), prices_checked: CHECKED, usd_to_inr: USD_TO_INR,
}

console.log(`
Right verdict:        ${right} of ${rows.length} (${summary.right_pct}%)
Problems caught:      ${caught} of ${problems.length} borrowers with a real problem were rated suspicious or concerning (${summary.caught_pct}%)
False alarms:         ${falseAlarms} of ${healthy.length} healthy borrowers were flagged
Serious cases missed: ${missedSerious} concerning borrowers were called safe
Problems named:       ${named} of ${planted} planted problems were named in the reasons (${summary.named_pct}%)
Errors:               ${summary.errors}${!rulesOnly && byAi.length < ran.length ? `   (${ran.length - byAi.length} answered by the quick check because every AI failed)` : ''}
Per borrower:         ${summary.seconds_per_case} s, ${summary.tokens_per_case} tokens, ${perCase == null ? 'price unknown for this model (add it to eval/prices.mjs)' : `₹${perCase.toFixed(2)} at paid rates`}`)

/* ---------- save ---------- */
const stamp = `${summary.date}-${rulesOnly ? 'rules' : `${engine}-${model}`.replace(/[^A-Za-z0-9.-]+/g, '-')}${only ? '-partial' : ''}`
const dir = join(here, 'results')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, stamp + '.json'), JSON.stringify({ summary, rows }, null, 2))
const md = `# LoanGuard exam: ${summary.date}, ${rulesOnly ? 'rule-based quick check (no AI)' : `${engine} · ${model}`}
${mock ? '\n**Mock provider: not a real AI. These numbers mean nothing.**\n' : ''}
| | |
|---|---|
| Right verdict | ${right} of ${rows.length} (${summary.right_pct}%) |
| Problem borrowers caught (rated suspicious or concerning) | ${caught} of ${problems.length} (${summary.caught_pct}%) |
| Healthy borrowers wrongly flagged | ${falseAlarms} of ${healthy.length} |
| Concerning borrowers called safe | ${missedSerious} |
| Planted problems named in the reasons | ${named} of ${planted} (${summary.named_pct}%) |
| Errors | ${summary.errors} |
| Time per borrower | ${summary.seconds_per_case} s |
| Tokens per borrower | ${summary.tokens_per_case} |
| Cost per borrower | ${perCase == null ? 'unknown' : `₹${perCase.toFixed(2)}`} (paid-tier prices checked ${CHECKED}, $1 = ₹${USD_TO_INR}) |

## Expected (rows) against given (columns)

| expected \\ given | ${V.join(' | ')} | error |
|---|${V.map(() => '---').join('|')}|---|
${matrix.map((r) => `| ${r.join(' | ')} |`).join('\n')}

## Every borrower

| Case | Expected | Given | Problems named | Seconds | ₹ | Why we expected it |
|---|---|---|---|---|---|---|
${rows.map((r) => `| ${r.id} ${r.name} | ${r.expected} | ${r.verdict ?? 'error: ' + r.error}${r.right ? '' : ' ✗'} | ${r.planted.length ? `${r.found.length}/${r.planted.length}` : ''} | ${r.seconds} | ${r.rupees == null ? '' : r.rupees.toFixed(2)} | ${r.why} |`).join('\n')}
`
writeFileSync(join(dir, stamp + '.md'), md)
console.log(`\nSaved eval/results/${stamp}.md (and .json)`)

if (!rulesOnly && !mock && !only) {
  const site = join(here, '..', '..', '..', 'landing', 'src', 'data', 'accuracy.json')
  const name = { gemini: 'Gemini', groq: 'Groq', anthropic: 'Claude', openai: 'OpenAI', openrouter: 'OpenRouter', ollama: 'Ollama' }[engine] || engine
  writeFileSync(site, JSON.stringify({ ai: { ...summary, label: `${name} · ${model}` } }, null, 2) + '\n')
  console.log('Updated landing/src/data/accuracy.json: rebuild and redeploy the website to show the new number.')
} else console.log('The website number was not changed (it changes only after a full run with a real AI).')
process.exit(0)
