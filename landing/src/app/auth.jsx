import { useState } from 'react'
import { motion } from 'framer-motion'
import { go } from './ctx.js'

const ease = [0.16, 1, 0.3, 1]
const nameFrom = (email) => {
  const n = (email.split('@')[0] || '').replace(/[._-]+/g, ' ').trim()
  return n ? n.replace(/\b\w/g, (c) => c.toUpperCase()) : 'Priya S.'
}

export function SignIn({ onSignIn }) {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  return (
    <div className="signin">
      <motion.section className="signin__left" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 1, ease }}>
        <a className="brand" href="./index.html"><span className="brand__mark">L</span>LoanGuard</a>
        <h1>Spot small-business loans in trouble, <em>before a payment is missed.</em></h1>
        <p>Each month, borrower data arrives through the <b>Account Aggregator</b>, with the borrower’s consent. Two AI agents read it and tell you which borrowers look worrying, and why.</p>
        <ul>
          <li><i>1</i><span><b>Transaction Reader</b> labels every bank line: customer, cash, EMI, tax, owner’s own money.</span></li>
          <li><i>2</i><span><b>Analysis agent</b> judges the whole picture, using simple guideline checks as hints, and shows its evidence.</span></li>
          <li><i>👤</i><span><b>You make every decision.</b> LoanGuard never acts on a loan.</span></li>
        </ul>
      </motion.section>
      <motion.section className="signin__right" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, delay: 0.15, ease }}>
        <form className="ap-card signin__form" onSubmit={(e) => { e.preventDefault(); onSignIn({ name: nameFrom(email), role: 'Analyst', email }) }}>
          <h2>Sign in</h2>
          <p className="muted">Use your NBFC work account.</p>
          <label>Work email<input type="email" required placeholder="priya@yournbfc.example" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label><span className="row">Password <a href="#/access">Forgot password?</a></span><input type="password" required placeholder="••••••••••" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
          <button className="btn btn--gold btn--block" type="submit">Sign in</button>
          <p className="muted center">New to LoanGuard? <a href="#/access">Request access</a></p>
          <div className="note"><b>Demo build.</b> There are no real accounts: any email and password will do. The data is the team’s fictional mock data.</div>
        </form>
      </motion.section>
    </div>
  )
}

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
