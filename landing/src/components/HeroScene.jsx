import { useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import { makeSymbolTextures, makeGlowTexture } from './textures.js'

const CYAN = new THREE.Color('#38d6ff')
const BLUE = new THREE.Color('#2f6bff')
const R = 1.6 // sphere radius

/* ---------- helpers ---------- */

function fibonacciSphere(n, radius) {
  const pts = []
  const phi = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2
    const r = Math.sqrt(1 - y * y)
    const t = phi * i
    pts.push(new THREE.Vector3(Math.cos(t) * r * radius, y * radius, Math.sin(t) * r * radius))
  }
  return pts
}

const reducedMotion =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const isSmall = () => typeof window !== 'undefined' && window.innerWidth < 768

/* ---------- holographic core ---------- */

const coreVert = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vPos;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    vPos = position;
    gl_Position = projectionMatrix * mv;
  }
`
const coreFrag = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCyan;
  uniform vec3 uBlue;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vPos;
  void main() {
    float fres = pow(1.0 - max(dot(normalize(vNormal), normalize(vView)), 0.0), 2.6);
    // scanlines drifting upward
    float scan = 0.5 + 0.5 * sin(vPos.y * 38.0 - uTime * 1.6);
    scan = mix(0.55, 1.0, smoothstep(0.2, 1.0, scan));
    // slow energy band
    float band = smoothstep(0.0, 0.04, abs(fract(vPos.y * 0.35 - uTime * 0.12) - 0.5) - 0.46) ;
    vec3 col = mix(uBlue, uCyan, fres);
    float a = (0.07 + fres * 0.85) * scan + band * 0.06;
    gl_FragColor = vec4(col * (0.6 + fres * 1.6), a);
  }
`

function Core() {
  const mat = useRef()
  const wire = useRef()
  useFrame((s) => {
    mat.current.uniforms.uTime.value = s.clock.elapsedTime
    wire.current.rotation.y = s.clock.elapsedTime * 0.05
    wire.current.rotation.x = Math.sin(s.clock.elapsedTime * 0.15) * 0.1
  })
  return (
    <group>
      <mesh>
        <sphereGeometry args={[R, 96, 96]} />
        <shaderMaterial
          ref={mat}
          vertexShader={coreVert}
          fragmentShader={coreFrag}
          uniforms={{ uTime: { value: 0 }, uCyan: { value: CYAN }, uBlue: { value: BLUE } }}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      {/* inner dark body gives depth */}
      <mesh scale={0.985}>
        <sphereGeometry args={[R, 48, 48]} />
        <meshBasicMaterial color="#020816" transparent opacity={0.72} depthWrite />
      </mesh>
      {/* latitude / longitude lattice */}
      <mesh ref={wire} scale={1.004}>
        <icosahedronGeometry args={[R, 5]} />
        <meshBasicMaterial
          color="#2a8dff"
          wireframe
          transparent
          opacity={0.13}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  )
}

/* ---------- glowing network on the sphere ---------- */

const nodeVert = /* glsl */ `
  attribute float aPhase;
  attribute float aSize;
  uniform float uTime;
  uniform float uPx;
  varying float vPulse;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vPulse = 0.55 + 0.45 * sin(uTime * 1.8 + aPhase);
    gl_PointSize = aSize * (0.65 + vPulse * 0.7) * uPx * (6.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`
const nodeFrag = /* glsl */ `
  varying float vPulse;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float core = smoothstep(0.5, 0.0, d);
    float halo = pow(core, 2.2);
    vec3 c = mix(vec3(0.18, 0.5, 1.0), vec3(0.75, 0.97, 1.0), core * core);
    gl_FragColor = vec4(c, halo * (0.55 + vPulse * 0.6));
    if (gl_FragColor.a < 0.01) discard;
  }
`

