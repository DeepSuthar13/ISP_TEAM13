import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import Logo from '../brand/Logo.jsx'
import { usePointerInput } from '../tree/ui.jsx'
import { Ctx, go } from './ctx.js'
import { Safe } from './safe.jsx'
import { api, analyze, session } from './api.js'
import { SignIn, RequestAccess } from './auth.jsx'
import { Team } from './admin.jsx'
import { SuperAdmin } from './superadmin.jsx'
import AddBorrower from './add.jsx'
import Borrowers from './borrowers.jsx'
import Case from './case.jsx'
import Decisions from './decisions.jsx'

const FinanceScene = lazy(() => import('../scene/FinanceScene.jsx'))

const parse = () => (location.hash.replace(/^#\/?/, '') || 'signin').split('/')
const PUBLIC = ['signin', 'request-access']

function useRoute() {
  const [r, setR] = useState(parse())
  useEffect(() => { const f = () => { setR(parse()); window.scrollTo({ top: 0 }) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return r
}

function Stage({ calm }) {
  const [webgl, setWebgl] = useState(true)
  useEffect(() => { try { const c = document.createElement('canvas'); setWebgl(!!(c.getContext('webgl2') || c.getContext('webgl'))) } catch { setWebgl(false) } }, [])
  return (
    <div className={`stage ${calm ? 'stage--calm' : ''}`} aria-hidden="true">
      <div className="stage__bg" />
      {webgl && <Suspense fallback={null}><FinanceScene variant={calm ? 'app' : 'auth'} /></Suspense>}
      <div className="stage__veil" />
    </div>
  )
}

export default function App() {
  usePointerInput()
  const route = useRoute()
  const [user, setUser] = useState(() => { try { return session.token ? JSON.parse(sessionStorage.getItem('lg.user')) : null } catch { return null } })
  const [checked, setChecked] = useState(!session.token) // a saved session is re-checked with the server before use
  const [status, setStatus] = useState(null)
  const [borrowers, setBorrowers] = useState(null)
  const [decisions, setDecisions] = useState([])
  const [results, setResults] = useState({})
  const [runs, setRuns] = useState({})
  const [offline, setOffline] = useState(null)

  const signIn = ({ token, user: u }) => { session.set(token, u); setUser(u); setChecked(true); go(u.role === 'platform' ? 'super-admin' : 'borrowers') }
  // Signing out clears the session and reloads onto the sign-in page, so no page, video or voice from the old session is left behind.
  const signOut = useCallback(() => {
    const had = !!session.token
    session.clear(); setUser(null); setBorrowers(null); setDecisions([]); setResults({})
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
    if (had) { location.replace(location.pathname + location.search + '#/signin'); location.reload() } else go('signin')
  }, [])
  useEffect(() => { addEventListener('lg:signedout', signOut); return () => removeEventListener('lg:signedout', signOut) }, [signOut])
  useEffect(() => {
    if (!session.token) return
    api.me().then((u) => { session.set(session.token, u); setUser(u) }).catch(() => signOut()).finally(() => setChecked(true))
  }, [signOut])

  const role = user?.role
  const refresh = useCallback(async () => {
    try {
      const s = await api.status(); setStatus(s); setOffline(null)
      if (role && role !== 'platform') { const [b, d] = await Promise.all([api.borrowers(), api.decisions()]); setBorrowers(b); setDecisions(d) }
    } catch (e) { if (e.status !== 401) setOffline(e.message) }
  }, [role])
  useEffect(() => { refresh() }, [refresh])

  const loadCached = useCallback(async (id) => {
    const r = await api.cached(id)
    if (r) setResults((x) => ({ ...x, [id]: r }))
    return r
  }, [])

  const run = useCallback(async (id, fresh = false) => {
    setRuns((x) => ({ ...x, [id]: { stage: 'started' } }))
    try {
      const r = await analyze(id, { fresh, onProgress: (p) => setRuns((x) => ({ ...x, [id]: { ...p } })) })
      setResults((x) => ({ ...x, [id]: r }))
      setRuns((x) => ({ ...x, [id]: { stage: 'done' } }))
      setTimeout(() => setRuns((x) => { const { [id]: _, ...rest } = x; return rest }), 1200)
      refresh()
      return r
    } catch (e) {
      setRuns((x) => ({ ...x, [id]: { stage: 'error', error: e.message } }))
    }
  }, [refresh])

  // Reset one borrower (its assessment and decisions are cleared) or remove it completely, for the whole team
  const forget = useCallback(async (id, call) => {
    await call(id)
    const without = (x) => { const { [id]: _, ...rest } = x; return rest }
    setResults(without); setRuns(without)
    await refresh()
  }, [refresh])
  const reset = useCallback((id) => forget(id, api.resetAssessment), [forget])
  const remove = useCallback((id) => forget(id, api.removeBorrower), [forget])

  const ctx = useMemo(() => ({ user, role, status, borrowers, decisions, results, runs, run, reset, remove, loadCached, refresh, signOut }), [user, role, status, borrowers, decisions, results, runs, run, reset, remove, loadCached, refresh, signOut])

  const [page, a, b] = route
  const authed = !!user
  const home = role === 'platform' ? 'super-admin' : 'borrowers'
  const open = PUBLIC.includes(page) || page === 'access'
  useEffect(() => {
    if (!checked) return
    if (page === 'access') go('request-access')
    else if (!authed && !open) go('signin')
    else if (authed && page === 'signin') go(home)
    else if (authed && role === 'platform' && page !== 'super-admin') go('super-admin')
    else if (authed && role !== 'platform' && (page === 'platform' || page === 'super-admin')) go('borrowers')
    else if (authed && role !== 'admin' && (page === 'team' || (page === 'borrowers' && a === 'new'))) go('borrowers')
  }, [checked, authed, role, page, a, open, home])

  let view
  if (!checked) view = <p className="muted">Checking your sign-in…</p>
  else if (page === 'request-access' || page === 'access') view = <RequestAccess key="ac" />
  else if (!authed || page === 'signin') view = <SignIn key="in" onSignIn={signIn} googleClientId={status?.google_client_id} />
  else if (role === 'platform') view = <SuperAdmin key="sa" />
  else if (page === 'team') view = <Team key="te" />
  else if (page === 'decisions') view = <Decisions key="de" />
  else if (page === 'borrowers' && a === 'new') view = <AddBorrower key="ad" />
  else if (page === 'borrowers' && a) view = <Case key={'c' + a} id={a} step={b || 'data'} />
  else view = <Borrowers key="bo" />
  const chrome = authed && !open

  return (
    <Ctx.Provider value={ctx}>
      <Stage calm={chrome} />
      {chrome && (
        <header className="ap-nav" data-ui>
          <a className="brand" href="#/borrowers"><Logo size={34} /></a>
          <nav>
            {role === 'platform' ? <a className="on" href="#/super-admin">Company requests</a> : <>
              <a className={page === 'borrowers' ? 'on' : ''} href="#/borrowers">Borrowers</a>
              <a className={page === 'decisions' ? 'on' : ''} href="#/decisions">Decisions</a>
              {role === 'admin' && <a className={page === 'team' ? 'on' : ''} href="#/team">Team</a>}</>}
            <a href="./index.html#top">About</a>
          </nav>
          <div className="ap-user">{user.picture && <img className="user-avatar" src={user.picture} alt="" referrerPolicy="no-referrer" />}<div className="who"><b>{user.name}</b><span>{role === 'platform' ? 'Super admin' : user.org?.demo ? role : `${role} · ${user.org?.name}`}</span><button onClick={signOut}>Sign out</button></div></div>
        </header>
      )}
      <main className="ap-main" data-ui>
        {offline && (
          <div className="ap-banner ap-banner--bad"><b>The backend is not reachable.</b> {offline}</div>
        )}
        {status && !status.configured && authed && role !== 'platform' && (
          <div className="ap-banner ap-banner--warn"><b>Assessments are not set up yet.</b> You can browse the data, but assessments cannot run. {status.error ? `(${status.error})` : ''} Add your AI key as a secret (<code>GEMINI_API_KEY</code> or <code>ANTHROPIC_API_KEY</code>), see <code>supabase/README.md</code>.</div>
        )}
        {status?.mock && authed && role !== 'platform' && (
          <div className="ap-banner ap-banner--warn"><b>Demo mode.</b> Results come from a simple offline script, not a real AI.</div>
        )}
        {/* fade in only: waiting for the old page to fade out could get stuck and leave the screen blank */}
        <motion.div key={page + (a || '')} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
          <Safe key={page + (a || '') + (b || '')}>{view}</Safe>
        </motion.div>
      </main>
    </Ctx.Provider>
  )
}
