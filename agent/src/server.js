import http from 'node:http'
import { readFile, mkdir, writeFile, appendFile } from 'node:fs/promises'
import { existsSync, readFileSync, readdirSync, unlinkSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, normalize, extname } from 'node:path'
import { createHash } from 'node:crypto'
import { loadEnv, loaded as envLoaded } from './env.js'
import { verifyGoogle, list } from './auth.js'
import { getProviders } from './llm.js'
import { runAnalysis, listBorrowers, dataReceived } from './pipeline.js'
import { createStore, CHECKS, ROLES } from './store.js'
import { signToken, verifyToken, bearer } from './session.js'
import { resolveAccess } from './access.js'
import { readForm, borrowerRow, sampleData, readPack, template, PROFILES } from './borrowers.js'

loadEnv()
const here = dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 8787)
const ROOT = join(here, '..')
const STATE = process.env.AGENT_STATE_DIR || ROOT
const CACHE_DIR = join(STATE, '.cache')
const STORE_DIR = join(STATE, '.store')
const store = createStore(STORE_DIR)
// Serve the built website (landing/dist) if it exists; otherwise the tiny placeholder page in agent/public.
const SITE = existsSync(join(ROOT, '..', 'landing', 'dist', 'app.html')) ? join(ROOT, '..', 'landing', 'dist') : join(ROOT, 'public')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.txt': 'text/plain' }

