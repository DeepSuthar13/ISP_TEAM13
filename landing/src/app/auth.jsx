import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { api } from './api.js'

const ease = [0.16, 1, 0.3, 1]

function useGoogleButton(clientId, onCredential, ref) {
  useEffect(() => {
    if (!clientId || !ref.current) return
    let dead = false
    const init = () => {
      if (dead || !window.google?.accounts?.id) return
      window.google.accounts.id.initialize({ client_id: clientId, callback: (r) => onCredential(r.credential), ux_mode: 'popup' })
      window.google.accounts.id.renderButton(ref.current, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 360, logo_alignment: 'left' })
    }
    if (window.google?.accounts?.id) init()
    else {
      let sc = document.querySelector('script[data-gsi]')
      if (!sc) { sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.dataset.gsi = '1'; document.head.appendChild(sc) }
      sc.addEventListener('load', init)
    }
    return () => { dead = true }
  }, [clientId])
}

export function SignIn({ onSignIn, googleClientId, demoLogin }) {
  const [email, setEmail] = useState('')
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const gref = useRef(null)
  const attempt = async (fn) => {
    setBusy(true); setErr(null)
    try { onSignIn(await fn()) } catch (e) { setErr({ text: e.message, code: e.code }) }
    setBusy(false)
  }
  useGoogleButton(googleClientId, (credential) => attempt(() => api.google(credential)), gref)
  return (
    <div className="signin">
      <motion.section className="signin__left" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 1, ease }}>
        <a className="brand" href="./index.html"><span className="brand__mark">L</span>LoanGuard</a>
        <h1>See small-business loan risk <em>before it becomes a missed payment.</em></h1>
        <p>LoanGuard reads each borrower’s GST returns, bank statements and credit record every month, and shows you who needs attention first, with the evidence behind it.</p>
        <ul>
          <li><i>1</i><span><b>Collect.</b> Data arrives each month with the borrower’s consent.</span></li>
          <li><i>2</i><span><b>Assess.</b> Every borrower is rated safe, suspicious or concerning.</span></li>
          <li><i>3</i><span><b>You decide.</b> LoanGuard never acts on a loan by itself.</span></li>
        </ul>
      </motion.section>
      <motion.section className="signin__right" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 0.15, ease }}>
        <div className="ap-card signin__form">
          <h2>Sign in</h2>
          <p className="muted">For officials of NBFCs approved on LoanGuard.</p>
          {googleClientId
            ? <div className="gwrap" ref={gref} />
            : <button type="button" className="gbtn" disabled title="Google sign-in is switched on by the administrator"><GoogleG />Continue with Google</button>}
          {!googleClientId && <p className="muted small center" style={{ marginTop: 8 }}>Google sign-in has not been switched on for this server yet.</p>}
          {busy && <p className="muted small center">Checking…</p>}
          {err && <div className={`note ${err.code === 'pending' ? '' : 'note--bad'}`}>{err.text}{err.code === 'no_access' && <> <a href="#/request-access"><b>Request access for your company →</b></a></>}</div>}
          {demoLogin && (
            <form onSubmit={(e) => { e.preventDefault(); attempt(() => api.demoLogin(email)) }}>
              <div className="or">classroom sign-in</div>
              <label>Email that already has access<input type="email" required placeholder="name@yournbfc.example" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              <button className="btn btn--ghost btn--block" style={{ marginTop: 14, justifyContent: 'center' }} type="submit">Continue</button>
              <div className="note"><b>Classroom mode.</b> This skips Google but still only lets in emails that have been given access. Switch it off (<code>DEMO_LOGIN</code>) for a real deployment.</div>
            </form>
          )}
          <p className="muted center" style={{ marginTop: 18 }}>Is your NBFC new to LoanGuard? <a href="#/request-access">Request access</a></p>
          <p className="muted center small"><a href="#/responsibilities">What LoanGuard is and isn’t responsible for</a></p>
        </div>
      </motion.section>
    </div>
  )
}

const GoogleG = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.5-4.1 7-10.2 7-17.6z" /><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" /></svg>
)

