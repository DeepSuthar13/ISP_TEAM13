import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { PALETTES, noteTexture, noteBack } from './textures.js'
import { store } from '../tree/store.js'

/* "Note-ji": an original 3D banknote character. A rounded paper body printed like a banknote (guilloche, security thread,
   24-spoke wheel, engraved portrait medallion), a cream head with a navy LoanGuard cap, white gloves, small shoes.
   `controls` is a plain object the parent can change every frame: { wave, point, cheer, talk, look:[x,y], walk }.
   Everything idles on its own (breathing, blinking, a gentle sway) and, with `follow`, the head turns to the pointer. */

const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const lerp = (a, b, k) => a + (b - a) * k
const damp = (a, b, dt, speed = 8) => a + (b - a) * (1 - Math.exp(-speed * dt))

function shieldShape() {
  const s = new THREE.Shape()
  s.moveTo(0, 0.5); s.lineTo(0.4, 0.37); s.lineTo(0.4, 0.04)
  s.bezierCurveTo(0.4, -0.3, 0.17, -0.44, 0, -0.56); s.bezierCurveTo(-0.17, -0.44, -0.4, -0.3, -0.4, 0.04); s.lineTo(-0.4, 0.37); s.closePath()
  return s
}

const Eye = ({ x, blink }) => (
  <group position={[x, 0.07, 0.425]} ref={blink}>
    <mesh scale={[1, 1.28, 0.55]}><sphereGeometry args={[0.105, 24, 24]} /><meshPhysicalMaterial color="#ffffff" roughness={0.2} clearcoat={1} /></mesh>
    <mesh position={[0.012, -0.005, 0.045]} scale={[1, 1.2, 0.6]}><sphereGeometry args={[0.066, 20, 20]} /><meshStandardMaterial color="#17324d" roughness={0.3} /></mesh>
    <mesh position={[0.03, 0.03, 0.075]}><sphereGeometry args={[0.02, 12, 12]} /><meshBasicMaterial color="#ffffff" /></mesh>
  </group>
)

