import { useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, RoundedBox, ContactShadows } from '@react-three/drei'
import * as THREE from 'three'
import Mascot from '../mascot/Mascot.jsx'
import Rupee3D from '../mascot/Rupee3D.jsx'
import { cardTexture } from '../mascot/textures.js'

export const SCENE_LEN = 3.75
export const TOTAL = SCENE_LEN * 4

const clamp = (v) => Math.min(1, Math.max(0, v))
const ease = (v) => 1 - Math.pow(1 - clamp(v), 3)
const back = (v) => { v = clamp(v); const c = 1.70158; return 1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2) }
const seg = (t, a, b) => clamp((t - a) / (b - a))

function Card({ tex, w = 1.5, h = 0.94, pos = [0, 0, 0], rot = [0, 0, 0], s = 1, refCb }) {
  return (
    <group ref={refCb} position={pos} rotation={rot} scale={s}>
      <mesh position={[0.03, -0.04, -0.03]}><planeGeometry args={[w, h]} /><meshBasicMaterial color="#0b2a4a" transparent opacity={0.08} /></mesh>
      <mesh><planeGeometry args={[w, h]} /><meshBasicMaterial map={tex} transparent toneMapped={false} /></mesh>
    </group>
  )
}

function useCards() {
  return useMemo(() => ({
    gst: cardTexture({ key: 'gst', title: 'GST returns', icon: '🧾', color: '#0ca5a0', tag: 'monthly', lines: ['Sales  ₹ 18.2 L', { w: 0.7 }, { w: 0.5 }] }),
    bank: cardTexture({ key: 'bank', title: 'Bank statement', icon: '🏦', color: '#4dabf7', tag: '12 months', lines: ['Credits  ₹ 11.4 L', { w: 0.65 }, { w: 0.8 }] }),
    cibil: cardTexture({ key: 'cibil', title: 'Credit report', icon: '📈', color: '#9775fa', tag: 'score', lines: ['Score  742 → 688', { w: 0.6 }, { w: 0.4 }] }),
    f1: cardTexture({ key: 'f1', title: 'EMI bounced', icon: '⚠', color: '#f08c00', tag: 'flag 1', lines: ['2 returns in 3 months', { w: 0.7 }] }),
    f2: cardTexture({ key: 'f2', title: 'Sales vs bank gap', icon: '⚠', color: '#e8590c', tag: 'flag 2', lines: ['GST 18.2 L, bank 11.4 L', { w: 0.6 }] }),
    f3: cardTexture({ key: 'f3', title: 'Credit score slide', icon: '⚠', color: '#f08c00', tag: 'flag 3', lines: ['54 points in 6 months', { w: 0.5 }] }),
    rep: cardTexture({ key: 'rep', w: 640, h: 420, title: 'Borrower report', icon: '📋', color: '#0b2a4a', tag: 'for analysts', lines: ['Rating: Concerning', 'Evidence for each flag', { w: 0.7 }, { w: 0.5 }] }),
    d1: cardTexture({ key: 'd1', w: 360, h: 140, title: 'Dismiss', color: '#868e96' }),
    d2: cardTexture({ key: 'd2', w: 360, h: 140, title: 'Watch-list', color: '#12b886', tag: '✓' }),
    d3: cardTexture({ key: 'd3', w: 360, h: 140, title: 'Call', color: '#4dabf7' }),
    d4: cardTexture({ key: 'd4', w: 360, h: 140, title: 'Escalate', color: '#e8590c' }),
  }), [])
}

function Portal({ t }) {
  const ring = useRef(), glow = useRef(), all = useRef()
  useFrame((s) => {
    const k0 = 1 - seg(t.current, SCENE_LEN - 0.2, SCENE_LEN + 0.4)
    all.current.visible = k0 > 0.01; all.current.scale.setScalar(Math.max(0.001, k0))
    ring.current.rotation.z = s.clock.elapsedTime * 0.5
    const k = 1 + Math.sin(s.clock.elapsedTime * 2.4) * 0.04
    glow.current.scale.set(k, k, 1)
  })
  return (
    <group ref={all} position={[2.2, 0.1, -0.2]}>
      <mesh ref={glow}><circleGeometry args={[1.1, 48]} /><meshBasicMaterial color="#c3fae8" transparent opacity={0.55} /></mesh>
      <mesh ref={ring}><torusGeometry args={[1.12, 0.05, 16, 90]} /><meshPhysicalMaterial color="#0ca5a0" clearcoat={1} roughness={0.2} /></mesh>
      <mesh position={[0, 0, 0.02]}><ringGeometry args={[0.7, 0.72, 64]} /><meshBasicMaterial color="#f5b83d" /></mesh>
      <Rupee3D position={[0, 0.05, 0.1]} scale={0.5} spin={1.2} float={0.03} />
    </group>
  )
}

