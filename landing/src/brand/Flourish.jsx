import { motion, useScroll, useTransform } from 'framer-motion'
import { RUPEE_D } from './rupee.js'

const SHIELD = 'M0 -78 L62 -54 V2 Q62 52 0 82 Q-62 52 -62 2 V-54 Z'

/* Decorative pieces for the light theme: a guilloche seal with the LoanGuard shield (banknote-style watermark) and rupee coins that drift at
   different speeds as the page scrolls. Purely visual, hidden from screen readers. */

export function Seal({ size = 360, className = '', style }) {
  return (
    <motion.svg className={'seal ' + className} style={style} width={size} height={size} viewBox="-30 -20 260 280" aria-hidden="true">
      <circle cx="100" cy="120" r="132" fill="none" stroke="currentColor" strokeWidth="1" opacity=".5" />
      <circle cx="100" cy="120" r="124" fill="none" stroke="currentColor" strokeWidth=".6" strokeDasharray="2 4" opacity=".6" />
      <ellipse cx="100" cy="120" rx="96" ry="116" fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".5" />
      <g fill="none" stroke="currentColor" strokeWidth=".7" opacity=".55">
        {Array.from({ length: 24 }, (_, i) => <ellipse key={i} cx="100" cy="120" rx="80" ry="40" transform={`rotate(${i * 7.5} 100 120)`} />)}
      </g>
      <path d={SHIELD} transform="translate(100 120) scale(.72)" fill="currentColor" opacity=".55" />
      <path d={RUPEE_D} transform="translate(73 94) scale(.52)" fill="none" stroke="#fff" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
    </motion.svg>
  )
}

const COINS = [
  { x: '45%', y: '14%', s: 50, v: -120, r: 40 }, { x: '90%', y: '8%', s: 38, v: -60, r: -30 },
  { x: '94%', y: '58%', s: 64, v: -170, r: 60 }, { x: '47%', y: '84%', s: 42, v: -90, r: -50 },
]
function Coin({ c }) {
  const { scrollYProgress } = useScroll()
  const y = useTransform(scrollYProgress, [0, 1], [0, c.v * 4])
  const rot = useTransform(scrollYProgress, (v) => Math.sin(v * 9 + c.r) * 16)   // sways, so the ₹ never turns upside down
  return (
    <motion.svg className="fcoin" style={{ left: c.x, top: c.y, y, rotate: rot }} width={c.s} height={c.s} viewBox="0 0 64 64" aria-hidden="true">
      <defs><radialGradient id={'fc' + c.x} cx=".35" cy=".3" r=".9"><stop offset="0" stopColor="#fff1b8" /><stop offset=".55" stopColor="#f5b83d" /><stop offset="1" stopColor="#d68a12" /></radialGradient></defs>
      <circle cx="32" cy="32" r="30" fill={`url(#fc${c.x})`} stroke="#b9770e" strokeWidth="2" />
      <circle cx="32" cy="32" r="24" fill="none" stroke="#b9770e" strokeOpacity=".5" strokeWidth="1.5" />
      <path d={RUPEE_D} transform="translate(14 13) scale(.36)" fill="none" stroke="#8a5206" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
    </motion.svg>
  )
}
// A small LoanGuard note with the shield emblem, tumbling gently as you scroll.
const NOTES = [{ x: '82%', y: '120%', v: -900, r: -18, ry: 40 }, { x: '2%', y: '190%', v: -1300, r: 14, ry: -45 }, { x: '86%', y: '300%', v: -1500, r: 22, ry: 35 }]
function Note({ n }) {
  const { scrollYProgress } = useScroll()
  const y = useTransform(scrollYProgress, [0, 1], [0, n.v])
  const rotate = useTransform(scrollYProgress, [0, 1], [n.r, -n.r])
  const rotateY = useTransform(scrollYProgress, [0, 1], [0, n.ry])
  return (
    <motion.svg className="fnote" style={{ left: n.x, top: n.y, y, rotate, rotateY, transformPerspective: 800 }} width="190" height="90" viewBox="0 0 380 180">
      <defs><linearGradient id={'ng' + n.x} x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#eefbf5" /><stop offset=".6" stopColor="#cfeee0" /><stop offset="1" stopColor="#f8e6c2" /></linearGradient></defs>
      <rect x="3" y="3" width="374" height="174" rx="10" fill={`url(#ng${n.x})`} stroke="#0b6e62" strokeWidth="4" />
      <rect x="12" y="12" width="356" height="156" rx="6" fill="none" stroke="#0b6e62" strokeOpacity=".5" strokeWidth="1.5" />
      <rect x="168" y="12" width="7" height="156" fill="#0b3d4a" opacity=".35" />
      <ellipse cx="270" cy="90" rx="62" ry="74" fill="#fff" fillOpacity=".7" stroke="#0b6e62" strokeWidth="3" />
      <path d={SHIELD} transform="translate(270 90) scale(.62)" fill="#12a184" stroke="#0b3d4a" strokeWidth="5" />
      <path d={RUPEE_D} transform="translate(253 74) scale(.33)" fill="none" stroke="#fff" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
      <path d={RUPEE_D} transform="translate(28 22) scale(.8)" fill="none" stroke="#0b3d4a" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" />
      <text x="30" y="140" fontFamily="Georgia, serif" fontWeight="700" fontSize="22" fill="#0b3d4a">LOANGUARD</text>
    </motion.svg>
  )
}

export const Floaters = () => (
  <div className="floaters" aria-hidden="true">
    {COINS.map((c) => <Coin key={c.x} c={c} />)}
    {NOTES.map((n) => <Note key={n.x} n={n} />)}
  </div>
)
