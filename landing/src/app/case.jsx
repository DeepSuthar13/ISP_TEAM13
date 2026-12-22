import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Magnetic } from '../tree/ui.jsx'
import { api } from './api.js'
import { useApp, go } from './ctx.js'
import { AttachData } from './add.jsx'
import { Badges } from './borrowers.jsx'
import { AssessedBy, byOther, Card, DECISIONS, LabelChip, LABELS, RunPanel, StackedBar, Stepper, VerdictChip, VERDICTS, dayName, decisionText, lakh, monthName, rupees } from './bits.jsx'

import { buildScenes } from '../video/scenes.js'
import { Safe, tidy } from './safe.jsx'
const BorrowerVideo = lazy(() => import('../video/BorrowerVideo.jsx'))

const STEPS = [
  { key: 'data', label: 'Data' },
  { key: 'transactions', label: 'Transactions', agent: 1 },
  { key: 'analysis', label: 'Assessment', agent: 2 },
  { key: 'report', label: 'Report', agent: 2 },
  { key: 'evidence', label: 'Evidence' },
  { key: 'decide', label: 'Decide', agent: 'd' },
]
const NEXT = { data: 'transactions', transactions: 'analysis', analysis: 'report', report: 'decide' }

export default function Case({ id, step }) {
  const { results, runs, loadCached, borrowers, decisions, role, user, status, run: start } = useApp()
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [focus, setFocus] = useState(null)
  const [txMonth, setTxMonth] = useState(null)
  useEffect(() => { setData(null); setErr(null); api.data(id).then(setData).catch((e) => setErr(e.message)); loadCached(id) }, [id, loadCached])

  const result = useMemo(() => tidy(results[id]), [results, id])
  const run = runs[id]
  const b = data?.borrower || borrowers?.find((x) => x.id === id)
  const failed = result && result.status !== 'ok'
  const verdict = result?.agent?.verdict
  const cited = useMemo(() => {
    const m = new Map()
    const add = (ids, name) => (ids || []).forEach((i) => m.set(i, [...(m.get(i) || []), name]))
    result?.agent?.key_signals?.forEach((s) => add(s.evidence_ids, s.signal))
    result?.agent?.possible_reasons?.forEach((s) => add(s.evidence_ids, 'Possible reason: ' + s.reason))
    return m
  }, [result])
  const viewEvidence = (eid) => { setFocus(eid); go(`borrowers/${id}/evidence`) }
  const viewMonth = (m) => { setTxMonth(m); go(`borrowers/${id}/transactions`) }

  if (err) return <div className="ap-banner ap-banner--bad"><b>Could not load this borrower.</b> {err}</div>
  if (!b) return <p className="muted">Loading…</p>
  const reload = () => { setData(null); api.data(id).then(setData).catch((e) => setErr(e.message)) }
  const waiting = b.data_status === 'waiting'
  const ctx = { id, data, result, run, failed, cited, viewEvidence, viewMonth, focus, txMonth, setTxMonth, decisions: decisions.filter((d) => d.borrower_id === id) }

  return (
    <div className="case">
      <div className="pagehead pagehead--case">
        <div>
          <a className="back" href="#/borrowers">← All borrowers</a>
          <h1>{b.name}</h1>
          <p className="muted">{[id, [b.sector, b.city].filter(Boolean).join(', '), `Loan ${lakh(b.loan_lakh, 0)}`, 'December 2026 check'].filter(Boolean).join(' · ')}</p>
          <Badges b={b} />
        </div>
        {waiting ? <span className="chip v-none chip--big">waiting for data</span> : failed ? <span className="chip v-fail chip--big">Could not assess</span> : verdict ? (
          <div className="verdictbox">
            <span className="verdictpill">Assessment <VerdictChip v={verdict} big /></span>
            <AssessedBy name={result.assessed_by?.name} email={result.assessed_by?.email} at={result.assessed_at} me={user?.email} />
            {['admin', 'analyst'].includes(role) && status?.configured && byOther(result.assessed_by || {}, user?.email) && !(run && ['started', 'reader', 'analyst'].includes(run.stage)) &&
              <button className="btn btn--ghost btn--sm" title="Run a fresh assessment yourself. It replaces the team's current one and is labelled with your name." onClick={() => start(id, true)}>Run my own assessment</button>}
          </div>
        ) : <span className="chip v-none chip--big">not analysed yet</span>}
      </div>
      {waiting ? (
        <div className="grid2">
          <div className="ap-card"><h2>Waiting for data</h2><p className="muted">This loan is on file, but no GST returns, bank statements or credit reports have arrived yet, so there is nothing to assess. LoanGuard will not guess.</p>
            <ol className="next"><li>The borrower gives consent through the Account Aggregator</li><li>The NBFC uploads the GST, bank and credit files (or the monthly feed delivers them)</li><li>The first assessment can run (with fewer than 6 months it will say how little history there is)</li></ol></div>
          {role === 'admin' ? <AttachData id={id} onDone={reload} /> : <div className="ap-card"><p className="muted">Your admin can attach the data.</p></div>}
        </div>
      ) : <>
      {b.data_status === 'limited' && <div className="ap-banner ap-banner--warn"><b>Limited history.</b> Only {b.history_months} of 12 months of data have arrived for this borrower. The assessment says so and may well be “insufficient data”. It gets firmer as more months arrive.</div>}
      <Stepper steps={STEPS} current={step} onGo={(k) => go(`borrowers/${id}/${k}`)} />
      <Safe key={id + step}>
        <motion.div key={step} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          {step === 'data' && <StepData {...ctx} />}
          {step === 'transactions' && <StepTransactions {...ctx} />}
          {step === 'analysis' && <StepAnalysis {...ctx} />}
          {step === 'report' && <StepReport {...ctx} />}
          {step === 'evidence' && <StepEvidence {...ctx} />}
          {step === 'decide' && <StepDecide {...ctx} b={b} />}
        </motion.div>
      </Safe></>}
      {!waiting && NEXT[step] && <div className="nextbar"><span>Next: {STEPS.find((s) => s.key === NEXT[step]).label}</span><Magnetic className="btn btn--gold btn--sm" as="button" onClick={() => go(`borrowers/${id}/${NEXT[step]}`)}>Continue →</Magnetic></div>}
    </div>
  )
}

