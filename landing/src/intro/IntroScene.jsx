import { useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import Rocket from '../mascot/Rocket.jsx'
import Rupee3D from '../mascot/Rupee3D.jsx'

/* The launch pad for the opening screen: a rocket with the mascot in it, a gantry that swings away, soft clouds,
   floating rupee signs. `clock` = { phase: 'idle' | 'go', start } drives the countdown and lift-off. */

const LIFT = 2.0                    // seconds after "Let's go" when the rocket leaves the pad
const ease3 = (v) => 1 - Math.pow(1 - Math.min(1, Math.max(0, v)), 3)

function Clouds() {
  const items = useMemo(() => Array.from({ length: 26 }, (_, i) => ({
    x: (i / 25 - 0.5) * 16 + Math.sin(i * 7.3) * 0.5, y: -2.55 + Math.sin(i * 3.1) * 0.25, z: 0.6 + Math.cos(i * 5.7) * 1.2,
    s: 0.55 + ((i * 37) % 10) / 14,
  })), [])
  const g = useRef()
  useFrame((st) => { g.current.position.x = Math.sin(st.clock.elapsedTime * 0.15) * 0.3 })
  return (
    <group ref={g}>
      {items.map((c, i) => (
        <mesh key={i} position={[c.x, c.y, c.z]} scale={[c.s * 1.4, c.s, c.s]}>
          <sphereGeometry args={[1, 24, 18]} /><meshStandardMaterial color="#ffffff" roughness={1} />
        </mesh>
      ))}
    </group>
  )
}

function Gantry({ clock }) {
  const arm = useRef()
  useFrame(() => {
    const e = clock.current.phase === 'go' ? (performance.now() - clock.current.start) / 1000 : 0
    arm.current.rotation.y = -ease3(e / 1.2) * 1.3          // the access arm swings away during the countdown
  })
  const teal = <meshPhysicalMaterial color="#0ca5a0" roughness={0.35} clearcoat={0.6} />
  return (
    <group position={[-1.35, -2.1, -0.2]}>
      {[-0.22, 0.22].map((x) => <mesh key={x} position={[x, 1.6, 0]}>{<boxGeometry args={[0.07, 3.2, 0.07]} />}{teal}</mesh>)}
      {Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} position={[0, 0.25 + i * 0.45, 0]} rotation={[0, 0, i % 2 ? 0.9 : -0.9]}><boxGeometry args={[0.6, 0.04, 0.04]} />{teal}</mesh>
      ))}
      <group ref={arm} position={[0.22, 2.45, 0]}>
        <mesh position={[0.45, 0, 0]}><boxGeometry args={[0.9, 0.08, 0.16]} /><meshPhysicalMaterial color="#f5b83d" metalness={0.6} roughness={0.3} /></mesh>
      </group>
      <mesh position={[0, 3.25, 0]}><sphereGeometry args={[0.09, 16, 16]} /><meshBasicMaterial color="#ff6b6b" /></mesh>
    </group>
  )
}

function Pad() {
  return (
    <group position={[0, -2.2, 0]}>
      <mesh><cylinderGeometry args={[1.05, 1.25, 0.22, 48]} /><meshPhysicalMaterial color="#e9eef4" roughness={0.4} clearcoat={0.4} /></mesh>
      <mesh position={[0, 0.115, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.7, 0.82, 48]} /><meshBasicMaterial color="#f5b83d" /></mesh>
      <mesh position={[0, 0.116, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.95, 1.0, 48]} /><meshBasicMaterial color="#0ca5a0" /></mesh>
    </group>
  )
}

function Flight({ clock }) {
  const g = useRef()
  const ctl = useRef({ thrust: 0, shake: 0, y: 0, rider: true, wave: 1, cheer: 0, idle: true }).current
  const { camera } = useThree()
  useFrame(() => {
    const c = clock.current, e = c.phase === 'go' ? (performance.now() - c.start) / 1000 : -1
    let y = 0
    if (e < 0) { ctl.thrust = 0; ctl.shake = 0; ctl.wave = 1; ctl.cheer = 0; ctl.idle = true }
    else if (e < LIFT) { ctl.idle = false; ctl.thrust = 0.15 + 0.5 * (e / LIFT); ctl.shake = e / LIFT; ctl.wave = 0; ctl.cheer = 0 }
    else { const f = e - LIFT; y = 0.6 * f + 3.2 * f * f; ctl.thrust = 1.4; ctl.shake = 0.5; ctl.cheer = 1 }
    g.current.position.y = y; ctl.y = y
    // the camera follows the rocket a little way, then lets it go
    const target = 0.6 + Math.min(2.2, y * 0.45)
    camera.position.y += (target - camera.position.y) * 0.08
    camera.lookAt(0, camera.position.y - 0.6, 0)
  })
  return <group ref={g}><Rocket ctl={ctl} /></group>
}

// The pad sits on the right on wide screens (the question is on the left) and in the middle on phones.
function Placed({ children }) {
  const g = useRef(), { size } = useThree()
  useFrame(() => { const wide = size.width / size.height > 1.1; g.current.position.x += ((wide ? 2.1 : 0.35) - g.current.position.x) * 0.2; g.current.position.y = wide ? 0 : -0.35; g.current.scale.setScalar(wide ? 1 : 0.8) })
  return <group ref={g}>{children}</group>
}

export default function IntroScene({ clock }) {
  return (
    <Canvas dpr={[1, 1.75]} camera={{ position: [0, 0.6, 8], fov: 40 }} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#ffffff', '#ffe3b8', 0.8]} />
      <directionalLight position={[4, 6, 5]} intensity={1.6} color="#fff4d6" />
      <Environment resolution={64}>
        <Lightformer form="rect" intensity={3} position={[0, 5, 3]} scale={[10, 3, 1]} color="#ffffff" />
        <Lightformer form="rect" intensity={1.5} position={[6, 1, 2]} scale={[3, 6, 1]} color="#fff0c2" />
      </Environment>
      <Placed>
        <Flight clock={clock} />
        <Gantry clock={clock} />
        <Pad />
      </Placed>
      <Clouds />
      <Rupee3D position={[-3.6, 1.6, -1]} scale={0.55} phase={0.4} />
      <Rupee3D position={[3.9, 2.1, -1.5]} scale={0.45} phase={2.1} color="#e7a21e" />
      <Rupee3D position={[0.4, 2.7, -2]} scale={0.35} phase={3.3} />
    </Canvas>
  )
}
