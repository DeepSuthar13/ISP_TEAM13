// Google sign-in: the browser gets a signed ID token from Google; we ask Google whether it is genuine and meant for us.
// This proves WHO the person is. Whether they may use LoanGuard (and as what) is decided in access.js.
// A comma-separated setting. Anything after a # is a note, not part of the list (so a copied example line still works).
// Free personal mailboxes: anyone can make one, so they prove nothing about working at a company.
export const PERSONAL_DOMAINS = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.in', 'ymail.com', 'rocketmail.com', 'outlook.com', 'outlook.in', 'hotmail.com', 'live.com', 'msn.com',
  'icloud.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'pm.me', 'rediffmail.com', 'gmx.com', 'gmx.net', 'mail.com', 'yandex.com', 'zoho.com', 'zohomail.in', 'tutanota.com', 'hey.com']
export const personalEmail = (email) => PERSONAL_DOMAINS.includes(String(email || '').trim().toLowerCase().split('@')[1] || '')
export const list = (v) => String(v || '').split('#')[0].split(',').map((x) => x.trim().toLowerCase()).filter(Boolean)

export async function verifyGoogle(credential, env, fetchImpl = fetch) {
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
  return { name: t.name || email.split('@')[0], email, picture: t.picture || null, via: 'google' }
}
