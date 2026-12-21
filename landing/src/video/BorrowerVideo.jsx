import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { buildScenes, iconFor, TONE } from './scenes.js'
import { RUPEE_D } from '../brand/rupee.js'
import './video.css'

const MascotPane = lazy(() => import('./MascotPane.jsx'))
const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window
const pickVoice = () => { const v = speechSynthesis.getVoices(); return v.find((x) => /en-IN/i.test(x.lang)) || v.find((x) => /en-GB/i.test(x.lang)) || v.find((x) => /^en/i.test(x.lang)) || null }
const sp = { type: 'spring', stiffness: 170, damping: 18 }

/* ---------- scene visuals ---------- */
function Intro({ s, verdict, tone }) {
  const b = s.b || {}
  return (
    <div className="bv-intro">
      <motion.p className="bv-kicker" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>Borrower explained</motion.p>
      <motion.h2 className="bv-name" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, ...sp }}>{b.name}</motion.h2>
      <motion.p className="bv-meta" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>{[b.sector, b.city, b.loan_lakh != null && `Loan ₹${b.loan_lakh} lakh`].filter(Boolean).join(' · ')}</motion.p>
      <motion.div className="bv-stamp" style={{ color: tone.c, borderColor: tone.c }} initial={{ opacity: 0, scale: 3, rotate: -30 }} animate={{ opacity: 1, scale: 1, rotate: -8 }} transition={{ delay: 0.9, type: 'spring', stiffness: 260, damping: 14 }}>{verdict}</motion.div>
      <motion.p className="bv-headline" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.5 }}>{s.headline}</motion.p>
    </div>
  )
}

function Chart({ s }) {
  const ms = s.months, max = Math.max(1, ...ms.flatMap((m) => [m.g || 0, m.c || 0]))
  const W = 560, H = 230, bw = W / ms.length
  return (
    <div className="bv-chart">
      <h3>GST sales vs money reaching the bank</h3>
      <svg viewBox={`0 0 ${W} ${H + 30}`} className="bv-svg">
        {[0.25, 0.5, 0.75, 1].map((k) => <line key={k} x1="0" x2={W} y1={H - H * k} y2={H - H * k} stroke="#0b2a4a" strokeOpacity=".07" />)}
        {ms.map((m, i) => {
          const gh = ((m.g || 0) / max) * H, ch = ((m.c || 0) / max) * H, x = i * bw
          return (
            <g key={m.m}>
              <motion.rect x={x + bw * 0.12} width={bw * 0.36} rx="4" fill="#0ca5a0" initial={{ y: H, height: 0 }} animate={{ y: H - gh, height: gh }} transition={{ delay: 0.3 + i * 0.12, ...sp }} />
              <motion.rect x={x + bw * 0.52} width={bw * 0.36} rx="4" fill="#4dabf7" initial={{ y: H, height: 0 }} animate={{ y: H - ch, height: ch }} transition={{ delay: 0.4 + i * 0.12, ...sp }} />
              <text x={x + bw / 2} y={H + 20} textAnchor="middle" fontSize="11" fill="#5b6b7c">{new Date(m.m + '-15').toLocaleString('en-IN', { month: 'short' })}</text>
            </g>
          )
        })}
      </svg>
      <div className="bv-legend"><span><i style={{ background: '#0ca5a0' }} />GST sales (GSTR-1)</span><span><i style={{ background: '#4dabf7' }} />Bank credits</span>
        {s.pct != null && <motion.b className="bv-callout" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 2.2, ...sp }}>Bank credits = {s.pct}% of sales</motion.b>}</div>
    </div>
  )
}

function Signal({ s, n }) {
  const sev = s.s.severity || 'medium'
  return (
    <div className="bv-signal">
      <motion.div className="bv-signal__n" initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={sp}>{s.i + 1}<small>/{n}</small></motion.div>
      <motion.div className="bv-signal__icon" initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15, type: 'spring', stiffness: 300, damping: 12 }}>{iconFor(s.s.signal + ' ' + s.s.detail)}</motion.div>
      <motion.span className={`bv-sev bv-sev--${sev}`} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 }}>{sev} severity</motion.span>
      <motion.h3 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, ...sp }}>{s.s.signal}</motion.h3>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>{s.s.detail}</motion.p>
      {s.s.evidence_ids?.length > 0 && (
        <div className="bv-ids"><span>Evidence</span>{s.s.evidence_ids.slice(0, 5).map((e, i) => <motion.code key={e} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.3 + i * 0.12 }}>{e}</motion.code>)}</div>
      )}
    </div>
  )
}

