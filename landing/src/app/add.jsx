import { useEffect, useRef, useState } from 'react'
import { api } from './api.js'
import { go } from './ctx.js'
import { useApp } from './ctx.js'

const blank = { name: '', city: '', sector: '', pan: '', gstin: '', loan_lakh: '', interest_rate_pct: '', tenure_months: '', emi: '', outstanding_lakh: '' }

export function SampleChoice({ value, onChange, profiles }) {
  return (
    <div className="choices">
      {profiles.map((p) => (
        <label key={p.key} className={`choice ${value === p.key ? 'on' : ''}`}><input type="radio" name="sample" checked={value === p.key} onChange={() => onChange(p.key)} /><span className="dot" /><span><b>{p.label}</b><small>{p.blurb}</small></span></label>
      ))}
    </div>
  )
}

export default function AddBorrower() {
  const { refresh } = useApp()
  const [f, setF] = useState(blank)
  const [mode, setMode] = useState('wait')
  const [sample, setSample] = useState('healthy')
  const [profiles, setProfiles] = useState([])
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { api.profiles().then(setProfiles).catch(() => {}) }, [])
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null)
    try {
      const r = await api.addBorrower({ ...f, sample: mode === 'sample' ? sample : undefined })
      await refresh(); go(`borrowers/${r.id}`)
    } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  const inp = (k, label, ph, props = {}) => <label>{label}<input value={f[k]} onChange={set(k)} placeholder={ph} {...props} /></label>
  return (
    <div>
      <div className="pagehead"><div><a className="back" href="#/borrowers">← All borrowers</a><h1>Add a borrower</h1>
        <p className="muted">Enter the loan the way it appears in your loan system. The borrower’s GST, bank and credit data then arrives monthly with their consent.</p></div></div>
      <div className="grid2">
        <form className="ap-card" onSubmit={submit}>
          <h3>The loan</h3>
          {inp('name', 'Business name', 'Kavya Packaging', { required: true })}
          <div className="two">{inp('city', 'City', 'Pune', { required: true })}{inp('sector', 'Sector', 'Packaging', { required: true })}</div>
          <div className="two">{inp('pan', mode === 'sample' ? 'PAN (blank = make one up)' : 'PAN', 'ABCDE1234F', { required: mode !== 'sample', maxLength: 10, style: { textTransform: 'uppercase' } })}{inp('gstin', mode === 'sample' ? 'GSTIN (blank = make one up)' : 'GSTIN', '27ABCDE1234F1Z5', { required: mode !== 'sample', maxLength: 15, style: { textTransform: 'uppercase' } })}</div>
          <div className="two">{inp('loan_lakh', 'Loan amount (₹ lakh)', '40', { required: true, type: 'number', step: 'any', min: 1 })}{inp('interest_rate_pct', 'Interest rate (% a year)', '12', { required: true, type: 'number', step: 'any' })}</div>
          <div className="two">{inp('tenure_months', 'Tenure (months)', '60', { required: true, type: 'number' })}{inp('emi', 'EMI in ₹ (blank = calculate)', '', { type: 'number' })}</div>
          {inp('outstanding_lakh', 'Outstanding today (₹ lakh, blank = full loan)', '', { type: 'number', step: 'any' })}
          <h3 style={{ marginTop: 26 }}>Data for this borrower</h3>
          <div className="choices">
            <label className={`choice ${mode === 'wait' ? 'on' : ''}`}><input type="radio" name="mode" checked={mode === 'wait'} onChange={() => setMode('wait')} /><span className="dot" /><span><b>Wait for the data feed</b><small>The borrower is added as “waiting for data”. Attach the data later (a file, or sample data) from the borrower’s page. This is how a brand-new loan looks.</small></span></label>
            <label className={`choice ${mode === 'sample' ? 'on' : ''}`}><input type="radio" name="mode" checked={mode === 'sample'} onChange={() => setMode('sample')} /><span className="dot" /><span><b>Use sample data (for demos)</b><small>We create 12 months of realistic fake GST, bank and credit data, scaled to this loan. It is always marked “sample data”.</small></span></label>
          </div>
          {mode === 'sample' && <SampleChoice value={sample} onChange={setSample} profiles={profiles} />}
          {err && <div className="note note--bad">{err}</div>}
          <div className="btnrow"><button className="btn btn--gold" type="submit" disabled={busy}>{busy ? 'Adding…' : 'Add borrower'}</button><a className="btn btn--ghost" href="#/borrowers">Cancel</a></div>
        </form>
        <div className="stack-col">
          <ImportCard onDone={async (ids) => { await refresh(); go(ids.length === 1 ? `borrowers/${ids[0]}` : 'borrowers') }} />
          <div className="ap-card">
            <h3>How this works in real life</h3>
            <ol className="next">
              <li>The NBFC disburses the loan in its own loan system.</li>
              <li>The borrower gives consent for monitoring through the Account Aggregator.</li>
              <li>The borrower record and monthly data flow into LoanGuard by file or connection.</li>
              <li>Until enough months arrive, LoanGuard says “not enough data” instead of guessing.</li>
            </ol>
            <p className="muted small">This prototype has no live bank or GST connection, so the form, the file import and the sample data stand in for that feed.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

function ImportCard({ onDone }) {
  const [err, setErr] = useState(null)
  const [problems, setProblems] = useState([])
  const [busy, setBusy] = useState(false)
  const ref = useRef(null)
  const download = async () => {
    try {
      const t = await api.template()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([JSON.stringify(t, null, 1)], { type: 'application/json' })); a.download = 'loanguard-data-template.json'; a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    } catch (e) { setErr(e.message) }
  }
  const pick = async (e) => {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setBusy(true); setErr(null); setProblems([])
    try {
      let pack
      try { pack = JSON.parse(await file.text()) } catch { throw new Error('That file is not a LoanGuard data file (it could not be read as JSON).') }
      const r = await api.importPack(pack)
      await onDone(r.imported)
    } catch (x) { setErr(x.message); setProblems(x.problems || []) }
    setBusy(false)
  }
  return (
    <div className="ap-card">
      <h3>Or import a data file</h3>
      <p className="muted">One file can hold one or many borrowers with their GST returns, bank lines and credit data. It is checked before anything is saved.</p>
      <div className="btnrow" style={{ marginTop: 6 }}>
        <button className="btn btn--ghost btn--sm" type="button" onClick={download}>Download template</button>
        <button className="btn btn--gold btn--sm" type="button" disabled={busy} onClick={() => ref.current?.click()}>{busy ? 'Checking…' : 'Choose file…'}</button>
        <input ref={ref} type="file" accept=".json,application/json" hidden onChange={pick} />
      </div>
      {err && <div className="note note--bad">{err}{problems.length > 0 && <ul className="plain small">{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}</div>}
    </div>
  )
}

// Shown on a borrower who has no data yet: attach data so the first assessment can run.
export function AttachData({ id, onDone }) {
  const { refresh } = useApp()
  const [profiles, setProfiles] = useState([])
  const [sample, setSample] = useState('healthy')
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { api.profiles().then(setProfiles).catch(() => {}) }, [])
  const attach = async () => {
    setBusy(true); setErr(null)
    try { await api.attachData(id, { sample }); await refresh(); onDone?.() } catch (e) { setErr(e.message) }
    setBusy(false)
  }
  return (
    <div className="ap-card">
      <h3>Attach sample data</h3>
      <p className="muted">In real use, the data arrives on its own each month. For this demo, you can attach 12 months of sample data, scaled to this loan.</p>
      <SampleChoice value={sample} onChange={setSample} profiles={profiles} />
      {err && <div className="note note--bad">{err}</div>}
      <div className="btnrow"><button className="btn btn--gold" disabled={busy} onClick={attach}>{busy ? 'Attaching…' : 'Attach sample data'}</button></div>
    </div>
  )
}