function Beam({ t }) {
  const r = useRef()
  useFrame(() => {
    const p = seg(t.current, SCENE_LEN, SCENE_LEN * 2)
    r.current.visible = p > 0 && p < 1
    r.current.position.y = -0.7 + Math.sin(p * Math.PI * 3) * 0.95 + 0.7
    r.current.position.y = 1 - p * 2
  })
  return <mesh ref={r} position={[2.2, 0, 0.6]}><planeGeometry args={[2.6, 0.06]} /><meshBasicMaterial color="#12b886" transparent opacity={0.8} /></mesh>
}

function Compare({ t }) {
  const a = useRef(), b = useRef(), grp = useRef(), gap = useRef()
  useFrame(() => {
    const p = seg(t.current, SCENE_LEN + 0.5, SCENE_LEN + 2.2)
    const out = 1 - seg(t.current, SCENE_LEN * 2 - 0.3, SCENE_LEN * 2)
    grp.current.visible = p > 0 && out > 0
    grp.current.scale.setScalar(Math.max(0.001, back(seg(t.current, SCENE_LEN + 0.3, SCENE_LEN + 1)) * out))
    a.current.scale.y = Math.max(0.01, ease(p) * 1.8); a.current.position.y = a.current.scale.y / 2 - 0.95
    b.current.scale.y = Math.max(0.01, ease(p) * 1.12); b.current.position.y = b.current.scale.y / 2 - 0.95
    gap.current.visible = p > 0.95; gap.current.scale.setScalar(0.9 + Math.sin(t.current * 6) * 0.06)
  })
  const lab = useMemo(() => [cardTexture({ key: 'la', w: 340, h: 120, title: 'GST sales', color: '#0ca5a0' }), cardTexture({ key: 'lb', w: 340, h: 120, title: 'Bank credits', color: '#4dabf7' }), cardTexture({ key: 'lg', w: 340, h: 120, title: 'Gap!', color: '#e8590c' })], [])
  return (
    <group ref={grp} position={[2.2, 0, 0.5]}>
      <RoundedBox ref={a} args={[0.62, 1, 0.4]} radius={0.08} position={[-0.6, -0.9, 0]}><meshPhysicalMaterial color="#0ca5a0" clearcoat={0.8} roughness={0.3} /></RoundedBox>
      <RoundedBox ref={b} args={[0.62, 1, 0.4]} radius={0.08} position={[0.6, -0.9, 0]}><meshPhysicalMaterial color="#4dabf7" clearcoat={0.8} roughness={0.3} /></RoundedBox>
      <Card tex={lab[0]} w={1.1} h={0.39} pos={[-0.6, -1.25, 0.3]} />
      <Card tex={lab[1]} w={1.1} h={0.39} pos={[0.6, -1.25, 0.3]} />
      <group ref={gap} position={[0.6, 1.2, 0.3]}><Card tex={lab[2]} w={0.8} h={0.38} /></group>
    </group>
  )
}

function Docs({ t, tex }) {
  const refs = useRef([])
  const spec = [
    { k: 'gst', from: [-4.4, 2.9, 0], rest: [0.6, 1.35, 0.2], delay: 0.5 },
    { k: 'bank', from: [-4.8, 0.2, 0], rest: [0.8, 0.0, 0.2], delay: 1.0 },
    { k: 'cibil', from: [-4.4, -2.6, 0], rest: [0.6, -1.35, 0.2], delay: 1.5 },
  ]
  useFrame(() => {
    const tt = t.current
    spec.forEach((d, i) => {
      const g = refs.current[i]; if (!g) return
      const fly = ease(seg(tt, d.delay, d.delay + 1.5))                    // fly in towards the portal
      const into = ease(seg(tt, 2.6 + i * 0.2, 3.5 + i * 0.1))             // then slide into the portal
      const x = THREE.MathUtils.lerp(d.from[0], d.rest[0], fly) + into * 1.9
      const y = THREE.MathUtils.lerp(d.from[1], d.rest[1], fly) + Math.sin(tt * 1.6 + i) * 0.04
      g.position.set(x, y, d.rest[2] + 0.2 * fly)
      g.rotation.set(0, (1 - fly) * 0.9, (1 - fly) * 0.35 - into * 0.2)
      const sc = (0.5 + 0.5 * fly) * (1 - into * 0.75)
      g.scale.setScalar(Math.max(0.001, sc))
      // later scenes: the documents sit small beside the portal and fade away
      g.visible = tt < SCENE_LEN + 0.5
    })
  })
  return spec.map((d, i) => <Card key={d.k} refCb={(r) => (refs.current[i] = r)} tex={tex[d.k]} />)
}