/* ---------- shared ---------- */
function RunCta({ id, run }) {
  const { status, run: start, results } = useApp()
  const working = run && ['started', 'reader', 'analyst'].includes(run.stage)
  return (
    <Card accent="gold" className="runcta">
      <h3>Assess this borrower</h3>
      <p className="muted">LoanGuard sorts every bank line, then reviews the whole picture and gives its assessment. Results are saved, so opening this borrower again is instant.</p>
      {working ? <RunPanel run={run} /> : (
        <>
          {run?.stage === 'error' && <div className="note note--bad"><b>The run failed.</b> {run.error}</div>}
          <button className="btn btn--gold" disabled={!status?.configured} onClick={() => start(id, !!results[id])}>{status?.configured ? 'Run the assessment' : 'Not set up yet'}</button>
        </>
      )}
    </Card>
  )
}

function FailedPanel({ result, id }) {
  return (
    <div>
      <div className="ap-banner ap-banner--bad big"><b>We could not complete the assessment for this borrower.</b> Nothing has been guessed. Please review the evidence yourself and decide as usual.</div>
      <div className="grid2">
        <Card title="What you still have"><ul className="ticks"><li>The filing and credit record</li><li>Every bank entry, sorted by type</li><li>Every evidence row</li></ul></Card>
        <Card title="What to do now"><p>Open the evidence rows and decide as usual. A borrower we could not assess stays at the top of your list.</p>
          <div className="btnrow"><button className="btn btn--gold btn--sm" onClick={() => go(`borrowers/${id}/evidence`)}>View evidence</button><button className="btn btn--ghost btn--sm" onClick={() => go(`borrowers/${id}/decide`)}>Go to Decide</button></div></Card>
      </div>
    </div>
  )
}

