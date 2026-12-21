// Who may use LoanGuard, and as what. Order of checks:
//   1. PLATFORM_ADMINS (agent/.env)        -> platform administrator: approves NBFCs, sees NO borrower data
//   2. someone added to an approved NBFC   -> that NBFC's admin / analyst / auditor
//   3. ALLOWED_EMAILS / ALLOWED_DOMAINS    -> the built-in Demo NBFC (for the team and for classroom demos)
import { list } from './auth.js'
import { DEMO_ORG } from './store.js'

export function resolveAccess(store, identity, env = process.env) {
  const email = String(identity.email).toLowerCase()
  const base = { name: identity.name, email, picture: identity.picture || null, via: identity.via }
  if (list(env.PLATFORM_ADMINS).includes(email)) return { ok: true, user: { ...base, role: 'platform', org: null } }
  const m = store.membership(email)
  if (m) return { ok: true, user: { ...base, name: m.name || identity.name, role: m.role, org: { id: m.org.id, name: m.org.name, demo: !!m.org.demo } } }
  const emails = list(env.ALLOWED_EMAILS), domains = list(env.ALLOWED_DOMAINS)
  if (emails.includes(email)) return { ok: true, user: { ...base, role: 'admin', org: { id: DEMO_ORG.id, name: DEMO_ORG.name, demo: true } } }
  if (domains.includes(email.split('@')[1])) return { ok: true, user: { ...base, role: 'analyst', org: { id: DEMO_ORG.id, name: DEMO_ORG.name, demo: true } } }
  const pending = store.pendingFor(email)
  if (pending) return { ok: false, code: 'pending', error: `Your company's request (${pending.name}) is waiting for approval. We will contact you once our checks are done.` }
  return { ok: false, code: 'no_access', error: 'This email is not linked to an approved NBFC on LoanGuard. If your company is new here, request access. If it is already approved, ask your company admin to add you.' }
}
