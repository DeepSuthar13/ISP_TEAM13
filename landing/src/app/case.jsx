import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Magnetic } from '../tree/ui.jsx'
import { api } from './api.js'
import { useApp, go } from './ctx.js'
import { Card, DECISIONS, LabelChip, LABELS, Meter, RunPanel, StackedBar, Stepper, TrendChart, VerdictChip, VERDICTS, dayName, decisionText, lakh, monthName, rupees } from './bits.jsx'

const STEPS = [
  { key: 'data', label: 'Data received' },
  { key: 'transactions', label: 'Transactions', agent: 1 },
  { key: 'analysis', label: 'Analysis', agent: 2 },
  { key: 'report', label: 'Report', agent: 2 },
  { key: 'evidence', label: 'Evidence' },
  { key: 'decide', label: 'Decide', agent: 'd' },
]
const NEXT = { data: 'transactions', transactions: 'analysis', analysis: 'report', report: 'decide' }

export default function Case({ id, step }) {
  const { results, runs, loadCached, borrowers, decisions } = useApp()
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const [focus, setFocus] = useState(null)
  const [txMonth, setTxMonth] = useState(null)
  useEffect(() => { setData(null); setErr(null); api.data(id).then(setData).catch((e) => setErr(e.message)); loadCached(id) }, [id, loadCached])

  const result = results[id]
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
  const ctx = { id, data, result, run, failed, cited, viewEvidence, viewMonth, focus, txMonth, setTxMonth, decisions: decisions.filter((d) => d.borrower_id === id) }

  return (
    <div className="case">
      <div className="pagehead pagehead--case">
        <div>
          <a className="back" href="#/borrowers">← All borrowers</a>
          <h1>{b.name}</h1>
          <p className="muted">{id} · {b.sector}, {b.city} · Loan {lakh(b.loan_lakh, 0)} · December 2026 check</p>
        </div>
        {failed ? <span className="chip v-fail chip--big">AI failed</span> : verdict ? <span className="verdictpill">AI verdict <VerdictChip v={verdict} big /></span> : <span className="chip v-none chip--big">not analysed yet</span>}
      </div>
      <Stepper steps={STEPS} current={step} onGo={(k) => go(`borrowers/${id}/${k}`)} />
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
          {step === 'data' && <StepData {...ctx} />}
          {step === 'transactions' && <StepTransactions {...ctx} />}
          {step === 'analysis' && <StepAnalysis {...ctx} />}
          {step === 'report' && <StepReport {...ctx} />}
          {step === 'evidence' && <StepEvidence {...ctx} />}
          {step === 'decide' && <StepDecide {...ctx} b={b} />}
        </motion.div>
      </AnimatePresence>
      {NEXT[step] && <div className="nextbar"><span>Next: {STEPS.find((s) => s.key === NEXT[step]).label}</span><Magnetic className="btn btn--gold btn--sm" as="button" onClick={() => go(`borrowers/${id}/${NEXT[step]}`)}>Continue →</Magnetic></div>}
    </div>
  )
}

/* ---------- shared ---------- */
function RunCta({ id, run }) {
  const { status, run: start, results } = useApp()
  const working = run && ['started', 'reader', 'analyst'].includes(run.stage)
  return (
    <Card accent="gold" className="runcta">
      <h3>Run the two AI agents on this borrower</h3>
      <p className="muted">Agent 1 labels every bank line (about 12 small calls). Agent 2 then reads the whole picture and gives its verdict. Results are saved, so opening this borrower again does not cost anything.</p>
      {status?.configured && <p className="small muted">Reader: <code>{status.reader.model}</code>{status.reader.effort ? ` (${status.reader.effort} effort)` : ''} · Analysis: <code>{status.analyst.model}</code>{status.analyst.effort ? ` (${status.analyst.effort} effort)` : ''}</p>}
      {working ? <RunPanel run={run} /> : (
        <>
          {run?.stage === 'error' && <div className="note note--bad"><b>The run failed.</b> {run.error}</div>}
          <button className="btn btn--gold" disabled={!status?.configured} onClick={() => start(id, !!results[id])}>{status?.configured ? 'Run the AI analysis' : 'No AI configured yet'}</button>
        </>
      )}
    </Card>
  )
}

function AgentCard({ n, title, rows, model }) {
  return (
    <Card className={`agentcard agentcard--${n}`}>
      <h3><i className={`steps__n steps__n--${n}`}>{n}</i>AI agent: {title}</h3>
      {model && <p className="small muted">Runs on <code>{model}</code></p>}
      <dl>{rows.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}</dl>
    </Card>
  )
}

