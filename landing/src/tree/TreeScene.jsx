import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import { buildTree, GROUND_Y } from './treeGen.js'
import { makeSymbols, makeGlow } from './symbols.js'

const reduced =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const small = () => typeof window !== 'undefined' && window.innerWidth < 768

/* ---- shared GLSL: organic sway and travelling energy pulses ---- */
const COMMON = /* glsl */ `
  uniform float uTime;
  vec3 sway(vec3 p) {
    float h = clamp((p.y + 3.4) / 6.5, 0.0, 1.2);
    float a = h * h * 0.2;
    return vec3(
      sin(uTime * 0.42 + p.y * 0.9 + p.z * 0.6),
      0.25 * sin(uTime * 0.5 + p.x),
      cos(uTime * 0.36 + p.y * 0.8 + p.x * 0.6)
    ) * a;
  }
  float pulseAt(float d, float r) {
    float a = pow(fract(d * 0.26 - uTime * 0.5 + r), 16.0);
    float b = pow(fract(d * 0.17 - uTime * 0.33 + r * 2.3 + 0.37), 22.0);
    return a + b * 0.9;
  }
`

const lineVert = /* glsl */ `
  ${COMMON}
  attribute vec3 aColor;
  attribute float aDist;
  attribute float aRand;
  attribute float aDepth;
  uniform float uBase;
  varying vec3 vColor;
  varying float vPulse;
  varying float vA;
  void main() {
    vec3 p = position + sway(position);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vPulse = pulseAt(aDist, aRand);
    vColor = aColor;
    float fade = smoothstep(30.0, 7.0, -mv.z);
    vA = (uBase + 0.3 * aDepth) * (0.35 + 0.65 * fade);
    gl_Position = projectionMatrix * mv;
  }
`
const lineFrag = /* glsl */ `
  varying vec3 vColor;
  varying float vPulse;
  varying float vA;
  void main() {
    vec3 hot = vec3(1.0, 0.88, 0.55);
    vec3 c = vColor * 0.85 + hot * vPulse * 1.6;
    gl_FragColor = vec4(c, vA + vPulse * 0.7);
  }
`

const pointVert = /* glsl */ `
  ${COMMON}
  attribute float aPhase;
  attribute float aSize;
  attribute float aDist;
  attribute float aRand;
  attribute float aDepth;
  uniform float uPx;
  varying float vGlow;
  varying float vDepth;
  void main() {
    vec3 p = position + sway(position);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float pu = pulseAt(aDist, aRand);
    float tw = 0.55 + 0.45 * sin(uTime * 1.7 + aPhase * 5.0);
    vGlow = clamp(tw * 0.55 + pu * 1.6, 0.0, 2.0);
    vDepth = aDepth;
    float fade = smoothstep(30.0, 7.0, -mv.z);
    gl_PointSize = aSize * (0.4 + vGlow * 0.7) * uPx * (7.5 / -mv.z) * (0.5 + 0.5 * fade);
    gl_Position = projectionMatrix * mv;
  }
`
const pointFrag = /* glsl */ `
  varying float vGlow;
  varying float vDepth;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float core = smoothstep(0.5, 0.0, d);
    vec3 c = mix(vec3(0.95, 0.5, 0.15), vec3(1.0, 0.86, 0.5), vDepth);
    c = mix(c, vec3(1.0, 0.97, 0.85), clamp(vGlow - 0.9, 0.0, 1.0));
    gl_FragColor = vec4(c, pow(core, 2.6) * (0.18 + vGlow * 0.4));
    if (gl_FragColor.a < 0.01) discard;
  }
`

