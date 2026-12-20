import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { usePointerInput } from '../tree/ui.jsx'
import { Ctx, go } from './ctx.js'
import { api, analyze } from './api.js'
import { SignIn, Access } from './auth.jsx'
import Borrowers from './borrowers.jsx'
import Case from './case.jsx'
import Decisions from './decisions.jsx'

const FinanceScene = lazy(() => import('../scene/FinanceScene.jsx'))

const parse = () => (location.hash.replace(/^#\/?/, '') || 'signin').split('/')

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
  const [user, setUser] = useState(() => { try { return JSON.parse(sessionStorage.getItem('lg.user')) } catch { return null } })
  const [status, setStatus] = useState(null)
  const [borrowers, setBorrowers] = useState(null)
  const [decisions, setDecisions] = useState([])
  const [results, setResults] = useState({})
  const [runs, setRuns] = useState({})
  const [offline, setOffline] = useState(null)

  const signIn = (u) => { sessionStorage.setItem('lg.user', JSON.stringify(u)); setUser(u); go('borrowers') }
  const signOut = () => { sessionStorage.removeItem('lg.user'); setUser(null); go('signin') }

  const refresh = useCallback(async () => {
    try {
      const [s, b, d] = await Promise.all([api.status(), api.borrowers(), api.decisions()])
      setStatus(s); setBorrowers(b); setDecisions(d); setOffline(null)
    } catch (e) { setOffline(e.message) }
  }, [])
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

  const runAll = useCallback(async () => { for (const b of borrowers || []) await run(b.id) }, [borrowers, run])

  const ctx = useMemo(() => ({ user, status, borrowers, decisions, results, runs, run, runAll, loadCached, refresh, signOut }), [user, status, borrowers, decisions, results, runs, run, runAll, loadCached, refresh])

  const [page, a, b] = route
  const authed = !!user
  useEffect(() => { if (!authed && !['signin', 'access'].includes(page)) go('signin') }, [authed, page])

  let view
  if (!authed || page === 'signin') view = <SignIn key="in" onSignIn={signIn} googleClientId={status?.google_client_id} />
  else if (page === 'access') view = <Access key="ac" />
  else if (page === 'decisions') view = <Decisions key="de" />
  else if (page === 'borrowers' && a) view = <Case key={'c' + a} id={a} step={b || 'data'} />
  else view = <Borrowers key="bo" />
  if (!authed && page === 'access') view = <Access key="ac" />

  return (
    <Ctx.Provider value={ctx}>
      <Stage calm={authed && page !== 'signin'} />
      {authed && page !== 'signin' && page !== 'access' && (
        <header className="ap-nav" data-ui>
          <a className="brand" href="#/borrowers"><span className="brand__mark">L</span>LoanGuard</a>
          <nav>
            <a className={page === 'borrowers' ? 'on' : ''} href="#/borrowers">Borrowers</a>
            <a className={page === 'decisions' ? 'on' : ''} href="#/decisions">My decisions</a>
            <a href="./index.html">About</a>
          </nav>
          <div className="ap-user">{user.picture && <img className="user-avatar" src={user.picture} alt="" referrerPolicy="no-referrer" />}<div className="who"><b>{user.name}</b><span>{user.role} · NBFC credit team</span><button onClick={signOut}>Sign out</button></div></div>
        </header>
      )}
      <main className="ap-main" data-ui>
        {offline && (
          <div className="ap-banner ap-banner--bad"><b>The agent server is not reachable.</b> {offline}</div>
        )}
        {status && !status.configured && authed && (
          <div className="ap-banner ap-banner--warn"><b>Assessments are not set up yet.</b> You can browse the data, but assessments cannot run. {status.error ? `(${status.error})` : ''} Copy <code>agent/.env.example</code> to <code>agent/.env</code>, add your key, and restart the server.</div>
        )}
        {status?.mock && authed && (
          <div className="ap-banner ap-banner--warn"><b>Demo mode.</b> Results come from a simple offline script, not a real AI.</div>
        )}
        <AnimatePresence mode="wait">
          <motion.div key={page + (a || '')} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
            {view}
          </motion.div>
        </AnimatePresence>
      </main>
    </Ctx.Provider>
  )
}
