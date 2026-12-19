import { lazy, Suspense, useEffect, useState } from 'react'
import { useRef } from 'react'
import { motion, useScroll, useTransform, useSpring } from 'framer-motion'
import { Cursor, Magnetic, Tilt, usePointerInput, useLetterField } from './ui.jsx'

const TreeScene = lazy(() => import('./TreeScene.jsx'))

const ease = [0.16, 1, 0.3, 1]
const rise = (delay = 0) => ({
  initial: { opacity: 0, y: 26, filter: 'blur(8px)' },
  animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  transition: { duration: 1.1, delay, ease },
})
const inView = (delay = 0) => ({
  initial: { opacity: 0, y: 32 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.9, delay, ease },
})

const Letters = ({ text }) => text.split('').map((c, i) => <span className="ch" key={i}>{c}</span>)

const SIGNALS = ['Sales vs bank gap', 'Late GST filing', 'Bounced EMI', 'Falling balances', 'Missing months of data', 'Credits from the owner’s other company', 'Every number linked to its evidence']

const STEPS = [
  { n: '01', t: 'Collect', d: 'Each month, with the borrower’s consent, GST returns and bank statements arrive through the Account Aggregator. The EMI record comes from your own loan system.' },
  { n: '02', t: 'Detect', d: 'Fixed rules, not AI, check sales against bank credits, late GST filings and bounced EMIs, then set the verdict.' },
  { n: '03', t: 'Explain', d: 'One AI agent labels every bank line. Another explains what changed, writes a one-page report and drafts questions for your call.' },
  { n: '04', t: 'Decide', d: 'The analyst dismisses, watch-lists, calls the borrower or escalates. Every choice is saved with a name, a note and a time.' },
]

const VERDICTS = [
  { k: 'concern', c: 'v-concern', d: 'Two or more warning signs' },
  { k: 'watch', c: 'v-watch', d: 'One warning sign' },
  { k: 'no concern', c: 'v-ok', d: 'No warning signs' },
  { k: 'insufficient evidence', c: 'v-na', d: 'Months of data are missing' },
]

