import { Fragment, lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useScroll, useSpring, useTransform, useVelocity } from 'framer-motion'
import { RUPEE_D } from '../brand/rupee.js'

/* Scroll-driven motion for the About page: headings that rise word by word, cards that fly, fan out or slide in,
   a marquee that leans with your scroll speed, a rupee coin that rolls down a rail as you read, and a small 3D buddy
   that walks while you scroll. Everything respects reduced motion. */

const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const spring = { type: 'spring', stiffness: 120, damping: 18, mass: 0.9 }
const VIEW = { once: true, margin: '-90px' }

export function Head({ eyebrow, title, sub }) {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [40, -40])
  const words = title.split(' ')
  return (
    <motion.div className="section__head" ref={ref} style={{ y }}>
      <motion.p className="eyebrow eyebrow--line" initial={{ opacity: 0, x: -20 }} whileInView={{ opacity: 1, x: 0 }} viewport={VIEW} transition={{ duration: 0.7 }}>{eyebrow}</motion.p>
      <motion.h2 className="h2" aria-label={title} initial="off" whileInView="on" viewport={VIEW} variants={{ on: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } } }}>
        {words.map((w, i) => (
          <Fragment key={i}><span className="wmask" aria-hidden="true">
            <motion.span className="wword" variants={reduce ? {} : { off: { y: '110%', rotate: 7, opacity: 0 }, on: { y: '0%', rotate: 0, opacity: 1, transition: { duration: 0.8, ease: [0.16, 1, 0.3, 1] } } }}>{w}</motion.span>
          </span>{' '}</Fragment>
        ))}
      </motion.h2>
      {sub && <motion.p className="sub" initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={VIEW} transition={{ duration: 0.8, delay: 0.25 + words.length * 0.04 }}>{sub}</motion.p>}
    </motion.div>
  )
}

// Entrance styles for cards (spread onto Tilt / motion elements).
export function fly(kind, i = 0, n = 4) {
  if (reduce) return {}
  const from = {
    rise: { opacity: 0, y: 120, scale: 0.82, rotate: i % 2 ? 5 : -5 },
    fan: { opacity: 0, x: ((n - 1) / 2 - i) * 260, y: 60, rotate: (i - (n - 1) / 2) * 16, scale: 0.7 },
    left: { opacity: 0, x: -140, rotate: -4 },
    right: { opacity: 0, x: 140, rotate: 4 },
    pop: { opacity: 0, scale: 0.6, y: 30 },
  }[kind]
  return { initial: from, whileInView: { opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 }, viewport: VIEW, transition: { ...spring, delay: i * 0.09 } }
}
export const stagger = { initial: 'off', whileInView: 'on', viewport: VIEW, variants: { on: { transition: { staggerChildren: 0.09 } } } }
export const item = reduce ? {} : { off: { opacity: 0, y: 34, scale: 0.94 }, on: { opacity: 1, y: 0, scale: 1, transition: spring } }

// The marquee leans and speeds up with your scroll.
export function useScrollLean() {
  const { scrollY } = useScroll()
  const v = useSpring(useVelocity(scrollY), { stiffness: 300, damping: 50 })
  return useTransform(v, [-2500, 0, 2500], reduce ? [0, 0, 0] : [10, 0, -10], { clamp: true })
}

const SECTIONS = [['top', 'Start'], ['how', 'How it works'], ['verdicts', 'Verdicts'], ['example', 'Example'], ['responsibility', 'Responsibility'], ['demo', 'Get started']]