function Filaments({ tree }) {
  const mat = useRef()
  const arcMat = useRef()
  const nodeMat = useRef()
  const time = useMemo(() => ({ value: 0 }), [])
  const px = Math.min(window.devicePixelRatio || 1, 2)

  useFrame((s) => {
    time.value = s.clock.elapsedTime
    mat.current.uniforms.uTime = time
    arcMat.current.uniforms.uTime = time
    nodeMat.current.uniforms.uTime = time
  })

  const geo = (d) => (
    <bufferGeometry>
      <bufferAttribute attach="attributes-position" array={d.pos} count={d.pos.length / 3} itemSize={3} />
      <bufferAttribute attach="attributes-aColor" array={d.col} count={d.col.length / 3} itemSize={3} />
      <bufferAttribute attach="attributes-aDist" array={d.dist} count={d.dist.length} itemSize={1} />
      <bufferAttribute attach="attributes-aRand" array={d.rand} count={d.rand.length} itemSize={1} />
      <bufferAttribute attach="attributes-aDepth" array={d.depth} count={d.depth.length} itemSize={1} />
    </bufferGeometry>
  )
  const common = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }
  const n = tree.nodes

  return (
    <>
      <lineSegments frustumCulled={false}>
        {geo(tree.lines)}
        <shaderMaterial ref={mat} vertexShader={lineVert} fragmentShader={lineFrag}
          uniforms={{ uTime: time, uBase: { value: 0.2 } }} {...common} />
      </lineSegments>
      <lineSegments frustumCulled={false}>
        {geo(tree.arcs)}
        <shaderMaterial ref={arcMat} vertexShader={lineVert} fragmentShader={lineFrag}
          uniforms={{ uTime: time, uBase: { value: 0.07 } }} {...common} />
      </lineSegments>
      <points frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" array={n.pos} count={n.pos.length / 3} itemSize={3} />
          <bufferAttribute attach="attributes-aPhase" array={n.phase} count={n.phase.length} itemSize={1} />
          <bufferAttribute attach="attributes-aSize" array={n.size} count={n.size.length} itemSize={1} />
          <bufferAttribute attach="attributes-aDist" array={n.dist} count={n.dist.length} itemSize={1} />
          <bufferAttribute attach="attributes-aRand" array={n.rand} count={n.rand.length} itemSize={1} />
          <bufferAttribute attach="attributes-aDepth" array={n.depth} count={n.depth.length} itemSize={1} />
        </bufferGeometry>
        <shaderMaterial ref={nodeMat} vertexShader={pointVert} fragmentShader={pointFrag}
          uniforms={{ uTime: time, uPx: { value: px } }} {...common} />
      </points>
    </>
  )
}

/* ---- transaction symbols that appear and fade around the canopy ---- */
function Symbols({ tree, count }) {
  const textures = useMemo(() => makeSymbols(), [])
  const glow = useMemo(() => makeGlow(), [])
  const refs = useRef([])
  const state = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        born: -Math.random() * 6,
        life: 4.5 + Math.random() * 3.5,
        tex: i % textures.length,
        pos: new THREE.Vector3(),
        size: 0.5 + Math.random() * 0.25,
        spawn: true,
      })),
    [count, textures]
  )
  useEffect(() => () => { textures.forEach((t) => t.dispose()); glow.dispose() }, [textures, glow])

  useFrame((s) => {
    const t = s.clock.elapsedTime
    state.forEach((st, i) => {
      const o = refs.current[i]
      if (!o) return
      let u = (t - st.born) / st.life
      if (u > 1 || st.spawn) {
        const tip = tree.tips[(Math.random() * tree.tips.length) | 0]
        const out = new THREE.Vector3(tip.p.x, 0, tip.p.z).normalize().multiplyScalar(0.5)
        st.pos.copy(tip.p).add(out).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.1, (Math.random() - 0.5) * 0.4))
        st.tex = (Math.random() * textures.length) | 0
        st.born = t
        st.life = 4.5 + Math.random() * 3.5
        st.size = 0.5 + Math.random() * 0.25
        st.spawn = false
        u = 0
      }
      const a = Math.pow(Math.sin(Math.PI * u), 0.8)
      o.position.set(st.pos.x, st.pos.y + u * 0.7, st.pos.z)
      const sc = st.size * (0.55 + 0.45 * Math.min(1, u * 4))
      o.children[0].scale.set(sc * 2, sc * 2, 1)
      o.children[0].material.opacity = a * 0.28
      o.children[1].scale.set(sc, sc, 1)
      o.children[1].material.map = textures[st.tex]
      o.children[1].material.opacity = a * 0.95
    })
  })

  return (
    <>
      {state.map((_, i) => (
        <group key={i} ref={(el) => (refs.current[i] = el)}>
          <sprite>
            <spriteMaterial map={glow} color="#ff9d2e" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
          <sprite>
            <spriteMaterial transparent opacity={0} depthWrite={false} toneMapped={false} />
          </sprite>
        </group>
      ))}
    </>
  )
}

