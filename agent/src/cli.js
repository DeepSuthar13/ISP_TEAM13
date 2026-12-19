import { loadEnv } from './env.js'
import { getProviders } from './llm.js'
import { runAnalysis } from './pipeline.js'
import { listBorrowerIds } from './data.js'

loadEnv()
const args = process.argv.slice(2)
const json = args.includes('--json')
const target = args.find((a) => !a.startsWith('--')) || 'all'

let providers
try { providers = getProviders() } catch (e) { console.error('Setup problem: ' + e.message); process.exit(1) }
if (!providers) { console.error('No AI configured. Copy agent/.env.example to agent/.env and set ANTHROPIC_API_KEY (see README).'); process.exit(1) }

const ids = target === 'all' ? listBorrowerIds() : [target]
const out = []
for (const id of ids) {
  process.stderr.write(`Analysing ${id}: reader ${providers.reader.model}, analyst ${providers.analyst.model}${providers.analyst.effort ? ' (' + providers.analyst.effort + ')' : ''}...\n`)
  try { out.push(await runAnalysis(id, providers)) } catch (e) { out.push({ borrower: { id }, status: 'error', reason: e.message }) }
}
if (json) { console.log(JSON.stringify(out, null, 2)); process.exit(0) }
for (const r of out) {
  if (r.status === 'error') { console.log(`${r.borrower.id}: ERROR ${r.reason}`); continue }
  console.log(`\n${r.borrower.id} ${r.borrower.name} (${r.borrower.city}, ₹${r.borrower.loan_lakh} lakh)`)
  if (r.notice) console.log(`  [${r.notice}]`)
  if (r.status !== 'ok') { console.log(`  FAILED: ${r.reason}`); continue }
  console.log(`  Verdict: ${r.agent.verdict.toUpperCase()}  (confidence ${Math.round(r.agent.confidence * 100)}%)`)
  console.log(`  ${r.agent.headline}\n  ${r.agent.explanation}`)
  for (const s of r.agent.key_signals) console.log(`   - ${s.signal} [${s.severity}] ${s.detail || ''}  (${s.evidence_ids.join(', ')})`)
  const u = r.usage; console.log(`  tokens: reader ${u.reader.input_tokens}+${u.reader.output_tokens}, analyst ${u.analyst.input_tokens}+${u.analyst.output_tokens}  (${Math.round(r.duration_ms / 1000)}s)`)
}