const CATEGORIES = ['NBFC-ICC (investment and credit)', 'NBFC-MFI (microfinance)', 'NBFC-Factor', 'Housing finance company', 'Other registered NBFC']
const field = (k, label, ph, props = {}) => ({ k, label, ph, ...props })

export function RequestAccess() {
  const [f, setF] = useState({ category: CATEGORIES[0] })
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setErr(null)
    try { await api.requestAccess(f); setSent(true) } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  const inp = (x) => <label key={x.k}>{x.label}<input required={!x.optional} placeholder={x.ph} value={f[x.k] || ''} onChange={set(x.k)} {...(x.props || {})} /></label>
  return (
    <div className="access">
      <header className="access__top"><a className="brand" href="./index.html"><span className="brand__mark">L</span>LoanGuard</a><a href="#/signin">← Back to sign in</a></header>
      <div className="access__grid">
        {sent ? (
          <div className="ap-card">
            <h2>Request received</h2>
            <p className="muted">Thank you. <b>{f.name}</b> is now in our queue. Nobody gets in before we have checked the company.</p>
            <h4>What happens next</h4>
            <ol className="next">
              <li>We check your RBI registration, company record and GSTIN/PAN</li>
              <li>We confirm with your authorised person, using contact details we look up ourselves</li>
              <li>We sign the service and data processing agreement with you</li>
              <li>Your admin signs in with Google using <b>{f.contact_email}</b>, then adds the rest of your team</li>
            </ol>
            <div className="note"><b>Prototype.</b> The checking is done by hand by the platform administrator in this demo. No email is sent.</div>
            <div className="btnrow"><a className="btn btn--gold" href="#/signin">Back to sign in</a></div>
          </div>
        ) : (
          <form className="ap-card" onSubmit={submit}>
            <h2>Request access for your NBFC</h2>
            <p className="muted">LoanGuard is only for approved NBFCs. We check the <b>company</b> first (this is “know your business”, not a personal KYC). Your company then decides who in its team gets in.</p>
            <h4>The company</h4>
            {inp(field('name', 'Registered company name', 'Sunrise Finserv Limited'))}
            <div className="two">{inp(field('cin', 'CIN (21 characters)', 'U65910MH1995PLC123456', { props: { maxLength: 21, style: { textTransform: 'uppercase' } } }))}{inp(field('rbi_reg', 'RBI registration number', 'N-13.01234'))}</div>
            <div className="two">{inp(field('gstin', 'GSTIN', '27ABCDE1234F1Z5', { props: { maxLength: 15, style: { textTransform: 'uppercase' } } }))}{inp(field('pan', 'Company PAN', 'ABCDE1234F', { props: { maxLength: 10, style: { textTransform: 'uppercase' } } }))}</div>
            <label>NBFC category<select value={f.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
            <h4>Your authorised person (becomes your admin)</h4>
            <div className="two">{inp(field('contact_name', 'Full name', 'Asha Rao'))}{inp(field('contact_phone', 'Phone (optional)', '+91 98xxxxxxx', { optional: true }))}</div>
            {inp(field('contact_email', 'Work email (must be able to sign in with Google)', 'asha@sunrisefinserv.example', { props: { type: 'email' } }))}
            {err && <div className="note note--bad">{err}</div>}
            <button className="btn btn--gold" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
            <p className="muted small">By sending this you confirm the details are correct and that you are authorised to act for the company. See <a href="#/responsibilities">what each side is responsible for</a>.</p>
          </form>
        )}
        <div className="stack-col">
          <div className="ap-card">
            <h3>How access works</h3>
            <ol className="next">
              <li><b>The company is approved</b> by LoanGuard after the checks.</li>
              <li><b>The company’s admin</b> adds analysts and auditors, and removes people who leave.</li>
              <li><b>Each NBFC sees only its own</b> borrowers, assessments and decisions.</li>
            </ol>
            <p className="muted small">LoanGuard staff who approve companies cannot open any NBFC’s borrower data.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