// A rail on the left edge: a rupee coin rolls down it as you read, with a dot for each section.
export function RupeeRail() {
  const { scrollYProgress } = useScroll()
  const p = useSpring(scrollYProgress, { stiffness: 140, damping: 26 })
  const top = useTransform(p, (v) => `calc(${v * 100}% - 18px)`)
  const rot = useTransform(p, (v) => Math.sin(v * 40) * 14)   // rocks as it rolls, but the ₹ stays upright
  const [marks, setMarks] = useState([])
  useEffect(() => {
    const measure = () => {
      const H = document.documentElement.scrollHeight - innerHeight
      setMarks(SECTIONS.map(([id, label]) => { const el = document.getElementById(id); return el ? { id, label, at: Math.min(1, Math.max(0, el.offsetTop / H)) } : null }).filter(Boolean))
    }
    measure(); const t = setTimeout(measure, 1500); addEventListener('resize', measure)
    return () => { clearTimeout(t); removeEventListener('resize', measure) }
  }, [])
  return (
    <div className="rail" aria-hidden="true">
      <div className="rail__line"><motion.div className="rail__fill" style={{ scaleY: p }} /></div>
      {marks.map((m) => (
        <a key={m.id} className="rail__dot" style={{ top: m.at * 100 + '%' }} href={'#' + m.id} tabIndex={-1}><span>{m.label}</span></a>
      ))}
      <motion.svg className="rail__coin" style={{ top, rotate: rot }} viewBox="0 0 64 64" width="36" height="36">
        <circle cx="32" cy="32" r="30" fill="#f5b83d" stroke="#b9770e" strokeWidth="3" />
        <path d={RUPEE_D} transform="translate(14 13) scale(.36)" fill="none" stroke="#7a4a06" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
      </motion.svg>
    </div>
  )
}

const BuddyScene = lazy(() => import('./BuddyScene.jsx'))
const TIPS = {
  top: null,
  how: 'Press play for the 15-second tour!',
  verdicts: 'Four plain ratings. You decide.',
  example: 'Every number links to its evidence.',
  responsibility: 'A person always makes the call.',
  demo: 'Tap me to fly back to the top 🚀',
}

// A little banknote buddy in the corner: walks while you scroll, says a line for each section.
export function ScrollBuddy() {
  const [show, setShow] = useState(false)
  const [sec, setSec] = useState('top')
  const motionRef = useRef({ walk: 0, dir: 1, cheer: 0 })
  useEffect(() => {
    let last = scrollY, lt = performance.now(), raf
    const loop = (now) => {
      const dy = scrollY - last, dt = Math.max(1, now - lt); last = scrollY; lt = now
      const v = Math.abs(dy) / dt * 1000
      const m = motionRef.current
      m.walk += ((v > 30 ? Math.min(1, v / 900) : 0) - m.walk) * 0.15
      if (Math.abs(dy) > 0.5) m.dir = dy > 0 ? 1 : -1
      setShow((s) => { const n = scrollY > innerHeight * 0.75 && innerWidth > 700; return s === n ? s : n })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setSec(e.target.id)), { rootMargin: '-45% 0px -45% 0px' })
    SECTIONS.forEach(([id]) => { const el = document.getElementById(id); el && io.observe(el) })
    return () => { cancelAnimationFrame(raf); io.disconnect() }
  }, [])
  const up = () => { motionRef.current.cheer = 1; setTimeout(() => (motionRef.current.cheer = 0), 1200); window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }) }
  const tip = TIPS[sec]
  return (
    <AnimatePresence>
      {show && (
        <motion.button className="buddy" onClick={up} aria-label="Back to the top"
          initial={{ x: 220, rotate: 20 }} animate={{ x: 0, rotate: 0 }} exit={{ x: 220, rotate: 20 }} transition={{ type: 'spring', stiffness: 160, damping: 16 }}>
          <AnimatePresence mode="wait">
            {tip && <motion.span className="buddy__tip" key={sec} initial={{ opacity: 0, y: 10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3 }}>{tip}</motion.span>}
          </AnimatePresence>
          <span className="buddy__stage"><Suspense fallback={null}><BuddyScene m={motionRef} /></Suspense></span>
        </motion.button>
      )}
    </AnimatePresence>
  )
}
