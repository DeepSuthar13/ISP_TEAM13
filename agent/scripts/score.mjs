// Compares the agent's answers with the team's Answer_Key (data/answer_key.json).
// The pipeline never loads that file; only this script does, after the agent has answered.
import { readFileSync } from 'node:fs'
import { loadEnv } from '../src/env.js'
import { getProviders } from '../src/llm.js'
import { runAnalysis } from '../src/pipeline.js'
import { listBorrowerIds } from '../src/data.js'

loadEnv()
const key = JSON.parse(readFileSync(new URL('../data/answer_key.json', import.meta.url), 'utf8'))
const providers = getProviders()
if (!providers) { console.error('No AI configured (see README).'); process.exit(1) }
for (const id of listBorrowerIds()) {
  const r = await runAnalysis(id, providers)
  console.log(`\n=== ${id} ${r.borrower.name}  ->  agent says: ${r.agent ? r.agent.verdict.toUpperCase() + ' (' + Math.round(r.agent.confidence * 100) + '%)' : 'FAILED'}`)
  console.log('  Answer key expects:'); for (const k of key.filter((x) => x.borrower_id === id)) console.log(`    - ${k.month}: ${k.expected_signal}. ${k.detail}`)
  console.log('  Agent found:'); for (const s of r.agent?.key_signals || []) console.log(`    - [${s.severity}] ${s.signal}: ${s.detail}`)
}
