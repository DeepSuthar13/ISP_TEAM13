import { motion } from 'framer-motion'
import { useApp, go } from './ctx.js'
import { decisionText, VerdictChip } from './bits.jsx'

export default function Decisions() {
  const { decisions, borrowers, user } = useApp()
  const name = (id) => borrowers?.find((b) => b.id === id)?.name || id
  const list = [...decisions].reverse()
  return (
    <div>
      <div className="pagehead"><div><h1>Decisions</h1><p className="muted">Every choice your team makes, saved with a name, a note and a time. Saved decisions can’t be edited.</p></div><span className="ap-tag">{list.length} saved</span></div>
      <div className="ap-card table-card">
        {list.length === 0 ? <p className="empty">Nothing decided yet. Open a borrower and use the <b>Decide</b> step.</p> : (
          <table className="tbl">
            <thead><tr><th>Borrower</th><th>Decision</th><th>Note</th><th>By</th><th>When</th></tr></thead>
            <tbody>{list.map((d, i) => (
              <motion.tr key={d.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="row-link" onClick={() => go(`borrowers/${d.borrower_id}`)}>
                <td><b>{name(d.borrower_id)}</b><small>{d.borrower_id}</small></td><td>{decisionText(d.choice)}</td><td className="note-col">{d.note}</td><td>{d.by}{d.by_email === user.email ? ' (you)' : ''}<small>{[d.by_email !== d.by && d.by_email, d.role].filter(Boolean).join(' · ')}</small></td><td>{new Date(d.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
              </motion.tr>))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
