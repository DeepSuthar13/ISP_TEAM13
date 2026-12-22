import { useCallback, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { api } from './api.js'
import { useApp } from './ctx.js'

const when = (t) => (t ? new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '')

/* ---------- LoanGuard's own administrator: checks each company (KYB) and approves it ---------- */
export function Platform() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const load = useCallback(() => api.requests().then(setData).catch((e) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])
  if (err) return <div className="ap-banner ap-banner--bad">{err}</div>
  if (!data) return <p className="muted">Loading…</p>
  const pending = data.requests.filter((r) => r.status === 'pending')
  const done = data.requests.filter((r) => r.status !== 'pending')
  return (
    <div>
      <div className="pagehead"><div><h1>NBFC access requests</h1><p className="muted">Every company that asks for access lands here. Check its details, then give access or deny it. Giving access creates its workspace and lets its admin email sign in; nobody from the company can sign in before that.</p></div><span className="ap-tag">{pending.length} waiting</span></div>
      <div className="note" style={{ marginTop: 0, marginBottom: 18 }}><b>You cannot see any NBFC’s borrowers.</b> This role only approves companies. Their data stays inside their own workspace.</div>
      {pending.length === 0 && <div className="ap-card"><p className="empty">No requests waiting.</p></div>}
      {pending.map((r) => <Review key={r.id} r={r} checks={data.checks} done={load} />)}
      {done.length > 0 && (
        <div className="ap-card table-card" style={{ marginTop: 20 }}>
          <table className="tbl">
            <thead><tr><th>Company</th><th>RBI registration</th><th>Outcome</th><th>By</th><th>When</th></tr></thead>
            <tbody>{done.map((r) => (
              <tr key={r.id}><td><b>{r.name}</b><small>{r.contact_name} · {r.contact_email}</small></td><td>{r.rbi_reg}</td>
                <td><span className={`chip ${r.status === 'approved' ? 'v-ok' : 'v-fail'}`}>{r.status === 'approved' ? 'access given' : 'denied'}</span>{r.review_note && <small>{r.review_note}</small>}</td><td>{r.reviewed_by}</td><td>{when(r.reviewed_at)}</td></tr>))}</tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Review({ r, checks, done }) {
  const [ticks, setTicks] = useState(r.checks || {})
  const [note, setNote] = useState('')
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const all = checks.every((c) => ticks[c.key])
  const act = async (action) => {
    setBusy(true); setErr(null)
    try { await api.review(r.id, { action, checks: ticks, note }); done() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  const Row = ({ k, v }) => <tr><th>{k}</th><td>{v}</td></tr>
  return (
    <motion.div className="ap-card" style={{ marginBottom: 18 }} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <div className="row" style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}><h2 style={{ margin: 0 }}>{r.name}</h2><span className="ap-tag">asked {when(r.created_at)}</span></div>
      <div className="grid2" style={{ marginTop: 14 }}>
        <table className="tbl tbl--plain"><tbody>
          <Row k="CIN" v={r.cin} /><Row k="RBI registration" v={r.rbi_reg} /><Row k="Category" v={r.category} /><Row k="GSTIN" v={r.gstin} /><Row k="PAN" v={r.pan} />
          <Row k="Authorised person" v={`${r.contact_name}${r.contact_phone ? ' · ' + r.contact_phone : ''}`} /><Row k="Their email" v={r.contact_email} />
        </tbody></table>
        <div>
          <h4 style={{ marginTop: 0 }}>Verification (tick each one only when you have done it)</h4>
          <ul className="checks">{checks.map((c) => (
            <li key={c.key}><label><input type="checkbox" checked={!!ticks[c.key]} onChange={(e) => setTicks((t) => ({ ...t, [c.key]: e.target.checked }))} /> <span>{c.label}</span></label></li>))}
          </ul>
          <p className="muted small">Look the company up on the RBI and MCA websites yourself. Do not rely on the numbers typed in the form, and call back on contact details you found, not the ones in the request.</p>
        </div>
      </div>
      <label className="notefield">Reason (required if you deny)<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: RBI registration not found on the list." /></label>
      {err && <div className="note note--bad">{err}</div>}
      <div className="btnrow"><button className="btn btn--gold" disabled={!all || busy} onClick={() => act('approve')}>Give access</button><button className="btn btn--ghost" disabled={busy} onClick={() => act('reject')}>Deny</button></div>
    </motion.div>
  )
}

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
          <label>Work email (they sign in with Google)<input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="ravi@yournbfc.example" /></label>
          <label>Name (optional)<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ravi Kulkarni" /></label>
          <label>Role<select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{data.roles.map((r) => <option key={r} value={r}>{r}</option>)}</select></label>
          <p className="muted small">{ROLE_HELP[f.role]}</p>
          <button className="btn btn--gold" type="submit">Add to team</button>
        </form>
      </div>
    </div>
  )
}
