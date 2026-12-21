import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'

export const VERDICTS = {
  concerning: { cls: 'v-concern', rank: 3, tone: '#ff9c85', blurb: 'Real stress the analyst should look at first' },
  suspicious: { cls: 'v-watch', rank: 2, tone: '#ffcf7a', blurb: 'Something does not add up or is trending the wrong way' },
  'insufficient data': { cls: 'v-na', rank: 1, tone: '#c5d0c3', blurb: 'Data is missing or too unreliable to judge' },
  safe: { cls: 'v-ok', rank: 0, tone: '#8fe3ac', blurb: 'Healthy, and any oddities are minor or explained' },
}
export const VerdictChip = ({ v, big }) => (v ? <span className={`chip ${VERDICTS[v]?.cls || 'v-na'} ${big ? 'chip--big' : ''}`}>{v}</span> : <span className="chip v-none">not analysed</span>)

export const LABELS = {
  customer_payment: ['Customer payment', 'good'], pos_upi_settlement: ['Card / UPI settlement', 'good'], cash_deposit: ['Cash deposit', 'neutral'],
  owner_or_related_inflow: ['Owner / related party in', 'bad'], loan_or_other_inflow: ['Loan / other inflow', 'warn'],
  emi_paid: ['EMI paid', 'info'], emi_returned: ['EMI returned', 'bad'], other_loan_emi: ['Other loan EMI', 'info'], tax_payment: ['Tax', 'info'],
  supplier_payment: ['Supplier', 'neutral'], salary: ['Salary', 'neutral'], rent: ['Rent', 'neutral'], utilities: ['Utilities', 'neutral'],
  operating_expense: ['Operating cost', 'neutral'], owner_or_related_outflow: ['Owner / related party out', 'warn'], other: ['Other', 'neutral'],
}
export const LabelChip = ({ label }) => { const [t, tone] = LABELS[label] || [label || '…', 'neutral']; return <span className={`lab lab--${tone}`}>{t}</span> }

export const lakh = (x, d = 2) => (x == null ? '—' : `₹${(+x).toLocaleString('en-IN', { maximumFractionDigits: d })} lakh`)
export const rupees = (x) => `₹${Math.round(x).toLocaleString('en-IN')}`
export const monthName = (m, long) => new Date(m + '-15').toLocaleString('en-IN', { month: long ? 'long' : 'short', year: 'numeric' })
export const dayName = (d) => new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short' })

// Counts up from 0 when it appears.
export function CountUp({ to }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (typeof to !== 'number') return
    let raf, t0
    const step = (t) => { t0 ??= t; const p = Math.min(1, (t - t0) / 900); setV(Math.round(to * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return typeof to === 'number' ? v : to
}

export function Card({ title, tag, children, className = '', accent }) {
  return (
    <section className={`ap-card ${accent ? 'ap-card--' + accent : ''} ${className}`}>
      {(title || tag) && <header>{title && <h3>{title}</h3>}{tag && <span className="ap-tag">{tag}</span>}</header>}
      {children}
    </section>
  )
}

export function StackedBar({ segments, total }) {
  return (
    <div className="stack" role="img" aria-label="Money into the bank by type">
      {segments.filter((s) => s.value > 0).map((s, i) => (
        <motion.div key={s.label} className={`stack__seg lab--${s.tone}`} style={{ flexBasis: `${(s.value / total) * 100}%` }} initial={{ opacity: 0, scaleX: 0 }} animate={{ opacity: 1, scaleX: 1 }} transition={{ delay: i * 0.08, duration: 0.7 }} title={`${s.label}: ${s.text}`}>
          {s.value / total > 0.12 ? <span>{s.label} {s.text}</span> : null}
        </motion.div>
      ))}
    </div>
  )
}

export function Stepper({ steps, current, onGo }) {
  return (
    <nav className="steps" aria-label="Steps of the check">
      {steps.map((s, i) => (
        <button key={s.key} className={s.key === current ? 'on' : ''} onClick={() => onGo(s.key)}>
          <i className={`steps__n steps__n--${s.agent || 'x'}`}>{i + 1}</i>{s.label}
          {s.key === current && <motion.u layoutId="steps-underline" />}
        </button>
      ))}
    </nav>
  )
}

// Live progress while a borrower is being assessed.
export function RunPanel({ run }) {
  if (!run) return null
  const stage = run.stage
  const pct = stage === 'done' ? 100 : stage === 'analyst' ? 78 : stage === 'reader' && run.total ? 10 + (run.done / run.total) * 55 : 6
  const text = stage === 'done' ? 'Done' : stage === 'analyst' ? 'Reviewing the whole picture…' : 'Sorting bank entries…'
  return (
    <div className="runpanel" role="status">
      <div className="runbar"><motion.i animate={{ width: `${pct}%` }} transition={{ duration: stage === 'analyst' ? 20 : 0.5, ease: 'easeOut' }} className={stage === 'analyst' ? 'runbar--pulse' : ''} /></div>
      <span>{text}</span>
    </div>
  )
}

// Who ran an assessment, and when. The team shares one view of each borrower, so this is shown wherever a result is.
const when = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) }
export function AssessedBy({ name, email, at, me, className = '' }) {
  if (!name && !at) return <small className={'assessed ' + className}>Assessed earlier by your team</small>
  const mine = me && email && me.toLowerCase() === email.toLowerCase()
  return <small className={'assessed ' + (mine ? 'assessed--me ' : '') + className}>Assessed by {mine ? 'you' : name || 'a teammate'}{at ? ` · ${when(at)}` : ''}</small>
}
export const byOther = (a, me) => !!a && (!a.email || !me || a.email.toLowerCase() !== me.toLowerCase())

export function useNow() {
  const [t, setT] = useState(Date.now())
  useEffect(() => { const i = setInterval(() => setT(Date.now()), 1000); return () => clearInterval(i) }, [])
  return t
}

export const DECISIONS = [
  { key: 'dismiss', title: 'Dismiss', desc: 'No action needed this month', done: 'Dismissed' },
  { key: 'watch_list', title: 'Put on watch-list', desc: 'Check again closely next month', done: 'On watch-list' },
  { key: 'call_borrower', title: 'Call the borrower', desc: 'You call the owner yourself', done: 'Call the borrower' },
  { key: 'escalate', title: 'Escalate to manager', desc: 'Ask Neha D. to look at it', done: 'Escalated to manager' },
  { key: 'limit_change', title: 'Request a limit or terms change', desc: 'Goes to a manager; nothing changes until they approve', done: 'Limit or terms change requested' },
]
export const decisionText = (k) => DECISIONS.find((d) => d.key === k)?.done || k
