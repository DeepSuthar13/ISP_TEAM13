import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'
import { useApp } from './ctx.js'

const when = (t) => (t ? new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '')

/* ---------- a company's own admin: who may use LoanGuard, and as what ---------- */
const ROLE_HELP = { admin: 'Manages the team and borrowers, and can decide', analyst: 'Runs assessments and records decisions', auditor: 'Reads everything, cannot change anything' }

export function Team() {
  const { user } = useApp()
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [f, setF] = useState({ email: '', name: '', role: 'analyst' })
  const load = useCallback(() => api.team().then(setData).catch((e) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])
  const run = async (fn) => { setErr(null); try { await fn(); await load() } catch (e) { setErr(e.message) } }
  if (!data) return err ? <div className="ap-banner ap-banner--bad">{err}</div> : <p className="muted">Loading…</p>
  return (
    <div>
      <div className="pagehead"><div><h1>Your team</h1><p className="muted">{data.org.name}. Only the people listed here can sign in to your workspace. Remove someone and their access ends immediately.</p></div><span className="ap-tag">{data.people.length} people</span></div>
      {err && <div className="ap-banner ap-banner--bad">{err}</div>}
      <div className="grid2">
        <div className="ap-card table-card" style={{ gridColumn: 'span 1' }}>
          <table className="tbl">
            <thead><tr><th>Person</th><th>Role</th><th /></tr></thead>
            <tbody>{data.people.map((p) => (
              <tr key={p.email}>
                <td><b>{p.name || p.email}</b><small>{p.name ? p.email + ' · ' : ''}added {when(p.added_at)}</small></td>
                <td><select value={p.role} disabled={p.email === user.email} onChange={(e) => run(() => api.setRole(p.email, e.target.value))}>{data.roles.map((r) => <option key={r}>{r}</option>)}</select></td>
                <td className="act">{p.email !== user.email && <button className="btn btn--ghost btn--sm" onClick={() => confirm(`Remove ${p.email}?`) && run(() => api.removePerson(p.email))}>Remove</button>}</td>
              </tr>))}</tbody>
          </table>
        </div>
        <form className="ap-card" onSubmit={(e) => { e.preventDefault(); run(async () => { await api.addPerson(f); setF({ email: '', name: '', role: 'analyst' }) }) }}>
          <h3>Add a person</h3>
          <label>Work email on your company’s domain (they sign in with Google; no Gmail, Yahoo or Outlook)<input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="ravi@yournbfc.example" /></label>
          <label>Name (optional)<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ravi Kulkarni" /></label>
          <label>Role<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{data.roles.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
          <p className="muted small">{ROLE_HELP[f.role]}</p>
          <button className="btn btn--gold" type="submit">Add to team</button>
        </form>
      </div>
    </div>
  )
}