function Gauge({ from, to }) {
  const ang = (v) => -90 + ((Math.min(900, Math.max(300, v)) - 300) / 600) * 180
  return (
    <svg viewBox="0 0 220 130" className="bv-gauge">
      <defs><linearGradient id="bvg" x1="0" x2="1"><stop offset="0" stopColor="#e8590c" /><stop offset=".5" stopColor="#f5b83d" /><stop offset="1" stopColor="#12b886" /></linearGradient></defs>
      <path d="M20 115 A90 90 0 0 1 200 115" fill="none" stroke="url(#bvg)" strokeWidth="16" strokeLinecap="round" />
      <motion.g style={{ originX: '110px', originY: '115px' }} initial={{ rotate: ang(from) }} animate={{ rotate: ang(to) }} transition={{ delay: 0.8, duration: 2, ease: [0.3, 0, 0.2, 1] }}>
        <line x1="110" y1="115" x2="110" y2="38" stroke="#0b2a4a" strokeWidth="5" strokeLinecap="round" />
      </motion.g>
      <circle cx="110" cy="115" r="9" fill="#0b2a4a" />
    </svg>
  )
}

function Trend({ s }) {
  const t = s.tr, max = Math.max(t.opening_balance_lakh || 0, t.closing_balance_lakh || 0, 0.01)
  return (
    <div className="bv-trend">
      {s.hasScore && (
        <motion.div className="bv-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={sp}>
          <h4>Credit score</h4><Gauge from={t.cibil_score_first} to={t.cibil_score_last} />
          <p className="bv-big">{t.cibil_score_first} <span>→</span> <b style={{ color: t.cibil_score_last < t.cibil_score_first ? '#e8590c' : '#12b886' }}>{t.cibil_score_last}</b></p>
        </motion.div>
      )}
      {s.hasBal && (
        <motion.div className="bv-panel" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2, ...sp }}>
          <h4>Bank balance</h4>
          <div className="bv-bal">
            {[['Start', t.opening_balance_lakh, '#4dabf7'], ['Now', t.closing_balance_lakh, t.closing_balance_lakh < t.opening_balance_lakh ? '#e8590c' : '#12b886']].map(([k, v, c], i) => (
              <div key={k}><motion.i style={{ background: c }} initial={{ height: 0 }} animate={{ height: `${Math.max(3, (Math.max(0, v) / max) * 100)}%` }} transition={{ delay: 0.6 + i * 0.5, ...sp }} /><span>{k}<b>₹{v} L</b></span></div>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  )
}

const List = ({ s, good }) => (
  <div className="bv-list">
    <h3>{good ? 'On the positive side' : 'What is missing'}</h3>
    <ul>{s.items.map((x, i) => <motion.li key={i} className={good ? 'ok' : 'gap'} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.35, ...sp }}>{x}</motion.li>)}</ul>
  </div>
)

function Close() {
  return (
    <div className="bv-close">
      <motion.h2 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={sp}>LoanGuard assesses. <em>You decide.</em></motion.h2>
      <div className="bv-actions">{['Dismiss', 'Watch-list', 'Call borrower', 'Escalate'].map((k, i) => <motion.span key={k} initial={{ opacity: 0, scale: 0.5, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ delay: 0.5 + i * 0.15, ...sp }}>{k}</motion.span>)}</div>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }}>Every number in this video links to its source in the Evidence tab.</motion.p>
    </div>
  )
}