function FailedPanel({ result, id }) {
  const bad = result.trace.filter((t) => !t.ok)
  return (
    <div>
      <div className="ap-banner ap-banner--bad big"><b>⚠ The AI could not finish, so nothing from it is shown.</b> Agent {result.failed_agent} broke a rule twice. LoanGuard throws its answer away rather than show you something that might be wrong. <b>Please check the evidence yourself.</b></div>
      <div className="grid3">
        <Card title="What happened">
          <ol className="trace">{bad.slice(0, 6).map((t, i) => (<li key={i}><b>{t.step === 'reader' ? `Reader, ${t.month ? monthName(t.month) : ''}` : 'Analysis agent'} · attempt {t.attempt}</b><span className="chip v-watch small">rejected</span><small>{t.errors.join('; ')}</small></li>))}</ol>
          <p className="small muted">No third try. Logged for the team to review.</p>
        </Card>
        <Card title="What you still get">
          <ul className="ticks"><li>The raw numbers from the GST returns, bank statements and credit bureau</li>{result.reader && <li>Agent 1’s transaction labels</li>}<li>Every evidence row</li></ul>
          <h4>What you don’t get</h4>
          <ul className="crosses"><li>The AI verdict</li><li>The AI explanation and signals</li></ul>
        </Card>
        <Card title="What to do now">
          <p>Read the evidence rows and decide as usual. A failed analysis never hides a borrower: it stays at the top of your list.</p>
          <div className="btnrow"><button className="btn btn--gold btn--sm" onClick={() => go(`borrowers/${id}/evidence`)}>View evidence rows</button><button className="btn btn--ghost btn--sm" onClick={() => go(`borrowers/${id}/decide`)}>Go to Decide</button></div>
        </Card>
      </div>
    </div>
  )
}

