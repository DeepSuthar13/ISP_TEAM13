import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Logo from '../brand/Logo.jsx'
import { RUPEE_D } from '../brand/rupee.js'
import './intro.css'

const Scene = lazy(() => import('./IntroScene.jsx'))

/* The opening screen: a rocket on its launch pad and a question. "Let's go" starts a countdown, the rocket lifts off,
   "Namaste! Welcome to LoanGuard / लोनगार्ड में आपका स्वागत है" appears, and the screen lifts away to the About page. */

const QUESTIONS = [
  'Ready to spot loan stress before the EMI bounces?',
  'Shall we turn GST returns into early warnings?',
  'Ready to guard your loan book, one rupee at a time?',
  'Want to hear risk while it is still a whisper?',
]
const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

function useTyped(text) {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(reduce ? text.length : 0); if (reduce) return
    const id = setInterval(() => setN((k) => (k >= text.length ? (clearInterval(id), k) : k + 1)), 30)
    return () => clearInterval(id)
  }, [text])
  return text.slice(0, n)
}

function say(lines) {
  if (!('speechSynthesis' in window)) return
  const voices = speechSynthesis.getVoices()
  speechSynthesis.cancel()
  for (const [text, lang] of lines) {
    const u = new SpeechSynthesisUtterance(text)
    const v = voices.find((x) => x.lang?.toLowerCase().startsWith(lang.toLowerCase())) || voices.find((x) => /^en-IN/i.test(x.lang))
    if (v) u.voice = v
    u.lang = v ? v.lang : lang; u.rate = 1; u.pitch = 1.05
    speechSynthesis.speak(u)
  }
}

function Burst() {
  const coins = useRef(Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * Math.PI * 2 + Math.random() * 0.3, d = 200 + Math.random() * 260
    return { x: Math.cos(a) * d, y: Math.sin(a) * d * 0.75 - 80, r: (Math.random() - 0.5) * 50, s: 0.6 + Math.random() * 0.8 }
  })).current
  return (
    <div className="intro__burst" aria-hidden="true">
      {coins.map((c, i) => (
        <motion.svg key={i} viewBox="0 0 64 64" width={50 * c.s} height={50 * c.s}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.2 }}
          animate={{ x: c.x, y: [0, c.y, c.y + 320], opacity: [1, 1, 0], rotate: c.r, scale: 1 }}
          transition={{ duration: 2.2, ease: [0.2, 0.7, 0.4, 1] }}>
          <circle cx="32" cy="32" r="30" fill="#f5b83d" stroke="#b9770e" strokeWidth="3" />
          <path d={RUPEE_D} transform="translate(14 13) scale(.36)" fill="none" stroke="#7a4a06" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
        </motion.svg>
      ))}
    </div>
  )
}

// Latin text animates letter by letter; Hindi animates word by word, so the vowel signs stay joined to their letters.
const Letters = ({ text, delay = 0, className, words }) => (
  <span className={className} aria-label={text}>
    {(words ? text.split(/(\s+)/) : [...text]).map((c, i) => (
      <motion.span key={i} aria-hidden="true" style={{ display: 'inline-block', whiteSpace: 'pre' }}
        initial={{ opacity: 0, y: 40, rotate: 8, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, rotate: 0, filter: 'blur(0px)' }}
        transition={{ delay: delay + i * (words ? 0.12 : 0.03), duration: 0.6, ease: [0.16, 1, 0.3, 1] }}>{c}</motion.span>
    ))}
  </span>
)

export default function Intro({ onReveal, onDone }) {
  const clock = useRef({ phase: 'idle', start: 0 })
  const [step, setStep] = useState('ask')            // ask | count | welcome | leave
  const [count, setCount] = useState(null)
  const [q, setQ] = useState(0)
  const timers = useRef([])
  const typed = useTyped(QUESTIONS[q])
  const at = (ms, fn) => timers.current.push(setTimeout(fn, ms))

  useEffect(() => { document.documentElement.classList.add('intro-lock'); return () => { document.documentElement.classList.remove('intro-lock'); timers.current.forEach(clearTimeout) } }, [])
  useEffect(() => { if (step !== 'ask') return; const id = setInterval(() => setQ((k) => (k + 1) % QUESTIONS.length), 5200); return () => clearInterval(id) }, [step])

  const leave = (now) => { setStep('leave'); onReveal(); at(now ? 0 : 900, onDone) }
  const go = () => {
    if (reduce) { setStep('welcome'); at(2200, () => leave()); return }
    clock.current = { phase: 'go', start: performance.now() }
    setStep('count'); setCount('3')
    at(667, () => setCount('2')); at(1333, () => setCount('1')); at(2000, () => setCount('Lift-off!'))
    at(3000, () => { setCount(null); setStep('welcome'); say([['Namaste! Welcome to LoanGuard.', 'en-IN'], ['लोनगार्ड में आपका स्वागत है', 'hi-IN']]) })
    at(7600, () => leave())
  }

  return (
    <motion.div className="intro" role="dialog" aria-label="Welcome to LoanGuard"
      initial={{ opacity: 1 }} animate={step === 'leave' ? { y: '-100%', opacity: 0.6 } : { y: 0, opacity: 1 }}
      transition={{ duration: 0.9, ease: [0.7, 0, 0.3, 1] }}>
      <div className="intro__sky" />
      <div className={'intro__stage' + (step === 'welcome' || step === 'leave' ? ' intro__stage--dim' : '')}><Suspense fallback={null}><Scene clock={clock} /></Suspense></div>

      <header className="intro__top">
        <Logo size={44} tag />
        <button className="intro__skip" onClick={() => leave(true)}>Skip intro →</button>
      </header>

      <AnimatePresence>
        {step === 'ask' && (
          <motion.div className="intro__ask" key="ask" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -30, filter: 'blur(6px)' }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
            <p className="intro__eyebrow">Mission control · LoanGuard</p>
            <h1 className="intro__title">Ready for lift&#8209;off?</h1>
            <p className="intro__q" aria-live="polite">{typed}<span className="intro__caret" /></p>
            <button className="intro__go" onClick={go} autoFocus><span className="intro__rocket">🚀</span> Let’s go!</button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {count && (
          <motion.div className="intro__count" key={count} aria-live="assertive"
            initial={{ opacity: 0, scale: 2.4 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.5 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>{count}</motion.div>
        )}
      </AnimatePresence>

      {(step === 'welcome' || step === 'leave') && (
        <div className="intro__welcome" aria-live="polite">
          <Burst />
          <motion.span className="intro__namaste" initial={{ opacity: 0, scale: 0.4, rotate: -20 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }}>🙏</motion.span>
          <Letters className="intro__hi" text="Namaste!" delay={0.15} />
          <Letters className="intro__en" text="Welcome to LoanGuard" delay={0.6} words />
          <Letters className="intro__hindi" text="लोनगार्ड में आपका स्वागत है" delay={1.5} words />
          <motion.p className="intro__sub" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.6 }}>Early warning for MSME lending</motion.p>
        </div>
      )}
    </motion.div>
  )
}