export default function TreePage() {
  const [webgl, setWebgl] = useState(true)
  useEffect(() => {
    try {
      const c = document.createElement('canvas')
      setWebgl(!!(c.getContext('webgl2') || c.getContext('webgl')))
    } catch { setWebgl(false) }
  }, [])

  usePointerInput()
  const h1 = useRef(null)
  useLetterField(h1)
  const { scrollY, scrollYProgress } = useScroll()
  const stageOpacity = useTransform(scrollY, [0, 600], [1, 0.16])
  const bar = useSpring(scrollYProgress, { stiffness: 120, damping: 24 })

  return (
    <>
      <Cursor />
      <motion.div className="progress" style={{ scaleX: bar }} />
      <motion.div className="stage" aria-hidden="true" style={{ opacity: stageOpacity }}>
        <div className="stage__bg" />
        {webgl && <Suspense fallback={null}><TreeScene /></Suspense>}
      </motion.div>

      <motion.header className="nav" {...rise(0.1)}>
        <a className="brand" href="#top" aria-label="LoanGuard home">
          <span className="brand__mark">L</span>
          <span>LoanGuard</span>
        </a>
        <nav className="nav__links" aria-label="Primary">
          <a href="#how">How it works</a>
          <a href="#verdicts">Verdicts</a>
          <a href="#example">Example</a>
          <a className="pill" href="#demo">Request a demo</a>
        </nav>
      </motion.header>

      <main>
        <section className="hero" id="top">
          <div className="hero__copy">
            <motion.p className="eyebrow" {...rise(0.25)}>AI early-warning for MSME lending</motion.p>
            <h1 className="h1" ref={h1} aria-label="Catch loan stress while it is still a whisper.">
              {['Catch', 'loan', 'stress', 'while', 'it’s', 'still'].map((w, i) => (
                <motion.span key={i} className="w" aria-hidden="true"
                  initial={{ opacity: 0, y: 30, filter: 'blur(10px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  transition={{ duration: 1.1, delay: 0.4 + i * 0.07, ease }}><Letters text={w} /></motion.span>
              ))}
              <motion.span className="w nowrap" aria-hidden="true"
                initial={{ opacity: 0, y: 30, filter: 'blur(10px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 1.2, delay: 0.95, ease }}>a <span className="gold">whisper.</span></motion.span>
            </h1>
            <motion.p className="lede" {...rise(1.1)}>
              LoanGuard reads GST returns, bank statements and EMI payments every month and warns your
              credit team <strong>before</strong> a payment is missed. Fixed rules find the problem, AI explains it,
              and a person decides.
            </motion.p>
            <motion.div className="cta" {...rise(1.3)}>
              <Magnetic className="btn btn--gold" href="#demo">
                Request a demo
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </Magnetic>
              <Magnetic className="btn btn--ghost" href="#how">
                See how it works
              </Magnetic>
            </motion.div>
          </div>
          <motion.p className="hint" {...rise(2.4)} aria-hidden="true">
            <span className="hint--fine">Move your cursor through the tree · click to send a pulse · drag to rotate · try the coins</span>
            <span className="hint--coarse">Touch the tree · tap to send a pulse · drag to rotate</span>
          </motion.p>
          <motion.div className="scrollhint" {...rise(2)} aria-hidden="true"><span /></motion.div>
        </section>

        <div className="marquee" aria-hidden="true">
          <div className="marquee__track">
            {[...SIGNALS, ...SIGNALS].map((t, i) => (<span key={i}><i />{t}</span>))}
          </div>
        </div>

        <section className="section" id="how">
          <motion.div className="section__head" {...inView()}>
            <p className="eyebrow">How it works</p>
            <h2 className="h2">From raw filings to a decision, in four steps</h2>
          </motion.div>
          <div className="steps">
            {STEPS.map((s, i) => (
              <Tilt className="card" key={s.n} {...inView(i * 0.08)}>
                <span className="card__n">{s.n}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </Tilt>
            ))}
          </div>
        </section>

        <section className="section" id="verdicts">
          <motion.div className="section__head" {...inView()}>
            <p className="eyebrow">Verdicts</p>
            <h2 className="h2">Set by fixed rules. Never by AI.</h2>
            <p className="sub">The verdict, the thresholds and the numbers come from code you can audit. AI only explains them.</p>
          </motion.div>
          <div className="verdicts">
            {VERDICTS.map((v, i) => (
              <Tilt className="verdict" key={v.k} max={12} {...inView(i * 0.07)}>
                <span className={'chip ' + v.c}>{v.k}</span>
                <p>{v.d}</p>
              </Tilt>
            ))}
          </div>
          <motion.div className="principles" {...inView(0.1)}>
            <div><b>Rules decide</b><span>Numbers, safety checks and the verdict.</span></div>
            <div><b>AI explains</b><span>Plain-language reasons, tied to evidence, with names hidden.</span></div>
            <div><b>People act</b><span>LoanGuard never calls a borrower, changes a loan or reports to RBI by itself.</span></div>
          </motion.div>
        </section>

        <section className="section" id="example">
          <motion.div className="section__head" {...inView()}>
            <p className="eyebrow">Worked example</p>
            <h2 className="h2">Shree Textiles, December check</h2>
            <p className="sub">Illustrative data. A cloth trader in Surat with a ₹50 lakh loan.</p>
          </motion.div>
          <motion.div className="example" {...inView(0.1)}>
            <div className="example__stats">
              <div><span>GST sales, 3 months</span><b>₹30.0 lakh</b></div>
              <div><span>Money into the bank</span><b>₹24.0 lakh</b></div>
              <div><span>Gap</span><b className="warn">20.0%</b></div>
              <div><span>Late GST filings</span><b className="warn">1</b></div>
              <div><span>Bounced EMIs</span><b>0</b></div>
              <div><span>Verdict</span><b><span className="chip v-concern">concern</span></b></div>
            </div>
            <blockquote>
              “Reported GST sales were 20.0 percent higher than bank credits over the last three months, and one GST return was filed late.
              ₹2.0 lakh of the credits came from the owner’s other company, so customer payments may be arriving late.”
              <cite>AI explanation. Every figure links to the original GST return, bank line or EMI record.</cite>
            </blockquote>
          </motion.div>
        </section>

        <section className="section final" id="demo">
          <motion.div {...inView()}>
            <h2 className="h2">See every loan before it becomes a problem.</h2>
            <p className="sub">Built for risk teams at banks and NBFCs that need an early-warning system for small business loans.</p>
            <div className="cta cta--center">
              <Magnetic className="btn btn--gold" href="#top">Request a demo</Magnetic>
              <Magnetic className="btn btn--ghost" href="#how">Read how it works</Magnetic>
            </div>
          </motion.div>
        </section>
      </main>

      <footer className="footer">
        <span>© 2026 LoanGuard · Team 13</span>
        <span>Deep Suthar · Arpit Gajera · Vishrut Patel · Priyanshu Rupala</span>
      </footer>
    </>
  )
}
