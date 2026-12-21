// Signed session tokens (HMAC-SHA256) using the Web Crypto API, which exists in Deno (Supabase) and Node alike.
// The token only proves WHO signed in. What that person may do is looked up fresh on every request,
// so removing someone from the team takes effect at once.
const enc = new TextEncoder(), dec = new TextDecoder()

const toB64 = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }
const fromB64 = (s) => { const t = s.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4)); return Uint8Array.from(bin, (c) => c.charCodeAt(0)) }
const key = (secret, usage) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage])

export const SESSION_HOURS = 8

export async function signToken(secret, payload, hours = SESSION_HOURS, now = Date.now()) {
  const body = toB64(enc.encode(JSON.stringify({ ...payload, exp: now + hours * 3600 * 1000 })))
  const sig = await crypto.subtle.sign('HMAC', await key(secret, 'sign'), enc.encode(body))
  return `${body}.${toB64(new Uint8Array(sig))}`
}

export async function verifyToken(secret, token, now = Date.now()) {
  if (typeof token !== 'string' || !secret) return null
  const [body, sig] = token.split('.')
  if (!body || !sig) return null
  try {
    // crypto.subtle.verify compares in constant time
    if (!(await crypto.subtle.verify('HMAC', await key(secret, 'verify'), fromB64(sig), enc.encode(body)))) return null
    const p = JSON.parse(dec.decode(fromB64(body)))
    return p.exp > now ? p : null
  } catch { return null }
}

export const bearer = (req) => (String(req.headers.get('authorization') || '').match(/^Bearer\s+(.+)$/i) || [])[1] || null
