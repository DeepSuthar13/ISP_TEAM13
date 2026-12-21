import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { SCENE_LEN, TOTAL } from './ExplainerScene.jsx'
import './explainer.css'

const Scene = lazy(() => import('./ExplainerScene.jsx'))

const CUES = [
  { t: 'Your NBFC shares GST returns, bank statements and credit reports.', label: 'Documents provided' },
  { t: 'LoanGuard reads every transaction and checks the numbers.', label: 'Documents analysed' },
  { t: 'Warning signs are flagged, each with its evidence.', label: 'Risk indicators found' },
  { t: 'Analysts see a clear report, and they make the decision.', label: 'Insights for analysts' },
]
const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window

function pickVoice() {
  const v = window.speechSynthesis.getVoices()
  return v.find((x) => /en-IN/i.test(x.lang)) || v.find((x) => /en-GB/i.test(x.lang)) || v.find((x) => /^en/i.test(x.lang)) || null
}

export default function Explainer() {
  const t = useRef(0), playing = useRef(false), talking = useRef(false)
  const [state, setState] = useState('idle')      // idle | playing | paused | done
  const [scene, setScene] = useState(0)
  const [progress, setProgress] = useState(0)
  const [muted, setMuted] = useState(false)
  const [visible, setVisible] = useState(false)
  const box = useRef(), mutedRef = useRef(false), last = useRef(-1)
  mutedRef.current = muted

  const speak = useCallback((i) => {
    if (!hasSpeech) return
    window.speechSynthesis.cancel()
    talking.current = true
    if (mutedRef.current) return
    const u = new SpeechSynthesisUtterance(CUES[i].t)
    const v = pickVoice(); if (v) u.voice = v
    u.lang = v ? v.lang : 'en-IN'; u.rate = 1.12; u.pitch = 1.1
    window.speechSynthesis.speak(u)
  }, [])
  const hush = useCallback(() => { if (hasSpeech) window.speechSynthesis.cancel(); talking.current = false }, [])

  useEffect(() => { const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.15 }); io.observe(box.current); return () => io.disconnect() }, [])
  useEffect(() => { if (!visible && state === 'playing') pause() }, [visible]) // eslint-disable-line
  useEffect(() => () => hush(), [hush])

  useEffect(() => {
    if (state !== 'playing') return
    let raf, prev = performance.now()
    const tick = (now) => {
      const dt = Math.min(0.1, (now - prev) / 1000); prev = now
      t.current = Math.min(TOTAL, t.current + dt)
      const s = Math.min(3, Math.floor(t.current / SCENE_LEN))
      if (s !== last.current) { last.current = s; setScene(s); speak(s) }
      setProgress(t.current / TOTAL)
      if (t.current >= TOTAL) { playing.current = false; talking.current = false; setState('done'); return }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [state, speak])

  const play = () => { if (state === 'done' || t.current >= TOTAL) { t.current = 0; last.current = -1 } playing.current = true; if (last.current === scene && last.current >= 0) speak(scene); setState('playing') }
  const pause = () => { playing.current = false; hush(); setState('paused') }
  const replay = () => { hush(); t.current = 0; last.current = -1; setScene(0); setProgress(0); playing.current = true; setState('playing') }
  const seek = (i) => { t.current = i * SCENE_LEN + 0.01; last.current = -1; setScene(i); setProgress(t.current / TOTAL); if (state !== 'playing') { playing.current = true; setState('playing') } }
  const toggleMute = () => { const m = !muted; setMuted(m); mutedRef.current = m; if (m) { if (hasSpeech) window.speechSynthesis.cancel() } else if (state === 'playing') speak(scene) }

  const started = state !== 'idle'
  return (
    <div className="xp" ref={box} role="region" aria-label="How LoanGuard works: animated explainer">
      <div className="xp__stage">
        {visible && <Suspense fallback={null}><Scene t={t} playing={playing} talking={talking} active={visible} /></Suspense>}
        <div className="xp__tag">{started ? CUES[scene].label : '15-second walkthrough'}</div>
        {started && <p className="xp__sub" key={scene} aria-live="polite">{CUES[scene].t}</p>}
        {!started && (
          <button className="xp__big" onClick={play} aria-label="Play the explainer">
            <span className="xp__bigicon">▶</span><span>Watch how it works</span><small>15 seconds · sound on for narration</small>
          </button>
        )}
        {state === 'done' && <button className="xp__big xp__big--sm" onClick={replay}><span className="xp__bigicon">↻</span><span>Replay</span></button>}
      </div>
      <div className="xp__bar">
        <button className="xp__btn" onClick={state === 'playing' ? pause : play} aria-label={state === 'playing' ? 'Pause' : 'Play'}>{state === 'playing' ? '❚❚' : '▶'}</button>
        <button className="xp__btn" onClick={replay} aria-label="Replay from the start">↻</button>
        <div className="xp__track" role="group" aria-label="Scenes">
          {CUES.map((c, i) => (
            <button key={i} className={'xp__seg' + (i === scene && started ? ' on' : '')} onClick={() => seek(i)} aria-label={'Go to: ' + c.label}>
              <i style={{ width: Math.max(0, Math.min(1, progress * 4 - i)) * 100 + '%' }} />
            </button>
          ))}
        </div>
        {hasSpeech
          ? <button className="xp__btn" onClick={toggleMute} aria-label={muted ? 'Turn narration on' : 'Mute narration'}>{muted ? '🔇' : '🔊'}</button>
          : <span className="xp__note">Narration is not supported in this browser. Subtitles are shown.</span>}
      </div>
    </div>
  )
}
