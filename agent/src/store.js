// Everything that is saved between runs, kept per NBFC ("organisation") so one NBFC can never see another's data.
//   .store/orgs.json                     organisations that asked for access (pending / approved / rejected)
//   .store/users.json                    who belongs to which organisation, and with what role
//   .store/orgs/<org id>/data.json       borrowers (and their data) that the NBFC added
//   .store/orgs/<org id>/decisions.jsonl the officers' decisions (append-only)
// The built-in "demo" organisation also sees the 5 sample borrowers from data/mock.json.
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { DATA } from './data.js'

export const TABLES = ['borrowers', 'gstr1_summary', 'gstr1_invoices', 'gstr3b', 'bank', 'cibil_accounts', 'cibil_monthly']
export const ROLES = ['admin', 'analyst', 'auditor']
export const DEMO_ID = 'demo'
export const DEMO_ORG = { id: DEMO_ID, name: 'Demo NBFC (sample data)', status: 'approved', demo: true }
export const CHECKS = [
  ['rbi', 'RBI registration found on the RBI list of registered NBFCs, and it is active'],
  ['mca', 'Company details match the Ministry of Corporate Affairs record (CIN, name)'],
  ['gst_pan', 'GSTIN and PAN are valid and match the company name'],
  ['callback', 'Authorised person confirmed by phone or email using contact details WE found ourselves'],
  ['contract', 'Service and data processing agreement signed'],
]

const empty = () => Object.fromEntries(TABLES.map((t) => [t, []]))
const read = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return fallback } }
const write = (file, data) => { mkdirSync(join(file, '..'), { recursive: true }); writeFileSync(file, JSON.stringify(data, null, 1)) }
const lower = (s) => String(s || '').trim().toLowerCase()

