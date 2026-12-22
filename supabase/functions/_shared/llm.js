import { ENV } from './env.js'
import { patternProvider } from './patterns.js'
// Pluggable language-model brain, with a separate model per role:
//   reader   = Transaction Reader (labels bank lines)  -> Claude Haiku, low effort by default
//   analyst  = Analysis agent (forms the verdict)       -> Claude Sonnet, medium effort by default
// Other providers (ollama, gemini, groq, openrouter, openai) are supported for free/offline use.
// `mock` exists only for offline tests and demos and says so in its output.

// Timeouts and retry waits. A Supabase Edge Function may run for about 150 seconds in total, so there the defaults are shorter.
const onEdge = typeof globalThis.Deno !== 'undefined'
const settings = (env = {}) => ({
  timeout: Number(env.LLM_TIMEOUT_MS || (onEdge ? 100000 : 180000)),
  // Busy/limit errors (429, 500, 502, 503, 504) are temporary: wait and try again.
  waits: String(env.LLM_RETRY_WAITS_MS || (onEdge ? '3000,6000,10000' : '5000,10000,20000,30000,45000,60000,60000,60000')).split(',').map(Number),
})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// How long the service itself asks us to wait (Retry-After header, or "try again in 7.5s" in the message).
function retryHint(res, text) {
  const h = Number(res.headers.get('retry-after'))
  if (h > 0) return Math.ceil(h * 1000) + 500
  const m = text.match(/try again in (?:(\d+)m)?\s*([\d.]+)s/i)
  if (m) return Math.ceil(((Number(m[1] || 0) * 60) + Number(m[2])) * 1000) + 500
  return 0
}

async function postOnce(url, headers, body, c) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), c.timeout)
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctl.signal })
    const text = await res.text()
    if (!res.ok) { const e = new Error(`LLM HTTP ${res.status}: ${text.slice(0, 300)}`); e.status = res.status; e.retryAfterMs = retryHint(res, text); throw e }
    return JSON.parse(text)
  } finally {
    clearTimeout(t)
  }
}

async function post(url, headers, body, c) {
  for (let i = 0; ; i++) {
    try { return await postOnce(url, headers, body, c) }
    catch (e) {
      const temporary = [429, 500, 502, 503, 504].includes(e.status)
      if (!temporary || i >= c.waits.length) throw e
      const wait = Math.min(Math.max(c.waits[i], e.retryAfterMs || 0), 120000)
      console.log(`  AI service busy (HTTP ${e.status}), waiting ${Math.round(wait / 1000)}s and trying again...`)
      await sleep(wait)
    }
  }
}

// Several keys (one per teammate's Google account, each with its own free allowance): if one is busy, out of quota or
// rejected, the next one is tried straight away. Only when every key has failed do we wait and go round again.
async function postRotating(url, keyHeader, keys, body, state, c) {
  const n = keys.length
  for (let round = 0; ; round++) {
    let last
    for (let k = 0; k < n; k++) {
      const idx = (state.i + k) % n
      try {
        const r = await postOnce(url, keyHeader(keys[idx]), body, c)
        state.i = idx
        return r
      } catch (e) {
        const temporary = [429, 500, 502, 503, 504].includes(e.status)
        const badKey = n > 1 && [400, 401, 403].includes(e.status) && /api key|permission|credential/i.test(e.message)
        if (!temporary && !badKey) throw e
        last = e
        if (n > 1) console.log(`  Gemini key ${idx + 1} of ${n}: HTTP ${e.status}, trying the next key...`)
      }
    }
    if (round >= c.waits.length) throw last
    const wait = Math.min(Math.max(c.waits[round], last.retryAfterMs || 0), 120000)
    console.log(`  AI service busy (HTTP ${last.status}), waiting ${Math.round(wait / 1000)}s and trying again...`)
    await sleep(wait)
  }
}

export function geminiKeys(env) {
  const list = [env.GEMINI_API_KEY, env.GEMINI_API_KEYS, ...[2, 3, 4, 5, 6].map((n) => env[`GEMINI_API_KEY_${n}`])]
    .filter(Boolean).join(',').split(',').map((k) => k.trim()).filter(Boolean)
  return [...new Set(list)]
}

export function parseJson(text) {
  if (typeof text !== 'string') throw new Error('Model returned no text')
  let s = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const a = s.indexOf('{'), b = s.lastIndexOf('}')
  if (a === -1 || b === -1) throw new Error('Model did not return JSON')
  return JSON.parse(s.slice(a, b + 1))
}