function Network({ count }) {
  const group = useRef()
  const mat = useRef()
  const { points, lines, phases, sizes } = useMemo(() => {
    const pts = fibonacciSphere(count, R * 1.012)
    const pos = new Float32Array(count * 3)
    const ph = new Float32Array(count)
    const sz = new Float32Array(count)
    pts.forEach((p, i) => {
      pos.set([p.x, p.y, p.z], i * 3)
      ph[i] = Math.random() * 6.28
      sz[i] = 10 + Math.random() * 18
    })
    // connect near neighbours
    const seg = []
    const maxD = (R * 2 * Math.PI) / Math.sqrt(count) * 1.25
    for (let i = 0; i < count; i++) {
      let links = 0
      for (let j = i + 1; j < count && links < 3; j++) {
        if (pts[i].distanceTo(pts[j]) < maxD) {
          seg.push(pts[i].x, pts[i].y, pts[i].z, pts[j].x, pts[j].y, pts[j].z)
          links++
        }
      }
    }
    return { points: pos, lines: new Float32Array(seg), phases: ph, sizes: sz }
  }, [count])

  useFrame((s, dt) => {
    mat.current.uniforms.uTime.value = s.clock.elapsedTime
    group.current.rotation.y += dt * (reducedMotion ? 0.02 : 0.09)
  })

  return (
    <group ref={group}>
      <lineSegments>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" array={lines} count={lines.length / 3} itemSize={3} />
        </bufferGeometry>
        <lineBasicMaterial
          color="#3a9bff"
          transparent
          opacity={0.32}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" array={points} count={count} itemSize={3} />
          <bufferAttribute attach="attributes-aPhase" array={phases} count={count} itemSize={1} />
          <bufferAttribute attach="attributes-aSize" array={sizes} count={count} itemSize={1} />
        </bufferGeometry>
        <shaderMaterial
          ref={mat}
          vertexShader={nodeVert}
          fragmentShader={nodeFrag}
          uniforms={{ uTime: { value: 0 }, uPx: { value: Math.min(window.devicePixelRatio, 2) } }}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  )
}

/* ---------- orbital rings ---------- */

