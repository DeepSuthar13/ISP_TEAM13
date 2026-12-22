import { lazy, Suspense, useEffect, useState } from 'react'
import { motion } from 'framer-motion'

const HeroScene = lazy(() => import('./HeroScene.jsx'))

const ease = [0.16, 1, 0.3, 1]
const reveal = (delay = 0) => ({
  initial: { opacity: 0, y: 28, filter: 'blur(8px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  transition: { duration: 1, delay, ease },
})

const HEADLINE = [
  ['See', 'Financial'],
  ['Risk', 'Before'],
  ['It', 'Becomes'],
  ['Reality'],
]

export default function Hero() {
  const [webgl, setWebgl] = useState(true)
  useEffect(() => {
    try {
      const c = document.createElement('canvas')
      setWebgl(!!(c.getContext('webgl2') || c.getContext('webgl')))
    } catch {
      setWebgl(false)
    }
  }, [])

  let wordIndex = 0

  return (
    <main className="hero">
      <div className="hero__bg" aria-hidden="true" />
      <div className="hero__grid" aria-hidden="true" />

      <div className="hero__scene" aria-hidden="true">
        {webgl && (
          <Suspense fallback={null}>
            <HeroScene />
          </Suspense>
        )}
      </div>

      <motion.header className="nav" {...reveal(0.1)}>
        <a className="brand" href="#top" aria-label="LoanGuard home">
          <span className="brand__mark">L</span>
          <span className="brand__name">LoanGuard</span>
        </a>
        <nav className="nav__links" aria-label="Primary">
          <a href="#platform">Platform</a>
          <a href="#signals">Signals</a>
          <a href="#security">Security</a>
          <a className="nav__cta" href="#signin">Sign in</a>
        </nav>
      </motion.header>

      <section className="hero__content" id="top">
        <motion.div className="badge" {...reveal(0.25)}>
          <span className="badge__dot" />
          AI early-warning for MSME lending
        </motion.div>

        <h1 className="headline" aria-label="See Financial Risk Before It Becomes Reality">
          {HEADLINE.map((line, li) => (
            <span className="headline__line" key={li} aria-hidden="true">
              {line.map((word) => {
                const i = wordIndex++
                return (
                  <motion.span
                    key={word + i}
                    className={'headline__word' + (word === 'Reality' ? ' headline__word--glow' : '')}
                    initial={{ opacity: 0, y: '60%', rotateX: -50, filter: 'blur(10px)' }}
                    animate={{ opacity: 1, y: '0%', rotateX: 0, filter: 'blur(0px)' }}
                    transition={{ duration: 1.1, delay: 0.4 + i * 0.09, ease }}
                  >
                    {word}
                  </motion.span>
                )
              })}
            </span>
          ))}
        </h1>

        <motion.p className="lede" {...reveal(1.0)}>
          LoanGuard reads GST returns, bank statements and EMI records every month,
          and warns your credit team <strong>before</strong> a payment is missed.
          Fixed rules find the problem. AI explains it. A person decides.
        </motion.p>

        <motion.div className="cta" {...reveal(1.2)}>
          <motion.a
            className="btn btn--primary"
            href="#demo"
            whileHover={{ y: -2, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <span>Request a demo</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </motion.a>
          <motion.a
            className="btn btn--ghost"
            href="#how"
            whileHover={{ y: -2, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.6" />
              <path d="m10 8.5 5.5 3.5-5.5 3.5z" fill="currentColor" />
            </svg>
            <span>See how it works</span>
          </motion.a>
        </motion.div>

        <motion.ul className="proof" {...reveal(1.4)}>
          <li><b>3</b> data sources</li>
          <li><b>100%</b> evidence-linked</li>
          <li><b>0</b> actions taken without a person</li>
        </motion.ul>
      </section>

      <motion.div className="scroll" {...reveal(1.8)} aria-hidden="true">
        <span />
      </motion.div>
    </main>
  )
}
