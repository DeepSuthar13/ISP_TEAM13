import { Component } from 'react'

// If one screen breaks, show what happened and a way back, instead of a blank page.
export class Safe extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  componentDidCatch(error, info) { console.error('LoanGuard screen error:', error, info?.componentStack) }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="ap-banner ap-banner--bad" role="alert">
        <b>This screen could not be shown.</b> {String(this.state.error?.message || this.state.error)}
        <div className="btnrow" style={{ marginTop: 10 }}>
          <button className="btn btn--gold btn--sm" onClick={() => this.setState({ error: null })}>Try again</button>
          <button className="btn btn--ghost btn--sm" onClick={() => location.reload()}>Reload the page</button>
        </div>
      </div>
    )
  }
}

// A real AI answer (or an older saved one) can leave out optional parts. Fill them in so the screens never trip over them.
const arr = (x) => (Array.isArray(x) ? x : [])
export function tidy(r) {
  if (!r || typeof r !== 'object') return r
  const out = { ...r, evidence: arr(r.evidence) }
  if (r.reader) out.reader = { ...r.reader, lines: arr(r.reader.lines) }
  if (r.status === 'ok' && !r.agent) out.status = 'analysis_failed'
  if (r.agent) {
    const a = r.agent
    out.agent = {
      ...a,
      verdict: a.verdict || 'insufficient data',
      headline: a.headline || '',
      explanation: typeof a.explanation === 'string' ? a.explanation : '',
      key_signals: arr(a.key_signals).map((s) => ({ ...s, signal: s?.signal || '', detail: s?.detail || '', severity: s?.severity || 'medium', evidence_ids: arr(s?.evidence_ids) })),
      possible_reasons: arr(a.possible_reasons).map((x) => ({ ...x, reason: x?.reason || '', evidence_ids: arr(x?.evidence_ids) })),
      reassuring_factors: arr(a.reassuring_factors),
      data_gaps: arr(a.data_gaps),
    }
  }
  return out
}
