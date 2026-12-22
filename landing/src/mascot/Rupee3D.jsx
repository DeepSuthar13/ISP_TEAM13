import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

/* A solid gold rupee sign built from bars, an arc and a leg: no font file needed. */
export default function Rupee3D({ position = [0, 0, 0], scale = 1, spin = 0.5, color = '#f5b83d', float = 0.12, phase = 0 }) {
  const g = useRef()
  const mat = useMemo(() => new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1, emissive: '#b8791a', emissiveIntensity: 0.28 }), [color])
  useFrame((s) => {
    const t = s.clock.elapsedTime + phase
    g.current.rotation.y = Math.sin(t * spin) * 0.7
    g.current.position.y = position[1] + Math.sin(t * 0.9) * float
  })
  const bar = (y) => (
    <mesh position={[0.02, y, 0]} material={mat}><boxGeometry args={[0.78, 0.13, 0.2]} /></mesh>
  )
  return (
    <group ref={g} position={position} scale={scale}>
      {bar(0.52)}{bar(0.22)}
      <mesh position={[-0.08, 0.06, 0]} material={mat}><boxGeometry args={[0.13, 0.9, 0.2]} /></mesh>
      <mesh position={[0.0, 0.2, 0]} rotation={[0, 0, -Math.PI / 2]} material={mat}><torusGeometry args={[0.31, 0.065, 16, 40, Math.PI]} /></mesh>
      <mesh position={[0.18, -0.38, 0]} rotation={[0, 0, 0.62]} material={mat}><boxGeometry args={[0.13, 0.82, 0.2]} /></mesh>
    </group>
  )
}
