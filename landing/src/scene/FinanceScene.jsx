import { useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer, RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { store } from '../tree/store.js'
import Mascot from '../mascot/Mascot.jsx'
import Rupee3D from '../mascot/Rupee3D.jsx'
import Rocket from '../mascot/Rocket.jsx'
import { bigNoteTexture } from '../mascot/textures.js'
import { drawRupee } from '../brand/rupee.js'
if (import.meta.env.DEV && typeof window !== 'undefined') window.__lgStore = store   // lets the dev screenshots pause the launch

/* A light, finance-themed 3D scene: gold coins, a rising bar chart with a trend arrow, a shield,
   orbit rings and soft floating bubbles. Reacts to the pointer, to scrolling and to clicks. */

const C = { navy: '#0b2a4a', emerald: '#12b886', teal: '#0ca5a0', sky: '#4dabf7', gold: '#f5b83d', lilac: '#9775fa', peach: '#ffa8a8', mint: '#63e6be' }
const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const rand = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646 }
const ease = (t) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)

function coinFace() {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d')
  const grd = g.createRadialGradient(100, 90, 20, 128, 128, 140)
  grd.addColorStop(0, '#ffe9a8'); grd.addColorStop(0.55, '#f5b83d'); grd.addColorStop(1, '#d68a12')
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256)
  g.strokeStyle = 'rgba(120,70,0,.55)'; g.lineWidth = 7; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.stroke()
  g.lineWidth = 2; g.beginPath(); g.arc(128, 128, 92, 0, 7); g.stroke()
  drawRupee(g, 128, 132, 120, 'rgba(110,60,0,.88)', 12)
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace
  t.center.set(0.5, 0.5); t.rotation = Math.PI / 2   // upright when the coin faces the viewer
  return t
}

function Coins({ spec, kick }) {
  const face = useMemo(coinFace, [])
  const refs = useRef([])
  useFrame((st, dt) => {
    const t = st.clock.elapsedTime
    spec.forEach((s, i) => {
      const m = refs.current[i]; if (!m) return
      // face the viewer and swing left and right (a full spin only when clicked), so the ₹ reads the right way up
      m.rotation.order = 'YXZ'
      m.rotation.y = Math.sin(t * s.spin * 0.8 + s.phase) * 0.75 + kick.angle * (1 + (i % 3) * 0.3)
      m.rotation.x = Math.PI / 2 + Math.sin(t * 0.6 + s.phase) * 0.2
      m.position.y = s.p[1] + (reduce ? 0 : Math.sin(t * s.bob + s.phase) * 0.18) + store.scroll * s.p[1] * 0.5
      m.position.x = s.p[0] * (1 + Math.min(1.5, store.scroll) * 0.7)   // coins fly apart as you scroll
    })
  })
  return spec.map((s, i) => (
    <mesh key={i} ref={(r) => (refs.current[i] = r)} position={s.p} scale={s.r}>
      <cylinderGeometry args={[0.55, 0.55, 0.1, 56]} />
      <meshStandardMaterial attach="material-0" color="#e7a21e" metalness={0.95} roughness={0.25} />
      <meshStandardMaterial attach="material-1" map={face} metalness={0.7} roughness={0.3} />
      <meshStandardMaterial attach="material-2" map={face} metalness={0.7} roughness={0.3} />
    </mesh>
  ))
}