let providers = null, setupError = null
try { providers = getProviders() } catch (e) { setupError = e.message }
const describe = (p) => p && { provider: p.name, model: p.model, effort: p.effort ?? null }
const configKey = () => createHash('sha1').update(JSON.stringify([describe(providers?.reader), describe(providers?.analyst)])).digest('hex').slice(0, 8)
const cacheFile = (org, id) => join(CACHE_DIR, `${org}__${id}-${configKey()}.json`)
const inflight = new Map()
const hits = new Map() // access requests per address, to stop someone flooding the approval list

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'content-type': type, 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type,authorization', 'access-control-allow-methods': 'GET,POST,OPTIONS' })
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body))
}
const readBody = async (req, max = 30e6) => {
  let b = ''
  for await (const c of req) { b += c; if (b.length > max) throw Object.assign(new Error('That file is too large.'), { status: 413 }) }
  try { return b ? JSON.parse(b) : {} } catch { throw Object.assign(new Error('That is not valid JSON.'), { status: 400 }) }
}
const cached = (org, id) => { try { return JSON.parse(readFileSync(cacheFile(org, id), 'utf8')) } catch { return null } }
// New data for a borrower makes any saved assessment out of date.
const dropCache = (org, id) => { try { for (const f of readdirSync(CACHE_DIR)) if (f.startsWith(`${org}__${id}-`)) unlinkSync(join(CACHE_DIR, f)) } catch { /* no cache yet */ } }
const secret = store.secret()
const issue = (u) => ({ token: signToken(secret, { email: u.email, name: u.name, picture: u.picture, via: u.via }), user: u })
// Who is calling? Re-checked on every request, so removing someone from the team takes effect immediately.
const whoami = (req) => {
  const p = verifyToken(secret, bearer(req))
  if (!p) return null
  const a = resolveAccess(store, p)
  return a.ok ? a.user : null
}
const text = (v, max = 120) => String(v ?? '').trim().slice(0, max)
const ROLE_NAMES = { admin: 'admin', analyst: 'analyst', auditor: 'auditor' }

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x')
  const path = url.pathname
  let m
  if (req.method === 'OPTIONS') return send(res, 204, '')
  try {
    if (path === '/api/status')
      return send(res, 200, { google_client_id: process.env.GOOGLE_CLIENT_ID || null, demo_login: process.env.DEMO_LOGIN === 'on', configured: !!providers, error: setupError, mock: providers?.reader.name === 'mock', reader: describe(providers?.reader), analyst: describe(providers?.analyst) })

    // ---- signing in ----
    if (path === '/api/auth/google' && req.method === 'POST') {
      let id
      try { id = await verifyGoogle((await readBody(req)).credential) } catch (e) { return send(res, 401, { error: e.message }) }
      const a = resolveAccess(store, id)
      return a.ok ? send(res, 200, issue(a.user)) : send(res, 403, { error: a.error, code: a.code })
    }
    // Classroom switch (DEMO_LOGIN=on in agent/.env): sign in with an email that already has access, no Google needed. Off by default.
    if (path === '/api/auth/demo' && req.method === 'POST') {
      if (process.env.DEMO_LOGIN !== 'on') return send(res, 404, { error: 'Not available' })
      const email = text((await readBody(req)).email).toLowerCase()
      const a = resolveAccess(store, { email, name: email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()), via: 'demo' })
      return a.ok ? send(res, 200, issue(a.user)) : send(res, 403, { error: a.error, code: a.code })
    }

    // ---- asking for access: a company, not a person ----
    if (path === '/api/access-requests' && req.method === 'POST') {
      const ip = req.socket.remoteAddress || '?', now = Date.now()
      const recent = (hits.get(ip) || []).filter((t) => now - t < 3600e3)
      if (recent.length >= 5) return send(res, 429, { error: 'Too many requests from this address. Try again in an hour.' })
      hits.set(ip, [...recent, now])
      const b = await readBody(req, 1e5), f = {
        name: text(b.name), cin: text(b.cin, 21).toUpperCase(), gstin: text(b.gstin, 15).toUpperCase(), pan: text(b.pan, 10).toUpperCase(),
        rbi_reg: text(b.rbi_reg, 30).toUpperCase(), category: text(b.category, 60), contact_name: text(b.contact_name), contact_email: text(b.contact_email).toLowerCase(), contact_phone: text(b.contact_phone, 20),
      }
      const bad = []
      if (f.name.length < 3) bad.push('Enter the registered company name.')
      if (!/^[A-Z]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/.test(f.cin)) bad.push('CIN must be 21 characters, like U65910MH1995PLC123456.')
      if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(f.gstin)) bad.push('GSTIN must be 15 characters, like 27ABCDE1234F1Z5.')
      if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(f.pan)) bad.push('PAN must look like ABCDE1234F.')
      if (f.rbi_reg.length < 5) bad.push('Enter the RBI certificate of registration number.')
      if (f.contact_name.length < 2) bad.push('Enter the name of the authorised person.')
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.contact_email)) bad.push('Enter a valid work email for the authorised person.')
      if (bad.length) return send(res, 400, { error: bad.join(' ') })
      try { const o = store.request(f); return send(res, 200, { ok: true, id: o.id }) } catch (e) { return send(res, 409, { error: e.message }) }
    }

    // ---- everything below needs a signed-in person ----
    if (path.startsWith('/api/')) {
      const user = whoami(req)
      if (!user) return send(res, 401, { error: 'Please sign in again.', code: 'signed_out' })
      const org = user.org?.id
      const only = (...roles) => { if (!roles.includes(user.role)) { send(res, 403, { error: user.role === 'platform' ? 'Platform administrators cannot see an NBFC’s borrowers. That data belongs to the NBFC.' : `Your role (${user.role}) is not allowed to do this.` }); return false } return true }

      if (path === '/api/me') return send(res, 200, user)

      // platform administrators: approve NBFCs after checking them (KYB). No access to any borrower data.
      if (path === '/api/platform/requests' && req.method === 'GET') {
        if (!only('platform')) return
        return send(res, 200, { checks: CHECKS.map(([key, label]) => ({ key, label })), requests: store.orgs().reverse() })
      }
      m = path.match(/^\/api\/platform\/requests\/([a-z0-9-]+)$/)
      if (m && req.method === 'POST') {
        if (!only('platform')) return
        try { const b = await readBody(req, 1e5); return send(res, 200, store.review(m[1], { action: b.action, checks: b.checks, note: b.note, by: user.email })) }
        catch (e) { return send(res, 400, { error: e.message }) }
      }

      // an NBFC's own admin runs its team
      if (path === '/api/team' && req.method === 'GET') { if (!only('admin')) return; return send(res, 200, { org: user.org, roles: ROLES, people: store.users(org) }) }
      if (path === '/api/team' && req.method === 'POST') {
        if (!only('admin')) return
        const b = await readBody(req, 1e5)
        try { return send(res, 200, store.addUser({ email: b.email, org_id: org, role: ROLE_NAMES[b.role], name: b.name, added_by: user.email })) } catch (e) { return send(res, 400, { error: e.message }) }
      }
      if (path === '/api/team/remove' && req.method === 'POST') {
        if (!only('admin')) return
        const b = await readBody(req, 1e5)
        if (text(b.email).toLowerCase() === user.email) return send(res, 400, { error: 'You cannot remove yourself.' })
        try { store.removeUser(org, b.email); return send(res, 200, { ok: true }) } catch (e) { return send(res, 400, { error: e.message }) }
      }
      if (path === '/api/team/role' && req.method === 'POST') {
        if (!only('admin')) return
        const b = await readBody(req, 1e5)
        try { return send(res, 200, store.setRole(org, b.email, b.role)) } catch (e) { return send(res, 400, { error: e.message }) }
      }

      // ---- the NBFC's borrowers (platform administrators are refused here) ----
      if (!only('admin', 'analyst', 'auditor')) return
      const data = () => store.data(org)

      if (path === '/api/borrowers' && req.method === 'GET') {
        const ds = store.decisions(org)
        return send(res, 200, listBorrowers(data()).map((b) => {
          const r = cached(org, b.id)
          const d = ds.filter((x) => x.borrower_id === b.id).pop()
          return { ...b, analysis: r && { status: r.status, engine: r.engine ?? null, verdict: r.agent?.verdict ?? null, confidence: r.agent?.confidence ?? null, signals: (r.agent?.key_signals || []).map((s) => s.signal), headline: r.agent?.headline ?? null, mock: !!r.notice }, decision: d || null }
        }))
      }

      if (path === '/api/borrowers' && req.method === 'POST') {
        if (!only('admin')) return
        const b = await readBody(req)
        const f = readForm(b, { allowBlankIds: !!b.sample })
        if (!f.ok) return send(res, 400, { error: f.errors.join(' ') })
        const id = store.nextBorrowerId(org)
        const row = borrowerRow(id, f.value)
        if (data().borrowers.some((x) => x.gstin === row.gstin)) return send(res, 409, { error: 'A borrower with this GSTIN is already on file.' })
        const pack = { borrowers: [{ ...row, data_source: b.sample ? `sample:${b.sample}` : 'awaiting feed', added_by: user.email, added_at: new Date().toISOString() }] }
        if (b.sample) { try { Object.assign(pack, sampleData(b.sample, row)) } catch (e) { return send(res, 400, { error: e.message }) } }
        store.save(org, pack)
        return send(res, 200, { id, status: b.sample ? 'sample data attached' : 'waiting for data' })
      }

      if (path === '/api/profiles') return send(res, 200, Object.entries(PROFILES).map(([key, p]) => ({ key, label: p.label, blurb: p.blurb })))
      if (path === '/api/template') { if (!only('admin')) return; return send(res, 200, template()) }

      if (path === '/api/import' && req.method === 'POST') {
        if (!only('admin')) return
        const body = await readBody(req)
        const chk = readPack(body.pack, new Set(data().borrowers.map((x) => String(x.borrower_id))))
        if (!chk.ok) return send(res, 400, { error: 'The file was not imported.', problems: chk.errors })
        chk.pack.borrowers = chk.pack.borrowers.map((r) => ({ ...r, data_source: 'file import', added_by: user.email, added_at: new Date().toISOString() }))
        store.save(org, chk.pack)
        return send(res, 200, { imported: chk.pack.borrowers.map((r) => r.borrower_id) })
      }

      m = path.match(/^\/api\/borrowers\/([A-Za-z0-9_-]+)\/data$/)
      if (m && req.method === 'GET') { const d = dataReceived(m[1], data()); return d ? send(res, 200, d) : send(res, 404, { error: 'Unknown borrower' }) }
      if (m && req.method === 'POST') {
        if (!only('admin')) return
        const row = data().borrowers.find((x) => x.borrower_id === m[1])
        if (!row) return send(res, 404, { error: 'Unknown borrower' })
        const b = await readBody(req)
        let rows
        if (b.sample) { try { rows = sampleData(b.sample, row) } catch (e) { return send(res, 400, { error: e.message }) } }
        else {
          const chk = readPack({ borrowers: [row], ...b.pack }, new Set())
          if (!chk.ok) return send(res, 400, { error: 'The file was not imported.', problems: chk.errors })
          rows = chk.pack
        }
        store.attach(org, m[1], rows, b.sample ? `sample:${b.sample}` : 'file import'); dropCache(org, m[1])
            return send(res, 200, { ok: true })
      }

      m = path.match(/^\/api\/borrowers\/([A-Za-z0-9_-]+)\/analysis$/)
      if (m) { const r = cached(org, m[1]); return r ? send(res, 200, r) : send(res, 404, { error: 'Not analysed yet' }) }

      if (path === '/api/analyze' && req.method === 'POST') {
        if (!only('admin', 'analyst')) return
        if (!providers) return send(res, 503, { error: setupError || 'No AI is configured yet. See agent/README.md.' })
        const { id, fresh } = await readBody(req)
        const d = dataReceived(id, data())
        if (!d) return send(res, 404, { error: 'Unknown borrower' })
        if (d.borrower.data_status === 'waiting') return send(res, 400, { error: 'No data has been received for this borrower yet, so there is nothing to assess.' })
        res.writeHead(200, { 'content-type': 'application/x-ndjson', 'access-control-allow-origin': '*', 'cache-control': 'no-store' })
        const emit = (o) => res.write(JSON.stringify(o) + '\n')
        const key = `${org}:${id}`
        try {
          const hit = !fresh && cached(org, id)
          if (hit) { emit({ type: 'result', result: hit, cached: true }); return res.end() }
          let job = inflight.get(key)
          const listeners = job?.listeners || new Set()
          listeners.add(emit)
          if (!job) {
            job = { listeners }
            job.promise = runAnalysis(id, providers, { data: data(), onProgress: (p) => listeners.forEach((f) => f({ type: 'progress', ...p })) }).then(async (r) => {
              await mkdir(CACHE_DIR, { recursive: true }); await writeFile(cacheFile(org, id), JSON.stringify(r)); return r
            }).finally(() => inflight.delete(key))
            inflight.set(key, job)
          }
          emit({ type: 'progress', stage: 'started' })
          emit({ type: 'result', result: await job.promise })
        } catch (e) { emit({ type: 'error', error: e.message }) }
        return res.end()
      }

      if (path === '/api/decisions' && req.method === 'GET') return send(res, 200, store.decisions(org))
      if (path === '/api/decisions' && req.method === 'POST') {
        if (!only('admin', 'analyst')) return
        const { borrower_id, choice, note } = await readBody(req)
        if (!dataReceived(borrower_id, data())) return send(res, 404, { error: 'Unknown borrower' })
        if (!['dismiss', 'watch_list', 'call_borrower', 'escalate', 'limit_change'].includes(choice)) return send(res, 400, { error: 'Unknown choice' })
        if (!String(note || '').trim()) return send(res, 400, { error: 'A short note is required' })
        // The name comes from the signed-in person, never from the request, so nobody can record a decision as someone else.
        const rec = { id: `D-${Date.now()}`, borrower_id, choice, note: String(note).trim(), by: user.name, by_email: user.email, role: user.role, at: new Date().toISOString() }
        store.addDecision(org, rec) // append-only: records can't be edited
        return send(res, 200, rec)
      }
      return send(res, 404, { error: 'Not found' })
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
    const nobody = !list(process.env.PLATFORM_ADMINS).length && !list(process.env.ALLOWED_EMAILS).length && !list(process.env.ALLOWED_DOMAINS).length && !store.orgs().some((o) => o.status === 'approved')
    console.log(`Sign-in: ${process.env.GOOGLE_CLIENT_ID ? 'Google' : 'Google NOT set up'}${process.env.DEMO_LOGIN === 'on' ? ' + classroom email login (DEMO_LOGIN=on)' : ''}. Only emails with access get in.`)
    if (nobody) console.log('WARNING: nobody can sign in yet. In agent/.env set ALLOWED_EMAILS (the demo NBFC team) and/or PLATFORM_ADMINS (who approves new NBFCs).')
    if (providers) console.log(`Transaction Reader: ${providers.reader.name} / ${providers.reader.model}${providers.reader.effort ? ' / effort ' + providers.reader.effort : ''}\nAnalysis agent:     ${providers.analyst.name} / ${providers.analyst.model}${providers.analyst.effort ? ' / effort ' + providers.analyst.effort : ''}`)
    else console.log(`No AI configured${setupError ? ' (' + setupError + ')' : ''}. Copy agent/.env.example to agent/.env. See agent/README.md`)
  })
}