/* ---------- the player ---------- */
export default function BorrowerVideo({ result, onClose }) {
  const a = result.agent, verdict = a.verdict, tone = TONE[verdict] || TONE['insufficient data']
  const { scenes, total } = useMemo(() => buildScenes({ ...result, agent: { ...a } }), [result, a])
  scenes[0].headline = a.headline
  const nSignals = scenes.filter((s) => s.kind === 'signal').length
  const t = useRef(0), last = useRef(-1), mutedRef = useRef(false), box = useRef()
  const shared = useRef({ playing: false, talking: false, kind: 'intro' })
  const [state, setState] = useState('playing')
  const [i, setI] = useState(0)
  const [progress, setProgress] = useState(0)
  const [muted, setMuted] = useState(false)
  mutedRef.current = muted

  const speak = useCallback((k) => {
    if (!hasSpeech) return
    speechSynthesis.cancel(); shared.current.talking = true
    if (mutedRef.current) return
    const u = new SpeechSynthesisUtterance(scenes[k].say)
    const v = pickVoice(); if (v) u.voice = v
    u.lang = v ? v.lang : 'en-IN'; u.rate = 1.05
    u.onend = () => { shared.current.talking = false }
    speechSynthesis.speak(u)
  }, [scenes])
  const hush = () => { if (hasSpeech) speechSynthesis.cancel(); shared.current.talking = false }

  useEffect(() => {
    shared.current.playing = state === 'playing'
    if (state !== 'playing') return
    let raf, prev = performance.now()
    const tick = (now) => {
      const dt = Math.min(0.1, (now - prev) / 1000); prev = now
      t.current = Math.min(total, t.current + dt)
      let k = scenes.findIndex((s) => t.current < s.t0 + s.d); if (k < 0) k = scenes.length - 1
      if (k !== last.current) { last.current = k; setI(k); shared.current.kind = scenes[k].kind; speak(k) }
      setProgress(t.current / total)
      if (t.current >= total) { hush(); setState('done'); return }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [state, scenes, total, speak])
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') close(); if (e.key === ' ') { e.preventDefault(); toggle() } }
    addEventListener('keydown', key); return () => { removeEventListener('keydown', key); hush() }
  })

  const close = () => { hush(); onClose() }
  const toggle = () => { if (state === 'playing') { hush(); setState('paused') } else if (state === 'done') replay(); else { speak(i); setState('playing') } }
  const replay = () => { hush(); t.current = 0; last.current = -1; setI(0); setProgress(0); setState('playing') }
  const seek = (k) => { hush(); t.current = scenes[k].t0 + 0.01; last.current = -1; setState('playing') }
  const toggleMute = () => { const m = !muted; setMuted(m); mutedRef.current = m; if (m) hush(); else if (state === 'playing') speak(i) }
  const full = () => { const el = box.current; if (document.fullscreenElement) document.exitFullscreen(); else el?.requestFullscreen?.() }

  const s = scenes[i]
  return createPortal(
    <motion.div className="bv-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={(e) => e.target === e.currentTarget && close()} role="dialog" aria-label={`Video explanation for ${result.borrower?.name}`}>
      <motion.div className="bv" ref={box} initial={{ scale: 0.92, y: 30 }} animate={{ scale: 1, y: 0 }} transition={sp} style={{ '--tone': tone.c, '--soft': tone.soft }}>
        <header className="bv-top">
          <span className="bv-logo"><svg viewBox="0 0 100 100" width="18" height="18"><path d={RUPEE_D} fill="none" stroke="currentColor" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" /></svg> LoanGuard explains</span>
          <span className="bv-who">{result.borrower?.name} · <b>{verdict}</b></span>
          <button className="bv-x" onClick={close} aria-label="Close video">×</button>
        </header>
        <div className="bv-stage">
          <div className="bv-mascot"><Suspense fallback={null}><MascotPane state={shared} palette={tone.palette} /></Suspense></div>
          <div className="bv-scene">
            <AnimatePresence mode="wait">
              <motion.div key={i} className="bv-sceneinner" initial={{ opacity: 0, x: 60, filter: 'blur(6px)' }} animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, x: -60, filter: 'blur(6px)' }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
                {s.kind === 'intro' && <Intro s={s} verdict={verdict} tone={tone} />}
                {s.kind === 'chart' && <Chart s={s} />}
                {s.kind === 'signal' && <Signal s={s} n={nSignals} />}
                {s.kind === 'trend' && <Trend s={s} />}
                {s.kind === 'good' && <List s={s} good />}
                {s.kind === 'gaps' && <List s={s} />}
                {s.kind === 'close' && <Close />}
              </motion.div>
            </AnimatePresence>
          </div>
          <p className="bv-sub" key={'sub' + i} aria-live="polite">{s.sub}</p>
          {state === 'done' && <button className="bv-replay" onClick={replay}>↻ Watch again</button>}
        </div>
        <div className="bv-bar">
          <button onClick={toggle} aria-label={state === 'playing' ? 'Pause' : 'Play'}>{state === 'playing' ? '❚❚' : '▶'}</button>
          <button onClick={replay} aria-label="Replay from the start">↻</button>
          <div className="bv-track">{scenes.map((sc, k) => (
            <button key={k} style={{ flex: sc.d }} className={k === i ? 'on' : ''} onClick={() => seek(k)} aria-label={`Go to part ${k + 1}`}>
              <i style={{ width: Math.max(0, Math.min(1, (progress * total - sc.t0) / sc.d)) * 100 + '%' }} />
            </button>))}</div>
          <span className="bv-time">{Math.floor(progress * total)}s / {Math.round(total)}s</span>
          {hasSpeech ? <button onClick={toggleMute} aria-label={muted ? 'Turn narration on' : 'Mute narration'}>{muted ? '🔇' : '🔊'}</button> : null}
          <button onClick={full} aria-label="Full screen">⛶</button>
        </div>
      </motion.div>
    </motion.div>
  , document.body)
}
