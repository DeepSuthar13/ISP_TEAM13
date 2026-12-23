// The whole LoanGuard API as one function: Request in, Response out (the Web standard, so it runs in Deno and in Node).
//   Supabase Edge Function:  functions/api/index.ts   (Deno.serve)
//   Your own computer:       dev/server.mjs           (Node http)
// Data lives in Postgres (see migrations/). Nothing is read from Excel or saved to files.
import { ENV } from './env.js'
import { verifyGoogle, list, personalEmail, PERSONAL_DOMAINS } from './auth.js'
import { getProviders } from './llm.js'
import { runAnalysis, listBorrowers, dataReceived } from './pipeline.js'
import { signToken, verifyToken, bearer } from './session.js'
import { resolveAccess } from './access.js'
import { readForm } from './borrowers.js'
import { readFiles, templates } from './ingest.js'
import * as db from './db.js'
import { UserError, CHECKS, ROLES } from './db.js'

const text = (v, max = 120) => String(v ?? '').trim().slice(0, max)
const describe = (p) => p && { provider: p.name, model: p.model, effort: p.effort ?? null }
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization, apikey, x-client-info', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400' }
const json = (code, body) => new Response(JSON.stringify(body), { status: code, headers: { ...CORS, 'content-type': 'application/json' } })
const fail = (code, error, extra = {}) => json(code, { error, ...extra })

async function body(req, max = 30e6) {
  if (Number(req.headers.get('content-length') || 0) > max) throw new UserError('That upload is too large.', 413)
  const raw = await req.text()
  if (raw.length > max) throw new UserError('That upload is too large.', 413)
  try { return raw ? JSON.parse(raw) : {} } catch { throw new UserError('That is not valid JSON.') }
}