/* ---------- 1 · Data ---------- */
function StepData({ data, id, result }) {
  if (!data) return <p className="muted">Loading…</p>
  const k = data.key_numbers
  return (
    <div className="grid2">
      <Card title="What arrived this month">
        <table className="tbl tbl--plain"><thead><tr><th>Data</th><th>Comes from</th><th>Months</th><th>Status</th></tr></thead><tbody>
          {data.sources.map((s) => (<tr key={s.name}><td><b>{s.name}</b><small>{s.note}</small></td><td>{s.from}</td><td><b>{s.months}</b></td><td>{s.missing.length ? <span className="bad">Missing: {s.missing.map((m) => monthName(m)).join(', ')}</span> : <span className="ok">✓ Complete</span>}</td></tr>))}
        </tbody></table>
      </Card>
      <Card title="Filing and credit record">
        <dl className="kv">
          <div><dt>GSTR-3B returns filed late</dt><dd>{k.gstr3b_late}</dd></div>
          <div><dt>GSTR-3B returns not filed</dt><dd>{k.gstr3b_not_filed}</dd></div>
          <div><dt>Credit score (latest)</dt><dd>{k.cibil_score} <small>({k.days_past_due} days past due)</small></dd></div>
        </dl>
      </Card>
      {!result && <p className="muted small span2">Next step: LoanGuard reads and sorts the bank lines.</p>}
    </div>
  )
}