const DEFAULTS = {
  ollama: { base: 'http://localhost:11434/v1', model: 'llama3.1:8b', key: false },
  groq: { base: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', key: 'GROQ_API_KEY' },
  openrouter: { base: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct:free', key: 'OPENROUTER_API_KEY' },
  openai: { base: 'https://api.openai.com/v1', model: 'gpt-4o-mini', key: 'OPENAI_API_KEY' },
}
const ANTHROPIC_DEFAULTS = { reader: { model: 'claude-haiku-5-5', effort: 'low' }, analyst: { model: 'claude-sonnet-5-5', effort: 'medium' } }
const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max']

const stats = () => ({ calls: 0, input_tokens: 0, output_tokens: 0 })

// role: 'reader' | 'analyst' | undefined. Per-role env vars (READER_MODEL, ANALYST_EFFORT, ...) beat the shared ones (LLM_MODEL, LLM_EFFORT).
// over (used for backups) = { name, model, quick }: quick = give up fast (no waiting between retries) so the next AI gets its turn.
export function getProvider(env = ENV(), role, over = null) {
  const cfg = settings(env)
  if (over?.quick) { cfg.waits = []; cfg.timeout = Math.min(cfg.timeout, onEdge ? 45000 : 90000) }
  const backup = over && !over.main
  const name = (backup ? over.name : (env.LLM_PROVIDER || (env.ANTHROPIC_API_KEY ? 'anthropic' : ''))).toLowerCase()
  const R = role ? role.toUpperCase() : null
  const pick = (suffix) => backup ? (suffix === 'MODEL' ? over.model || env[`${name.toUpperCase()}_MODEL`] : env[`${name.toUpperCase()}_${suffix}`]) : (R && env[`${R}_${suffix}`]) || env[`LLM_${suffix}`]
  const model = pick('MODEL')
  if (!name) return null

  if (name === 'mock') return { name: 'mock', model: 'mock-heuristic', role, stats: stats(), chat: mockChat }

  if (name === 'gemini') {
    const keys = geminiKeys(env)
    if (!keys.length) throw new Error('GEMINI_API_KEY is not set')
    const rot = { i: 0 }
    const m = model || 'gemini-3.5-flash-lite'
    const base = (backup ? env[`${name.toUpperCase()}_BASE_URL`] : env.LLM_BASE_URL) || 'https://generativelanguage.googleapis.com/v1beta'
    const st = stats()
    return {
      name, model: m, role, stats: st,
      async chat({ system, user, temperature = 0.2 }) {
        const j = await postRotating(`${base}/models/${m}:generateContent`, (k) => ({ 'x-goog-api-key': k }), keys, {
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { temperature, responseMimeType: 'application/json' },
        }, rot, cfg)
        st.calls++; st.input_tokens += j.usageMetadata?.promptTokenCount || 0; st.output_tokens += j.usageMetadata?.candidatesTokenCount || 0
        const parts = j.candidates?.[0]?.content?.parts
        if (!parts) throw new Error('Gemini returned no content: ' + JSON.stringify(j).slice(0, 200))
        return parts.map((p) => p.text || '').join('')
      },
    }
  }

  if (name === 'anthropic') {
    const key = env.ANTHROPIC_API_KEY
    if (!key) throw new Error('ANTHROPIC_API_KEY is not set')
    const def = ANTHROPIC_DEFAULTS[role] || ANTHROPIC_DEFAULTS.analyst
    const m = model || def.model
    const base = (backup ? env[`${name.toUpperCase()}_BASE_URL`] : env.LLM_BASE_URL) || 'https://api.anthropic.com/v1'
    // Reasoning effort: low | medium | high | xhigh | max. Set it to "none" to leave it out (needed for older Claude models).
    const rawEffort = (pick('EFFORT') ?? def.effort).toString().toLowerCase()
    const effort = ['none', 'off', ''].includes(rawEffort) ? null : rawEffort
    if (effort && !EFFORTS.includes(effort)) throw new Error(`${R ? R + '_' : 'LLM_'}EFFORT "${rawEffort}" is not valid. Use low, medium, high, xhigh, max or none.`)
    const st = stats()
    return {
      name, model: m, effort, role, stats: st,
      // No temperature is sent: newer Claude models reject non-default values with a 400.
      async chat({ system, user, maxTokens = 8000 }) {
        const body = { model: m, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }
        if (effort) body.output_config = { effort }
        const j = await post(`${base}/messages`, { 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body, cfg)
        st.calls++; st.input_tokens += j.usage?.input_tokens || 0; st.output_tokens += j.usage?.output_tokens || 0
        if (j.stop_reason === 'refusal') throw new Error('Claude declined this request (stop_reason: refusal)')
        if (j.stop_reason === 'max_tokens') throw new Error('Claude ran out of output tokens before finishing the JSON')
        return (j.content || []).filter((c) => c.type === 'text').map((c) => c.text || '').join('')
      },
    }
  }

  const d = DEFAULTS[name]
  if (!d && backup) throw new Error(`unknown AI "${name}". Use gemini, anthropic, groq, openrouter, openai or ollama.`)
  if (!d) throw new Error(`Unknown LLM_PROVIDER "${name}". Use anthropic, gemini, ollama, groq, openrouter, openai or mock.`)
  const key = d.key ? env[d.key] : 'ollama'
  if (d.key && !key) throw new Error(`${d.key} is not set`)
  const m = model || d.model
  const base = (backup ? env[`${name.toUpperCase()}_BASE_URL`] : env.LLM_BASE_URL) || d.base
  const st = stats()
  return {
    name, model: m, role, stats: st,
    async chat({ system, user, temperature = 0.2 }) {
      const body = { model: m, temperature, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], response_format: { type: 'json_object' } }
      const headers = { authorization: `Bearer ${key}` }
      let j
      try { j = await post(`${base}/chat/completions`, headers, body, cfg) }
      catch (e) {
        if (!/HTTP 400/.test(e.message)) throw e
        delete body.response_format // some models do not support JSON mode
        j = await post(`${base}/chat/completions`, headers, body, cfg)
      }
      st.calls++; st.input_tokens += j.usage?.prompt_tokens || 0; st.output_tokens += j.usage?.completion_tokens || 0
      return j.choices?.[0]?.message?.content
    },
  }
}

// Backup AIs, tried in order when the main one fails: LLM_BACKUP=groq,openrouter  or with models: LLM_BACKUP=gemini:gemini-3.5-flash,anthropic
// Each backup needs its own key (GROQ_API_KEY, OPENROUTER_API_KEY, ...). A backup whose key is missing is skipped and reported.
export function backupList(env = ENV()) {
  return String(env.LLM_BACKUP || '').split('#')[0].split(',').map((x) => x.trim()).filter(Boolean).map((x) => {
    const i = x.indexOf(':')
    return i > 0 ? { name: x.slice(0, i).trim().toLowerCase(), model: x.slice(i + 1).trim() || null } : { name: x.toLowerCase(), model: null }
  })
}
export function getBackups(env = ENV(), role) {
  const ok = [], problems = []
  for (const b of backupList(env)) {
    if (b.name === 'mock') { problems.push('mock cannot be a backup: it is not a real AI'); continue }
    try { ok.push(getProvider(env, role, { ...b, quick: false })) } catch (e) { problems.push(`${b.name}: ${e.message}`) }
  }
  return { backups: ok, problems }
}

// Try each AI in turn for one call (used for the Transaction Reader). The main AI gives up fast when backups exist.
function chain(list) {
  if (list.length === 1) return list[0]
  const [first] = list
  const st = stats()
  return {
    ...first, stats: st, chain: list,
    async chat(args) {
      let last
      for (const p of list) {
        const before = { ...p.stats }
        try { const r = await p.chat(args); add(st, p.stats, before); return r }
        catch (e) { add(st, p.stats, before); last = e; console.log(`  ${p.name} (${p.model}) failed: ${e.message.slice(0, 160)}. Trying the backup AI...`) }
      }
      throw last
    },
  }
}
const add = (st, now, before) => { st.calls += now.calls - before.calls; st.input_tokens += now.input_tokens - before.input_tokens; st.output_tokens += now.output_tokens - before.output_tokens }

// READER=patterns (default except with Claude) labels bank lines with built-in patterns, so no AI call is needed.
// READER=ai uses the AI model for that step (12 calls per borrower).
export function getProviders(env = ENV()) {
  const hasBackups = backupList(env).length > 0
  const main = (role) => getProvider(env, role, null)
  let analyst = main('analyst')
  if (!analyst) return null
  const ab = getBackups(env, 'analyst')
  // with backups, the main AI does not sit waiting on a busy service: it fails fast and the backup takes over
  if (hasBackups && ab.backups.length) analyst = getProvider(env, 'analyst', { quick: true, main: true })
  analyst.backups = ab.backups
  analyst.backupProblems = ab.problems
  const mode = String(env.READER || (analyst.name === 'anthropic' || analyst.name === 'mock' ? 'ai' : 'patterns')).toLowerCase()
  let reader = patternProvider()
  if (mode === 'ai') {
    const r = main('reader'), rb = getBackups(env, 'reader').backups
    reader = rb.length ? chain([getProvider(env, 'reader', { quick: true, main: true }), ...rb]) : r
  }
  reader.parallel = Number(env.READER_PARALLEL) || 0
  return { reader, analyst }
}

/* ---------- mock provider (tests and offline demo only; not an AI model) ---------- */
async function mockChat({ task, user }) {
  const input = JSON.parse(user.slice(user.indexOf('{'), user.lastIndexOf('}') + 1))
  if (task === 'reader') {
    const customers = (input.known_customers || []).map((c) => c.toUpperCase())
    const labels = input.lines.map((l) => {
      const n = l.narration.toUpperCase()
      let label = 'other'
      if (l.dir === 'credit') {
        if (n.includes('POS SETTLEMENT')) label = 'pos_upi_settlement'
        else if (n.startsWith('CASH DEP')) label = 'cash_deposit'
        else if (customers.some((c) => n.includes(c))) label = 'customer_payment'
        else label = 'loan_or_other_inflow'
      } else if (n.includes('NACH RETURN')) label = 'emi_returned'
      else if (n.includes('/EMI LOAN')) label = 'emi_paid'
      else if (n.includes('GST PAYMENT')) label = 'tax_payment'
      else if (n.includes('SALARY')) label = 'salary'
      else if (n.includes('RENT')) label = 'rent'
      else if (n.includes('ELECTRICITY')) label = 'utilities'
      else if (/TRAVEL|FUEL STATION|OFFICE|COURIER/.test(n)) label = 'operating_expense'
      else if (/^(NEFT|RTGS|CHQ PAID|IMPS)/.test(n)) label = 'supplier_payment'
      return { id: l.id, label }
    })
    return JSON.stringify({ labels })
  }
  // analyst: a crude stand-in so the screens can be demonstrated without a model
  const w = input.windows, t = input.trends
  const ids = (k) => input.months.slice(-3).map((m) => m.ids[k]).filter(Boolean)
  const signals = []
  let score = 0
  if (w.full_12_months.emi_returned_count > 0) { score += 3; signals.push({ signal: 'Instalments returned unpaid', detail: `${w.full_12_months.emi_returned_count} instalments came back unpaid in the 12 months.`, severity: 'high', evidence_ids: [...input.extra_evidence.filter((e) => e.kind === 'bank_line').map((e) => e.id).slice(0, 3), ...ids('cibil').slice(-1)] }) }
  if (w.full_12_months.sales_like_credits_vs_gstr1_pct != null && w.full_12_months.sales_like_credits_vs_gstr1_pct < 80) { score += 3; signals.push({ signal: 'Bank credits far below GST sales', detail: `Customer credits were ${w.full_12_months.sales_like_credits_vs_gstr1_pct}% of GSTR-1 sales over 12 months.`, severity: 'high', evidence_ids: ids('gstr1').concat(ids('bank_month')).slice(0, 4) }) }
  if (w.last_6_months.gstr3b_below_gstr1_pct > 3) { score += 2; signals.push({ signal: 'GSTR-3B below GSTR-1', detail: `GSTR-3B sales were ${w.last_6_months.gstr3b_below_gstr1_pct}% below GSTR-1 in the last 6 months.`, severity: 'medium', evidence_ids: ids('gstr3b').concat(ids('gstr1')).slice(0, 4) }) }
  if (w.full_12_months.gstr3b_not_filed > 0 || w.full_12_months.gstr3b_late_filings > 0) { score += 1; signals.push({ signal: 'Filing discipline', detail: `${w.full_12_months.gstr3b_late_filings} late and ${w.full_12_months.gstr3b_not_filed} missing GSTR-3B returns.`, severity: 'low', evidence_ids: ids('gstr3b').slice(0, 2) }) }
  if (t.balance_change_pct < -50) { score += 2; signals.push({ signal: 'Bank balance falling', detail: `Balance moved ${t.balance_change_pct}% from ₹${t.opening_balance_lakh} lakh to ₹${t.closing_balance_lakh} lakh.`, severity: 'high', evidence_ids: ids('bank_month').slice(-1) }) }
  const verdict = score >= 4 ? 'concerning' : score >= 1 ? 'suspicious' : 'safe'
  if (!signals.length) signals.push({ signal: 'No clear warning', detail: `Bank credits were ${w.full_12_months.bank_credits_vs_gstr1_pct}% of GSTR-1 sales over 12 months.`, severity: 'low', evidence_ids: ids('gstr1').slice(0, 2) })
  return JSON.stringify({
    verdict, confidence: 0.5, headline: 'Mock assessment (not a real AI model)',
    explanation: 'This is a canned response from the offline mock, produced by simple arithmetic so the screens can be shown. A real model would judge the whole picture.',
    key_signals: signals.slice(0, 5), possible_reasons: [], reassuring_factors: [], data_gaps: ['Mock provider: no real analysis was done'],
  })
}
