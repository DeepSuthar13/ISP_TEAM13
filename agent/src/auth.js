// Google sign-in: the browser gets a signed ID token from Google; we ask Google whether it is genuine and meant for us.
// Set GOOGLE_CLIENT_ID in agent/.env (see README). Optional: ALLOWED_EMAILS / ALLOWED_DOMAINS (comma separated).
const list = (v) => String(v || '').split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)

export async function verifyGoogle(credential, env = process.env, fetchImpl = fetch) {
  const clientId = env.GOOGLE_CLIENT_ID
  if (!clientId) throw new Error('Google sign-in is not set up on the server (GOOGLE_CLIENT_ID is missing).')
  if (!credential || typeof credential !== 'string') throw new Error('No Google credential received.')
  const r = await fetchImpl(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`)
  if (!r.ok) throw new Error('Google did not accept this sign-in. Please try again.')
  const t = await r.json()
  if (t.aud !== clientId) throw new Error('This sign-in was not issued for LoanGuard.')
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(t.iss)) throw new Error('Unexpected sign-in issuer.')
  if (String(t.email_verified) !== 'true') throw new Error('Your Google email is not verified.')
  if (Number(t.exp) * 1000 < Date.now()) throw new Error('This sign-in has expired. Please try again.')
  const email = String(t.email).toLowerCase()
  const emails = list(env.ALLOWED_EMAILS), domains = list(env.ALLOWED_DOMAINS)
  if ((emails.length || domains.length) && !emails.includes(email) && !domains.includes(email.split('@')[1])) throw new Error('This Google account is not allowed to use LoanGuard. Ask your manager for access.')
  return { name: t.name || email.split('@')[0], email, picture: t.picture || null, role: 'Analyst', via: 'google' }
}
