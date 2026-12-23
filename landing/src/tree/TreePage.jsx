import { lazy, Suspense, useEffect, useState } from 'react'
import { useRef } from 'react'
import { motion, useScroll, useTransform, useSpring } from 'framer-motion'
import Logo from '../brand/Logo.jsx'
import { Seal, Floaters } from '../brand/Flourish.jsx'
import Intro from '../intro/Intro.jsx'
import { Head, fly, stagger, item, useScrollLean, RupeeRail, ScrollBuddy } from './scrollfx.jsx'
import Explainer from '../explainer/Explainer.jsx'
import { Cursor, Magnetic, Tilt, usePointerInput, useLetterField } from './ui.jsx'
import accuracy from '../data/accuracy.json'

const FinanceScene = lazy(() => import('../scene/FinanceScene.jsx'))

const ease = [0.16, 1, 0.3, 1]
const WE = [
  'Correct figures: every number is calculated by code and traceable to its source.',
  'Showing the evidence behind each rating, and marking missing data as missing.',
  'Only assessing: it never contacts a borrower or changes a loan.',
  'Keeping each NBFC’s data separate, with sign-in by company and role.',
  'Saving every decision with a name and a time.',
]
const NOT = [
  'Whether the data we receive is accurate or complete.',
  'The lending decision and any action taken afterwards.',
  'Predicting default: a rating is an early warning, not a guarantee.',
  'Borrower consent and regulatory reporting, which stay with the NBFC.',
  'Outside services, such as the Account Aggregator, the GST network, credit bureaus or the AI provider.',
]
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

const SIGNALS = ['Sales vs bank gap', 'GSTR-3B below GSTR-1', 'Late GST filing', 'Bounced EMI', 'Falling balances', 'Missing months of data', 'Credit-score slide', 'Credits from the owner’s other company', 'Every number linked to its evidence']

const STEPS = [
  { n: '01', t: 'Collect', d: 'Each month, with the borrower’s consent, GST returns and bank statements arrive through the Account Aggregator. The EMI record comes from your own loan system.' },
  { n: '02', t: 'Categorise', d: 'Every bank line is sorted by type: customer payment, card or UPI settlement, cash, EMI, tax, supplier, or the owner’s own money.' },
  { n: '03', t: 'Analyse', d: 'LoanGuard studies the whole picture and rates the borrower safe, suspicious or concerning, with every reason tied to evidence.' },
  { n: '04', t: 'Decide', d: 'LoanGuard never tells anyone what to do. The analyst dismisses, watch-lists, calls the borrower or escalates, and every choice is saved with a name, a note and a time.' },
]

const VERDICTS = [
  { k: 'concerning', c: 'v-concern', d: 'Real stress the analyst should look at first' },
  { k: 'suspicious', c: 'v-watch', d: 'Something does not add up or is trending the wrong way' },
  { k: 'safe', c: 'v-ok', d: 'Healthy, and any oddities are minor or explained' },
  { k: 'insufficient data', c: 'v-na', d: 'Data is missing or too unreliable to judge' },
]

// The About page opens with the rocket intro, unless the link points to a section (#how, #top, …) or 3D is unavailable.
export default function TreePage() {
  const [intro, setIntro] = useState(() => {
    if (location.hash) return false
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')) } catch { return false }
  })
  const [page, setPage] = useState(!intro)
  return (
    <>
      {page && <Page />}
      {intro && <Intro onReveal={() => setPage(true)} onDone={() => setIntro(false)} />}
    </>
  )
}