/* ---------- 2 · Transactions (agent 1) ---------- */
function StepTransactions({ id, result, run, txMonth, setTxMonth }) {
  const { status } = useApp()
  const [all, setAll] = useState(false)
  const rd = result?.reader
  const months = rd ? [...new Set(rd.lines.map((l) => l.month))] : []
  const month = txMonth || months[months.length - 1]
  const lines = rd ? rd.lines.filter((l) => l.month === month) : []
  const shown = all ? lines : lines.slice(0, 12)
  const last3 = months.slice(-3)
  const seg = useMemo(() => {
    if (!rd) return []
    const t = {}
    rd.lines.filter((l) => l.dir === 'credit' && last3.includes(l.month)).forEach((l) => { t[l.label] = (t[l.label] || 0) + l.amount })
    return Object.entries(t).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: (LABELS[k] || [k])[0], tone: (LABELS[k] || [0, 'neutral'])[1], value: v, text: lakh(v / 1e5, 1) }))
  }, [rd, last3.join()])
  const total = seg.reduce((a, s) => a + s.value, 0)
  return (
    <div>
      <div className={rd ? "" : "grid2 grid2--side"}>
        {!rd ? <RunCta id={id} run={run} /> : (
          <Card title={`Bank entries, ${monthName(month, true)}`} tag={`${shown.length} of ${lines.length} lines shown`}>
            <div className="chips">{months.map((m) => <button key={m} className={m === month ? 'on' : ''} onClick={() => { setTxMonth(m); setAll(false) }}>{monthName(m)}</button>)}</div>
            <div className="tablewrap"><table className="tbl tbl--plain tbl--dense"><thead><tr><th>Date</th><th>Bank entry</th><th className="r">Amount</th><th /><th>Type</th></tr></thead><tbody>
              {shown.map((l) => (<motion.tr key={l.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={['owner_or_related_inflow', 'emi_returned', 'owner_or_related_outflow'].includes(l.label) ? 'hl' : ''}><td>{dayName(l.date)}</td><td className="mono">{l.narration}</td><td className={`r ${l.dir === 'credit' ? 'ok' : ''}`}>{l.dir === 'credit' ? '+' : '−'}{rupees(l.amount)}</td><td>→</td><td><LabelChip label={l.label} /></td></motion.tr>))}
            </tbody></table></div>
            {lines.length > 12 && <button className="linkbtn" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${lines.length} lines`}</button>}
          </Card>
        )}
      </div>
      {rd && (
        <div className="grid2 grid2--side2 one">
          <Card title={`Money into the bank by type, last 3 months (total ${lakh(total / 1e5, 1)})`}>
            <StackedBar segments={seg} total={total} />
            <ul className="legendlist">{seg.map((x) => <li key={x.label}><i className={`lab--${x.tone}`} />{x.label} <b>{x.text}</b></li>)}</ul>
          </Card>
        </div>
      )}
      {rd && run?.stage === 'error' && <div className="note note--bad">{run.error}</div>}
    </div>
  )
}

/* ---------- 3 · Analysis (agent 2) ---------- */
function StepAnalysis({ id, result, run, failed, viewEvidence }) {
  const { status } = useApp()
  if (!result) return <RunCta id={id} run={run} />
  if (failed) return <FailedPanel result={result} id={id} />
  const a = result.agent
    return (
    <div className="analysis">
      {result.engine === 'rules' && <div className="ap-banner ap-banner--bad"><b>Quick check only.</b> {result.ai_failures?.length > 1 ? `The main AI and ${result.ai_failures.length - 1 === 1 ? 'the backup AI' : `all ${result.ai_failures.length - 1} backup AIs`} failed` : 'The AI could not give an answer'}, so this result comes from simple checks on the numbers. Run the assessment again later.{result.ai_failures?.length > 0 && <small className="muted" style={{ display: 'block', marginTop: 6 }}>{result.ai_failures.map((f) => `${f.provider}: ${f.error.slice(0, 120)}`).join(' · ')}</small>}</div>}
      {result.backup_used && <div className="ap-banner"><b>Assessed by the backup AI</b> ({result.backup_used.name} · {result.backup_used.model}) because the main AI did not answer{result.backup_used.after?.[0] ? `: ${result.backup_used.after[0].error.slice(0, 100)}` : ''}.</div>}
      <Card className="verdictcard" accent={VERDICTS[a.verdict]?.cls}>
        <div className="verdictcard__l"><span className="small muted">Assessment</span><VerdictChip v={a.verdict} big /></div>
        <div className="verdictcard__m"><h2>{a.headline}</h2></div>
      </Card>
      <div className="analysis__grid">
        <div className="col col--wide">
          <Card title="Which signals matter most" tag="most important first">
            <ol className="signals">{a.key_signals.map((s, i) => (
              <motion.li key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.1 }}>
                <span className={`rank sev--${s.severity}`}>{i + 1}</span>
                <div><b>{s.signal}</b> <span className={`sev sev--${s.severity}`}>{s.severity}</span><p>{s.detail}</p>
                  <div className="ids">{s.evidence_ids.map((e) => <button key={e} className="idlink" onClick={() => viewEvidence(e)}>{e}</button>)}</div></div>
              </motion.li>))}</ol>
          </Card>
          {a.possible_reasons?.length > 0 && <Card title="Possible reasons" tag="hypotheses, not facts"><ul className="reasons">{a.possible_reasons.map((r, i) => <li key={i}><b>{r.reason}</b><div className="ids">{r.evidence_ids.map((e) => <button key={e} className="idlink" onClick={() => viewEvidence(e)}>{e}</button>)}</div></li>)}</ul></Card>}
          {(a.reassuring_factors?.length > 0 || a.data_gaps?.length > 0) && (
            <div className="grid2 tight">
              {a.reassuring_factors?.length > 0 && <Card title="Looks healthy"><ul className="ticks">{a.reassuring_factors.map((x, i) => <li key={i}>{x}</li>)}</ul></Card>}
              {a.data_gaps?.length > 0 && <Card title="Data gaps"><ul className="crosses">{a.data_gaps.map((x, i) => <li key={i}>{x}</li>)}</ul></Card>}
            </div>
          )}
          <Card title="In plain words"><blockquote className="explain">“{a.explanation}”</blockquote></Card>
        </div>
      </div>
    </div>
  )
}

/* ---------- 4 · Report ---------- */
function StepReport({ id, result, run, failed }) {
  const [copied, setCopied] = useState(false)
  const [video, setVideo] = useState(false)
  if (!result) return <RunCta id={id} run={run} />
  if (failed) return <FailedPanel result={result} id={id} />
  const a = result.agent, f = result.facts || {}, w = f.windows?.full_12_months || {}, l3 = f.windows?.last_3_months || {}, t = f.trends || {}
  const bullets = [
    `GST sales (GSTR-1) over 12 months: ${lakh(w.gstr1_taxable_lakh)}; bank credits in the same months: ${lakh(w.bank_credits_in_months_with_gstr1_lakh)} (${w.bank_credits_vs_gstr1_pct}%)`,
    `Customer-type credits: ${lakh(w.sales_like_credits_lakh)}; owner, related-party or other inflows: ${lakh(w.non_sales_credits_lakh)}`,
    `GSTR-3B returns: ${w.gstr3b_late_filings} filed late, ${w.gstr3b_not_filed} not filed. In the last 3 months GSTR-3B was ${l3.gstr3b_below_gstr1_pct ?? 0}% below GSTR-1`,
    `Loan instalments returned unpaid: ${w.emi_returned_count}`,
    `Credit score ${t.cibil_score_first} → ${t.cibil_score_last}; bank balance ${lakh(t.opening_balance_lakh)} → ${lakh(t.closing_balance_lakh)}`,
  ]
  const text = `Loan monitoring report: ${result.borrower.name} (${id})\nAssessment: ${a.verdict}\n${a.headline}\n\n${a.explanation}\n\nSignals:\n${a.key_signals.map((s, i) => `${i + 1}. ${s.signal}: ${s.detail}`).join('\n')}\n\nFigures:\n${bullets.map((x) => '- ' + x).join('\n')}`
  return (
    <div className="reportwrap">
      <div className="bv-launch noprint">
        <button className="bv-launch__play" onClick={() => setVideo(true)} aria-label="Play the video explanation">▶</button>
        <div><b>Watch why {result.borrower.name} is rated {a.verdict}</b><span>A short narrated video made from this assessment and its evidence · about {Math.round(buildScenes(result).total / 5) * 5} seconds</span></div>
      </div>
      <AnimatePresence>{video && <Suspense fallback={null}><BorrowerVideo result={result} onClose={() => setVideo(false)} /></Suspense>}</AnimatePresence>
      <Card className="report" accent={VERDICTS[a.verdict]?.cls}>
        <header className="report__head"><div><h2>Loan monitoring report: {result.borrower.name} ({id})</h2><small className="muted">NBFC credit team · December 2026 · Ready to print or file</small></div><VerdictChip v={a.verdict} big /></header>
        <h4>1. In one line</h4><p className="lead">{a.headline}</p>
        <h4>2. What was assessed</h4><p>{a.explanation}</p>
        <ul className="plain">{a.key_signals.map((s, i) => <li key={i}><b>{s.signal}.</b> {s.detail}</li>)}</ul>
        <h4>3. Figures</h4>
        <ul className="plain">{bullets.map((x, i) => <li key={i}>{x}</li>)}</ul>
        <h4>4. Decision</h4><p className="small muted">To be recorded by the analyst. This report never recommends an action on the loan.</p>
        <div className="btnrow noprint"><button className="btn btn--gold btn--sm" onClick={() => go(`borrowers/${id}/decide`)}>Go to Decide →</button><button className="btn btn--ghost btn--sm" onClick={() => window.print()}>Download PDF</button><button className="btn btn--ghost btn--sm" onClick={() => { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800) }}>{copied ? 'Copied ✓' : 'Copy summary'}</button></div>
      </Card>
    </div>
  )
}

/* ---------- 5 · Evidence ---------- */
function StepEvidence({ id, result, run, cited, focus, viewMonth }) {
  const [onlyCited, setOnlyCited] = useState(true)
  const rows = result?.evidence || []
  const labelOf = (e) => (e.kind === 'bank_line' ? result.reader?.lines?.find((l) => l.id === e.id)?.label : null)
  const list = onlyCited && cited.size ? rows.filter((e) => cited.has(e.id)) : rows
  useEffect(() => { if (focus) { setOnlyCited(false); setTimeout(() => document.getElementById('ev-' + focus)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350) } }, [focus])
  if (!result) return <RunCta id={id} run={run} />
  return (
    <div>
      <div className="evhead"><p className="muted">The original records behind every number. Each one has an ID, so every statement can be traced to its source.</p>
        {cited.size > 0 && <label className="toggle"><input type="checkbox" checked={onlyCited} onChange={(e) => setOnlyCited(e.target.checked)} /> Only evidence behind the assessment ({cited.size})</label>}</div>
      <Card><div className="tablewrap"><table className="tbl tbl--plain tbl--dense"><thead><tr><th>Evidence ID</th><th>Source</th><th>Month</th><th>What it says</th><th>Type</th><th>Used for</th></tr></thead><tbody>
        {list.map((e) => (<tr key={e.id} id={'ev-' + e.id} className={focus === e.id ? 'hl hl--focus' : ''}><td className="mono">{e.kind === 'bank_month' ? <button className="idlink" onClick={() => viewMonth(e.month)}>{e.id}</button> : e.id}</td><td>{e.source}</td><td>{monthName(e.month)}</td><td>{e.text}</td><td>{labelOf(e) ? <LabelChip label={labelOf(e)} /> : '–'}</td><td>{(cited.get(e.id) || []).join(' · ') || '–'}</td></tr>))}
      </tbody></table></div></Card>
    </div>
  )
}

/* ---------- 6 · Decide ---------- */
function StepDecide({ id, b, result, decisions: mine }) {
  const { role, refresh } = useApp()
  const readOnly = role === 'auditor'
  const [choice, setChoice] = useState(null)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState(null)
  const a = result?.agent
  const save = async () => {
    setSaving(true); setErr(null)
    try { await api.decide({ borrower_id: id, choice, note }); setChoice(null); setNote(''); await refresh() } catch (e) { setErr(e.message) }
    setSaving(false)
  }
  return (
    <div className="grid2 grid2--decide grid2--one">
      <div className="col">
        {readOnly ? <Card title="Read only"><p>You are signed in as an <b>auditor</b>. You can read every assessment and every saved decision, but only analysts and admins can record a decision.</p></Card> : <Card title="What do you want to do?" tag="Your decision">
          <div className="choices">{DECISIONS.map((d) => (
            <label key={d.key} className={`choice ${choice === d.key ? 'on' : ''}`}><input type="radio" name="d" checked={choice === d.key} onChange={() => setChoice(d.key)} /><span className="dot" /><span><b>{d.title}</b><small>{d.desc}</small></span></label>))}
          </div>
          <label className="notefield">Short note (required): why you chose this<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: balance has fallen sharply for months; will review next month." /></label>
          {err && <div className="note note--bad">{err}</div>}
          <div className="btnrow"><button className="btn btn--gold" disabled={!choice || !note.trim() || saving} onClick={save}>{saving ? 'Saving…' : 'Save decision'}</button><button className="btn btn--ghost" onClick={() => { setChoice(null); setNote('') }}>Cancel</button></div>
        </Card>}
        {mine.length > 0 && <Card title="Saved for this borrower"><ul className="history">{[...mine].reverse().map((d) => <li key={d.id}><b>{decisionText(d.choice)}</b><span>{d.by} · {new Date(d.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span><p>{d.note}</p></li>)}</ul></Card>}
      </div>
    </div>
  )
}