const BAR_COLORS = [C.sky, C.teal, C.emerald, C.mint, C.emerald, C.teal, C.navy]
const BAR_TARGET = [0.9, 1.3, 1.05, 1.9, 2.3, 2.1, 3.0]
function Bars({ kick }) {
  const refs = useRef([])
  const dot = useRef()
  const curve = useMemo(() => new THREE.CatmullRomCurve3(BAR_TARGET.map((h, i) => new THREE.Vector3(-1.45 + i * 0.48, -1.55 + h + 0.35, 0.35))), [])
  useFrame((st) => {
    const t = st.clock.elapsedTime
    BAR_TARGET.forEach((h, i) => {
      const m = refs.current[i]; if (!m) return
      const grow = ease((t - 0.3 - i * 0.12) / 1.4)
      const live = reduce ? 0 : Math.sin(t * 0.9 + i * 0.8) * 0.12 + kick.pulse * 0.25
      const H = Math.max(0.05, (h + live) * grow)
      m.scale.y = H; m.position.y = -1.55 + H / 2
    })
    if (dot.current) { const u = (t * 0.12) % 1; dot.current.position.copy(curve.getPoint(u)) }
  })
  return (
    <group>
      {BAR_TARGET.map((h, i) => (
        <RoundedBox key={i} ref={(r) => (refs.current[i] = r)} args={[0.34, 1, 0.34]} radius={0.08} smoothness={4} position={[-1.45 + i * 0.48, -1.55, 0]}>
          <meshStandardMaterial color={BAR_COLORS[i]} metalness={0.15} roughness={0.28} />
        </RoundedBox>
      ))}
      <mesh><tubeGeometry args={[curve, 80, 0.035, 8, false]} /><meshStandardMaterial color={C.gold} emissive={C.gold} emissiveIntensity={0.35} metalness={0.6} roughness={0.3} /></mesh>
      <mesh ref={dot}><sphereGeometry args={[0.1, 20, 20]} /><meshStandardMaterial color="#fff6d6" emissive={C.gold} emissiveIntensity={1.2} /></mesh>
      <mesh position={[1.62, 1.82, 0.35]} rotation={[0, 0, -0.55]}><coneGeometry args={[0.13, 0.32, 20]} /><meshStandardMaterial color={C.gold} metalness={0.6} roughness={0.3} emissive={C.gold} emissiveIntensity={0.25} /></mesh>
    </group>
  )
}

function Shield({ kick, pos = [-3.0, 0.9, 0.6], scale = 0.7 }) {
  const ref = useRef()
  const { shape, check } = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(0, 1.25); s.lineTo(0.95, 0.95); s.lineTo(0.95, 0.1)
    s.bezierCurveTo(0.95, -0.7, 0.4, -1.1, 0, -1.35); s.bezierCurveTo(-0.4, -1.1, -0.95, -0.7, -0.95, 0.1); s.lineTo(-0.95, 0.95); s.closePath()
    const c = new THREE.Shape()
    ;[[-0.55, 0.02], [-0.38, 0.2], [-0.12, -0.08], [0.42, 0.5], [0.6, 0.32], [-0.12, -0.46]].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath()
    return { shape: s, check: c }
  }, [])
  useFrame((st) => {
    const t = st.clock.elapsedTime
    if (!ref.current) return
    ref.current.rotation.y = Math.sin(t * 0.5) * 0.5 + store.ndc.x * 0.5 + kick.angle * 0.3
    ref.current.rotation.x = Math.sin(t * 0.4) * 0.12 - store.ndc.y * 0.3
    ref.current.position.y = pos[1] + (reduce ? 0 : Math.sin(t * 0.8) * 0.15)
  })
  return (
    <group ref={ref} position={pos} scale={scale}>
      <mesh><extrudeGeometry args={[shape, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 5, curveSegments: 24 }]} />
        <meshPhysicalMaterial color={C.emerald} metalness={0.25} roughness={0.18} clearcoat={1} clearcoatRoughness={0.1} /></mesh>
      <mesh position={[0, 0, 0.4]}><extrudeGeometry args={[check, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }]} />
        <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.35} roughness={0.3} /></mesh>
    </group>
  )
}

function Rings() {
  const a = useRef(), b = useRef(), da = useRef(), db = useRef()
  useFrame((st) => {
    const t = st.clock.elapsedTime
    if (a.current) a.current.rotation.z = t * 0.18
    if (b.current) b.current.rotation.z = -t * 0.12
    if (da.current) da.current.position.set(Math.cos(t * 0.9) * 3.5, Math.sin(t * 0.9) * 3.5, 0)
    if (db.current) db.current.position.set(Math.cos(t * 0.6 + 2) * 4.3, Math.sin(t * 0.6 + 2) * 4.3, 0)
  })
  return (
    <group position={[0, 0.2, -0.6]} rotation={[1.05, 0.25, 0]}>
      <group ref={a}><mesh><torusGeometry args={[3.5, 0.018, 12, 180]} /><meshBasicMaterial color={C.teal} transparent opacity={0.55} /></mesh><mesh ref={da}><sphereGeometry args={[0.11, 16, 16]} /><meshStandardMaterial color={C.gold} emissive={C.gold} emissiveIntensity={0.8} /></mesh></group>
      <group ref={b}><mesh><torusGeometry args={[4.3, 0.014, 12, 200]} /><meshBasicMaterial color={C.sky} transparent opacity={0.5} /></mesh><mesh ref={db}><sphereGeometry args={[0.09, 16, 16]} /><meshStandardMaterial color={C.lilac} emissive={C.lilac} emissiveIntensity={0.8} /></mesh></group>
    </group>
  )
}

