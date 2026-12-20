import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { go } from './ctx.js'

const ease = [0.16, 1, 0.3, 1]
const nameFrom = (email) => {
  const n = (email.split('@')[0] || '').replace(/[._-]+/g, ' ').trim()
  return n ? n.replace(/\b\w/g, (c) => c.toUpperCase()) : 'Priya S.'
}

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

export function SignIn({ onSignIn, googleClientId }) {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [mail, setMail] = useState(false)
  const gref = useRef(null)
  useGoogleButton(googleClientId, async (credential) => {
    setBusy(true); setErr(null)
    try {
      const r = await fetch('/api/auth/google', { method: 'POST', body: JSON.stringify({ credential }) })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Google sign-in failed')
      onSignIn(j)
    } catch (e) { setErr(e.message) }
    setBusy(false)
  }, gref)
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
          <h2>Welcome back</h2>
          <p className="muted">Sign in to your credit team workspace.</p>
          {googleClientId
            ? <div className="gwrap" ref={gref} />
            : <button type="button" className="gbtn" disabled title="Google sign-in is switched on by the administrator"><GoogleG />Continue with Google</button>}
          {!googleClientId && <p className="muted small center" style={{ marginTop: 8 }}>Google sign-in has not been switched on for this server yet.</p>}
          {err && <div className="note note--bad">{err}</div>}
          {busy && <p className="muted small center">Checking with Google…</p>}
          <div className="or">or</div>
          {!mail ? <button type="button" className="btn btn--ghost btn--block" style={{ marginTop: 14, justifyContent: 'center' }} onClick={() => setMail(true)}>Continue with email</button> : (
            <form onSubmit={(e) => { e.preventDefault(); onSignIn({ name: nameFrom(email), role: 'Analyst', email, via: 'demo' }) }}>
              <label>Work email<input type="email" required placeholder="priya@yournbfc.example" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              <label><span className="row">Password <a href="#/access">Forgot password?</a></span><input type="password" required placeholder="••••••••••" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
              <button className="btn btn--gold btn--block" type="submit">Sign in</button>
              <div className="note"><b>Demo sign-in.</b> Any email and password work. Use Google sign-in for a verified account.</div>
            </form>
          )}
          <p className="muted center" style={{ marginTop: 18 }}>New to LoanGuard? <a href="#/access">Request access</a></p>
        </div>
      </motion.section>
    </div>
  )
}

const GoogleG = () => (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" /><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.5-4.1 7-10.2 7-17.6z" /><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" /><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" /></svg>
)

export function Access() {
  const [sent, setSent] = useState(false)
  const [link, setLink] = useState(false)
  return (
    <div className="access">
      <header className="access__top"><a className="brand" href="./index.html"><span className="brand__mark">L</span>LoanGuard</a><a href="#/signin">← Back to sign in</a></header>
      <div className="access__grid">
        <form className="ap-card" onSubmit={(e) => { e.preventDefault(); setSent(true) }}>
          <h2>Request access</h2>
          <p className="muted">LoanGuard has no public sign-up. Your manager must approve you first.</p>
          <div className="two"><label>Full name<input required placeholder="Priya Shah" /></label><label>Employee ID<input required placeholder="EMP-20417" /></label></div>
          <label>Work email (your NBFC’s email)<input type="email" required placeholder="priya@yournbfc.example" /></label>
          <div className="two"><label>Role you need<select><option>Analyst</option><option>Manager</option></select></label><label>Your manager<select><option>Neha D.</option></select></label></div>
          <label>Branch / team<input placeholder="MSME lending, Surat" /></label>
          <button className="btn btn--gold" type="submit">Send request</button>
          {sent && <div className="note note--ok"><b>Request noted (demo).</b> Nothing was sent: this demo has no email or approval system.</div>}
          <h4>What happens next</h4>
          <ol className="next"><li>Your manager gets the request</li><li>They approve your role</li><li>You get an email to set a password</li></ol>
        </form>
        <div className="stack-col">
          <form className="ap-card" onSubmit={(e) => { e.preventDefault(); setLink(true) }}>
            <h2>Reset password</h2>
            <p className="muted">We’ll email a link to reset it.</p>
            <label>Work email<input type="email" required placeholder="priya@yournbfc.example" /></label>
            <button className="btn btn--gold" type="submit">Send reset link</button>
          </form>
          {link && <div className="note note--ok"><b>✓ Link sent (demo).</b> In the real product the link works for 15 minutes and only once. Here, nothing is emailed.</div>}
          <form className="ap-card" onSubmit={(e) => { e.preventDefault(); go('signin') }}>
            <h3>Set a new password</h3>
            <input type="password" placeholder="New password" /><input type="password" placeholder="Type it again" />
            <p className="muted small">At least 10 characters, with a number and a symbol.</p>
          </form>
        </div>
      </div>
    </div>
  )
}
