import { useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows } from '@react-three/drei'
import Mascot from '../mascot/Mascot.jsx'

function Guide({ state, palette }) {
  const ctl = useRef({ talk: 0, wave: 0, point: 0, cheer: 0, look: [0.4, 0] }).current
  useFrame(() => {
    const s = state.current
    ctl.talk = s.playing && s.talking ? 1 : 0
    ctl.wave = s.kind === 'intro' && s.playing ? 1 : 0
    ctl.point = s.playing && ['chart', 'signal', 'trend'].includes(s.kind) ? 1 : 0
    ctl.cheer = s.kind === 'close' && s.playing ? 1 : 0
  })
  return <Mascot palette={palette} controls={ctl} position={[0, -0.55, 0]} rotation={[0, 0.35, 0]} scale={0.95} />
}

export default function MascotPane({ state, palette }) {
  return (
    <Canvas dpr={[1, 1.6]} camera={{ position: [0, 0.5, 5], fov: 36 }} gl={{ alpha: true, antialias: true }}>
      <ambientLight intensity={1.05} />
      <hemisphereLight args={['#ffffff', '#cfe9ff', 0.7]} />
      <directionalLight position={[2, 4, 4]} intensity={1.6} color="#fff4d6" />
      <Guide state={state} palette={palette} />
      <ContactShadows position={[0, -1.62, 0]} opacity={0.35} scale={4} blur={2.4} far={2} />
    </Canvas>
  )
}
