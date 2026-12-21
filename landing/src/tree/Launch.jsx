import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { store } from './store.js'
import { RUPEE_D } from '../brand/rupee.js'

/* The home-page moment: the mascot asks a question, and "Let's go" sends it up in a rocket with a countdown and a burst of
   rupee coins, then the page glides to "How it works". Scroll back to the top and the rocket lands again. */

const QUESTIONS = [
  'Ready to spot loan stress before the EMI bounces?',
  'Shall we turn GST returns into early warnings?',
  'Ready to guard your loan book, one rupee at a time?',
  'Want to hear risk while it is still a whisper?',
  'Shall we find the borrowers who need a call first?',
]
const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

function useTyped(text, on) {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(0); if (!on) return
    if (reduce) { setN(text.length); return }
    const id = setInterval(() => setN((k) => (k >= text.length ? (clearInterval(id), k) : k + 1)), 28)
    return () => clearInterval(id)
  }, [text, on])
  return text.slice(0, n)
}

function Burst({ id }) {
  const coins = useRef(Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * Math.PI * 2 + Math.random() * 0.3, d = 160 + Math.random() * 220
    return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.8 - 60, r: (Math.random() - 0.5) * 720, s: 0.6 + Math.random() * 0.7 }
  })).current
  return (
    <div className="burst" key={id} aria-hidden="true">
      {coins.map((c, i) => (
        <motion.svg key={i} viewBox="0 0 64 64" width={46 * c.s} height={46 * c.s}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.3 }}
          animate={{ x: c.x, y: [0, c.y, c.y + 260], opacity: [1, 1, 0], rotate: c.r, scale: 1 }}
          transition={{ duration: 1.9, ease: [0.2, 0.7, 0.4, 1] }}>
          <circle cx="32" cy="32" r="30" fill="#f5b83d" stroke="#b9770e" strokeWidth="3" />
          <path d={RUPEE_D} transform="translate(13 13) scale(.38)" fill="none" stroke="#7a4a06" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
        </motion.svg>
      ))}
    </div>
  )
}

export default function Launch() {
  const [phase, setPhase] = useState('ask')
  const [ready, setReady] = useState(false)
  const [closed, setClosed] = useState(false)
  const [q, setQ] = useState(0)
  const [count, setCount] = useState(null)
  const [burst, setBurst] = useState(0)
  const [top, setTop] = useState(true)
  const timers = useRef([])
  const typed = useTyped(QUESTIONS[q], ready && phase === 'ask')

  useEffect(() => { const id = setTimeout(() => setReady(true), 2600); return () => clearTimeout(id) }, [])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => {                                   // a new question every few seconds while waiting
    if (phase !== 'ask' || !ready) return
    const id = setInterval(() => setQ((k) => (k + 1) % QUESTIONS.length), 6500)
    return () => clearInterval(id)
  }, [phase, ready])
  useEffect(() => {
    const on = () => setTop(window.scrollY < 120)
    on(); addEventListener('scroll', on, { passive: true }); return () => removeEventListener('scroll', on)
  }, [])
  useEffect(() => {                                   // back at the top after a launch: the rocket comes home
    if (phase !== 'gone' || !top) return
    store.launch = { phase: 'land', start: performance.now() }; setPhase('land')
    const id = setTimeout(() => { store.launch = { phase: 'ask', start: performance.now() }; setPhase('ask'); setQ((k) => (k + 1) % QUESTIONS.length) }, 3400)
    timers.current.push(id)
  }, [phase, top])

  const at = (ms, fn) => timers.current.push(setTimeout(fn, ms))
  const go = () => {
    const how = () => document.getElementById('how')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' })
    if (reduce) { how(); return }
    store.launch = { phase: 'go', start: performance.now() }; setPhase('go')
    at(1300, () => setCount('3')); at(1966, () => setCount('2')); at(2633, () => setCount('1'))
    at(3300, () => setCount('Lift-off!')); at(3400, () => setBurst((b) => b + 1))
    at(4400, () => setCount(null)); at(4700, how)
    at(5300, () => { store.launch = { phase: 'gone', start: performance.now() }; setPhase('gone') })
  }

  const showAsk = ready && !closed && phase === 'ask' && top
  return (
    <>
      <AnimatePresence>
        {showAsk && (
          <motion.div className="ask" role="dialog" aria-label="A question from the LoanGuard guide"
            initial={{ opacity: 0, y: 18, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}>
            <button className="ask__x" onClick={() => setClosed(true)} aria-label="Close">×</button>
            <p className="ask__hi">Namaste! 🙏</p>
            <p className="ask__q" aria-live="polite">{typed}<span className="ask__caret" /></p>
            <button className="ask__go" onClick={go}><span className="ask__rocket">🚀</span> Let’s go!</button>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {count && (
          <motion.div className="countdown" key={count} aria-live="assertive"
            initial={{ opacity: 0, scale: 2.2 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>{count}</motion.div>
        )}
      </AnimatePresence>
      {burst > 0 && <Burst id={burst} key={burst} />}
    </>
  )
}
