import { useState } from 'react'
import { motion } from 'framer-motion'
import { Tilt, Magnetic } from '../tree/ui.jsx'
import { useApp, go } from './ctx.js'
import { VerdictChip, VERDICTS, RunPanel, CountUp, lakh, decisionText, AssessedBy, byOther } from './bits.jsx'

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
const rank = (b) => (b.analysis?.status === 'analysis_failed' ? 10 : VERDICTS[b.analysis?.verdict]?.rank ?? -1)

export function Badges({ b }) {
  return (
    <span className="badges">
      {b.data_status === 'limited' && <span className="badge badge--limited">Limited history · {b.history_months} of 12 months</span>}
    </span>
  )
}

export default function Borrowers() {
  const { user, role, borrowers, status, runs, run, runAll, reset, decisions } = useApp()
  const [resetting, setResetting] = useState(null) // id of the borrower being reset
  if (!borrowers) return <p className="muted">Loading borrowers…</p>
  const canRun = !!status?.configured && role !== 'auditor'
  const assessable = borrowers.filter((b) => b.data_status !== 'waiting')
  const analysed = assessable.filter((b) => b.analysis?.status).length
  const busy = Object.values(runs).some((r) => ['started', 'reader', 'analyst'].includes(r.stage))
  const sorted = [...borrowers].sort((a, b) => rank(b) - rank(a))
  const count = (k) => borrowers.filter((b) => b.analysis?.verdict === k).length

  const resetOne = async (b) => {
    if (!confirm(`Reset the assessment of ${b.name}? It goes back to “not analysed yet” for your whole team, so it can be assessed again. Decisions already recorded are kept.`)) return
    setResetting(b.id)
    try { await reset(b.id) } catch (e) { alert(e.message) }
    setResetting(null)
  }

  return (
    <div>
      <div className="pagehead">
        <div>
          <h1>{greet()}, {user.name.split(' ')[0]}</h1>
          <p className="muted">December 2026 check. Most serious first.</p>
        </div>
        <div className="pagehead__r">
          <span className="ap-tag">{borrowers.length} {borrowers.length === 1 ? 'borrower' : 'borrowers'}</span>
          {role === 'admin' && <a className="btn btn--ghost btn--sm" href="#/borrowers/new">+ Add borrower</a>}
          {assessable.length > 0 && role !== 'auditor' && <Magnetic className="btn btn--gold btn--sm" as="button" onClick={() => canRun && !busy && runAll()} aria-disabled={!canRun || busy}>
            {busy ? 'Assessing…' : analysed === assessable.length ? 'All borrowers assessed' : `Assess ${assessable.length - analysed} ${assessable.length - analysed === 1 ? 'borrower' : 'borrowers'}`}
          </Magnetic>}
        </div>
      </div>

      <div className="tiles">
        {['concerning', 'suspicious', 'insufficient data', 'safe'].map((k, i) => (
          <Tilt key={k} className={`tile tile--${VERDICTS[k].cls}`} max={10}>
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.07 }}>
              <b>{analysed ? <CountUp to={count(k)} /> : '–'}</b>
              <VerdictChip v={k} />
              <p>{VERDICTS[k].blurb}</p>
            </motion.div>
          </Tilt>
        ))}
      </div>

      {borrowers.length === 0 && (
        <div className="ap-card empty-card">
          <h2>No borrowers yet</h2>
          <p className="muted">Borrowers are added after your NBFC has given them a loan. {role === 'admin' ? 'Add one now, or import a data file.' : 'Ask your admin to add them.'}</p>
          {role === 'admin' && <div className="btnrow" style={{ justifyContent: 'center' }}><a className="btn btn--gold" href="#/borrowers/new">+ Add a borrower</a></div>}
        </div>
      )}
      {borrowers.length > 0 && <div className="ap-card table-card">
        <table className="tbl">
          <thead><tr><th>Borrower</th><th>What stands out</th><th>Assessment</th><th>Your decision</th><th /></tr></thead>
          <tbody>
            {sorted.map((b, i) => {
              const r = runs[b.id]
              const working = r && ['started', 'reader', 'analyst'].includes(r.stage)
              const d = decisions.filter((x) => x.borrower_id === b.id).pop()
              const failed = b.analysis?.status === 'analysis_failed'
              return (
                <motion.tr key={b.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.06 }} onClick={() => go(`borrowers/${b.id}`)} className="row-link">
                  <td><b>{b.name}</b><small>{[b.id, b.city, `${lakh(b.loan_lakh, 0)} loan`].filter(Boolean).join(' · ')}</small><Badges b={b} /></td>
                  <td className="findings">
                    {working ? <RunPanel run={r} />
                      : b.data_status === 'waiting' ? <span className="muted">Waiting for the borrower’s data. Nothing to assess yet.</span>
                      : failed ? <span className="bad">Could not assess. Review the evidence yourself.</span>
                      : b.analysis?.signals?.length ? b.analysis.signals.slice(0, 3).join(' · ')
                      : b.analysis ? 'No notable signals' : <span className="muted">Not analysed yet</span>}
                    {r?.stage === 'error' && <span className="bad">{r.error}</span>}
                  </td>
                  <td>{b.data_status === 'waiting' ? <span className="chip v-none">waiting for data</span> : failed ? <span className="chip v-fail">Could not assess</span> : <VerdictChip v={b.analysis?.verdict} />}{b.analysis?.mock && <small className="mock">mock</small>}{b.analysis && !working && <AssessedBy name={b.analysis.assessed_by} email={b.analysis.assessed_by_email} at={b.analysis.assessed_at} me={user?.email} />}</td>
                  <td className={d ? 'decided' : 'muted'}>{d ? decisionText(d.choice) : 'Not decided'}</td>
                  <td className="act" onClick={(e) => e.stopPropagation()}>
                    {!b.analysis && !working && canRun && b.data_status !== 'waiting' && <button className="btn btn--ghost btn--sm" onClick={() => run(b.id)}>Analyse</button>}
                    {b.analysis && !working && canRun && b.data_status !== 'waiting' && byOther({ email: b.analysis.assessed_by_email }, user?.email) && <button className="btn btn--ghost btn--sm" title="Run a fresh assessment yourself. It replaces the team's current one and is labelled with your name." onClick={() => run(b.id, true)}>Run my own</button>}
                    {b.analysis && !working && ['admin', 'analyst'].includes(role) && <button className="btn btn--ghost btn--sm" disabled={!!resetting} aria-label={`Reset the assessment of ${b.name}`} title="Clear this borrower's saved assessment so it can be assessed again. Decisions are kept." onClick={() => resetOne(b)}>{resetting === b.id ? 'Resetting…' : '↺ Reset'}</button>}
                    <button className={`btn btn--sm ${i === 0 ? 'btn--gold' : 'btn--ghost'}`} onClick={() => go(`borrowers/${b.id}`)}>Open</button>
                  </td>
                </motion.tr>
              )
            })}
          </tbody>
        </table>
      </div>}
    </div>
  )
}
