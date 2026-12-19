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

export function Meter({ value }) {
  return (
    <div className="meter" aria-label={`Confidence ${Math.round(value * 100)}%`}>
      <motion.i initial={{ width: 0 }} animate={{ width: `${Math.round(value * 100)}%` }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} />
      <span>{Math.round(value * 100)}% sure</span>
    </div>
  )
}

export function Card({ title, tag, children, className = '', accent }) {
  return (
    <section className={`ap-card ${accent ? 'ap-card--' + accent : ''} ${className}`}>
      {(title || tag) && <header>{title && <h3>{title}</h3>}{tag && <span className="ap-tag">{tag}</span>}</header>}
      {children}
    </section>
  )
}

// GST sales vs bank credits, by month. Drawn as SVG so it needs no chart library.
export function TrendChart({ months }) {
  const W = 640, H = 200, P = { l: 44, r: 12, t: 14, b: 26 }
  const rows = months.map((m) => ({ m: m.month, g: m.gstr1_lakh ?? m.gstr1?.taxable_lakh ?? null, b: m.bank_credits_lakh ?? m.bank?.credits_lakh ?? null }))
  const max = Math.max(1, ...rows.flatMap((r) => [r.g || 0, r.b || 0])) * 1.1
  const x = (i) => P.l + (i * (W - P.l - P.r)) / (rows.length - 1)
  const y = (v) => P.t + (1 - v / max) * (H - P.t - P.b)
  const path = (k) => {
    let d = '', pen = false
    rows.forEach((r, i) => { if (r[k] == null) { pen = false; return } d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(r[k]).toFixed(1)}`; pen = true })
    return d
  }
  const ticks = [0, 0.5, 1].map((t) => t * max)
  return (
    <svg className="trend" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="GST sales and bank credits by month">
      <defs>
        <linearGradient id="gG" x1="0" x2="1"><stop offset="0" stopColor="#ffb23a" /><stop offset="1" stopColor="#ffe7a8" /></linearGradient>
        <linearGradient id="gB" x1="0" x2="1"><stop offset="0" stopColor="#4fd1a1" /><stop offset="1" stopColor="#9be8c7" /></linearGradient>
      </defs>
      {ticks.map((t, i) => (<g key={i}><line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="rgba(214,150,70,.14)" /><text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="trend__t">{Math.round(t)}</text></g>))}
      {rows.map((r, i) => (i % 2 === 0 || i === rows.length - 1) && <text key={r.m} x={x(i)} y={H - 6} textAnchor="middle" className="trend__t">{new Date(r.m + '-15').toLocaleString('en-IN', { month: 'short' })}</text>)}
      <motion.path d={path('g')} fill="none" stroke="url(#gG)" strokeWidth="2.6" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, ease: 'easeOut' }} />
      <motion.path d={path('b')} fill="none" stroke="url(#gB)" strokeWidth="2.6" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6, delay: 0.2, ease: 'easeOut' }} />
      {rows.map((r, i) => r.g == null && <text key={'nf' + i} x={x(i)} y={P.t + 10} textAnchor="middle" className="trend__nf">no return</text>)}
    </svg>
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

// Live view of the two agents while they work.
export function RunPanel({ run }) {
  if (!run) return null
  const r = run.stage === 'reader' ? run : null
  const pctR = run.stage === 'analyst' || run.stage === 'done' ? 100 : run.total ? (run.done / run.total) * 100 : 3
  return (
    <div className="runpanel" role="status">
      <div className="runpanel__row">
        <b><i className="steps__n steps__n--1">1</i>Transaction Reader</b>
        <div className="runbar"><motion.i animate={{ width: `${pctR}%` }} transition={{ duration: 0.5 }} /></div>
        <span>{run.stage === 'reader' || run.stage === 'started' ? `Labelling bank lines… ${r?.done ?? 0} of ${r?.total ?? 12} months` : 'Every line labelled'}</span>
      </div>
      <div className="runpanel__row">
        <b><i className="steps__n steps__n--2">2</i>Analysis agent</b>
        <div className="runbar"><motion.i className={run.stage === 'analyst' ? 'runbar--pulse' : ''} animate={{ width: run.stage === 'analyst' ? '70%' : run.stage === 'done' ? '100%' : '0%' }} transition={{ duration: run.stage === 'analyst' ? 25 : 0.4, ease: 'easeOut' }} /></div>
        <span>{run.stage === 'analyst' ? 'Weighing the whole picture… this can take up to a minute' : run.stage === 'done' ? 'Done' : 'Waiting for agent 1'}</span>
      </div>
    </div>
  )
}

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
