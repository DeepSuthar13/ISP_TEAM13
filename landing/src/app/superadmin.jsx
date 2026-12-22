import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { api } from './api.js'

/* ---------- The super admin console ----------
   The LoanGuard super admin (the email in PLATFORM_ADMINS) only sees the companies that asked for access and what they
   entered. It gives access or denies; it never sees a borrower, a decision or a team. Until access is given, nobody from
   the company can sign in; giving access makes the company's given email its admin. */

const when = (t) => (t ? new Date(t).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '')
const STATUS = { pending: { label: 'waiting', cls: 'v-watch' }, approved: { label: 'access given', cls: 'v-ok' }, rejected: { label: 'denied', cls: 'v-fail' } }
const TABS = [['pending', 'Waiting'], ['approved', 'Access given'], ['rejected', 'Denied'], ['all', 'All']]

export function SuperAdmin() {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [tab, setTab] = useState('pending')
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(null)
  const load = useCallback(() => api.requests().then((d) => { setData(d); setErr(null) }).catch((e) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])

  const reqs = data?.requests || []
  const count = (s) => reqs.filter((r) => r.status === s).length
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return reqs.filter((r) => (tab === 'all' || r.status === tab) &&
      (!needle || [r.name, r.contact_email, r.contact_name, r.cin, r.rbi_reg, r.gstin, r.pan].some((v) => String(v || '').toLowerCase().includes(needle))))
  }, [reqs, tab, q])
  const current = shown.find((r) => r.id === sel) || shown[0] || null

  if (err) return <div className="ap-banner ap-banner--bad">{err}</div>
  if (!data) return <p className="muted">Loading…</p>
  return (
    <div className="sa">
      <div className="pagehead">
        <div><span className="sa-eyebrow">Super admin</span><h1>Company access requests</h1>
          <p className="muted">Every NBFC that asks for access lands here with the details it entered. Check them, then give access or deny. Until you give access, nobody from that company can sign in. Giving access makes the email it gave the company’s admin, who then adds their own team.</p></div>
      </div>
      <div className="sa-tiles">
        {[['pending', 'Waiting for you', 'v-watch'], ['approved', 'Access given', 'v-ok'], ['rejected', 'Denied', 'v-fail'], ['all', 'All requests', 'v-na']].map(([k, label, cls]) => (
          <button key={k} className={'sa-tile' + (tab === k ? ' on' : '')} onClick={() => { setTab(k); setSel(null) }}>
            <b>{k === 'all' ? reqs.length : count(k)}</b><span className={'chip ' + cls}>{label}</span>
          </button>))}
      </div>
      <div className="note sa-note"><b>You see company requests only.</b> No borrowers, assessments, decisions or teams of any NBFC are shown to this account.</div>

      <div className="sa-bar">
        <div className="sa-tabs" role="tablist">{TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setSel(null) }}>{label}<i>{k === 'all' ? reqs.length : count(k)}</i></button>))}
        </div>
        <input className="sa-search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company, email, CIN, RBI no." aria-label="Search requests" />
      </div>

      {shown.length === 0 ? (
        <div className="ap-card"><p className="empty">{tab === 'pending' && !q ? 'No requests waiting. New ones appear here as soon as a company asks.' : 'Nothing matches.'}</p></div>
      ) : (
        <div className="sa-split">
          <div className="sa-list">
            {shown.map((r) => (
              <button key={r.id} className={'sa-item' + (current?.id === r.id ? ' on' : '')} onClick={() => setSel(r.id)}>
                <span className="sa-item__top"><b>{r.name}</b><span className={'chip ' + STATUS[r.status].cls}>{STATUS[r.status].label}</span></span>
                <small>{r.contact_email || 'no admin email set'}</small>
                <small className="muted">{r.built_in ? 'existing company · set up before requests' : `asked ${when(r.created_at)}`}</small>
              </button>))}
          </div>
          <AnimatePresence mode="wait">
            {current && <motion.div key={current.id} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <Detail r={current} checks={data.checks} done={load} />
            </motion.div>}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}

function Detail({ r, checks, done }) {
  const [ticks, setTicks] = useState(r.checks || {})
  const [note, setNote] = useState('')
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { setTicks(r.checks || {}); setNote(''); setErr(null) }, [r.id]) // eslint-disable-line
  const pending = r.status === 'pending'
  const all = checks.every((c) => ticks[c.key])
  const act = async (action) => {
    if (action === 'approve' && !confirm(`Give access to ${r.name}? ${r.contact_email} becomes its admin and can sign in.`)) return
    setBusy(true); setErr(null)
    try { await api.review(r.id, { action, checks: ticks, note }); await done() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  const Row = ({ k, v }) => <tr><th>{k}</th><td>{v || <span className="muted">not given</span>}</td></tr>
  return (
    <div className="ap-card sa-detail">
      <div className="sa-detail__head">
        <div><h2>{r.name}</h2><small className="muted">{r.built_in ? 'Existing company, set up before company requests' : `Request ${r.id} · asked ${when(r.created_at)}`}</small></div>
        <span className={'chip chip--big ' + STATUS[r.status].cls}>{STATUS[r.status].label}</span>
      </div>
      {r.built_in && <div className="note">This company was set up when LoanGuard was installed, before companies could request access, so it never went through a request. It already has access. Its admins come from the <code>ALLOWED_EMAILS</code> setting and from its own team page. It cannot be removed from here: to shut it, take its emails out of <code>ALLOWED_EMAILS</code>.</div>}
      {r.status === 'approved' && <>
        <h4>Company admins (they sign in as this company and manage its team)</h4>
        {r.admins?.length ? <ul className="sa-admins">{r.admins.map((e) => <li key={e}>{e}</li>)}</ul> : <p className="muted small">No admin yet.</p>}
      </>}
      <h4>{r.built_in ? 'Company details' : 'What the company entered'}</h4>
      <table className="tbl tbl--plain"><tbody>
        <Row k="Registered name" v={r.name} /><Row k="CIN" v={r.cin} /><Row k="RBI registration" v={r.rbi_reg} /><Row k="Category" v={r.category} />
        <Row k="GSTIN" v={r.gstin} /><Row k="PAN" v={r.pan} /><Row k="Authorised person" v={r.contact_name} /><Row k="Phone" v={r.contact_phone} />
        <Row k="Admin email (signs in once access is given)" v={r.contact_email} />
      </tbody></table>

      {!r.built_in && <><h4>Verification {pending ? '(tick each one only when you have done it)' : ''}</h4>
      <ul className="checks">{checks.map((c) => (
        <li key={c.key}><label><input type="checkbox" disabled={!pending} checked={!!ticks[c.key]} onChange={(e) => setTicks((t) => ({ ...t, [c.key]: e.target.checked }))} /> <span>{c.label}</span></label></li>))}
      </ul></>}

      {r.built_in ? null : pending ? <>
        <p className="muted small">Look the company up on the RBI and MCA websites yourself, and call back on contact details you found, not the ones in this request.</p>
        <label className="notefield">Reason (required if you deny)<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: RBI registration not found on the list." /></label>
        {err && <div className="note note--bad">{err}</div>}
        <div className="btnrow">
          <button className="btn btn--gold" disabled={!all || busy} onClick={() => act('approve')} title={all ? '' : 'Tick every check first'}>✓ Give access</button>
          <button className="btn btn--ghost sa-deny" disabled={busy} onClick={() => act('reject')}>✕ Deny</button>
          {!all && <small className="muted">Tick every check to give access.</small>}
        </div>
      </> : (
        <div className={'note ' + (r.status === 'approved' ? '' : 'note--bad')}>
          <b>{r.status === 'approved' ? 'Access given' : 'Denied'}</b> by {r.reviewed_by} on {when(r.reviewed_at)}.
          {r.review_note && <> Reason: {r.review_note}</>}
          {r.status === 'approved' && <> Its admin manages its own team.</>}
        </div>
      )}
      {!r.built_in && !pending && <RemoveCompany r={r} done={done} />}
    </div>
  )
}

// Removing a company deletes everything about it: its admin and team (nobody from it can sign in again), its details,
// its borrowers with their data files, assessments and decisions. To avoid accidents, the name has to be typed first.
function RemoveCompany({ r, done }) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  useEffect(() => { setOpen(false); setTyped(''); setErr(null) }, [r.id])
  const ok = typed.trim().toLowerCase() === r.name.trim().toLowerCase()
  const go = async () => {
    setBusy(true); setErr(null)
    try { await api.removeCompany(r.id); await done() } catch (e) { setErr(e.message); setBusy(false) }
  }
  if (!open) return <div className="sa-danger"><div><b>Remove this company</b><small className="muted">Deletes its admin and team, its details, and all its borrowers and data. Nobody from it can sign in again.</small></div><button className="btn btn--ghost btn--sm sa-deny" onClick={() => setOpen(true)}>Remove company…</button></div>
  return (
    <div className="sa-danger sa-danger--open">
      <p><b>This cannot be undone.</b> Removing <b>{r.name}</b> deletes:</p>
      <ul className="plain small">
        <li>its admin{r.admins?.length ? ` (${r.admins.join(', ')})` : ''} and every team member: they are signed out and cannot sign in again</li>
        <li>the details it entered and its request</li>
        <li>all its borrowers, their GST, bank and credit files, assessments and decisions</li>
      </ul>
      <label className="notefield">Type the company name to confirm<input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={r.name} autoFocus /></label>
      {err && <div className="note note--bad">{err}</div>}
      <div className="btnrow"><button className="btn sa-remove" disabled={!ok || busy} onClick={go}>{busy ? 'Removing…' : `Remove ${r.name}`}</button><button className="btn btn--ghost" disabled={busy} onClick={() => setOpen(false)}>Cancel</button></div>
    </div>
  )
}
