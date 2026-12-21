import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import Mascot from './Mascot.jsx'
import { drawRupee } from '../brand/rupee.js'

/* A friendly rocket with an open cockpit: the mascot rides in it and waves. `thrust` (0..1+) sets the flame and smoke,
   `shake` adds a launch rumble. Both are plain objects in `ctl`, changed every frame by the parent. */

function emblem() {
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d')
  const grd = g.createRadialGradient(100, 90, 10, 128, 128, 128); grd.addColorStop(0, '#fff3c4'); grd.addColorStop(1, '#f5b83d')
  g.fillStyle = grd; g.beginPath(); g.arc(128, 128, 124, 0, 7); g.fill()
  g.strokeStyle = '#0b2a4a'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke()
  drawRupee(g, 128, 132, 150, '#0b2a4a', 12)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

const SMOKE = 26
export default function Rocket({ ctl, rider = true }) {
  const body = useMemo(() => {
    const pts = [[0, -1.72], [0.2, -1.72], [0.33, -1.55], [0.43, -1.15], [0.47, -0.6], [0.46, -0.2], [0.42, 0.04]].map(([x, y]) => new THREE.Vector2(x, y))
    return new THREE.LatheGeometry(pts, 48)
  }, [])
  const fin = useMemo(() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.42, -0.45); s.lineTo(0.42, -0.72); s.lineTo(0, -0.5); s.closePath(); return s }, [])
  const tex = useMemo(emblem, [])
  const riderG = useRef(), smokeRoot = useRef(), shake = useRef(), flame = useRef(), core = useRef(), smoke = useRef([]), riderCtl = useRef({ wave: 1, look: [0, 0.2] }).current
  const puffs = useMemo(() => Array.from({ length: SMOKE }, () => ({ life: 1, p: new THREE.Vector3(), v: new THREE.Vector3() })), [])
  const k = useRef(0)

  useFrame((s, dt) => {
    dt = Math.min(dt, 0.05)
    const t = s.clock.elapsedTime, th = ctl.thrust || 0
    shake.current.position.x = (Math.random() - 0.5) * 0.05 * (ctl.shake || 0)
    shake.current.rotation.z = (Math.random() - 0.5) * 0.03 * (ctl.shake || 0)
    const f = th > 0.02 ? th * (0.85 + Math.random() * 0.3) : 0.0001
    flame.current.scale.set(0.8 + th * 0.3, f * 1.6, 0.8 + th * 0.3); core.current.scale.set(0.7, f * 1.1, 0.7)
    flame.current.visible = core.current.visible = th > 0.02
    if (riderG.current) riderG.current.visible = ctl.rider !== false
    riderCtl.wave = ctl.wave ?? 1; riderCtl.cheer = ctl.cheer || 0
    // smoke: puffs leave the nozzle while there is thrust, then spread, grow and fade
    k.current += dt * 40 * th
    puffs.forEach((q, i) => {
      if (q.life >= 1 && k.current >= 1) {
        k.current -= 1; q.life = 0; q.p.set((Math.random() - 0.5) * 0.2, (ctl.y || 0) - 1.95, (Math.random() - 0.5) * 0.2)
        q.v.set((Math.random() - 0.5) * 2.2, -1.2 - Math.random() * 1.2, (Math.random() - 0.5) * 1.6)
      }
      const m = smoke.current[i]; if (!m) return
      if (q.life < 1) { q.life += dt * 0.9; q.p.addScaledVector(q.v, dt); q.v.multiplyScalar(0.96); q.v.y += dt * 0.6 }
      m.visible = q.life < 1; m.position.copy(q.p); m.scale.setScalar(0.12 + q.life * 0.55); m.material.opacity = (1 - q.life) * 0.7
    })
    smokeRoot.current.position.y = -(ctl.y || 0)  // smoke stays where it was puffed, the rocket moves on
    if (ctl.idle) shake.current.position.y = Math.sin(t * 2) * 0.03
  })

  return (
    <group>
      <group ref={shake}>
        <mesh geometry={body} castShadow><meshPhysicalMaterial color="#ffffff" roughness={0.25} clearcoat={1} clearcoatRoughness={0.1} side={THREE.DoubleSide} /></mesh>
        <mesh position={[0, 0.04, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.42, 0.055, 14, 48]} /><meshPhysicalMaterial color="#f5b83d" metalness={0.7} roughness={0.25} /></mesh>
        <mesh position={[0, -0.6, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.47, 0.04, 12, 48]} /><meshPhysicalMaterial color="#0b2a4a" roughness={0.3} clearcoat={1} /></mesh>
        <mesh position={[0, -1.2, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[0.43, 0.035, 12, 48]} /><meshPhysicalMaterial color="#12b886" roughness={0.3} clearcoat={1} /></mesh>
        <mesh position={[0, -0.92, 0.462]} rotation={[-0.08, 0, 0]}><circleGeometry args={[0.2, 40]} /><meshStandardMaterial map={tex} roughness={0.35} metalness={0.2} /></mesh>
        {[0, 1, 2].map((i) => (
          <group key={i} rotation={[0, (i / 3) * Math.PI * 2 + Math.PI / 2, 0]}>
            <mesh position={[0.3, -1.05, 0]}><extrudeGeometry args={[fin, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 }]} /><meshPhysicalMaterial color="#0ca5a0" clearcoat={1} roughness={0.25} /></mesh>
          </group>
        ))}
        <mesh position={[0, -1.82, 0]}><cylinderGeometry args={[0.16, 0.24, 0.22, 28]} /><meshStandardMaterial color="#5b6b7c" metalness={0.85} roughness={0.3} /></mesh>
        <group position={[0, -1.93, 0]}>
          <mesh ref={flame} position={[0, -0.5, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.24, 1, 24, 1, true]} /><meshBasicMaterial color="#ff8a1e" transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>
          <mesh ref={core} position={[0, -0.32, 0]} rotation={[Math.PI, 0, 0]}><coneGeometry args={[0.13, 0.7, 20, 1, true]} /><meshBasicMaterial color="#fff2a8" transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} /></mesh>
        </group>
        {rider && <group ref={riderG}><Mascot palette="teal" controls={riderCtl} position={[0, -0.08, 0]} scale={0.5} /></group>}
      </group>
      <group ref={smokeRoot}>{puffs.map((_, i) => (
        <mesh key={i} ref={(r) => (smoke.current[i] = r)} visible={false}>
          <sphereGeometry args={[1, 14, 12]} /><meshStandardMaterial color="#ffffff" roughness={1} transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}</group>
    </group>
  )
}
