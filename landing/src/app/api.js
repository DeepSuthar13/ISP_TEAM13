// Where the backend lives. Empty = the same address as this page (when the site is served by the dev backend).
// For the hosted version, set VITE_API_URL when building, e.g. https://YOUR-REF.supabase.co/functions/v1
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
// The signed-in session: a token from the server, kept for this browser tab only.
export const session = {
  get token() { try { return sessionStorage.getItem('lg.token') } catch { return null } },
  set(token, user) { sessionStorage.setItem('lg.token', token); sessionStorage.setItem('lg.user', JSON.stringify(user)) },
  clear() { sessionStorage.removeItem('lg.token'); sessionStorage.removeItem('lg.user') },
}
const auth = () => (session.token ? { authorization: `Bearer ${session.token}` } : {})

async function j(path, opts = {}) {
  const r = await fetch(BASE + path, { ...opts, headers: { ...auth(), ...(opts.headers || {}) } })
  if (!r.ok) {
    let body = {}
    try { body = await r.json() } catch { /* not json */ }
    if (r.status === 401 && session.token) window.dispatchEvent(new Event('lg:signedout'))
    const e = new Error(body.error || `Request failed (${r.status}). Is the backend running? On your own computer start it with: cd supabase/dev && node server.mjs`)
    e.code = body.code; e.problems = body.problems; e.status = r.status
    throw e
  }
  return r.json()
}
const post = (path, body) => j(path, { method: 'POST', body: JSON.stringify(body ?? {}) })

export const api = {
  status: () => j('/api/status'),
  me: () => j('/api/me'),
  google: (credential) => post('/api/auth/google', { credential }),
  requestAccess: (body) => post('/api/access-requests', body),

  borrowers: () => j('/api/borrowers'),
  data: (id) => j(`/api/borrowers/${id}/data`),
  cached: (id) => fetch(`${BASE}/api/borrowers/${id}/analysis`, { headers: auth() }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  decisions: () => j('/api/decisions'),
  decide: (body) => post('/api/decisions', body),

  addBorrower: (body) => post('/api/borrowers', body),            // body may include files: [{ name, text }]
  resetAssessment: (id) => post(`/api/borrowers/${id}/reset`, {}),
  removeBorrower: (id) => post(`/api/borrowers/${id}/remove`, {}),
  uploadFiles: (id, files) => post(`/api/borrowers/${id}/files`, { files }),
  templates: () => j('/api/templates'),

  team: () => j('/api/team'),
  addPerson: (body) => post('/api/team', body),
  removePerson: (email) => post('/api/team/remove', { email }),
  setRole: (email, role) => post('/api/team/role', { email, role }),

  requests: () => j('/api/platform/requests'),
  review: (id, body) => post(`/api/platform/requests/${id}`, body),
  removeCompany: (id) => post(`/api/platform/companies/${id}/remove`, {}),
}

// Runs both agents. The server streams progress lines, then the result.
export async function analyze(id, { fresh = false, onProgress } = {}) {
  const res = await fetch(`${BASE}/api/analyze`, { method: 'POST', body: JSON.stringify({ id, fresh }), headers: auth() })
  if (!res.ok) {
    const e = await res.json().catch(() => ({}))
    if (res.status === 401) window.dispatchEvent(new Event('lg:signedout'))
    throw new Error(e.error || `Request failed (${res.status})`)
  }
  const reader = res.body.getReader(), dec = new TextDecoder()
  let buf = '', result = null
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1)
      if (!line.trim()) continue
      const ev = JSON.parse(line)
      if (ev.type === 'progress') onProgress?.(ev)
      else if (ev.type === 'result') result = ev.result
      else if (ev.type === 'error') throw new Error(ev.error)
    }
  }
  if (!result) throw new Error('The server closed the connection without a result.')
  return result
}