function Ring({ radius, tilt, speed, beads = 1, dashed = false, color = '#38d6ff', glow }) {
  const spin = useRef()
  const beadRefs = useRef([])
  useFrame((s, dt) => {
    spin.current.rotation.z += dt * speed * (reducedMotion ? 0.25 : 1)
  })
  const dashGeo = useMemo(() => {
    const pts = []
    for (let i = 0; i <= 256; i++) {
      const a = (i / 256) * Math.PI * 2
      pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0))
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts)
    return g
  }, [radius])
  const lineObj = useMemo(() => {
    const l = new THREE.Line(
      dashGeo,
      new THREE.LineDashedMaterial({
        color,
        dashSize: 0.09,
        gapSize: 0.07,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
    l.computeLineDistances()
    return l
  }, [dashGeo, color])

  return (
    <group rotation={tilt}>
      <group ref={spin}>
        {dashed ? (
          <primitive object={lineObj} />
        ) : (
          <mesh>
            <torusGeometry args={[radius, 0.0065, 8, 256]} />
            <meshBasicMaterial color={color} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        )}
        {Array.from({ length: beads }).map((_, i) => {
          const a = (i / beads) * Math.PI * 2
          return (
            <group key={i} position={[Math.cos(a) * radius, Math.sin(a) * radius, 0]}>
              <mesh>
                <sphereGeometry args={[0.045, 16, 16]} />
                <meshBasicMaterial color="#eaffff" toneMapped={false} />
              </mesh>
              <sprite scale={[0.45, 0.45, 1]}>
                <spriteMaterial map={glow} color={color} transparent blending={THREE.AdditiveBlending} depthWrite={false} />
              </sprite>
            </group>
          )
        })}
      </group>
    </group>
  )
}

function Rings({ glow }) {
  return (
    <group>
      <Ring radius={2.15} tilt={[1.25, 0.2, 0]} speed={0.22} beads={2} glow={glow} />
      <Ring radius={2.65} tilt={[1.0, -0.5, 0.3]} speed={-0.15} beads={3} dashed glow={glow} color="#4d8bff" />
      <Ring radius={3.2} tilt={[1.45, 0.45, -0.2]} speed={0.1} beads={1} glow={glow} color="#7fe9ff" />
      <Ring radius={3.75} tilt={[0.8, 0.1, 0.6]} speed={-0.07} beads={2} dashed glow={glow} color="#2f6bff" />
    </group>
  )
}

/* ---------- transaction data streams ---------- */

function Streams({ streams, perStream }) {
  const ref = useRef()
  const data = useMemo(() => {
    const out = []
    for (let s = 0; s < streams; s++) {
      const a = (s / streams) * Math.PI * 2 + Math.random() * 0.4
      const y = (Math.random() - 0.5) * 3.2
      const start = new THREE.Vector3(Math.cos(a) * 6.5, y * 1.6, Math.sin(a) * 6.5 - 1)
      const end = new THREE.Vector3(Math.cos(a + 0.6) * R, y * 0.35, Math.sin(a + 0.6) * R)
      const mid = start.clone().lerp(end, 0.55).add(new THREE.Vector3(0, 1.2 * (Math.random() - 0.3), 0))
      out.push({
        curve: new THREE.CatmullRomCurve3([start, mid, end]),
        speed: 0.06 + Math.random() * 0.06,
        offset: Math.random(),
      })
    }
    return out
  }, [streams])

  const total = streams * perStream
  const positions = useMemo(() => new Float32Array(total * 3), [total])
  const colors = useMemo(() => {
    const c = new Float32Array(total * 3)
    const col = new THREE.Color()
    for (let i = 0; i < total; i++) {
      col.copy(BLUE).lerp(CYAN, Math.random())
      c.set([col.r, col.g, col.b], i * 3)
    }
    return c
  }, [total])
  const tmp = useMemo(() => new THREE.Vector3(), [])

  useFrame((s) => {
    const t = s.clock.elapsedTime * (reducedMotion ? 0.3 : 1)
    let k = 0
    for (const st of data) {
      for (let i = 0; i < perStream; i++) {
        // particles trail one another along the curve
        const u = (st.offset + t * st.speed - (i / perStream) * 0.45 + 2) % 1
        st.curve.getPoint(u, tmp)
        positions[k++] = tmp.x
        positions[k++] = tmp.y
        positions[k++] = tmp.z
      }
    }
    ref.current.geometry.attributes.position.needsUpdate = true
  })

  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" array={positions} count={total} itemSize={3} />
        <bufferAttribute attach="attributes-color" array={colors} count={total} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial
        size={0.05}
        vertexColors
        transparent
        opacity={0.9}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  )
}

/* ---------- floating financial symbols ---------- */

function Symbols({ textures, glow }) {
  const items = useMemo(() => {
    const keys = ['upi', 'bank', 'gst', 'inr', 'usd', 'shield', 'chart', 'eur']
    return keys.map((k, i) => {
      const a = (i / keys.length) * Math.PI * 2 + 0.4
      const rad = 3.0 + (i % 3) * 0.55
      return {
        key: k,
        base: new THREE.Vector3(Math.cos(a) * rad, ((i * 37) % 7) / 7 * 3 - 1.5, Math.sin(a) * rad * 0.7),
        phase: i * 1.7,
        scale: 0.62 + (i % 3) * 0.1,
      }
    })
  }, [])
  const refs = useRef([])
  const group = useRef()
  useFrame((s, dt) => {
    const t = s.clock.elapsedTime
    group.current.rotation.y += dt * (reducedMotion ? 0.01 : 0.05)
    items.forEach((it, i) => {
      const o = refs.current[i]
      if (o) o.position.set(it.base.x, it.base.y + Math.sin(t * 0.8 + it.phase) * 0.12, it.base.z)
    })
  })
  return (
    <group ref={group}>
      {items.map((it, i) => (
        <group key={it.key} ref={(el) => (refs.current[i] = el)}>
          <sprite scale={[it.scale * 2.2, it.scale * 2.2, 1]}>
            <spriteMaterial map={glow} color="#2f6bff" transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} />
          </sprite>
          <sprite scale={[it.scale, it.scale, 1]}>
            <spriteMaterial map={textures[it.key]} transparent depthWrite={false} toneMapped={false} />
          </sprite>
        </group>
      ))}
    </group>
  )
}

/* ---------- ambient dust & stars ---------- */

