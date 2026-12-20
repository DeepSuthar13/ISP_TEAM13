import http from 'node:http'
import { readFile, mkdir, writeFile, appendFile } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, normalize, extname } from 'node:path'
import { createHash } from 'node:crypto'
import { loadEnv, loaded as envLoaded } from './env.js'
import { verifyGoogle } from './auth.js'
import { getProviders } from './llm.js'
import { runAnalysis, listBorrowers, dataReceived } from './pipeline.js'

loadEnv()
const here = dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 8787)
const ROOT = join(here, '..')
const STATE = process.env.AGENT_STATE_DIR || ROOT
const CACHE_DIR = join(STATE, '.cache')
const STORE_DIR = join(STATE, '.store')
// Serve the built website (landing/dist) if it exists; otherwise the tiny placeholder page in agent/public.
const SITE = existsSync(join(ROOT, '..', 'landing', 'dist', 'app.html')) ? join(ROOT, '..', 'landing', 'dist') : join(ROOT, 'public')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.txt': 'text/plain' }

let providers = null, setupError = null
try { providers = getProviders() } catch (e) { setupError = e.message }
const describe = (p) => p && { provider: p.name, model: p.model, effort: p.effort ?? null }
const configKey = () => createHash('sha1').update(JSON.stringify([describe(providers?.reader), describe(providers?.analyst)])).digest('hex').slice(0, 8)
const cacheFile = (id) => join(CACHE_DIR, `${id}-${configKey()}.json`)
const inflight = new Map()

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'content-type': type, 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET,POST,OPTIONS' })
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body))
}
const readBody = async (req) => { let b = ''; for await (const c of req) b += c; return b ? JSON.parse(b) : {} }
const cached = (id) => { try { return JSON.parse(readFileSync(cacheFile(id), 'utf8')) } catch { return null } }

async function decisions() {
  try { return readFileSync(join(STORE_DIR, 'decisions.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) } catch { return [] }
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const path = url.pathname
  if (req.method === 'OPTIONS') return send(res, 204, '')
  try {
    if (path === '/api/status')
      return send(res, 200, { google_client_id: process.env.GOOGLE_CLIENT_ID || null, configured: !!providers, error: setupError, mock: providers?.reader.name === 'mock', reader: describe(providers?.reader), analyst: describe(providers?.analyst) })

    if (path === '/api/auth/google' && req.method === 'POST') {
      try { return send(res, 200, await verifyGoogle((await readBody(req)).credential)) }
      catch (e) { return send(res, 401, { error: e.message }) }
    }

    if (path === '/api/borrowers') {
      const ds = await decisions()
      return send(res, 200, listBorrowers().map((b) => {
        const r = cached(b.id)
        const d = ds.filter((x) => x.borrower_id === b.id).pop()
        return { ...b, analysis: r && { status: r.status, engine: r.engine ?? null, verdict: r.agent?.verdict ?? null, confidence: r.agent?.confidence ?? null, signals: (r.agent?.key_signals || []).map((s) => s.signal), headline: r.agent?.headline ?? null, mock: !!r.notice }, decision: d || null }
      }))
    }

    let m = path.match(/^\/api\/borrowers\/(B\d+)\/data$/)
    if (m) { const d = dataReceived(m[1]); return d ? send(res, 200, d) : send(res, 404, { error: 'Unknown borrower' }) }

    m = path.match(/^\/api\/borrowers\/(B\d+)\/analysis$/)
    if (m) { const r = cached(m[1]); return r ? send(res, 200, r) : send(res, 404, { error: 'Not analysed yet' }) }

    if (path === '/api/analyze' && req.method === 'POST') {
      if (!providers) return send(res, 503, { error: setupError || 'No AI is configured yet. See agent/README.md.' })
      const { id, fresh } = await readBody(req)
      if (!dataReceived(id)) return send(res, 404, { error: 'Unknown borrower' })
      res.writeHead(200, { 'content-type': 'application/x-ndjson', 'access-control-allow-origin': '*', 'cache-control': 'no-store' })
      const emit = (o) => res.write(JSON.stringify(o) + '\n')
      try {
        const hit = !fresh && cached(id)
        if (hit) { emit({ type: 'result', result: hit, cached: true }); return res.end() }
        let job = inflight.get(id)
        const listeners = job?.listeners || new Set()
        listeners.add(emit)
        if (!job) {
          job = { listeners }
          job.promise = runAnalysis(id, providers, { onProgress: (p) => listeners.forEach((f) => f({ type: 'progress', ...p })) }).then(async (r) => {
            await mkdir(CACHE_DIR, { recursive: true }); await writeFile(cacheFile(id), JSON.stringify(r)); return r
          }).finally(() => inflight.delete(id))
          inflight.set(id, job)
        }
        emit({ type: 'progress', stage: 'started' })
        emit({ type: 'result', result: await job.promise })
      } catch (e) { emit({ type: 'error', error: e.message }) }
      return res.end()
    }

    if (path === '/api/decisions' && req.method === 'GET') return send(res, 200, await decisions())
    if (path === '/api/decisions' && req.method === 'POST') {
      const { borrower_id, choice, note, by } = await readBody(req)
      if (!dataReceived(borrower_id)) return send(res, 404, { error: 'Unknown borrower' })
      if (!['dismiss', 'watch_list', 'call_borrower', 'escalate', 'limit_change'].includes(choice)) return send(res, 400, { error: 'Unknown choice' })
      if (!String(note || '').trim()) return send(res, 400, { error: 'A short note is required' })
      const rec = { id: `D-${Date.now()}`, borrower_id, choice, note: String(note).trim(), by: String(by || 'Analyst'), at: new Date().toISOString() }
      await mkdir(STORE_DIR, { recursive: true }); await appendFile(join(STORE_DIR, 'decisions.jsonl'), JSON.stringify(rec) + '\n') // append-only: records can't be edited
      return send(res, 200, rec)
    }

    // static site
    let file = path === '/' ? '/index.html' : path
    const full = normalize(join(SITE, file))
    if (!full.startsWith(SITE)) return send(res, 403, 'Forbidden', 'text/plain')
    return send(res, 200, await readFile(full), TYPES[extname(full)] || 'application/octet-stream')
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'EISDIR') return send(res, 404, 'Not found', 'text/plain')
    if (!res.headersSent) return send(res, 500, { error: e.message })
    res.end()
  }
})

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => {
    console.log(`LoanGuard agent running at http://localhost:${PORT}  (site: ${SITE === join(ROOT, 'public') ? 'placeholder, run "npm run build" in landing/' : 'landing/dist'})`)
    console.log(`.env settings found: ${envLoaded.length ? envLoaded.join(', ') : 'none (file missing, empty or not named exactly .env)'}`)
    if (process.env.GOOGLE_CLIENT_ID && !process.env.ALLOWED_EMAILS && !process.env.ALLOWED_DOMAINS) console.log('WARNING: Google sign-in is on and ANY Google account can sign in. Set ALLOWED_EMAILS in agent/.env to limit it.')
    if (providers) console.log(`Transaction Reader: ${providers.reader.name} / ${providers.reader.model}${providers.reader.effort ? ' / effort ' + providers.reader.effort : ''}\nAnalysis agent:     ${providers.analyst.name} / ${providers.analyst.model}${providers.analyst.effort ? ' / effort ' + providers.analyst.effort : ''}`)
    else console.log(`No AI configured${setupError ? ' (' + setupError + ')' : ''}. Copy agent/.env.example to agent/.env. See agent/README.md`)
  })
}
