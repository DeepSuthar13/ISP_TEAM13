// Who may use LoanGuard, and as what. Order of checks:
//   1. PLATFORM_ADMINS (a secret)          -> platform administrator: approves NBFCs, sees NO borrower data
//   2. someone added to an approved NBFC   -> that NBFC's admin / analyst / auditor
//   3. ALLOWED_EMAILS / ALLOWED_DOMAINS    -> the built-in Demo NBFC (for the team and for classroom demos)
import { list, PERSONAL_DOMAINS } from './auth.js'
import { DEMO_ID, membership, requestFor } from './db.js'

const DEMO = { id: DEMO_ID, name: 'Demo NBFC', demo: true }

export async function resolveAccess(sql, identity, env) {
  const email = String(identity.email).toLowerCase()
  const base = { name: identity.name, email, picture: identity.picture || null, via: identity.via }
  if (list(env.PLATFORM_ADMINS).includes(email)) return { ok: true, user: { ...base, role: 'platform', org: null } }
  const m = await membership(sql, email)
  if (m) return { ok: true, user: { ...base, name: m.name || identity.name, role: m.role, org: m.org } }
  if (list(env.ALLOWED_EMAILS).includes(email)) return { ok: true, user: { ...base, role: 'admin', org: DEMO } }
  if (list(env.ALLOWED_DOMAINS).filter((d) => !PERSONAL_DOMAINS.includes(d)).includes(email.split('@')[1])) return { ok: true, user: { ...base, role: 'analyst', org: DEMO } }
  const req = await requestFor(sql, email)
  if (req?.status === 'pending') return { ok: false, code: 'pending', error: `Your request is not approved yet. ${req.name} is waiting for the LoanGuard administrator to check it. You can sign in once access is given.` }
  if (req?.status === 'rejected') return { ok: false, code: 'denied', error: `Your company's request (${req.name}) was denied.${req.review_note ? ` Reason: ${req.review_note}` : ''} You can send a new request with corrected details.` }
  return { ok: false, code: 'no_access', error: 'This email is not linked to an approved NBFC on LoanGuard. If your company is new here, request access. If it is already approved, ask your company admin to add you.' }
}