function Dust({ count }) {
  const ref = useRef()
  const pos = useMemo(() => {
    const p = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const r = 3 + Math.random() * 9
      const th = Math.random() * Math.PI * 2
      const ph = Math.acos(2 * Math.random() - 1)
      p.set([r * Math.sin(ph) * Math.cos(th), r * Math.cos(ph) * 0.7, r * Math.sin(ph) * Math.sin(th) - 2], i * 3)
    }
    return p
  }, [count])
  useFrame((s, dt) => {
    ref.current.rotation.y += dt * 0.012
  })
  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" array={pos} count={count} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial color="#8fd8ff" size={0.025} transparent opacity={0.55} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

/* ---------- rig: layout, parallax and rotation ---------- */

function Rig({ children }) {
  const outer = useRef()
  const inner = useRef()
  const mouse = useRef({ x: 0, y: 0 })
  const { size, camera } = useThree()

  useEffect(() => {
    const move = (e) => {
      mouse.current.x = (e.clientX / window.innerWidth) * 2 - 1
      mouse.current.y = (e.clientY / window.innerHeight) * 2 - 1
    }
    const leave = () => (mouse.current = { x: 0, y: 0 })
    window.addEventListener('pointermove', move, { passive: true })
    window.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerleave', leave)
    }
  }, [])

  // Sphere sits right of centre on wide screens, behind the copy on narrow ones.
  const aspect = size.width / size.height
  const wide = aspect > 1.15
  const targetX = wide ? Math.min(2.25, aspect * 1.1) : 0
  const targetY = wide ? 0 : 1.55
  const scale = wide ? Math.min(1.0, 0.62 + aspect * 0.16) : Math.max(0.5, aspect * 0.9)

  useFrame((s, dt) => {
    const k = 1 - Math.exp(-dt * 3)
    const mx = reducedMotion ? 0 : mouse.current.x
    const my = reducedMotion ? 0 : mouse.current.y
    // whole-scene tilt follows the pointer
    outer.current.rotation.y += (mx * 0.35 - outer.current.rotation.y) * k
    outer.current.rotation.x += (my * 0.18 - outer.current.rotation.x) * k
    // camera drifts opposite for layered parallax depth
    camera.position.x += (-mx * 0.45 - camera.position.x) * k
    camera.position.y += (my * 0.3 - camera.position.y) * k
    camera.lookAt(0, 0, 0)
    // gentle idle float
    inner.current.position.y = Math.sin(s.clock.elapsedTime * 0.6) * 0.08
    inner.current.rotation.y += dt * (reducedMotion ? 0.015 : 0.06)
  })

  return (
    <group position={[targetX, targetY, 0]} scale={scale}>
      <group ref={outer}>
        <group ref={inner}>{children}</group>
      </group>
    </group>
  )
}

/* ---------- scene ---------- */

function Scene() {
  const small = isSmall()
  const textures = useMemo(() => makeSymbolTextures(), [])
  const glow = useMemo(() => makeGlowTexture(), [])
  useEffect(
    () => () => {
      Object.values(textures).forEach((t) => t.dispose())
      glow.dispose()
    },
    [textures, glow]
  )

  return (
    <>
      <fog attach="fog" args={['#03060f', 9, 22]} />
      <Dust count={small ? 220 : 520} />
      <Rig>
        <Core />
        <Network count={small ? 70 : 120} />
        <Rings glow={glow} />
        <Streams streams={small ? 5 : 8} perStream={small ? 28 : 46} />
        <Symbols textures={textures} glow={glow} />
        {/* soft halo behind the sphere for cinematic bloom */}
        <sprite scale={[9, 9, 1]} position={[0, 0, -1.2]}>
          <spriteMaterial map={glow} color="#1a4dff" transparent opacity={0.38} blending={THREE.AdditiveBlending} depthWrite={false} />
        </sprite>
      </Rig>
    </>
  )
}

export default function HeroScene() {
  const [dpr, setDpr] = useState([1, 1.75])
  return (
    <Canvas
      dpr={dpr}
      camera={{ position: [0, 0, 8.2], fov: 42, near: 0.1, far: 60 }}
      gl={{ antialias: false, alpha: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0)
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.05
      }}
    >
      <Scene />
      <EffectComposer multisampling={0} disableNormalPass>
        <Bloom intensity={1.15} luminanceThreshold={0.18} luminanceSmoothing={0.7} mipmapBlur />
        <Vignette eskil={false} offset={0.2} darkness={0.7} />
      </EffectComposer>
    </Canvas>
  )
}
