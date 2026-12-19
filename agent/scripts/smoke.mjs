import { getProvider } from '../src/llm.js'
import { runAnalysis } from '../src/pipeline.js'
const p = { reader: getProvider({ LLM_PROVIDER: 'mock' }, 'reader'), analyst: getProvider({ LLM_PROVIDER: 'mock' }, 'analyst') }
for (const id of ['B001', 'B002', 'B003', 'B004', 'B005']) {
  const r = await runAnalysis(id, p)
  console.log(id, r.status, r.agent?.verdict, r.reason || '', r.agent?.key_signals.map((s) => s.signal).join(' | '), JSON.stringify(r.facts.windows.full_12_months.emi_returned_count))
}
