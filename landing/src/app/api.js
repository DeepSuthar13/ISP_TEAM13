async function j(path, opts) {
  const r = await fetch(path, opts)
  if (!r.ok) {
    let m
    try { m = (await r.json()).error } catch { /* not json */ }
    throw new Error(m || `Request failed (${r.status}). Is the agent server running? Start it with: cd agent && node src/server.js`)
  }
  return r.json()
}

export const api = {
  status: () => j('/api/status'),
  borrowers: () => j('/api/borrowers'),
  data: (id) => j(`/api/borrowers/${id}/data`),
  cached: (id) => fetch(`/api/borrowers/${id}/analysis`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
  decisions: () => j('/api/decisions'),
  decide: (body) => j('/api/decisions', { method: 'POST', body: JSON.stringify(body) }),
}

// Runs both agents. The server streams progress lines, then the result.
export async function analyze(id, { fresh = false, onProgress } = {}) {
  const res = await fetch('/api/analyze', { method: 'POST', body: JSON.stringify({ id, fresh }) })
  if (!res.ok) {
    const e = await res.json().catch(() => ({}))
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