/* ---- drifting fireflies ---- */
function Fireflies({ count }) {
  const time = useMemo(() => ({ value: 0 }), [])
  const seed = useMemo(() => {
    const p = new Float32Array(count * 3)
    const s = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      const r = 1.5 + Math.random() * 7
      const a = Math.random() * 6.283
      p.set([Math.cos(a) * r, GROUND_Y + Math.random() * 8.5, Math.sin(a) * r - 1], i * 3)
      s[i] = Math.random() * 6.283
    }
    return { p, s }
  }, [count])
  const px = Math.min(window.devicePixelRatio || 1, 2)
  useFrame((st) => (time.value = st.clock.elapsedTime))
  return (
    <points frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" array={seed.p} count={count} itemSize={3} />
        <bufferAttribute attach="attributes-aSeed" array={seed.s} count={count} itemSize={1} />
      </bufferGeometry>
      <shaderMaterial
        transparent depthWrite={false} blending={THREE.AdditiveBlending}
        uniforms={{ uTime: time, uPx: { value: px } }}
        vertexShader={/* glsl */ `
          attribute float aSeed; uniform float uTime; uniform float uPx; varying float vT;
          void main(){
            vec3 p = position;
            p.x += sin(uTime*0.2 + aSeed*3.0)*0.6; p.y += sin(uTime*0.15 + aSeed*5.0)*0.5 + uTime*0.0;
            p.z += cos(uTime*0.18 + aSeed*4.0)*0.6;
            vec4 mv = modelViewMatrix*vec4(p,1.0);
            vT = 0.4 + 0.6*sin(uTime*(0.8+aSeed*0.2) + aSeed*9.0);
            gl_PointSize = (2.0 + aSeed*0.8) * uPx * (6.0/-mv.z);
            gl_Position = projectionMatrix*mv;
          }`}
        fragmentShader={/* glsl */ `
          varying float vT;
          void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.0,d); gl_FragColor=vec4(1.0,0.75,0.3,a*a*vT*0.8); }`}
      />
    </points>
  )
}

/* ---- ground glow & rings ---- */
function Ground() {
  const glow = useMemo(() => makeGlow(), [])
  const rings = useMemo(() => {
    const arr = []
    for (const r of [1.4, 2.4, 3.6, 5.0]) {
      const pts = []
      for (let i = 0; i <= 160; i++) { const a = (i / 160) * 6.283; pts.push(new THREE.Vector3(Math.cos(a) * r, GROUND_Y, Math.sin(a) * r)) }
      arr.push(new THREE.BufferGeometry().setFromPoints(pts))
    }
    return arr
  }, [])
  return (
    <>
      <sprite position={[0, GROUND_Y + 0.05, 0]} scale={[9, 3.2, 1]}>
        <spriteMaterial map={glow} color="#b4601c" transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      {rings.map((g, i) => (
        <line key={i} geometry={g}>
          <lineBasicMaterial color="#c97a2c" transparent opacity={0.22 - i * 0.04} blending={THREE.AdditiveBlending} depthWrite={false} />
        </line>
      ))}
    </>
  )
}

/* ---- layout, slow rotation and mouse parallax ---- */
function Rig({ children }) {
  const spin = useRef()
  const mouse = useRef({ x: 0, y: 0 })
  const { size, camera } = useThree()
  useEffect(() => {
    const m = (e) => { mouse.current.x = (e.clientX / innerWidth) * 2 - 1; mouse.current.y = (e.clientY / innerHeight) * 2 - 1 }
    addEventListener('pointermove', m, { passive: true })
    return () => removeEventListener('pointermove', m)
  }, [])
  const aspect = size.width / size.height
  const wide = aspect > 1.15
  const x = wide ? Math.min(2.7, aspect * 1.2) : 0
  const y = wide ? -0.2 : 2.3
  const sc = wide ? 1.4 : Math.max(0.62, aspect * 1.25)

  useFrame((s, dt) => {
    const k = 1 - Math.exp(-dt * 2.5)
    const mx = reduced ? 0 : mouse.current.x
    const my = reduced ? 0 : mouse.current.y
    spin.current.rotation.y += dt * (reduced ? 0.015 : 0.06)
    camera.position.x += (mx * 0.9 - camera.position.x) * k
    camera.position.y += (1.2 - my * 0.5 - camera.position.y) * k
    camera.lookAt(0, 0.2, 0)
  })
  return (
    <group position={[x, y, 0]} scale={sc}>
      <group ref={spin}>{children}</group>
    </group>
  )
}

function Scene() {
  const isSmall = small()
  const tree = useMemo(() => buildTree({ maxDepth: isSmall ? 7 : 8, seed: 11 }), [isSmall])
  return (
    <>
      <fog attach="fog" args={['#04140d', 12, 30]} />
      <Fireflies count={isSmall ? 160 : 420} />
      <Rig>
        <Ground />
        <Filaments tree={tree} />
        <Symbols tree={tree} count={isSmall ? 12 : 22} />
      </Rig>
    </>
  )
}

export default function TreeScene() {
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [0, 1.2, 13.5], fov: 42, near: 0.1, far: 80 }}
      gl={{ antialias: false, alpha: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0)
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.1
      }}
    >
      <Scene />
      <EffectComposer multisampling={0} disableNormalPass>
        <Bloom intensity={0.9} luminanceThreshold={0.3} luminanceSmoothing={0.75} mipmapBlur />
        <Vignette eskil={false} offset={0.25} darkness={0.75} />
      </EffectComposer>
    </Canvas>
  )
}
