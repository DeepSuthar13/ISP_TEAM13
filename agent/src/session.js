// Signed session tokens (HMAC-SHA256), built on Node's own crypto: no extra packages.
// The token only proves WHO signed in. What that person may do is looked up fresh on every request,
// so removing someone from the team takes effect at once.
import { createHmac, timingSafeEqual } from 'node:crypto'

const b64 = (b) => Buffer.from(b).toString('base64url')
const mac = (secret, body) => createHmac('sha256', secret).update(body).digest()

export const SESSION_HOURS = 8

export function signToken(secret, payload, hours = SESSION_HOURS, now = Date.now()) {
  const body = b64(JSON.stringify({ ...payload, exp: now + hours * 3600 * 1000 }))
  return `${body}.${b64(mac(secret, body))}`
}

export function verifyToken(secret, token, now = Date.now()) {
  if (typeof token !== 'string') return null
  const [body, sig] = token.split('.')
  if (!body || !sig) return null
  let given
  try { given = Buffer.from(sig, 'base64url') } catch { return null }
  const want = mac(secret, body)
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
    return p.exp > now ? p : null
  } catch { return null }
}

export const bearer = (req) => (String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i) || [])[1] || null