function Bubbles({ count = 14 }) {
  const items = useMemo(() => { const r = rand(7); return Array.from({ length: count }, () => ({ p: [1 + r() * 11, (r() - 0.5) * 9, -r() * 6 - 0.5], s: 0.1 + r() * 0.34, c: [C.sky, C.mint, C.lilac, C.peach, C.gold][Math.floor(r() * 5)], sp: 0.2 + r() * 0.5, ph: r() * 6 })) }, [count])
  const refs = useRef([])
  useFrame((st) => { const t = st.clock.elapsedTime; items.forEach((b, i) => { const m = refs.current[i]; if (m && !reduce) { m.position.y = b.p[1] + Math.sin(t * b.sp + b.ph) * 0.5; m.position.x = b.p[0] + Math.cos(t * b.sp * 0.7 + b.ph) * 0.25 } }) })
  return items.map((b, i) => (
    <mesh key={i} ref={(r) => (refs.current[i] = r)} position={b.p} scale={b.s}>
      <sphereGeometry args={[1, 28, 28]} />
      <meshPhysicalMaterial color={b.c} roughness={0.12} metalness={0.05} clearcoat={1} transparent opacity={0.6} />
    </mesh>
  ))
}

function Sparks({ n = 140 }) {
  const ref = useRef()
  const pos = useMemo(() => { const r = rand(3), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = (r() - 0.5) * 18; a[i * 3 + 1] = (r() - 0.5) * 10; a[i * 3 + 2] = (r() - 0.5) * 8 } return a }, [n])
  useFrame((st) => { if (ref.current && !reduce) { ref.current.rotation.y = st.clock.elapsedTime * 0.02; ref.current.position.y = Math.sin(st.clock.elapsedTime * 0.2) * 0.2 } })
  return (
    <points ref={ref}>
      <bufferGeometry><bufferAttribute attach="attributes-position" array={pos} count={n} itemSize={3} /></bufferGeometry>
      <pointsMaterial color={C.teal} size={0.05} transparent opacity={0.55} sizeAttenuation depthWrite={false} />
    </points>
  )
}

// The hero banknote: an original Gandhi line portrait in an oval window, like the watermark on Indian notes.
function BigNote({ position, scale = 1 }) {
  const ref = useRef()
  const tex = useMemo(() => bigNoteTexture(), [])
  useFrame((st) => {
    const t = st.clock.elapsedTime
    ref.current.rotation.y = -0.35 + Math.sin(t * 0.45) * 0.22 + store.ndc.x * 0.15
    ref.current.rotation.x = Math.sin(t * 0.6) * 0.08
    ref.current.rotation.z = 0.08 + Math.sin(t * 0.5) * 0.03
    ref.current.position.y = position[1] + (reduce ? 0 : Math.sin(t * 0.8) * 0.1)
  })
  return (
    <group ref={ref} position={position} scale={scale}>
      <RoundedBox args={[2.56, 1.2, 0.025]} radius={0.012} smoothness={2}>
        <meshPhysicalMaterial attach="material" color="#e8f6ef" roughness={0.6} />
      </RoundedBox>
      <mesh position={[0, 0, 0.014]}><planeGeometry args={[2.5, 1.17]} /><meshStandardMaterial map={tex} roughness={0.55} /></mesh>
      <mesh position={[0, 0, -0.014]} rotation={[0, Math.PI, 0]}><planeGeometry args={[2.5, 1.17]} /><meshStandardMaterial map={tex} roughness={0.55} /></mesh>
    </group>
  )
}

