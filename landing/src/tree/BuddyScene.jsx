import { useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows } from '@react-three/drei'
import Mascot from '../mascot/Mascot.jsx'

function Walker({ m }) {
  const g = useRef(), ctl = useRef({ walk: 0, cheer: 0, wave: 0, look: [0, 0] }).current
  useFrame((s, dt) => {
    const q = m.current
    ctl.walk = q.walk; ctl.cheer = q.cheer
    ctl.wave = q.walk < 0.05 && (s.clock.elapsedTime % 7) < 1.8 ? 1 : 0
    const target = q.walk > 0.05 ? (q.dir > 0 ? -0.55 : 0.55) : 0
    g.current.rotation.y += (target - g.current.rotation.y) * Math.min(1, dt * 6)
  })
  return <group ref={g}><Mascot palette="saffron" controls={ctl} position={[0, -0.35, 0]} scale={0.82} phase={0.6} /></group>
}

export default function BuddyScene({ m }) {
  return (
    <Canvas dpr={[1, 1.6]} camera={{ position: [0, 0.4, 4.4], fov: 34 }} gl={{ alpha: true, antialias: true }}>
      <ambientLight intensity={1.1} />
      <directionalLight position={[2, 4, 4]} intensity={1.6} color="#fff4d6" />
      <hemisphereLight args={['#ffffff', '#cfe9ff', 0.7]} />
      <Walker m={m} />
      <ContactShadows position={[0, -1.32, 0]} opacity={0.35} scale={3} blur={2.2} far={2} />
    </Canvas>
  )
}