function Flags({ t, tex }) {
  const refs = useRef([])
  const keys = ['f1', 'f2', 'f3']
  useFrame(() => {
    const tt = t.current, s0 = SCENE_LEN * 2
    const out = 1 - seg(tt, SCENE_LEN * 3 - 0.3, SCENE_LEN * 3)
    keys.forEach((k, i) => {
      const g = refs.current[i]; if (!g) return
      const p = back(seg(tt, s0 + 0.2 + i * 0.55, s0 + 0.9 + i * 0.55))
      g.visible = tt > s0 + 0.2 + i * 0.55 && out > 0
      g.position.set(2.2 + (1 - p) * 3, 1.15 - i * 1.12, 0.3)
      g.scale.setScalar(Math.max(0.001, 0.8 * p * out))
      g.rotation.z = (1 - p) * 0.2
    })
  })
  return keys.map((k, i) => <Card key={k} refCb={(r) => (refs.current[i] = r)} tex={tex[k]} w={2.1} h={1.31} />)
}

function Report({ t, tex }) {
  const rep = useRef(), btn = useRef([]), chip = useRef(), tick = useRef()
  const dk = ['d1', 'd2', 'd3', 'd4']
  useFrame(() => {
    const tt = t.current, s0 = SCENE_LEN * 3
    const p = back(seg(tt, s0 + 0.1, s0 + 0.8))
    rep.current.visible = tt > s0 + 0.05; rep.current.scale.setScalar(Math.max(0.001, p))
    chip.current.scale.setScalar(1 + Math.sin(tt * 4) * 0.05 * (tt > s0 + 0.8 ? 1 : 0))
    dk.forEach((k, i) => {
      const g = btn.current[i]; if (!g) return
      const q = back(seg(tt, s0 + 1.1 + i * 0.15, s0 + 1.7 + i * 0.15))
      g.visible = tt > s0 + 1.1 + i * 0.15; g.scale.setScalar(Math.max(0.001, q))
      const sel = i === 1 ? ease(seg(tt, s0 + 2.5, s0 + 3.0)) : 0                        // "Watch-list" gets chosen
      g.scale.multiplyScalar(1 + sel * 0.14)
    })
  })
  const chipTex = useMemo(() => cardTexture({ key: 'chip', w: 360, h: 120, title: 'Concerning', color: '#e8590c' }), [])
  return (
    <group position={[2.2, 0.15, 0.3]}>
      <group ref={rep}><Card tex={tex.rep} w={2.5} h={1.64} pos={[0, 0.5, 0]} />
        <group ref={chip} position={[0.75, 0.98, 0.1]}><Card tex={chipTex} w={0.95} h={0.32} /></group></group>
      {dk.map((k, i) => (
        <group key={k} ref={(r) => (btn.current[i] = r)} position={[-0.95 + i * 0.64, -1.0, 0.2]}><Card tex={tex[k]} w={0.62} h={0.24} /></group>
      ))}
    </group>
  )
}

function Cast({ t, playing, talking }) {
  const ctl = useRef({ wave: 0, point: 0, cheer: 0, talk: 0, look: [0.25, 0] }).current
  useFrame(() => {
    const tt = t.current
    ctl.talk = playing.current && talking.current ? 1 : 0
    ctl.wave = playing.current && tt < 1.6 ? 1 : 0
    ctl.point = playing.current && ((tt > 4 && tt < 7) || (tt > 8 && tt < 11)) ? 1 : 0
    ctl.cheer = tt > TOTAL - 1.8 && tt < TOTAL ? 1 : 0
    ctl.look = [0.35, 0]
  })
  return <Mascot palette="teal" controls={ctl} position={[-2.7, -1.0, 0.8]} rotation={[0, 0.3, 0]} scale={0.95} />
}

function Fit() {
  const { camera, size } = useThree()
  useFrame(() => { const a = size.width / size.height; const z = 7.6 * Math.max(1, 1.7 / a); camera.position.z += (z - camera.position.z) * 0.2; camera.position.x = a < 1.3 ? 0.4 : 0 })
  return null
}

export default function ExplainerScene({ t, playing, talking, active }) {
  const tex = useCards()
  return (
    <Canvas dpr={[1, 1.6]} frameloop={active ? 'always' : 'never'} camera={{ position: [0, 0.1, 7.6], fov: 40 }} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.95} />
      <hemisphereLight args={['#ffffff', '#cfe9ff', 0.8]} />
      <directionalLight position={[3, 5, 5]} intensity={1.5} color="#fff4d6" />
      <Environment resolution={64}>
        <Lightformer form="rect" intensity={3} position={[0, 5, 3]} scale={[10, 3, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={1.4} position={[6, 1, 2]} scale={[3, 6, 1]} color="#fff0c2" />
      </Environment>
      <Fit />
      <Cast t={t} playing={playing} talking={talking} />
      <Portal t={t} />
      <Docs t={t} tex={tex} />
      <Beam t={t} />
      <Compare t={t} />
      <Flags t={t} tex={tex} />
      <Report t={t} tex={tex} />
      <ContactShadows position={[0, -1.95, 0]} opacity={0.3} scale={14} blur={2.6} far={4} />
    </Canvas>
  )
}
