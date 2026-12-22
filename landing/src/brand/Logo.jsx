import { useId } from 'react'

/* The LoanGuard mark: a shield (trust, protection) in deep navy with a fine gold border like a seal, a ring of 24 ticks
   (a quiet nod to the wheel on Indian emblems), a rupee sign, and a rising trend line with a spark (the early warning).
   Original artwork: it does not copy any bank's or the RBI's emblem. */
const TICKS = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2, r1 = 21, r2 = i % 2 ? 22.6 : 24
  return [32 + Math.cos(a) * r1, 31 + Math.sin(a) * r1, 32 + Math.cos(a) * r2, 31 + Math.sin(a) * r2]
})

export function LogoMark({ size = 40, animated = true, className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg className={`logomark ${animated ? 'logomark--live' : ''} ${className}`} width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="LoanGuard">
      <defs>
        <linearGradient id={`${id}s`} x1="10" y1="4" x2="54" y2="62" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#14508c" /><stop offset="0.55" stopColor="#0b2a4a" /><stop offset="1" stopColor="#061a30" /></linearGradient>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe29a" /><stop offset="0.5" stopColor="#f5b83d" /><stop offset="1" stopColor="#c98a14" /></linearGradient>
        <linearGradient id={`${id}t`} x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#12b886" /><stop offset="1" stopColor="#5eead4" /></linearGradient>
        <clipPath id={`${id}c`}><path d="M32 3.5 55 11.5v18.6c0 15.2-9.6 25.6-23 31.4C18.6 55.7 9 45.3 9 30.1V11.5Z" /></clipPath>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.5" stopColor="#fff" stopOpacity="0.55" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <path d="M32 3.5 55 11.5v18.6c0 15.2-9.6 25.6-23 31.4C18.6 55.7 9 45.3 9 30.1V11.5Z" fill={`url(#${id}s)`} />
      <path d="M32 3.5 55 11.5v18.6c0 15.2-9.6 25.6-23 31.4C18.6 55.7 9 45.3 9 30.1V11.5Z" fill="none" stroke={`url(#${id}g)`} strokeWidth="1.6" />
      <path d="M32 7.2 51.6 14v16.1c0 13-8.2 22-19.6 27.2C20.6 52.1 12.4 43.1 12.4 30.1V14Z" fill="none" stroke="#f5b83d" strokeOpacity="0.35" strokeWidth="0.7" />
      <g stroke="#9fd4ff" strokeOpacity="0.45" strokeWidth="0.7" strokeLinecap="round">{TICKS.map((t, i) => <line key={i} x1={t[0]} y1={t[1]} x2={t[2]} y2={t[3]} />)}</g>
      <g fill="none" stroke="#fff" strokeWidth="3.1" strokeLinecap="round" strokeLinejoin="round"><path d="M24.5 19.2H39.8M24.5 25.6H39.8M25.6 19.2h5.2a6.3 6.3 0 0 1 0 12.6h-5.2L36.4 43" /></g>
      <path className="logomark__trend" d="M14.5 45 24 38.8 29.5 41.6 40.5 32.6 49.5 24.8" fill="none" stroke={`url(#${id}t)`} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" clipPath={`url(#${id}c)`} />
      <circle className="logomark__spark" cx="49.5" cy="24.8" r="2.6" fill="#ffe29a" stroke="#f5b83d" strokeWidth="1" />
      <g clipPath={`url(#${id}c)`}><rect className="logomark__sheen" x="-30" y="0" width="22" height="64" fill={`url(#${id}h)`} transform="skewX(-18)" /></g>
    </svg>
  )
}

export default function Logo({ size = 38, tag = false }) {
  return (
    <span className="logo">
      <LogoMark size={size} />
      <span className="logo__text"><span className="logo__word">Loan<b>Guard</b></span>{tag && <small className="logo__tag">Early warning · MSME lending</small>}</span>
    </span>
  )
}