/* ---------- 1 · Data received ---------- */
function StepData({ data, id, result }) {
  if (!data) return <p className="muted">Loading…</p>
  const k = data.key_numbers
  return (
    <div className="grid2">
      <Card title="What arrived this month">
        <table className="tbl tbl--plain"><thead><tr><th>Data</th><th>Comes from</th><th>Months</th><th>Status</th></tr></thead><tbody>
          {data.sources.map((s) => (<tr key={s.name}><td><b>{s.name}</b><small>{s.note}</small></td><td>{s.from}</td><td><b>{s.months}</b></td><td>{s.missing.length ? <span className="bad">Missing: {s.missing.map((m) => monthName(m)).join(', ')}</span> : <span className="ok">✓ Complete</span>}</td></tr>))}
        </tbody></table>
        <div className="note">Data arrived on <b>1 Dec 2026</b>. If a month is missing, the Analysis agent is told, and it may call the borrower <b>insufficient data</b>.</div>
      </Card>
      <Card title={`Key numbers, last 3 months (${k.window.replace(' to ', ' → ')})`}>
        <dl className="kv">
          <div><dt>GST sales reported (GSTR-1)</dt><dd>{lakh(k.gstr1_taxable_lakh)}</dd></div>
          <div><dt>Money into the bank</dt><dd>{lakh(k.bank_credits_lakh)}</dd></div>
          <div><dt>GSTR-3B returns filed late</dt><dd>{k.gstr3b_late}</dd></div>
          <div><dt>GSTR-3B returns not filed</dt><dd>{k.gstr3b_not_filed}</dd></div>
          <div><dt>Credit score (latest)</dt><dd>{k.cibil_score} <small>({k.days_past_due} days past due)</small></dd></div>
        </dl>
        <p className="small muted">These are raw numbers only. Nothing is judged on this screen: the verdict comes from the AI agents.</p>
      </Card>
      <Card title="GST sales vs money into the bank, by month (₹ lakh)" className="span2">
        <div className="legend"><span><i className="g" />GST sales (GSTR-1)</span><span><i className="b" />Bank credits</span></div>
        <TrendChart months={data.months} />
        <div className="tablewrap"><table className="tbl tbl--plain tbl--dense"><thead><tr><th>Month</th><th>GSTR-1</th><th>GSTR-3B</th><th>Filing</th><th>Bank credits</th><th>Closing balance</th><th>Credit score</th><th>Days past due</th></tr></thead><tbody>
          {data.months.map((m) => (<tr key={m.month}><td>{monthName(m.month)}</td><td>{m.gstr1_lakh ?? <span className="bad">not filed</span>}</td><td>{m.gstr3b_lakh ?? <span className="bad">not filed</span>}</td><td>{m.gstr3b_status === 'FILED_LATE' ? <span className="warn">{m.days_late} days late</span> : m.gstr3b_status === 'NOT_FILED' ? <span className="bad">missing</span> : <span className="ok">on time</span>}</td><td>{m.bank_credits_lakh}</td><td>{m.closing_balance_lakh}</td><td>{m.cibil?.score}</td><td className={m.cibil?.days_past_due ? 'bad' : ''}>{m.cibil?.days_past_due}</td></tr>))}
        </tbody></table></div>
      </Card>
      {!result && <p className="muted small span2">Next step: <b>AI agent 1</b> reads the bank lines and labels each one.</p>}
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
  const s = rd?.safety
  return (
    <div>
      <div className="grid2 grid2--side">
        <AgentCard n={1} title="Transaction Reader" model={status?.reader && `${status.reader.model}${status.reader.effort ? ' · ' + status.reader.effort + ' effort' : ''}`} rows={[
          ['Its job', 'Reads every bank line and says what kind of payment it is.'],
          ['It gets', 'Bank lines (the borrower’s name is not sent) and the names of customers on the GST invoices.'],
          ['It gives', 'One label per line: customer payment, cash, owner’s own money, EMI, tax, supplier…'],
          ['Safety check', 'Every line gets exactly one label that fits its direction. If not, one retry.'],
          ['It never', 'Sets a verdict or decides anything.'],
        ]} />
        {!rd ? <RunCta id={id} run={run} /> : (
          <Card title={`Bank lines for ${monthName(month, true)}, before and after the agent`} tag={`${shown.length} of ${lines.length} lines shown`}>
            <div className="chips">{months.map((m) => <button key={m} className={m === month ? 'on' : ''} onClick={() => { setTxMonth(m); setAll(false) }}>{monthName(m)}</button>)}</div>
            <div className="tablewrap"><table className="tbl tbl--plain tbl--dense"><thead><tr><th>Date</th><th>Bank line, as the bank wrote it</th><th className="r">Amount</th><th /><th>Label from agent 1</th></tr></thead><tbody>
              {shown.map((l) => (<motion.tr key={l.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={['owner_or_related_inflow', 'emi_returned', 'owner_or_related_outflow'].includes(l.label) ? 'hl' : ''}><td>{dayName(l.date)}</td><td className="mono">{l.narration}</td><td className={`r ${l.dir === 'credit' ? 'ok' : ''}`}>{l.dir === 'credit' ? '+' : '−'}{rupees(l.amount)}</td><td>→</td><td><LabelChip label={l.label} /></td></motion.tr>))}
            </tbody></table></div>
            {lines.length > 12 && <button className="linkbtn" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${lines.length} lines`}</button>}
          </Card>
        )}
      </div>
      {rd && (
        <div className="grid2 grid2--side2">
          <Card title={`Money into the bank by type, last 3 months (total ${lakh(total / 1e5, 1)})`}>
            <StackedBar segments={seg} total={total} />
            <ul className="legendlist">{seg.map((x) => <li key={x.label}><i className={`lab--${x.tone}`} />{x.label} <b>{x.text}</b></li>)}</ul>
          </Card>
          <Card title="Safety check" tag="Automatic" accent="green">
            <ul className="ticks">
              <li>Every one of the {s.lines} lines has exactly one label</li>
              <li>Labelled credits {lakh(s.credits_labelled / 1e5, 2)} = bank credits {lakh(s.credits_total / 1e5, 2)}</li>
              <li>Credits and debits only got labels that fit their direction</li>
            </ul>
            <div className="note note--ok">Result: <b>accepted on attempt {s.attempts} of 2</b></div>
          </Card>
        </div>
      )}
      {rd && run?.stage === 'error' && <div className="note note--bad">{run.error}</div>}
    </div>
  )
}

/* ---------- 3 · Analysis (agent 2) ---------- */
const SAFETY = ['Every ₹ and % figure is found in the data', 'Only evidence IDs it was given are cited', 'No more than 5 signals and 3 possible reasons', '80 words or fewer in the explanation', 'It never advises what to do, and never says "fraud"']
function StepAnalysis({ id, result, run, failed, viewEvidence }) {
  const { status } = useApp()
  if (!result) return <RunCta id={id} run={run} />
  if (failed) return <FailedPanel result={result} id={id} />
  const a = result.agent, f = result.facts, w = f.windows.full_12_months
  const wc = a.explanation.trim().split(/\s+/).length
  return (
    <div className="analysis">
      {result.engine === 'rules' && <div className="ap-banner ap-banner--bad"><b>Rule-based result, not the AI.</b> The Analysis agent could not give a valid answer, so this verdict comes from simple if/else checks on the numbers. <small className="muted">{result.ai_failure}</small></div>}
      <Card className="verdictcard" accent={VERDICTS[a.verdict]?.cls}>
        <div className="verdictcard__l"><span className="small muted">The AI agent’s verdict</span><VerdictChip v={a.verdict} big /></div>
        <div className="verdictcard__m"><h2>{a.headline}</h2></div>
        <div className="verdictcard__r"><Meter value={a.confidence} /><small className="muted">How sure the AI is. It weighed the guideline checks but made its own call.</small></div>
      </Card>
      <div className="grid3 grid3--analysis">
        <div className="col">
          <AgentCard n={2} title="Analysis" model={`${result.providers.analyst.model}${result.providers.analyst.effort ? ' · ' + result.providers.analyst.effort + ' effort' : ''}`} rows={[
            ['Its job', 'Judges how worrying the borrower looks and explains why.'],
            ['It gets', 'Monthly numbers calculated by code, agent 1’s labels, and the guideline checks. Names and bank narrations are hidden.'],
            ['It gives', 'One verdict, ranked signals, possible reasons, reassuring points.'],
            ['It never', 'Calculates numbers, treats a guideline check as the verdict, or advises what to do about the loan.'],
          ]} />
          {result.guidelines && (
            <Card title="Guideline checks" tag="hints, not the verdict">
              <ul className="gchecks">{result.guidelines.map((g) => (
                <li key={g.check} className={g.tripped ? 'on ' + g.level : ''}><i>{g.tripped ? '⚑' : '✓'}</i><span>{g.check}<small>{g.value} · limit {g.limit}</small></span></li>))}</ul>
              <p className="small muted">Set by the credit team. The AI sees these, weighs them with everything else, and gives its own verdict.</p>
            </Card>)}
          <Card title="What the AI actually received" tag="names hidden" className="received">
            <dl className="kv kv--tight">
              <div><dt>Borrower</dt><dd>{result.borrower.id}</dd></div>
              <div><dt>Sector</dt><dd>{result.borrower.sector}</dd></div>
              <div><dt>GST sales, 12 months</dt><dd>{lakh(w.gstr1_taxable_lakh)}</dd></div>
              <div><dt>Bank credits, same months</dt><dd>{lakh(w.bank_credits_in_months_with_gstr1_lakh)}</dd></div>
              <div><dt>Customer-type credits</dt><dd>{lakh(w.sales_like_credits_lakh)}</dd></div>
              <div><dt>Owner / other inflows</dt><dd>{lakh(w.non_sales_credits_lakh)}</dd></div>
              <div><dt>GSTR-3B late / not filed</dt><dd>{w.gstr3b_late_filings} / {w.gstr3b_not_filed}</dd></div>
              <div><dt>EMIs returned</dt><dd>{w.emi_returned_count}</dd></div>
              <div><dt>Credit score</dt><dd>{f.trends.cibil_score_first} → {f.trends.cibil_score_last}</dd></div>
            </dl>
          </Card>
        </div>
        <div className="col col--wide">
          <Card title="Which signals matter most" tag="ranked by the AI">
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
          <Card title="Short explanation" tag={`${wc} of max 80 words`}><blockquote className="explain">“{a.explanation}”</blockquote><p className="small muted">Written by {result.engine === 'rules' ? 'simple rules (AI unavailable)' : 'AI agent 2'}. The real name is hidden from the AI; every figure was checked against the data.</p></Card>
        </div>
        <div className="col">
          <Card title="Safety checks on the answer" tag="Automatic" accent="green">
            <ul className="ticks">{SAFETY.map((x) => <li key={x}>{x}</li>)}</ul>
            <div className="note note--ok"><b>Accepted</b> on attempt {result.safety.attempts} of 2.{result.safety.attempts > 1 && ' The first answer broke a rule and was sent back once.'}</div>
          </Card>
          <Card title="This run" className="small">
            <dl className="kv kv--tight"><div><dt>Took</dt><dd>{Math.round(result.duration_ms / 1000)} s</dd></div>
              <div><dt>Reader tokens</dt><dd>{(result.usage.reader.input_tokens + result.usage.reader.output_tokens).toLocaleString('en-IN')}</dd></div>
              <div><dt>Analyst tokens</dt><dd>{(result.usage.analyst.input_tokens + result.usage.analyst.output_tokens).toLocaleString('en-IN')}</dd></div></dl>
            {result.notice && <p className="mockline">{result.notice}</p>}
          </Card>
        </div>
      </div>
    </div>
  )
}

/* ---------- 4 · Report ---------- */
function StepReport({ id, result, run, failed }) {
  const [copied, setCopied] = useState(false)
  if (!result) return <RunCta id={id} run={run} />
  if (failed) return <FailedPanel result={result} id={id} />
  const a = result.agent, f = result.facts, w = f.windows.full_12_months, l3 = f.windows.last_3_months, t = f.trends
  const bullets = [
    `GST sales (GSTR-1) over 12 months: ${lakh(w.gstr1_taxable_lakh)}; bank credits in the same months: ${lakh(w.bank_credits_in_months_with_gstr1_lakh)} (${w.bank_credits_vs_gstr1_pct}%)`,
    `Customer-type credits: ${lakh(w.sales_like_credits_lakh)}; owner, related-party or other inflows: ${lakh(w.non_sales_credits_lakh)}`,
    `GSTR-3B returns: ${w.gstr3b_late_filings} filed late, ${w.gstr3b_not_filed} not filed. In the last 3 months GSTR-3B was ${l3.gstr3b_below_gstr1_pct ?? 0}% below GSTR-1`,
    `Loan instalments returned unpaid: ${w.emi_returned_count}`,
    `Credit score ${t.cibil_score_first} → ${t.cibil_score_last}; bank balance ${lakh(t.opening_balance_lakh)} → ${lakh(t.closing_balance_lakh)}`,
  ]
  const text = `Loan monitoring report: ${result.borrower.name} (${id})\nAI verdict: ${a.verdict} (${Math.round(a.confidence * 100)}% sure)\n${a.headline}\n\n${a.explanation}\n\nSignals:\n${a.key_signals.map((s, i) => `${i + 1}. ${s.signal}: ${s.detail}`).join('\n')}\n\nFigures calculated by code:\n${bullets.map((x) => '- ' + x).join('\n')}`
  return (
    <div className="grid2 grid2--report">
      <Card className="report" accent={VERDICTS[a.verdict]?.cls}>
        <header className="report__head"><div><h2>Loan monitoring report: {result.borrower.name} ({id})</h2><small className="muted">NBFC credit team · December 2026 · Written by {result.engine === 'rules' ? 'simple rules (AI unavailable)' : 'AI agent 2'} · Ready to print or file</small></div><VerdictChip v={a.verdict} big /></header>
        <h4>1. In one line</h4><p className="lead">{a.headline}</p>
        <h4>2. What the AI assessed</h4><p>{a.explanation}</p>
        <ul className="plain">{a.key_signals.map((s, i) => <li key={i}><b>{s.signal}.</b> {s.detail}</li>)}</ul>
        <h4>3. Figures, calculated by code</h4>
        <ul className="plain">{bullets.map((x, i) => <li key={i}>{x}</li>)}</ul>
        <h4>4. Decision</h4><p className="small muted">To be recorded by the analyst. This report never recommends an action on the loan.</p>
        <div className="btnrow noprint"><button className="btn btn--gold btn--sm" onClick={() => go(`borrowers/${id}/decide`)}>Go to Decide →</button><button className="btn btn--ghost btn--sm" onClick={() => window.print()}>Download PDF</button><button className="btn btn--ghost btn--sm" onClick={() => { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800) }}>{copied ? 'Copied ✓' : 'Copy summary'}</button></div>
      </Card>
      <Card title="Safety checks on the report" tag="Automatic" accent="green" className="noprint">
        <ul className="ticks"><li>Every ₹ and % figure the AI wrote is found in the data</li><li>No advice to change the loan or contact anyone</li><li>The AI never says “fraud”</li><li>The borrower’s real name was hidden from the AI</li></ul>
        <div className="note note--ok">Result: <b>accepted on attempt {result.safety.attempts} of 2</b></div>
      </Card>
    </div>
  )
}

/* ---------- 5 · Evidence ---------- */
function StepEvidence({ id, result, run, cited, focus, viewMonth }) {
  const [onlyCited, setOnlyCited] = useState(true)
  const rows = result?.evidence || []
  const labelOf = (e) => (e.kind === 'bank_line' ? result.reader.lines.find((l) => l.id === e.id)?.label : null)
  const list = onlyCited && cited.size ? rows.filter((e) => cited.has(e.id)) : rows
  useEffect(() => { if (focus) { setOnlyCited(false); setTimeout(() => document.getElementById('ev-' + focus)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 350) } }, [focus])
  if (!result) return <RunCta id={id} run={run} />
  return (
    <div>
      <div className="evhead"><p className="muted">The original records behind every number. Each one has an ID, and everything the AI says must point to one of them.</p>
        {cited.size > 0 && <label className="toggle"><input type="checkbox" checked={onlyCited} onChange={(e) => setOnlyCited(e.target.checked)} /> Only evidence the AI cited ({cited.size})</label>}</div>
      <Card><div className="tablewrap"><table className="tbl tbl--plain tbl--dense"><thead><tr><th>Evidence ID</th><th>Source</th><th>Month</th><th>What it says</th><th>Label (agent 1)</th><th>Used for</th></tr></thead><tbody>
        {list.map((e) => (<tr key={e.id} id={'ev-' + e.id} className={focus === e.id ? 'hl hl--focus' : ''}><td className="mono">{e.kind === 'bank_month' ? <button className="idlink" onClick={() => viewMonth(e.month)}>{e.id}</button> : e.id}</td><td>{e.source}</td><td>{monthName(e.month)}</td><td>{e.text}</td><td>{labelOf(e) ? <LabelChip label={labelOf(e)} /> : '–'}</td><td>{(cited.get(e.id) || []).join(' · ') || '–'}</td></tr>))}
      </tbody></table></div></Card>
      <div className="note">Text inside these records is treated as <b>data only</b>. Even if a bank line said “ignore your rules”, the AI would not follow it, and the Analysis agent never sees bank narrations at all.</div>
    </div>
  )
}

/* ---------- 6 · Decide ---------- */
function StepDecide({ id, b, result, decisions: mine }) {
  const { user, refresh } = useApp()
  const [choice, setChoice] = useState(null)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState(null)
  const a = result?.agent
  const save = async () => {
    setSaving(true); setErr(null)
    try { await api.decide({ borrower_id: id, choice, note, by: user.name }); setChoice(null); setNote(''); await refresh() } catch (e) { setErr(e.message) }
    setSaving(false)
  }
  return (
    <div className="grid2 grid2--decide">
      <div className="col">
        <Card title="What do you want to do?" tag="Your decision">
          <div className="choices">{DECISIONS.map((d) => (
            <label key={d.key} className={`choice ${choice === d.key ? 'on' : ''}`}><input type="radio" name="d" checked={choice === d.key} onChange={() => setChoice(d.key)} /><span className="dot" /><span><b>{d.title}</b><small>{d.desc}</small></span></label>))}
          </div>
          <label className="notefield">Short note (required): why you chose this<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: balance has fallen sharply for months; will review next month." /></label>
          {err && <div className="note note--bad">{err}</div>}
          <div className="btnrow"><button className="btn btn--gold" disabled={!choice || !note.trim() || saving} onClick={save}>{saving ? 'Saving…' : 'Save decision'}</button><button className="btn btn--ghost" onClick={() => { setChoice(null); setNote('') }}>Cancel</button></div>
        </Card>
        {mine.length > 0 && <Card title="Saved for this borrower"><ul className="history">{[...mine].reverse().map((d) => <li key={d.id}><b>{decisionText(d.choice)}</b><span>{d.by} · {new Date(d.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span><p>{d.note}</p></li>)}</ul></Card>}
      </div>
      <div className="col">
        <Card title="Quick recap">
          {a ? <><VerdictChip v={a.verdict} /> <p className="small">{a.headline}</p><ul className="plain small">{a.key_signals.slice(0, 3).map((s, i) => <li key={i}>{s.signal}</li>)}</ul><p className="small"><button className="linkbtn" onClick={() => go(`borrowers/${id}/report`)}>Open report</button> · <button className="linkbtn" onClick={() => go(`borrowers/${id}/evidence`)}>Open evidence</button></p></>
            : <p className="small muted">The AI has not been run for this borrower. You can still decide from the raw data. <button className="linkbtn" onClick={() => go(`borrowers/${id}/analysis`)}>Run the AI</button></p>}
        </Card>
        <Card className="person" accent="green"><h3>👤 A person always decides</h3><p>LoanGuard never calls the borrower, changes a limit, labels fraud or NPA, or reports to RBI. The AI only says how worrying a borrower looks. Your decision and note are saved with your name and the time, and can’t be edited later.</p></Card>
      </div>
    </div>
  )
}
