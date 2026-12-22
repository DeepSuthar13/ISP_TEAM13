// Runs the same backend as the Supabase Edge Function on your own computer (node server.mjs), and serves the built website too.
// It needs a Postgres database: your Supabase one (DATABASE_URL in dev/.env) or any local Postgres with the migration applied.
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, join, normalize, extname } from 'node:path'
import postgres from 'postgres'
import { createApp } from '../functions/_shared/app.js'
import { sqlOptions } from '../functions/_shared/db.js'
import { list, PERSONAL_DOMAINS } from '../functions/_shared/auth.js'

const here = dirname(fileURLToPath(import.meta.url))

// Tiny .env reader (no extra package). Real environment variables win. Handles Windows BOM / UTF-16 files.
export function loadEnv(file = join(here, '.env')) {
  const names = []
  if (!existsSync(file)) return names
  const buf = readFileSync(file)
  const text = (buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8')).replace(/^\uFEFF/, '')
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (!m) continue
    // "value" or 'value' as written; otherwise a space then # starts a note that is not part of the value
    const q = m[2].match(/^(["'])(.*)\1/)
    const v = q ? q[2] : m[2].replace(/\s+#.*$/, '').trim()
    if (v === '') continue
    names.push(m[1])
    if (process.env[m[1]] === undefined) process.env[m[1]] = v
  }
  return names
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.txt': 'text/plain' }

export function createServer({ sql, env = process.env, site = join(here, '..', '..', 'landing', 'dist') }) {
  const app = createApp({ sql, env })
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost')
    try {
      if (url.pathname.startsWith('/api/')) {
        const chunks = []
        if (!['GET', 'HEAD'].includes(req.method)) for await (const c of req) chunks.push(c)
        const headers = new Headers(req.headers)
        headers.set('x-forwarded-for', req.socket.remoteAddress || 'unknown')
        const r = await app.handle(new Request(url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }))
        res.writeHead(r.status, Object.fromEntries(r.headers))
        if (!r.body) return res.end()
        const reader = r.body.getReader()
        res.on('close', () => reader.cancel().catch(() => {}))
        for (;;) { const { done, value } = await reader.read(); if (done) break; res.write(value) }
        return res.end()
      }
      const file = url.pathname === '/' ? '/index.html' : url.pathname
      const full = normalize(join(site, file))
      if (!full.startsWith(site)) { res.writeHead(403); return res.end('Forbidden') }
      res.writeHead(200, { 'content-type': TYPES[extname(full)] || 'application/octet-stream' })
      res.end(await readFile(full))
    } catch (e) {
      if (e.code === 'ENOENT' || e.code === 'EISDIR') { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found') }
      if (!res.headersSent) { res.writeHead(500, { 'content-type': 'application/json' }) }
      res.end(JSON.stringify({ error: e.message }))
    }
  })
  return [server, app]
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const loaded = loadEnv()
  const PORT = Number(process.env.PORT || 8787)
  if (!process.env.DATABASE_URL) {
    console.error('DATABASE_URL is not set. Put it in supabase/dev/.env (see .env.example): the Postgres connection string from Supabase.')
    process.exit(1)
  }
  if (!process.env.SESSION_SECRET) { process.env.SESSION_SECRET = randomBytes(32).toString('hex'); console.log('No SESSION_SECRET set: using a random one, so everyone is signed out whenever this restarts.') }
  const sql = postgres(process.env.DATABASE_URL, sqlOptions)
  const site = join(here, '..', '..', 'landing', 'dist')
  const [server, app] = createServer({ sql, site })
  try { await sql`select 1` } catch (e) { console.error('Could not connect to the database: ' + e.message); process.exit(1) }
  server.listen(PORT, () => {
    console.log(`LoanGuard backend running at http://localhost:${PORT}  (website: ${existsSync(join(site, 'app.html')) ? 'landing/dist' : 'not built: run "npm run build" in landing/'})`)
    console.log(`.env settings found: ${loaded.length ? loaded.join(', ') : 'none (file missing, empty or not named exactly .env)'}`)
    console.log(`Sign-in: ${process.env.GOOGLE_CLIENT_ID ? 'Google' : 'Google NOT set up (add GOOGLE_CLIENT_ID to .env)'}${process.env.DEMO_LOGIN === 'all' ? ' + typed-email sign-in for automated tests (DEMO_LOGIN=all; the website shows no button for it)' : ''}.`)
    if (process.env.DEMO_LOGIN === 'on') console.log('Note: DEMO_LOGIN=on is no longer used. Sign-in is by Google only; you can delete that line from .env.')
    const freeDomains = list(process.env.ALLOWED_DOMAINS).filter((d) => PERSONAL_DOMAINS.includes(d))
    if (freeDomains.length) console.log(`Note: ALLOWED_DOMAINS contains ${freeDomains.join(', ')}. Personal email domains are ignored there, or anyone with such an address could get in.`)
    const supers = list(process.env.PLATFORM_ADMINS)
    if (supers.length) console.log(`Super admin (company requests go here): ${supers.join(', ')}`)
    const both = supers.filter((e) => list(process.env.ALLOWED_EMAILS).includes(e))
    if (both.length) console.log(`Note: ${both.join(', ')} is also in ALLOWED_EMAILS. As super admin it only opens the company-requests page; remove it from ALLOWED_EMAILS to avoid confusion.`)
    if (!list(process.env.PLATFORM_ADMINS).length && !list(process.env.ALLOWED_EMAILS).length && !list(process.env.ALLOWED_DOMAINS).length) console.log('WARNING: nobody can sign in yet. Set ALLOWED_EMAILS (the Demo NBFC team) and/or PLATFORM_ADMINS (who approves new NBFCs).')
    const p = app.providers()
    if (p) console.log(`Transaction Reader: ${p.reader.name} / ${p.reader.model}\nAnalysis agent:     ${p.analyst.name} / ${p.analyst.model}${p.analyst.effort ? ' / effort ' + p.analyst.effort : ''}`)
    if (p) for (const [i, b] of (p.analyst.backups || []).entries()) console.log(`Backup AI ${i + 1}: ${b.name} / ${b.model} (used only if the AI before it fails)`)
    if (p) for (const x of p.analyst.backupProblems || []) console.log(`Backup AI skipped: ${x}`)
    if (!p) console.log(`No AI configured${app.setupError() ? ' (' + app.setupError() + ')' : ''}. See supabase/README.md`)
  })
}