function Page() {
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
  const lean = useScrollLean()
  const sealSpin = useTransform(scrollYProgress, [0.6, 1], [-40, 0])

  return (
    <>
      <Cursor />
      <RupeeRail />
      <ScrollBuddy />
      <motion.div className="progress" style={{ scaleX: bar }} />
      <motion.div className="stage" aria-hidden="true" style={{ opacity: stageOpacity }}>
        <div className="stage__bg" />
        {webgl && <Suspense fallback={null}><FinanceScene variant="hero" /></Suspense>}
      </motion.div>

      <motion.header className="nav" {...rise(0.1)}>
        <a className="brand" href="#top" aria-label="LoanGuard home">
          <Logo size={42} tag />
        </a>
        <nav className="nav__links" aria-label="Primary">
          <a href="#how">How it works</a>
          <a href="#verdicts">Verdicts</a>
          <a href="#example">Example</a>
          <a href="#responsibility">Responsibility</a>
          <a className="pill" href="app.html">Open console</a>
        </nav>
      </motion.header>

      <main>
        <Floaters />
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
              credit team <strong>before</strong> a payment is missed. Every payment is sorted, every borrower is rated
              safe, suspicious or concerning, and a person decides.
            </motion.p>
            <motion.div className="cta" {...rise(1.3)}>
              <Magnetic className="btn btn--gold" href="app.html">
                Open the console
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </Magnetic>
              <Magnetic className="btn btn--ghost" href="#how">
                See how it works
              </Magnetic>
            </motion.div>
          </div>
          <motion.p className="hint" {...rise(2.4)} aria-hidden="true">
            <span className="hint--fine">Move your cursor · click to spin the coins and pulse the chart</span>
            <span className="hint--coarse">Tap anywhere to spin the coins and pulse the chart</span>
          </motion.p>
          <motion.div className="scrollhint" {...rise(2)} aria-hidden="true"><span /></motion.div>
        </section>

        <motion.div className="marquee" aria-hidden="true" style={{ skewX: lean }}>
          <div className="marquee__track">
            {[...SIGNALS, ...SIGNALS].map((t, i) => (<span key={i}><i />{t}</span>))}
          </div>
        </motion.div>

        <section className="section" id="how">
          <Head eyebrow="How it works" title="From raw filings to a decision, in four steps" />
          <Explainer />
          <div className="steps">
            {STEPS.map((s, i) => (
              <Tilt className="card" key={s.n} {...fly('rise', i)}>
                <span className="card__n">{s.n}</span>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </Tilt>
            ))}
          </div>
        </section>

        <section className="section" id="verdicts">
          <Head eyebrow="Verdicts" title="LoanGuard assesses. You decide." sub="Four plain ratings tell you where to look first. LoanGuard only says how worrying a borrower looks, and never recommends calling, restricting or reporting anyone." />
          <div className="verdicts">
            {VERDICTS.map((v, i) => (
              <Tilt className="verdict" key={v.k} max={12} {...fly('fan', i, 4)}>
                <span className={'chip ' + v.c}>{v.k}</span>
                <p>{v.d}</p>
              </Tilt>
            ))}
          </div>
          <motion.div className="principles" {...stagger}>
            <motion.div variants={item}><b>Numbers you can trace</b><span>Every figure is calculated from the original GST return, bank entry or credit record, and linked to it.</span></motion.div>
            <motion.div variants={item}><b>Clear ratings</b><span>One of four ratings, with reasons tied to evidence.</span></motion.div>
            <motion.div variants={item}><b>People act</b><span>LoanGuard never calls a borrower, changes a loan or reports to RBI by itself.</span></motion.div>
          </motion.div>
          <Tested t={accuracy.ai} />
        </section>

        <section className="section" id="example">
          <Head eyebrow="An example" title="A steel fabricator, December check" sub="An illustration of what the console shows for a borrower with a ₹xxxx loan. The figures here are placeholders." />
          <div className="example">
            <motion.div className="example__stats" {...stagger}>
              <motion.div variants={item}><span>GSTR-3B below GSTR-1, last 3 months</span><b className="warn">xxxx</b></motion.div>
              <motion.div variants={item}><span>Instalments returned, last 3 months</span><b className="warn">xxxx</b></motion.div>
              <motion.div variants={item}><span>Credit score, 12 months</span><b className="warn">xxxx → xxxx</b></motion.div>
              <motion.div variants={item}><span>Bank balance</span><b className="warn">₹xxxx → ₹xxxx</b></motion.div>
              <motion.div variants={item}><span>Enquiries, last 6 months</span><b>xxxx</b></motion.div>
              <motion.div variants={item}><span>Rating</span><b><span className="chip v-concern">concerning</span></b></motion.div>
            </motion.div>
            <motion.blockquote {...fly('right')}>
              Instalments bounced month after month, the balance has nearly run out and the credit score is sliding. LoanGuard puts this borrower at the top of the list, with the evidence one click away.
              <cite>For illustration only. In the console, ratings come from the live assessment.</cite>
            </motion.blockquote>
          </div>
        </section>

        <section className="section" id="responsibility">
          <Head eyebrow="Responsibility" title="Who is responsible for what" sub="LoanGuard runs after a loan is given and helps officers see where to look first. A person always decides." />
          <div className="resp-about">
            <Tilt className="card resp-about__yes" max={6} {...fly('left')}>
              <h3>We are responsible for</h3>
              <ul>{WE.map((t) => <li key={t}>{t}</li>)}</ul>
            </Tilt>
            <Tilt className="card resp-about__no" max={6} {...fly('right', 1)}>
              <h3>We are not responsible for</h3>
              <ul>{NOT.map((t) => <li key={t}>{t}</li>)}</ul>
            </Tilt>
          </div>
        </section>

        <section className="section final" id="demo">
          <Seal style={{ rotate: sealSpin }} />
          <motion.div {...inView()}>
            <h2 className="h2">See every loan before it becomes a problem.</h2>
            <p className="sub">Built for risk teams at banks and NBFCs that need an early-warning system for small business loans.</p>
            <div className="cta cta--center">
              <Magnetic className="btn btn--gold" href="app.html">Open the console</Magnetic>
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

// The accuracy line. Written by the exam (supabase/dev/eval/run.mjs) after a full run with a real AI; hidden until then.
function Tested({ t }) {
  if (!t) return null
  const when = new Date(t.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <motion.div className="tested" {...fly('pop')}>
      <b>{t.right_pct}%</b>
      <p>
        <strong>Tested on {t.cases} borrowers whose right rating we fixed in advance.</strong> LoanGuard gave the expected rating for {t.right} of {t.cases},
        and rated {t.caught} of {t.problems} borrowers with a real problem as suspicious or concerning.
        <small>{t.label} · {when} · test borrowers made from our mock data, not real loans{t.rupees_per_case != null ? ` · about ₹${t.rupees_per_case < 1 ? t.rupees_per_case.toFixed(2) : t.rupees_per_case.toFixed(1)} per assessment` : ''}</small>
      </p>
    </motion.div>
  )
}