const ease3 = (v) => 1 - Math.pow(1 - Math.min(1, Math.max(0, v)), 3)
const easeBack = (v) => { v = Math.min(1, Math.max(0, v)); const c = 1.5; return 1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2) }
const PAD = -0.78

function Cast({ variant }) {
  const guide = useRef({ wave: 0, talk: 0, cheer: 0 }).current, analyst = useRef({ point: 0, cheer: 0 }).current
  const rocket = useRef({ thrust: 0, shake: 0, y: 0, rider: false, wave: 1, cheer: 0 }).current
  const guideG = useRef(), rocketG = useRef()
  const hero = variant !== 'auth'
  useFrame((st) => {
    const t = st.clock.elapsedTime
    const L = store.launch, e = L.freeze ?? (performance.now() - L.start) / 1000
    const phase = hero ? L.phase : 'ask'
    guide.wave = (t % 9) < 2.6 ? 1 : 0
    guide.talk = phase === 'ask' && hero && t > 2.6 && (t % 9) > 3 && (t % 9) < 5.5 ? 1 : 0
    analyst.point = (t % 12) > 6 && (t % 12) < 9 ? 1 : 0
    analyst.cheer = 0
    let gs = 1, gy = 0, ry = -9, show = false
    rocket.thrust = 0; rocket.shake = 0; rocket.rider = false; rocket.wave = 1; rocket.cheer = 0
    if (phase === 'go') {
      show = true
      guide.cheer = e < 1.05 ? 1 : 0
      ry = e < 1 ? -7 + (PAD + 7) * easeBack(e) : e < 3.3 ? PAD : PAD + 0.5 * (e - 3.3) + 2.4 * Math.pow(e - 3.3, 2)
      rocket.thrust = e < 1 ? 0.55 : e < 1.3 ? 0.08 : e < 3.3 ? 0.2 + 0.5 * ((e - 1.3) / 2) : 1.35
      rocket.shake = e < 1.3 ? 0 : e < 3.3 ? (e - 1.3) / 2 : 0.6
      rocket.rider = e > 1.15
      rocket.cheer = e > 3.3 ? 1 : 0; rocket.wave = e > 3.3 ? 0 : 1
      gy = e < 1 ? 0 : 0.9 * ease3((e - 1) / 0.3); gs = e < 1 ? 1 : 1 - ease3((e - 1) / 0.25)
      analyst.cheer = e > 3.3 ? 1 : 0
    } else if (phase === 'gone') {
      gs = 0
    } else if (phase === 'land') {
      show = e < 3.4
      ry = e < 1.8 ? 8 - (8 - PAD) * ease3(e / 1.8) : e < 2.3 ? PAD : PAD - 7 * Math.pow(Math.min(1, (e - 2.3) / 1.1), 2)
      rocket.thrust = e < 1.8 ? 0.45 * (1 - e / 1.8) + 0.1 : 0
      rocket.rider = e < 2.0
      gs = e < 2.0 ? 0 : easeBack((e - 2.0) / 0.45); gy = e < 2.0 ? 0.6 : 0.6 * (1 - ease3((e - 2.0) / 0.45))
      guide.cheer = e > 2.0 && e < 3.2 ? 1 : 0
    }
    if (phase !== 'go' && phase !== 'land') guide.cheer = 0
    if (guideG.current) { guideG.current.visible = gs > 0.01; guideG.current.scale.setScalar(Math.max(0.001, gs)); guideG.current.position.y = gy }
    if (rocketG.current) { rocketG.current.visible = show; rocketG.current.position.y = ry; rocket.y = ry }
  })
  return (
    <group>
      {variant === 'auth' ? (
        <Mascot palette="teal" controls={guide} follow position={[-1.6, 0.9, 1.7]} scale={0.6} />
      ) : (
        <>
          <group ref={guideG}><Mascot palette="teal" controls={guide} follow position={[0.15, -0.95, 1.7]} scale={0.78} /></group>
          <group ref={rocketG} position={[0.15, -9, 1.7]} visible={false} scale={0.95}><Rocket ctl={rocket} /></group>
          <Mascot palette="saffron" accessory="magnifier" controls={analyst} follow position={[-2.2, -1.25, 1.2]} rotation={[0, 0.3, 0]} scale={0.56} phase={1.7} />
          <BigNote position={[-2.6, 0.75, 1.9]} scale={1.18} />
        </>
      )}
      {!hero && <Rupee3D position={[-0.25, 2.5, 0.3]} scale={0.95} />}
      <Rupee3D position={[3.1, 2.2, -0.6]} scale={0.5} color="#e7a21e" phase={2} />
    </group>
  )
}