export function createApp({ sql, env = ENV(), fetchImpl = fetch }) {
  let providers = null, setupError = null
  try { providers = getProviders(env) } catch (e) { setupError = e.message }
  let keyPromise = null
  // Saved assessments are tied to the AI settings that made them, so changing the model never shows stale answers.
  const configKey = () => (keyPromise ||= crypto.subtle.digest('SHA-1', new TextEncoder().encode(JSON.stringify([describe(providers?.reader), describe(providers?.analyst)]))).then((b) => [...new Uint8Array(b)].slice(0, 4).map((x) => x.toString(16).padStart(2, '0')).join('')))
  const inflight = new Map()
  const secret = env.SESSION_SECRET
  const issue = async (u) => ({ token: await signToken(secret, { email: u.email, name: u.name, picture: u.picture, via: u.via }), user: u })

  // Who is calling? Re-checked on every request, so removing someone from the team takes effect immediately.
  const whoami = async (req) => {
    const p = await verifyToken(secret, bearer(req))
    if (!p) return null
    const a = await resolveAccess(sql, p, env)
    return a.ok ? a.user : null
  }

  async function handle(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS })
    const url = new URL(req.url)
    const path = (url.pathname.match(/\/api\/.*$/) || [url.pathname])[0].replace(/\/+$/, '')
    let m
    try {
      if (path === '/api/status')
        return json(200, { google_client_id: env.GOOGLE_CLIENT_ID || null, demo_login: false, configured: !!providers, error: setupError, mock: providers?.reader.name === 'mock', reader: describe(providers?.reader), analyst: describe(providers?.analyst), backups: (providers?.analyst.backups || []).map(describe), backup_problems: providers?.analyst.backupProblems || [], database: 'postgres' })
      if (!path.startsWith('/api/')) return fail(404, 'Not found')
      if (!secret) return fail(500, 'The server is not finished being set up: SESSION_SECRET is missing. See supabase/README.md.')

      // ---- signing in ----
      if (path === '/api/auth/google' && req.method === 'POST') {
        let id
        try { id = await verifyGoogle((await body(req, 1e5)).credential, env, fetchImpl) } catch (e) { return fail(401, e.message) }
        const a = await resolveAccess(sql, id, env)
        return a.ok ? json(200, await issue(a.user)) : fail(403, a.error, { code: a.code })
      }
      // Sign-in is by Google only. Typing an email (no password) exists only for automated tests on a developer's own
      // computer (DEMO_LOGIN=all); the website has no button for it and the hosted backend always switches it off.
      if (path === '/api/auth/demo' && req.method === 'POST') {
        if (env.DEMO_LOGIN !== 'all') return fail(404, 'Not available. Sign in with Google.')
        const email = text((await body(req, 1e5)).email).toLowerCase()
        if (!/^[^@\s]+@[^@\s]+$/.test(email)) return fail(400, 'Enter an email address.')
        const a = await resolveAccess(sql, { email, name: email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()), via: 'demo' }, env)
        return a.ok ? json(200, await issue(a.user)) : fail(403, a.error, { code: a.code })
      }

      // ---- asking for access: a company, not a person ----
      if (path === '/api/access-requests' && req.method === 'POST') {
        const ip = (req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim()
        const b = await body(req, 1e5), f = {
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
        else if (personalEmail(f.contact_email)) bad.push(`${f.contact_email} is a personal email. Use the admin's work email on the company's own domain (for example name@yourcompany.in), not Gmail, Yahoo, Outlook or similar.`)
        if (list(env.PLATFORM_ADMINS).includes(f.contact_email)) bad.push('This email is LoanGuard’s super admin. Use the company admin’s own email.')
        if (!bad.length) { const has = await resolveAccess(sql, { email: f.contact_email, name: f.contact_name }, env); if (has.ok && has.user.org) bad.push(`${f.contact_email} already has access as part of ${has.user.org.name}. Sign in instead of requesting again.`) }
        if (bad.length) return fail(400, bad.join(' '))
        if (await db.tooManyRequests(sql, ip)) return fail(429, 'Too many requests from this address. Try again in an hour.')
        const o = await db.requestOrg(sql, f)
        return json(200, { ok: true, id: o.id })
      }

      // ---- everything below needs a signed-in person ----
      const user = await whoami(req)
      if (!user) return fail(401, 'Please sign in again.', { code: 'signed_out' })
      const org = user.org?.id
      const only = (...roles) => (roles.includes(user.role) ? null : fail(403, user.role === 'platform' ? 'Platform administrators cannot see an NBFC’s borrowers. That data belongs to the NBFC.' : `Your role (${user.role}) is not allowed to do this.`))
      let denied

      if (path === '/api/me') return json(200, user)

      // platform administrators: approve NBFCs after checking them (KYB). No access to any borrower data.
      if (path === '/api/platform/requests' && req.method === 'GET') {
        if ((denied = only('platform'))) return denied
        return json(200, { checks: CHECKS.map(([key, label]) => ({ key, label })), requests: await db.listCompanies(sql, list(env.ALLOWED_EMAILS).filter((e) => !list(env.PLATFORM_ADMINS).includes(e))) })
      }
      if ((m = path.match(/^\/api\/platform\/requests\/([a-z0-9-]+)$/)) && req.method === 'POST') {
        if ((denied = only('platform'))) return denied
        const b = await body(req, 1e5)
        return json(200, await db.reviewOrg(sql, m[1], { action: b.action, checks: b.checks, note: b.note, by: user.email }))
      }

      if ((m = path.match(/^\/api\/platform\/companies\/([a-z0-9-]+)\/remove$/)) && req.method === 'POST') {
        if ((denied = only('platform'))) return denied
        const r = await db.removeCompany(sql, m[1])
        console.log(`[super admin] ${user.email} removed company ${r.removed} (${r.members} people, ${r.borrowers} borrowers)`)
        return json(200, r)
      }

      // an NBFC's own admin runs its team
      if (path === '/api/team' && req.method === 'GET') { if ((denied = only('admin'))) return denied; return json(200, { org: user.org, roles: ROLES, people: await db.listUsers(sql, org) }) }
      if (path === '/api/team' && req.method === 'POST') {
        if ((denied = only('admin'))) return denied
        const b = await body(req, 1e5)
        if (list(env.PLATFORM_ADMINS).includes(text(b.email).toLowerCase())) return fail(400, 'This email is LoanGuard’s super admin. It cannot be part of a company team.')
        if (personalEmail(b.email)) return fail(400, `${text(b.email)} is a personal email (Gmail, Yahoo, Outlook or similar). Add team members by their work email on the company's domain.`)
        return json(200, await db.addUser(sql, { email: b.email, org_id: org, role: b.role, name: b.name, added_by: user.email }))
      }
      if (path === '/api/team/remove' && req.method === 'POST') {
        if ((denied = only('admin'))) return denied
        const b = await body(req, 1e5)
        if (text(b.email).toLowerCase() === user.email) return fail(400, 'You cannot remove yourself.')
        await db.removeUser(sql, org, b.email)
        return json(200, { ok: true })
      }
      if (path === '/api/team/role' && req.method === 'POST') {
        if ((denied = only('admin'))) return denied
        const b = await body(req, 1e5)
        return json(200, await db.setRole(sql, org, b.email, b.role))
      }

      // ---- the NBFC's borrowers (platform administrators are refused here) ----
      if ((denied = only('admin', 'analyst'))) return denied

      if (path === '/api/borrowers' && req.method === 'GET') {
        const [data, saved, ds] = await Promise.all([db.loadData(sql, org), db.listAnalyses(sql, org, await configKey()), db.listDecisions(sql, org)])
        return json(200, listBorrowers(data).map((b) => {
          const r = saved.get(b.id)
          const d = ds.filter((x) => x.borrower_id === b.id).pop()
          return { ...b, analysis: r && { status: r.status, engine: r.engine ?? null, verdict: r.agent?.verdict ?? null, confidence: r.agent?.confidence ?? null, signals: (r.agent?.key_signals || []).map((s) => s.signal), headline: r.agent?.headline ?? null, mock: !!r.notice, assessed_by: r.assessed_by?.name ?? null, assessed_by_email: r.assessed_by?.email ?? null, assessed_at: r.assessed_at ?? null }, decision: d || null }
        }))
      }

      // Add a borrower: the loan terms from the form and the data files (required), all saved together or not at all.
      if (path === '/api/borrowers' && req.method === 'POST') {
        if ((denied = only('admin'))) return denied
        const b = await body(req)
        const f = readForm(b)
        if (!f.ok) return fail(400, f.errors.join(' '))
        if (!Array.isArray(b.files) || !b.files.length) return fail(400, 'Choose the borrower’s data files. A borrower cannot be added without them.')
        const id = await db.nextBorrowerId(sql)
        const read = readFiles(b.files, { borrowerId: id, gstin: f.value.gstin, pan: f.value.pan })
        if (!read.ok) return fail(400, 'Nothing was saved. Some of the files need fixing.', { problems: read.errors })
        await sql.begin(async (tx) => {
          await db.insertBorrower(tx, org, id, f.value, user.email, 'uploaded files')
          await storeFiles(tx, org, id, read, user.email)
        })
        return json(200, { id, status: 'data uploaded', uploaded: read.summary, warnings: read.warnings })
      }

      if (path === '/api/templates') { if ((denied = only('admin'))) return denied; return json(200, templates()) }

      if ((m = path.match(/^\/api\/borrowers\/([A-Za-z0-9_-]+)\/data$/)) && req.method === 'GET') {
        const d = dataReceived(m[1], await db.loadData(sql, org, m[1]))
        return d ? json(200, d) : fail(404, 'Unknown borrower')
      }
      // Attach (or replace) a borrower's data files. A file replaces what was stored for that kind of data.
      if ((m = path.match(/^\/api\/borrowers\/([A-Za-z0-9_-]+)\/files$/)) && req.method === 'POST') {
        if ((denied = only('admin'))) return denied
        const row = await db.borrowerRow(sql, org, m[1])
        if (!row) return fail(404, 'Unknown borrower')
        const b = await body(req)
        const read = readFiles(b.files, { borrowerId: row.borrower_id, gstin: row.gstin, pan: row.pan })
        if (!read.ok) return fail(400, 'Nothing was saved. Some of the files need fixing.', { problems: read.errors })
        await sql.begin(async (tx) => {
          await storeFiles(tx, org, row.borrower_id, read, user.email, true)
          await tx`update borrowers set data_source = 'uploaded files' where borrower_id = ${row.borrower_id}`
        })
        await db.dropAnalysis(sql, row.borrower_id)
        return json(200, { ok: true, uploaded: read.summary, warnings: read.warnings })
      }

      if ((m = path.match(/^\/api\/borrowers\/([A-Za-z0-9_-]+)\/analysis$/))) { const r = await db.getAnalysis(sql, org, m[1], await configKey()); return r ? json(200, r) : fail(404, 'Not analysed yet') }

      // Reset one borrower: clear its saved assessment and its decisions, so the team starts again from scratch.
      // Its data files stay. Admins and analysts.
      if ((m = path.match(/^\/api\/borrowers\/([A-Za-z0-9_-]+)\/reset$/)) && req.method === 'POST') {
        const r = await db.resetBorrower(sql, org, m[1])
        return r ? json(200, r) : fail(404, 'Unknown borrower')
      }
      // Remove one borrower and everything about it, for the whole team. Admins only.
      if ((m = path.match(/^\/api\/borrowers\/([A-Za-z0-9_-]+)\/remove$/)) && req.method === 'POST') {
        if ((denied = only('admin'))) return denied
        const r = await db.removeBorrower(sql, org, m[1])
        if (!r) return fail(404, 'Unknown borrower')
        console.log(`[borrower] ${user.email} removed ${m[1]}`)
        return json(200, r)
      }

      if (path === '/api/analyze' && req.method === 'POST') {
        if ((denied = only('admin', 'analyst'))) return denied
        if (!providers) return fail(503, setupError || 'No AI is configured yet. See supabase/README.md.')
        const { id, fresh } = await body(req, 1e5)
        const data = await db.loadData(sql, org, String(id))
        const d = dataReceived(id, data)
        if (!d) return fail(404, 'Unknown borrower')
        if (d.borrower.data_status === 'waiting') return fail(400, 'No data has been received for this borrower yet, so there is nothing to assess.')
        const key = await configKey(), jobKey = `${org}:${id}:${key}`
        const stream = new ReadableStream({
          async start(ctl) {
            const enc = new TextEncoder()
            const emit = (o) => { try { ctl.enqueue(enc.encode(JSON.stringify(o) + '\n')) } catch { /* the browser went away */ } }
            try {
              const hit = !fresh && (await db.getAnalysis(sql, org, id, key))
              // a saved "quick check" or failed run is not reused: asking again gives the AI another chance
              if (hit && hit.engine !== 'rules' && hit.status === 'ok') { emit({ type: 'result', result: hit, cached: true }); return ctl.close() }
              let job = inflight.get(jobKey)
              const listeners = job?.listeners || new Set()
              listeners.add(emit)
              if (!job) {
                job = { listeners }
                job.promise = runAnalysis(id, providers, { data, onProgress: (p) => listeners.forEach((f) => f({ type: 'progress', ...p })) })
                  .then(async (r) => {
                    // The team shares one view of each borrower, so every assessment says who ran it and when.
                    r = { ...r, assessed_by: { name: user.name, email: user.email }, assessed_at: new Date().toISOString() }
                    await db.saveAnalysis(sql, org, id, key, r); return r
                  })
                  .finally(() => inflight.delete(jobKey))
                inflight.set(jobKey, job)
              }
              emit({ type: 'progress', stage: 'started' })
              emit({ type: 'result', result: await job.promise })
            } catch (e) { emit({ type: 'error', error: e instanceof UserError ? e.message : e.message || 'The assessment failed.' }) }
            ctl.close()
          },
        })
        return new Response(stream, { status: 200, headers: { ...CORS, 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' } })
      }

      if (path === '/api/decisions' && req.method === 'GET') return json(200, await db.listDecisions(sql, org))
      if (path === '/api/decisions' && req.method === 'POST') {
        if ((denied = only('admin', 'analyst'))) return denied
        const { borrower_id, choice, note } = await body(req, 1e5)
        if (!(await db.borrowerRow(sql, org, String(borrower_id)))) return fail(404, 'Unknown borrower')
        if (!['dismiss', 'watch_list', 'call_borrower', 'escalate', 'limit_change'].includes(choice)) return fail(400, 'Unknown choice')
        if (!String(note || '').trim()) return fail(400, 'A short note is required')
        // The name comes from the signed-in person, never from the request, so nobody can record a decision as someone else.
        return json(200, await db.addDecision(sql, org, { borrower_id, choice, note: String(note).trim().slice(0, 2000), by: user.name, by_email: user.email, role: user.role }))
      }
      return fail(404, 'Not found')
    } catch (e) {
      if (e instanceof UserError) return fail(e.status, e.message)
      console.error('LoanGuard API error:', e)
      return fail(500, 'Something went wrong on the server. Please try again.')
    }
  }
  return { handle, providers: () => providers, setupError: () => setupError, hasSecret: !!secret }
}

// Saves the checked rows. With `replace`, the borrower's old rows of each kind in this upload are removed first.
async function storeFiles(tx, org, id, read, by, replace = false) {
  const cols = { gstr1_summary: ['source_id', 'borrower_id', 'gstin', 'return_period', 'filing_status', 'filing_date', 'invoice_count', 'b2b_taxable', 'b2c_taxable', 'export_taxable', 'total_taxable_value', 'igst', 'cgst', 'sgst', 'total_tax'],
    gstr1_invoices: ['source_id', 'borrower_id', 'gstin', 'return_period', 'invoice_no', 'invoice_date', 'supply_type', 'buyer_name', 'buyer_gstin', 'place_of_supply', 'taxable_value', 'igst', 'cgst', 'sgst', 'invoice_value'],
    gstr3b: ['source_id', 'borrower_id', 'gstin', 'return_period', 'filing_status', 'filing_date', 'due_date', 'outward_taxable_value', 'igst', 'cgst', 'sgst', 'itc_claimed', 'tax_paid_cash', 'late_fee'],
    bank_statement: ['source_id', 'borrower_id', 'account_no', 'txn_date', 'narration', 'mode', 'reference', 'debit', 'credit', 'balance'],
    cibil_accounts: ['source_id', 'borrower_id', 'pan', 'report_date', 'cibil_score', 'lender', 'loan_type', 'sanctioned', 'outstanding', 'emi', 'days_past_due', 'status', 'repayment_history_12m_dpd'],
    cibil_monthly: ['source_id', 'borrower_id', 'month', 'cibil_score', 'days_past_due_month_end', 'sma_status', 'new_enquiries_in_month', 'enquiries_last_6m', 'this_bank_emi_paid'] }
  for (const [table, rows] of Object.entries(read.tables)) {
    if (replace) await tx`delete from ${tx(table)} where borrower_id = ${id}`
    await db.insertRows(tx, table, rows.map((r) => Object.fromEntries(cols[table].map((c) => [c, r[c] ?? null]))), cols[table])
  }
  for (const s of read.summary) await tx`insert into data_uploads (org_id, borrower_id, file_name, table_name, row_count, uploaded_by) values (${org}, ${id}, ${s.file}, ${s.table}, ${s.rows}, ${by})`
}