export function createStore(dir) {
  const orgsFile = join(dir, 'orgs.json'), usersFile = join(dir, 'users.json')
  const orgDir = (id) => { if (!/^[a-z0-9-]+$/.test(id)) throw new Error('Bad organisation id'); return join(dir, 'orgs', id) }
  const cache = new Map()

  const s = {
    // ---- organisations (KYB) ----
    orgs: () => read(orgsFile, []),
    org: (id) => (id === DEMO_ID ? DEMO_ORG : s.orgs().find((o) => o.id === id) || null),
    request(f) {
      const orgs = s.orgs()
      const dup = orgs.find((o) => o.status !== 'rejected' && (o.gstin === f.gstin || o.rbi_reg === f.rbi_reg || o.cin === f.cin))
      if (dup) throw new Error('A request for this company (same GSTIN, CIN or RBI registration) already exists.')
      const o = { id: 'o' + randomBytes(4).toString('hex'), ...f, status: 'pending', created_at: new Date().toISOString(), checks: Object.fromEntries(CHECKS.map(([k]) => [k, false])) }
      orgs.push(o); write(orgsFile, orgs)
      return o
    },
    review(id, { action, checks, note, by }) {
      const orgs = s.orgs(), o = orgs.find((x) => x.id === id)
      if (!o) throw new Error('Unknown request')
      if (o.status !== 'pending') throw new Error(`This request was already ${o.status}.`)
      o.checks = { ...o.checks, ...Object.fromEntries(CHECKS.map(([k]) => [k, !!checks?.[k]])) }
      if (action === 'approve') {
        const missing = CHECKS.filter(([k]) => !o.checks[k]).map(([, t]) => t)
        if (missing.length) throw new Error('Tick every verification check before approving.')
        o.status = 'approved'
        s.addUser({ email: o.contact_email, org_id: o.id, role: 'admin', name: o.contact_name, added_by: by })
      } else if (action === 'reject') {
        if (!String(note || '').trim()) throw new Error('Add a short reason for rejecting.')
        o.status = 'rejected'
      } else throw new Error('Unknown action')
      o.reviewed_by = by; o.reviewed_at = new Date().toISOString(); o.review_note = String(note || '').trim()
      write(orgsFile, orgs)
      return o
    },

    // ---- people ----
    users: (orgId) => read(usersFile, []).filter((u) => !orgId || u.org_id === orgId),
    addUser({ email, org_id, role, name, added_by }) {
      email = lower(email)
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email address.')
      if (!ROLES.includes(role)) throw new Error('Role must be admin, analyst or auditor.')
      const all = read(usersFile, [])
      if (all.some((u) => u.email === email)) throw new Error('This email already belongs to a LoanGuard team.')
      const u = { email, org_id, role, name: String(name || '').trim() || null, added_by: added_by || null, added_at: new Date().toISOString() }
      all.push(u); write(usersFile, all)
      return u
    },
    removeUser(orgId, email) {
      email = lower(email)
      const all = read(usersFile, []), u = all.find((x) => x.email === email && x.org_id === orgId)
      if (!u) throw new Error('No such person in your team.')
      if (u.role === 'admin' && all.filter((x) => x.org_id === orgId && x.role === 'admin').length < 2) throw new Error('You cannot remove the only admin.')
      write(usersFile, all.filter((x) => x !== u))
    },
    setRole(orgId, email, role) {
      email = lower(email)
      if (!ROLES.includes(role)) throw new Error('Role must be admin, analyst or auditor.')
      const all = read(usersFile, []), u = all.find((x) => x.email === email && x.org_id === orgId)
      if (!u) throw new Error('No such person in your team.')
      if (u.role === 'admin' && role !== 'admin' && all.filter((x) => x.org_id === orgId && x.role === 'admin').length < 2) throw new Error('There must be at least one admin.')
      u.role = role; write(usersFile, all)
      return u
    },
    // Which approved organisation (if any) this email belongs to.
    membership(email) {
      const u = read(usersFile, []).find((x) => x.email === lower(email))
      if (!u) return null
      const org = s.org(u.org_id)
      return org && org.status === 'approved' ? { org, role: u.role, name: u.name } : null
    },
    pendingFor: (email) => s.orgs().find((o) => o.status === 'pending' && lower(o.contact_email) === lower(email)) || null,

    // ---- borrowers (per organisation) ----
    data(orgId) {
      if (cache.has(orgId)) return cache.get(orgId)
      const extra = read(join(orgDir(orgId), 'data.json'), empty())
      const base = orgId === DEMO_ID ? DATA : empty()
      const merged = Object.fromEntries(TABLES.map((t) => [t, [...(base[t] || []), ...(extra[t] || [])]]))
      cache.set(orgId, merged)
      return merged
    },
    extra: (orgId) => ({ ...empty(), ...read(join(orgDir(orgId), 'data.json'), {}) }),
    // Adds or replaces whole borrowers: for each borrower in the pack, its old rows are removed first, then the new ones added.
    save(orgId, pack) {
      const cur = s.extra(orgId)
      const ids = new Set((pack.borrowers || []).map((b) => b.borrower_id))
      for (const t of TABLES) cur[t] = [...cur[t].filter((r) => !ids.has(r.borrower_id)), ...(pack[t] || [])]
      write(join(orgDir(orgId), 'data.json'), cur); cache.delete(orgId)
    },
    // Attaches data rows to a borrower that is already on file (everything except the borrower row itself).
    attach(orgId, borrowerId, pack, source = null) {
      const cur = s.extra(orgId)
      const row = cur.borrowers.find((b) => b.borrower_id === borrowerId)
      if (row && source) row.data_source = source
      for (const t of TABLES.filter((x) => x !== 'borrowers')) cur[t] = [...cur[t].filter((r) => r.borrower_id !== borrowerId), ...(pack[t] || [])]
      write(join(orgDir(orgId), 'data.json'), cur); cache.delete(orgId)
    },
    nextBorrowerId(orgId) {
      const n = s.data(orgId).borrowers.map((b) => Number(String(b.borrower_id).replace(/\D/g, '')) || 0)
      return 'B' + String(Math.max(0, ...n) + 1).padStart(3, '0')
    },

    // ---- decisions (append-only) ----
    decisionsFile: (orgId) => (orgId === DEMO_ID ? join(dir, 'decisions.jsonl') : join(orgDir(orgId), 'decisions.jsonl')),
    decisions(orgId) { try { return readFileSync(s.decisionsFile(orgId), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) } catch { return [] } },
    addDecision(orgId, rec) { const f = s.decisionsFile(orgId); mkdirSync(join(f, '..'), { recursive: true }); appendFileSync(f, JSON.stringify(rec) + '\n') },

    // ---- signing secret ----
    secret(env = process.env) {
      if (env.SESSION_SECRET) return env.SESSION_SECRET
      const f = join(dir, 'session.secret')
      if (existsSync(f)) return readFileSync(f, 'utf8').trim()
      const v = randomBytes(32).toString('hex'); mkdirSync(dir, { recursive: true }); writeFileSync(f, v, { mode: 0o600 })
      return v
    },
  }
  return s
}