function World({ variant }) {
  const group = useRef()
  const { viewport, size } = useThree()
  const kick = useRef({ angle: 0, v: 0, pulse: 0, last: 0 }).current
  const coins = useMemo(() => {
    const r = rand(11)
    const base = [[-1.5, 3.1, 0.8, 0.7], [2.2, 1.0, 0.2, 0.55], [-3.4, -0.6, 0.4, 0.55], [3.4, -0.4, 0.2, 0.6], [3.3, -1.4, 0.2, 0.45], [-1.6, 2.0, -1.2, 0.5]]
    return base.map(([x, y, z, rr]) => ({ p: [x, y, z], r: rr, spin: 0.5 + r() * 0.9, bob: 0.6 + r() * 0.6, phase: r() * 6 }))
  }, [])
  useFrame((st, dt) => {
    const g = group.current; if (!g) return
    // clicks: spin the coins and pulse the bars
    const newest = store.taps[store.taps.length - 1]
    if (newest && newest.id !== kick.last) { kick.last = newest.id; kick.v = 14; kick.pulse = 1 }
    kick.angle += kick.v * dt; kick.v *= Math.pow(0.04, dt); kick.pulse *= Math.pow(0.1, dt)
    const wide = size.width / size.height > 1.05
    const tx = variant === 'app' ? (wide ? viewport.width * 0.3 : 0) : variant === 'auth' ? (wide ? viewport.width * 0.31 : 0) : wide ? viewport.width * 0.27 : 0
    const ty = (variant === 'app' ? -1.3 : wide ? 0 : 1.6) + store.scroll * 1.4
    const intro = reduce ? 1 : easeBack(st.clock.elapsedTime / 1.6)   // the scene pops in on load
    const sc = intro * (variant === 'app' ? 0.6 : variant === 'auth' ? 1.05 : 0.92) * (wide ? Math.min(1.15, viewport.width / 13) : 0.62)
    g.position.x += (tx - g.position.x) * Math.min(1, dt * 3); g.position.y += (ty - g.position.y) * Math.min(1, dt * 3)
    g.scale.setScalar(Math.max(0.001, st.clock.elapsedTime < 1.6 ? sc : g.scale.x + (sc - g.scale.x) * Math.min(1, dt * 3)))
    g.rotation.z = (1 - intro) * 0.6
    g.rotation.y += (store.ndc.x * 0.38 - g.rotation.y) * Math.min(1, dt * 2.5)
    g.rotation.x += (-store.ndc.y * 0.18 - g.rotation.x) * Math.min(1, dt * 2.5)
  })
  return (
    <>
      <Bubbles />
      <Sparks />
      <group ref={group}>
        <Rings />
        <Bars kick={kick} />
        <Shield kick={kick} {...(variant === 'hero' ? { pos: [-2.75, 2.6, -0.4], scale: 0.5 } : {})} />
        <Coins spec={coins} kick={kick} />
        {variant !== 'app' && <Cast variant={variant} />}
      </group>
    </>
  )
}

export default function FinanceScene({ variant = 'hero' }) {
  return (
    <Canvas dpr={[1, 1.75]} camera={{ position: [0, 0.2, 9], fov: 42 }} gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }} style={{ position: 'absolute', inset: 0 }}>
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#ffffff', '#cfe9ff', 0.8]} />
      <directionalLight position={[4, 6, 5]} intensity={1.6} color="#fff4d6" />
      <directionalLight position={[-5, 2, 3]} intensity={0.6} color="#bfe4ff" />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={3} position={[0, 5, 3]} scale={[10, 3, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={1.6} position={[-6, 0, 2]} scale={[3, 6, 1]} color="#bfe4ff" />
        <Lightformer form="rect" intensity={1.6} position={[6, 1, 2]} scale={[3, 6, 1]} color="#fff0c2" />
      </Environment>
      <World variant={variant} />
    </Canvas>
  )
}
