// Lists the models your key can use: node scripts/models.mjs
import { loadEnv } from '../src/env.js'
loadEnv()
const p = process.env.LLM_PROVIDER
const bases = { groq: ['https://api.groq.com/openai/v1', 'GROQ_API_KEY'], openrouter: ['https://openrouter.ai/api/v1', 'OPENROUTER_API_KEY'], openai: ['https://api.openai.com/v1', 'OPENAI_API_KEY'] }
try {
  let names
  if (p === 'gemini') {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY } })
    const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j).slice(0, 300))
    names = j.models.filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace('models/', ''))
  } else if (bases[p]) {
    const [b, k] = bases[p]
    const r = await fetch(b + '/models', { headers: { authorization: 'Bearer ' + process.env[k] } })
    const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j).slice(0, 300))
    names = j.data.map((m) => m.id)
  } else throw new Error('Set LLM_PROVIDER to groq, gemini, openrouter or openai in .env first')
  console.log(`Models available for ${p}:\n` + names.sort().map((n) => '  ' + n).join('\n'))
  console.log('\nPut one in .env as: LLM_MODEL=<name>')
} catch (e) { console.error('Could not list models:', e.message) }