export default function Mascot({ palette = 'teal', accessory = 'none', controls, follow = false, position = [0, 0, 0], rotation = [0, 0, 0], scale = 1, phase = 0 }) {
  const P = PALETTES[palette]
  const front = useMemo(() => noteTexture(palette), [palette])
  const back = useMemo(() => noteBack(palette), [palette])
  const shield = useMemo(() => shieldShape(), [])
  const c = controls || {}
  const root = useRef(), body = useRef(), head = useRef(), armL = useRef(), armR = useRef(), legL = useRef(), legR = useRef()
  const eyeL = useRef(), eyeR = useRef(), smile = useRef(), mouth = useRef(), browL = useRef(), browR = useRef()
  const st = useRef({ look: [0, 0], wave: 0, point: 0, cheer: 0, talk: 0, walk: 0, nextBlink: 2 + phase })

  const skin = <meshPhysicalMaterial color="#ffe3b8" roughness={0.42} clearcoat={0.5} clearcoatRoughness={0.3} />
  const glove = <meshPhysicalMaterial color="#ffffff" roughness={0.35} clearcoat={0.6} />
  const navy = <meshPhysicalMaterial color="#0b2a4a" roughness={0.35} clearcoat={0.7} clearcoatRoughness={0.2} />

  useFrame((state, dt) => {
    dt = Math.min(dt, 0.05)
    const t = state.clock.elapsedTime + phase, s = st.current
    s.wave = damp(s.wave, c.wave || 0, dt, 6); s.point = damp(s.point, c.point || 0, dt, 6); s.cheer = damp(s.cheer, c.cheer || 0, dt, 6)
    s.talk = damp(s.talk, c.talk || 0, dt, 10); s.walk = damp(s.walk, c.walk || 0, dt, 6)
    const tx = follow ? store.ndc.x : (c.look?.[0] || 0), ty = follow ? store.ndc.y : (c.look?.[1] || 0)
    s.look[0] = damp(s.look[0], tx, dt, 5); s.look[1] = damp(s.look[1], ty, dt, 5)
    const idle = reduce ? 0 : 1
    root.current.position.y = position[1] + Math.sin(t * 1.6) * 0.045 * idle + Math.abs(Math.sin(t * 6)) * 0.06 * s.walk + s.cheer * Math.abs(Math.sin(t * 7)) * 0.16
    body.current.rotation.z = Math.sin(t * 0.9) * 0.025 * idle + Math.sin(t * 6) * 0.04 * s.walk
    body.current.scale.y = 1 + Math.sin(t * 1.6) * 0.012 * idle
    head.current.rotation.y = s.look[0] * 0.55 + Math.sin(t * 0.7) * 0.05 * idle + s.talk * Math.sin(t * 5) * 0.05
    head.current.rotation.x = -s.look[1] * 0.3 + Math.sin(t * 1.1) * 0.025 * idle + s.talk * Math.sin(t * 9) * 0.03
    head.current.rotation.z = Math.sin(t * 0.6) * 0.03 * idle
    // arms (positive z rotation swings the right arm outwards and up)
    const sw = Math.sin(t * 6) * 0.5 * s.walk
    armR.current.rotation.z = lerp(0.16 + Math.sin(t * 1.3) * 0.03 * idle, 2.45 + Math.sin(t * 9) * 0.32, s.wave)
    armR.current.rotation.z = lerp(armR.current.rotation.z, 1.5, s.point)
    armR.current.rotation.z = lerp(armR.current.rotation.z, 2.7 + Math.sin(t * 8) * 0.15, s.cheer)
    armR.current.rotation.x = lerp(sw, -0.5, s.point)
    armL.current.rotation.z = lerp(-0.16 - Math.sin(t * 1.3 + 1) * 0.03 * idle, -2.7 - Math.sin(t * 8) * 0.15, s.cheer)
    armL.current.rotation.x = -sw
    legL.current.rotation.x = Math.sin(t * 6) * 0.6 * s.walk; legR.current.rotation.x = -Math.sin(t * 6) * 0.6 * s.walk
    // blink
    s.nextBlink -= dt
    let k = 1
    if (s.nextBlink < 0) { k = Math.max(0.08, Math.abs(s.nextBlink) < 0.06 ? 0.08 : 1); if (s.nextBlink < -0.14) s.nextBlink = 2.5 + Math.random() * 2.5 }
    eyeL.current.scale.y = eyeR.current.scale.y = k
    // mouth: a smile at rest, an open mouth while talking
    const open = s.talk > 0.08 ? 0.2 + Math.abs(Math.sin(t * 13)) * 0.8 * s.talk : 0
    smile.current.visible = open === 0; mouth.current.visible = open > 0
    mouth.current.scale.set(1, 0.25 + open, 1)
    browL.current.position.y = browR.current.position.y = 0.2 + s.cheer * 0.03 + s.talk * Math.sin(t * 4) * 0.01
  })

  return (
    <group ref={root} position={position} rotation={rotation} scale={scale}>
      {/* body: the banknote */}
      <group ref={body}>
        <RoundedBox args={[1.02, 1.36, 0.15]} radius={0.05} smoothness={4} castShadow>
          <meshPhysicalMaterial map={front} roughness={0.55} clearcoat={0.25} clearcoatRoughness={0.5} />
        </RoundedBox>
        <mesh position={[0, 0, -0.077]} rotation={[0, Math.PI, 0]}><planeGeometry args={[1.0, 1.34]} /><meshStandardMaterial map={back} roughness={0.7} /></mesh>
        {/* sash with a gold clasp: ties the body to the head */}
        <mesh position={[0, 0.69, 0]}><boxGeometry args={[0.5, 0.07, 0.17]} /><meshPhysicalMaterial color={P.accent} metalness={0.7} roughness={0.28} /></mesh>

        {/* head */}
        <group ref={head} position={[0, 1.2, 0]}>
          <mesh scale={[1.03, 0.96, 0.96]} castShadow><sphereGeometry args={[0.5, 48, 40]} />{skin}</mesh>
          <Eye x={-0.18} blink={eyeL} /><Eye x={0.18} blink={eyeR} />
          <mesh ref={browL} position={[-0.18, 0.2, 0.44]} rotation={[0, 0, 0.12]}><capsuleGeometry args={[0.014, 0.12, 4, 8]} /><meshStandardMaterial color="#6b4a2b" /></mesh>
          <mesh ref={browR} position={[0.18, 0.2, 0.44]} rotation={[0, 0, -0.12]}><capsuleGeometry args={[0.014, 0.12, 4, 8]} /><meshStandardMaterial color="#6b4a2b" /></mesh>
          <mesh position={[-0.29, -0.06, 0.37]} rotation={[0, -0.5, 0]}><circleGeometry args={[0.07, 20]} /><meshBasicMaterial color="#ff9d9d" transparent opacity={0.45} /></mesh>
          <mesh position={[0.29, -0.06, 0.37]} rotation={[0, 0.5, 0]}><circleGeometry args={[0.07, 20]} /><meshBasicMaterial color="#ff9d9d" transparent opacity={0.45} /></mesh>
          <mesh position={[0, -0.04, 0.475]} scale={[1, 0.8, 0.8]}><sphereGeometry args={[0.04, 16, 16]} /><meshStandardMaterial color="#f2c48c" roughness={0.5} /></mesh>
          <mesh ref={smile} position={[0, -0.155, 0.452]} rotation={[0, 0, Math.PI]}><torusGeometry args={[0.12, 0.016, 10, 28, Math.PI]} /><meshStandardMaterial color="#8a3b2b" /></mesh>
          <mesh ref={mouth} position={[0, -0.185, 0.45]} visible={false}><sphereGeometry args={[0.085, 20, 14]} /><meshStandardMaterial color="#6e1f2a" roughness={0.6} /></mesh>
          {/* cap */}
          <group position={[0, 0.09, 0]} rotation={[-0.12, 0, 0]}>
            <mesh castShadow><sphereGeometry args={[0.535, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.46]} />{navy}</mesh>
            <mesh position={[0, 0.04, 0.05]} rotation={[0.1, 0, 0]} scale={[1, 1, 1.28]}><cylinderGeometry args={[0.545, 0.545, 0.045, 40, 1, false, -1.05, 2.1]} />{navy}</mesh>
            <mesh position={[0, 0.2, 0.5]} rotation={[-0.35, 0, 0]} scale={0.3}><extrudeGeometry args={[shield, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }]} /><meshPhysicalMaterial color="#f5b83d" metalness={0.85} roughness={0.25} /></mesh>
            <mesh position={[0, 0.2, 0.546]} rotation={[-0.35, 0, 0]}><planeGeometry args={[0.1, 0.1]} /><meshBasicMaterial color="#0b2a4a" transparent opacity={0} /></mesh>
          </group>
        </group>

        {/* arms: pivots at the shoulders */}
        <group ref={armL} position={[-0.6, 0.45, 0]}>
          <mesh position={[0, -0.28, 0]} castShadow><capsuleGeometry args={[0.075, 0.5, 6, 14]} />{skin}</mesh>
          <mesh position={[0, -0.64, 0]}><sphereGeometry args={[0.125, 20, 20]} />{glove}</mesh>
          {accessory === 'clipboard' && (
            <group position={[0.03, -0.66, 0.16]} rotation={[0.2, 0, 0.1]}>
              <mesh><boxGeometry args={[0.46, 0.6, 0.04]} /><meshPhysicalMaterial color="#c98a3d" roughness={0.5} clearcoat={0.3} /></mesh>
              <mesh position={[0, 0, 0.03]}><boxGeometry args={[0.38, 0.5, 0.012]} /><meshStandardMaterial color="#ffffff" /></mesh>
              {[0.15, 0.05, -0.05].map((y) => <mesh key={y} position={[0, y, 0.04]}><boxGeometry args={[0.28, 0.018, 0.004]} /><meshBasicMaterial color="#12b886" /></mesh>)}
              <mesh position={[0, 0.3, 0.035]}><boxGeometry args={[0.16, 0.06, 0.05]} /><meshStandardMaterial color="#9aa7b5" metalness={0.8} roughness={0.3} /></mesh>
            </group>
          )}
        </group>
        <group ref={armR} position={[0.6, 0.45, 0]}>
          <mesh position={[0, -0.28, 0]} castShadow><capsuleGeometry args={[0.075, 0.5, 6, 14]} />{skin}</mesh>
          <mesh position={[0, -0.64, 0]}><sphereGeometry args={[0.125, 20, 20]} />{glove}</mesh>
          {accessory === 'magnifier' && (
            <group position={[0, -0.72, 0.1]} rotation={[0.3, 0, 0.5]}>
              <mesh position={[0, -0.16, 0]}><capsuleGeometry args={[0.028, 0.34, 4, 10]} /><meshPhysicalMaterial color="#8a5a2b" roughness={0.4} clearcoat={0.5} /></mesh>
              <mesh position={[0, 0.25, 0]}><torusGeometry args={[0.2, 0.035, 14, 40]} /><meshPhysicalMaterial color="#f5b83d" metalness={0.9} roughness={0.2} /></mesh>
              <mesh position={[0, 0.25, 0]}><circleGeometry args={[0.2, 36]} /><meshPhysicalMaterial color="#bfe8ff" transparent opacity={0.35} roughness={0.05} clearcoat={1} /></mesh>
            </group>
          )}
        </group>

        {/* legs */}
        {[[-0.26, legL], [0.26, legR]].map(([x, ref]) => (
          <group key={x} ref={ref} position={[x, -0.66, 0]}>
            <mesh position={[0, -0.22, 0]} castShadow><capsuleGeometry args={[0.085, 0.3, 6, 12]} />{skin}</mesh>
            <mesh position={[0, -0.47, 0.07]} scale={[1.05, 0.55, 1.5]} castShadow><sphereGeometry args={[0.14, 20, 16]} />{navy}</mesh>
          </group>
        ))}
      </group>
    </group>
  )
}
