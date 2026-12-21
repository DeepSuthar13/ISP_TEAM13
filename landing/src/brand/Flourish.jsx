import { motion, useScroll, useTransform } from 'framer-motion'
import { PORTRAIT } from './portrait.js'

/* Decorative pieces for the light theme: an engraved-portrait seal (banknote-style watermark) and rupee coins that drift at
   different speeds as the page scrolls. Purely visual, hidden from screen readers. */

export function PortraitSeal({ size = 360, className = '' }) {
  const [w, h] = PORTRAIT.box
  return (
    <svg className={'seal ' + className} width={size} height={size} viewBox="-30 -20 260 280" aria-hidden="true">
      <circle cx="100" cy="120" r="132" fill="none" stroke="currentColor" strokeWidth="1" opacity=".5" />
      <circle cx="100" cy="120" r="124" fill="none" stroke="currentColor" strokeWidth=".6" strokeDasharray="2 4" opacity=".6" />
      <ellipse cx="100" cy="120" rx="96" ry="116" fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".5" />
      <g fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" opacity=".75" transform={`translate(${(200 - w) / 2} 0)`}>
        {PORTRAIT.lines.map((d, i) => <path key={i} d={d} />)}
        <g strokeWidth=".5" opacity=".6">{PORTRAIT.hatch.map((d, i) => <path key={'h' + i} d={d} />)}</g>
      </g>
    </svg>
  )
}

const COINS = [
  { x: '6%', y: '12%', s: 54, v: -120, r: 40 }, { x: '90%', y: '8%', s: 38, v: -60, r: -30 },
  { x: '94%', y: '58%', s: 64, v: -170, r: 60 }, { x: '3%', y: '70%', s: 44, v: -90, r: -50 },
]
function Coin({ c }) {
  const { scrollYProgress } = useScroll()
  const y = useTransform(scrollYProgress, [0, 1], [0, c.v * 4])
  const rot = useTransform(scrollYProgress, [0, 1], [0, c.r * 6])
  return (
    <motion.svg className="fcoin" style={{ left: c.x, top: c.y, y, rotate: rot }} width={c.s} height={c.s} viewBox="0 0 64 64" aria-hidden="true">
      <defs><radialGradient id={'fc' + c.x} cx=".35" cy=".3" r=".9"><stop offset="0" stopColor="#fff1b8" /><stop offset=".55" stopColor="#f5b83d" /><stop offset="1" stopColor="#d68a12" /></radialGradient></defs>
      <circle cx="32" cy="32" r="30" fill={`url(#fc${c.x})`} stroke="#b9770e" strokeWidth="2" />
      <circle cx="32" cy="32" r="24" fill="none" stroke="#b9770e" strokeOpacity=".5" strokeWidth="1.5" />
      <text x="32" y="43" textAnchor="middle" fontSize="30" fontFamily="Inter, system-ui, sans-serif" fontWeight="700" fill="#8a5206">₹</text>
    </motion.svg>
  )
}
export const Floaters = () => <div className="floaters" aria-hidden="true">{COINS.map((c) => <Coin key={c.x} c={c} />)}</div>
