import { motion } from 'framer-motion'
import { Tilt, Magnetic } from '../tree/ui.jsx'
import { useApp, go } from './ctx.js'
import { VerdictChip, VERDICTS, RunPanel, lakh, decisionText } from './bits.jsx'

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
const rank = (b) => (b.analysis?.status === 'analysis_failed' ? 10 : VERDICTS[b.analysis?.verdict]?.rank ?? -1)

export default function Borrowers() {
  const { user, borrowers, status, runs, run, runAll, decisions } = useApp()
  if (!borrowers) return <p className="muted">Loading borrowers…</p>
  const canRun = !!status?.configured
  const analysed = borrowers.filter((b) => b.analysis?.status).length
  const busy = Object.values(runs).some((r) => ['started', 'reader', 'analyst'].includes(r.stage))
  const sorted = [...borrowers].sort((a, b) => rank(b) - rank(a))
  const count = (k) => borrowers.filter((b) => b.analysis?.verdict === k).length

  return (
    <div>
      <div className="pagehead">
        <div>
          <h1>{greet()}, {user.name.split(' ')[0]}</h1>
          <p className="muted">December 2026 check. Data arrived on 1 Dec through the Account Aggregator. Most serious first.</p>
        </div>
        <div className="pagehead__r">
          <span className="ap-tag">{borrowers.length} borrowers assigned to you</span>
          <Magnetic className="btn btn--gold btn--sm" as="button" onClick={() => canRun && !busy && runAll()} aria-disabled={!canRun || busy}>
            {busy ? 'Agents are working…' : analysed === borrowers.length ? 'Re-open all results' : `Run the AI on ${borrowers.length - analysed || borrowers.length} borrowers`}
          </Magnetic>
        </div>
      </div>

      <div className="tiles">
        {['concerning', 'suspicious', 'insufficient data', 'safe'].map((k, i) => (
          <Tilt key={k} className={`tile tile--${VERDICTS[k].cls}`} max={10}>
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.07 }}>
              <b>{analysed ? count(k) : '–'}</b>
              <VerdictChip v={k} />
              <p>{VERDICTS[k].blurb}</p>
            </motion.div>
          </Tilt>
        ))}
      </div>

      <div className="ap-card table-card">
        <table className="tbl">
          <thead><tr><th>Borrower</th><th>What the AI found</th><th>AI verdict</th><th>Your decision</th><th /></tr></thead>
          <tbody>
            {sorted.map((b, i) => {
              const r = runs[b.id]
              const working = r && ['started', 'reader', 'analyst'].includes(r.stage)
              const d = decisions.filter((x) => x.borrower_id === b.id).pop()
              const failed = b.analysis?.status === 'analysis_failed'
              return (
                <motion.tr key={b.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.06 }} onClick={() => go(`borrowers/${b.id}`)} className="row-link">
                  <td><b>{b.name}</b><small>{b.id} · {b.city} · {lakh(b.loan_lakh, 0)} loan</small></td>
                  <td className="findings">
                    {working ? <RunPanel run={r} />
                      : failed ? <span className="bad">The AI could not finish. Check the evidence yourself.</span>
                      : b.analysis?.signals?.length ? b.analysis.signals.slice(0, 3).join(' · ')
                      : b.analysis ? 'No notable signals' : <span className="muted">Not analysed yet</span>}
                    {r?.stage === 'error' && <span className="bad">{r.error}</span>}
                  </td>
                  <td>{failed ? <span className="chip v-fail">AI failed</span> : <VerdictChip v={b.analysis?.verdict} />}{b.analysis?.mock && <small className="mock">mock</small>}{b.analysis?.engine === 'rules' && <small className="mock">rule-based · AI unavailable</small>}</td>
                  <td className={d ? 'decided' : 'muted'}>{d ? decisionText(d.choice) : 'Not decided'}</td>
                  <td className="act" onClick={(e) => e.stopPropagation()}>
                    {!b.analysis && !working && canRun && <button className="btn btn--ghost btn--sm" onClick={() => run(b.id)}>Analyse</button>}
                    <button className={`btn btn--sm ${i === 0 ? 'btn--gold' : 'btn--ghost'}`} onClick={() => go(`borrowers/${b.id}`)}>Open</button>
                  </td>
                </motion.tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small foot">Agent <i className="steps__n steps__n--1">1</i> reads every borrower’s bank lines. Agent <i className="steps__n steps__n--2">2</i> judges each borrower. Neither one decides what happens next: you do.</p>
    </div>
  )
}
