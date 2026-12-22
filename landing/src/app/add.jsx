import { useRef, useState } from 'react'
import { api } from './api.js'
import { go } from './ctx.js'
import { useApp } from './ctx.js'
import { rupees } from './bits.jsx'

const blank = { name: '', loan_lakh: '', interest_rate_pct: '', tenure_months: '' }

// The monthly instalment for a loan repaid in equal EMIs (reducing balance), the same formula the server uses.
export function repayment(loanLakh, ratePct, months) {
  const p = +loanLakh * 100000, r = +ratePct / 1200, n = Math.round(+months)
  if (!(p > 0) || !(n > 0) || !(+ratePct >= 0) || loanLakh === '' || ratePct === '') return null
  const emi = Math.round(r ? (p * r * (1 + r) ** n) / ((1 + r) ** n - 1) : p / n)
  return { emi, total: emi * n, interest: emi * n - p }
}
const kb = (n) => (n < 1024 * 100 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`)

// Reads the chosen files in the browser; the server works out which kind of data each one holds.
const readAll = (chosen) => Promise.all(chosen.map(async (f) => ({ name: f.name, text: await f.text() })))

function Problems({ err }) {
  if (!err) return null
  return <div className="note note--bad">{err.message}{err.problems?.length > 0 && <ul className="plain small">{err.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}</div>
}

// Pick several files at once; shows what was chosen, and the six kinds of file LoanGuard accepts (each with a template to download).
export function FilePicker({ files, setFiles, disabled }) {
  const ref = useRef(null)
  const [kinds, setKinds] = useState(null)
  const [err, setErr] = useState(null)
  const add = (e) => {
    const picked = [...(e.target.files || [])]; e.target.value = ''
    setFiles((cur) => [...cur.filter((c) => !picked.some((p) => p.name === c.name)), ...picked])
  }
  const loadKinds = async () => { if (kinds) return setKinds(null); try { setKinds(await api.templates()) } catch (e) { setErr(e.message) } }
  const download = (k) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([k.csv], { type: 'text/csv' })); a.download = k.filename; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  return (
    <div>
      <div className="btnrow" style={{ marginTop: 6 }}>
        <button className="btn btn--gold btn--sm" type="button" disabled={disabled} onClick={() => ref.current?.click()}>{files.length ? 'Add more files…' : 'Choose files…'}</button>
        <button className="btn btn--ghost btn--sm" type="button" onClick={loadKinds}>{kinds ? 'Hide the file list' : 'Which files, and templates'}</button>
        <input ref={ref} type="file" accept=".csv,.tsv,.txt,text/csv" multiple hidden onChange={add} />
      </div>
      {files.length > 0 && (
        <ul className="plain small filelist">
          {files.map((f) => <li key={f.name}><span>{f.name} <small className="muted">{kb(f.size)}</small></span><button type="button" className="linkbtn" disabled={disabled} onClick={() => setFiles((cur) => cur.filter((c) => c !== f))}>remove</button></li>)}
        </ul>
      )}
      {err && <div className="note note--bad">{err}</div>}
      {kinds && (
        <div className="kinds">
          <p className="muted small">LoanGuard accepts up to six CSV files, one for each kind of data. Choose them together; each is recognised by its column names. Sending a kind again replaces the earlier one.</p>
          <ul className="plain small">{kinds.map((k) => <li key={k.table}><b>{k.label}</b><br /><small className="muted">Needs: {k.required.join(', ')}</small><br /><button type="button" className="linkbtn" onClick={() => download(k)}>Download template ({k.filename})</button></li>)}</ul>
        </div>
      )}
    </div>
  )
}

export default function AddBorrower() {
  const { refresh } = useApp()
  const [f, setF] = useState(blank)
  const [files, setFiles] = useState([])
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const calc = repayment(f.loan_lakh, f.interest_rate_pct, f.tenure_months)
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null)
    try {
      const r = await api.addBorrower({ ...f, files: await readAll(files) })
      await refresh()
      if (r.warnings?.length) setDone(r); else go(`borrowers/${r.id}`)
    } catch (x) { setErr(x) }
    setBusy(false)
  }
  const inp = (k, label, ph, props = {}) => <label>{label}<input value={f[k]} onChange={set(k)} placeholder={ph} {...props} /></label>
  if (done) return (
    <div>
      <div className="pagehead"><div><h1>Borrower added</h1><p className="muted">{done.id} is saved with {done.uploaded.length} data file{done.uploaded.length === 1 ? '' : 's'}.</p></div></div>
      <div className="ap-card"><h3>Please note</h3><ul className="plain small">{done.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
        <div className="btnrow"><button className="btn btn--gold" onClick={() => go(`borrowers/${done.id}`)}>Open the borrower</button></div></div>
    </div>
  )
  return (
    <div>
      <div className="pagehead"><div><a className="back" href="#/borrowers">← All borrowers</a><h1>Add a borrower</h1>
        <p className="muted">Enter the loan the way it appears in your loan system. Add the borrower’s data files now, or later.</p></div></div>
      <form className="grid2" onSubmit={submit}>
        <div className="ap-card">
          <h3>The loan</h3>
          {inp('name', 'Borrower name', 'Kavya Packaging', { required: true })}
          <div className="two">{inp('loan_lakh', 'Loan amount (₹ lakh)', '40', { required: true, type: 'number', step: 'any', min: 1 })}{inp('interest_rate_pct', 'Interest rate (% a year)', '12', { required: true, type: 'number', step: 'any' })}</div>
          {inp('tenure_months', 'Tenure (months)', '60', { required: true, type: 'number', min: 6, max: 360 })}
          <div className="calc" aria-live="polite">
            <div><span>Monthly EMI</span><b>{calc ? rupees(calc.emi) : '—'}</b></div>
            <div><span>Total repayment</span><b>{calc ? rupees(calc.total) : '—'}</b></div>
            <p className="muted small">{calc ? <>Includes {rupees(calc.interest)} interest over {Math.round(f.tenure_months)} months. Worked out for you from the loan amount, rate and tenure.</> : 'Fill in the loan amount, interest rate and tenure, and the EMI and total repayment are worked out for you.'}</p>
          </div>
        </div>
        <div className="stack-col">
          <div className="ap-card">
            <h3>Data files <small className="muted">(optional)</small></h3>
            <p className="muted">GST returns, the bank statement and the credit report, as CSV files. Choose all of them together. They are checked, and saved to the database with the borrower, or not at all.</p>
            <FilePicker files={files} setFiles={setFiles} disabled={busy} />
          </div>
          <Problems err={err} />
          <div className="btnrow"><button className="btn btn--gold" type="submit" disabled={busy}>{busy ? 'Saving…' : files.length ? `Add borrower and ${files.length} file${files.length > 1 ? 's' : ''}` : 'Add borrower'}</button><a className="btn btn--ghost" href="#/borrowers">Cancel</a></div>
        </div>
      </form>
    </div>
  )
}

// Shown on a borrower who has no data yet: upload the files so the first assessment can run.
export function AttachData({ id, onDone }) {
  const { refresh } = useApp()
  const [files, setFiles] = useState([])
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const upload = async () => {
    setBusy(true); setErr(null)
    try { await api.uploadFiles(id, await readAll(files)); await refresh(); onDone?.() } catch (e) { setErr(e) }
    setBusy(false)
  }
  return (
    <div className="ap-card">
      <h3>Upload the data files</h3>
      <p className="muted">GST returns, bank statement and credit report as CSV files. Choose them together. They are checked first and saved to the database only if every file is fine.</p>
      <FilePicker files={files} setFiles={setFiles} disabled={busy} />
      <Problems err={err} />
      <div className="btnrow"><button className="btn btn--gold" disabled={busy || !files.length} onClick={upload}>{busy ? 'Saving…' : 'Upload and save'}</button></div>
    </div>
  )
}
