import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { EffectComposer, Bloom, Vignette, ChromaticAberration, Noise } from '@react-three/postprocessing'
import { BlendFunction } from 'postprocessing'
import * as THREE from 'three'
import { buildTree, GROUND_Y } from './treeGen.js'
import { makeSymbols, makeGlow, makeCoinTextures } from './symbols.js'
import { store, clamp, easeOutCubic, easeOutBack, easeInOut } from './store.js'
import { ndcOf, applyOffset, pointerPush, springStep } from './physics.js'

const reduced =
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const small = () => typeof window !== 'undefined' && window.innerWidth < 768
const rand = (a, b) => a + Math.random() * (b - a)

/* =====================================================================
   Shared GLSL: organic sway, growth reveal, pointer force-field,
   click shockwaves and travelling energy pulses.
   ===================================================================== */
const COMMON = /* glsl */ `
  uniform float uTime;
  uniform float uGrow;
  uniform float uMaxDist;
  uniform vec3 uPtr;
  uniform float uPtrK;
  uniform float uPtrR;
  uniform vec4 uShock[4];

  vec3 sway(vec3 p) {
    float h = clamp((p.y + 3.4) / 6.5, 0.0, 1.2);
    float a = h * h * 0.2;
    return vec3(
      sin(uTime * 0.42 + p.y * 0.9 + p.z * 0.6),
      0.25 * sin(uTime * 0.5 + p.x),
      cos(uTime * 0.36 + p.y * 0.8 + p.x * 0.6)
    ) * a;
  }

  // Branches bend away from the pointer and ring outward from each click.
  vec3 interact(vec3 p, out float glow) {
    float h = clamp((p.y + 3.4) / 6.5, 0.0, 1.0);
    float flex = 0.25 + 0.75 * h;
    vec3 d = p - uPtr;
    float dist = length(d);
    float f = smoothstep(uPtrR, 0.0, dist);
    vec3 push = normalize(d + vec3(1e-4)) * f * f * 0.85 * uPtrK * flex;
    glow = f * uPtrK;
    for (int i = 0; i < 4; i++) {
      float age = uTime - uShock[i].w;
      if (age > 0.0 && age < 2.6) {
        float r = age * 4.4;
        vec3 q = p - uShock[i].xyz;
        float dd = length(q);
        float ring = exp(-pow((dd - r) * 1.9, 2.0));
        float fall = 1.0 - age / 2.6;
        push += normalize(q + vec3(1e-4)) * ring * 0.5 * fall * flex;
        glow += ring * 1.7 * fall;
      }
    }
    return push;
  }

  float pulseAt(float d, float r) {
    float a = pow(fract(d * 0.26 - uTime * 0.5 + r), 16.0);
    float b = pow(fract(d * 0.17 - uTime * 0.33 + r * 2.3 + 0.37), 22.0);
    return a + b * 0.9;
  }

  float growVis(float d) {
    float g = uGrow * uMaxDist * 1.05;
    return 1.0 - smoothstep(g - 0.3, g, d);
  }
  float growFront(float d) {
    float g = uGrow * uMaxDist * 1.05;
    return exp(-pow((d - (g - 0.12)) * 3.5, 2.0)) * (1.0 - smoothstep(0.92, 1.0, uGrow));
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
  varying float vGlow;
  varying float vFront;
  void main() {
    float glow;
    vec3 p = position + sway(position) + interact(position, glow);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float vis = growVis(aDist);
    vPulse = pulseAt(aDist, aRand) * vis;
    vFront = growFront(aDist);
    vGlow = glow * vis;
    vColor = aColor;
    float fade = smoothstep(32.0, 7.0, -mv.z);
    vA = (uBase + 0.3 * aDepth) * (0.35 + 0.65 * fade) * vis;
    gl_Position = projectionMatrix * mv;
  }
`
const lineFrag = /* glsl */ `
  varying vec3 vColor;
  varying float vPulse;
  varying float vA;
  varying float vGlow;
  varying float vFront;
  void main() {
    vec3 hot = vec3(1.0, 0.88, 0.55);
    vec3 c = vColor * (0.85 + vGlow * 0.7) + hot * (vPulse * 1.6 + vGlow * 0.8 + vFront * 2.4);
    float a = vA * (1.0 + vGlow * 1.6) + vPulse * 0.7 + vGlow * 0.1 + vFront * 0.7;
    gl_FragColor = vec4(c, a);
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
  varying float vVis;
  void main() {
    float ig;
    vec3 p = position + sway(position) + interact(position, ig);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float vis = growVis(aDist);
    float pu = pulseAt(aDist, aRand);
    float tw = 0.55 + 0.45 * sin(uTime * 1.7 + aPhase * 5.0);
    vGlow = clamp(tw * 0.55 + pu * 1.6 + ig * 1.5 + growFront(aDist) * 2.0, 0.0, 2.6);
    vDepth = aDepth;
    vVis = vis;
    float fade = smoothstep(32.0, 7.0, -mv.z);
    gl_PointSize = aSize * (0.4 + vGlow * 0.7) * uPx * (7.5 / -mv.z) * (0.5 + 0.5 * fade) * vis;
    gl_Position = projectionMatrix * mv;
  }
`
const pointFrag = /* glsl */ `
  varying float vGlow;
  varying float vDepth;
  varying float vVis;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float core = smoothstep(0.5, 0.0, d);
    vec3 c = mix(vec3(0.95, 0.5, 0.15), vec3(1.0, 0.86, 0.5), vDepth);
    c = mix(c, vec3(1.0, 0.97, 0.85), clamp(vGlow - 0.9, 0.0, 1.0));
    gl_FragColor = vec4(c, pow(core, 2.6) * (0.18 + vGlow * 0.4) * vVis);
    if (gl_FragColor.a < 0.01) discard;
  }
`

/* =====================================================================
   Filaments: the tree itself, plus pointer + click interaction.
   ===================================================================== */
function Filaments({ tree }) {
  const group = useRef()
  const px = Math.min(window.devicePixelRatio || 1, 2)

  const U = useMemo(
    () => ({
      uTime: { value: 0 },
      uGrow: { value: reduced ? 1 : 0 },
      uMaxDist: { value: tree.stats.maxDist + 1.2 },
      uPtr: { value: new THREE.Vector3(0, 99, 0) },
      uPtrK: { value: 0 },
      uPtrR: { value: 1.8 },
      uShock: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, -1e3)) },
    }),
    [tree]
  )
  const uLine = useMemo(() => ({ ...U, uBase: { value: 0.2 } }), [U])
  const uArc = useMemo(() => ({ ...U, uBase: { value: 0.07 } }), [U])
  const uNode = useMemo(() => ({ ...U, uPx: { value: px } }), [U, px])

  const s = useMemo(
    () => ({ ray: new THREE.Raycaster(), plane: new THREE.Plane(), dir: new THREE.Vector3(), c: new THREE.Vector3(), hit: new THREE.Vector3(), v2: new THREE.Vector2(), shock: 0, lastTap: 0 }),
    []
  )

  // Where the pointer ray crosses a camera-facing plane through the canopy, in tree space.
  const toLocal = (camera, nx, ny, out) => {
    const g = group.current
    s.c.set(0, 1.0, 0)
    g.localToWorld(s.c)
    camera.getWorldDirection(s.dir)
    s.plane.setFromNormalAndCoplanarPoint(s.dir, s.c)
    s.v2.set(nx, ny)
    s.ray.setFromCamera(s.v2, camera)
    if (!s.ray.ray.intersectPlane(s.plane, s.hit)) return false
    g.worldToLocal(s.hit)
    out.copy(s.hit)
    return true
  }

  const target = useMemo(() => new THREE.Vector3(), [])
  useFrame((st, dt) => {
    dt = Math.min(dt, 0.05)
    const t = st.clock.elapsedTime
    U.uTime.value = t
    if (!reduced) U.uGrow.value = easeInOut(clamp((t - 0.5) / 4.6, 0, 1))

    const grown = U.uGrow.value > 0.6
    const scrolled = store.scroll > 0.85
    const live = store.active && grown && !scrolled
    if (toLocal(st.camera, store.ndc.x, store.ndc.y, target)) {
      const k = 1 - Math.exp(-dt * 14)
      if (U.uPtr.value.y > 90) U.uPtr.value.copy(target)
      else U.uPtr.value.lerp(target, k)
    }
    const goal = live ? (store.down ? 1.5 : 1) : 0
    U.uPtrK.value += (goal - U.uPtrK.value) * (1 - Math.exp(-dt * 6))

    // clicks -> shockwaves
    for (const tap of store.taps) {
      if (tap.id <= s.lastTap) continue
      s.lastTap = tap.id
      if (!grown || scrolled) continue
      if (toLocal(st.camera, tap.x, tap.y, target)) {
        U.uShock.value[s.shock].set(target.x, target.y, target.z, t)
        s.shock = (s.shock + 1) % 4
      }
    }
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
    <group ref={group}>
      <lineSegments frustumCulled={false}>
        {geo(tree.lines)}
        <shaderMaterial vertexShader={lineVert} fragmentShader={lineFrag} uniforms={uLine} {...common} />
      </lineSegments>
      <lineSegments frustumCulled={false}>
        {geo(tree.arcs)}
        <shaderMaterial vertexShader={lineVert} fragmentShader={lineFrag} uniforms={uArc} {...common} />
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
        <shaderMaterial vertexShader={pointVert} fragmentShader={pointFrag} uniforms={uNode} {...common} />
      </points>
    </group>
  )
}

/* =====================================================================
   Floating transaction symbols: appear, drift, dodge the cursor, pop on click.
   ===================================================================== */
function Symbols({ tree, count }) {
  const textures = useMemo(() => makeSymbols(), [])
  const glow = useMemo(() => makeGlow(), [])
  const refs = useRef([])
  const { camera } = useThree()
  const lastTap = useRef(0)
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const bp = useMemo(() => new THREE.Vector3(), [])
  const state = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        born: 4.8 + Math.random() * 4,
        life: rand(4.5, 8),
        tex: i % textures.length,
        pos: new THREE.Vector3(),
        size: rand(0.5, 0.75),
        spawn: true,
        first: true,
        o: new THREE.Vector2(),
        v: new THREE.Vector2(),
        pop: 0,
      })),
    [count, textures]
  )
  useEffect(() => () => { textures.forEach((t) => t.dispose()); glow.dispose() }, [textures, glow])

  useFrame((s, dt) => {
    dt = Math.min(dt, 0.05)
    const t = s.clock.elapsedTime
    const aspect = store.aspect
    const taps = store.taps.filter((k) => k.id > lastTap.current)
    if (taps.length) lastTap.current = taps[taps.length - 1].id

    state.forEach((st, i) => {
      const o = refs.current[i]
      if (!o) return
      let u = (t - st.born) / st.life
      if (u > 1 || st.spawn) {
        const tip = tree.tips[(Math.random() * tree.tips.length) | 0]
        const out = new THREE.Vector3(tip.p.x, 0, tip.p.z).normalize().multiplyScalar(0.5)
        st.pos.copy(tip.p).add(out).add(new THREE.Vector3(rand(-0.2, 0.2), 0.1, rand(-0.2, 0.2)))
        st.tex = (Math.random() * textures.length) | 0
        st.born = st.first && !reduced ? 4.8 + Math.random() * 4 : t
        st.first = false
        st.life = rand(4.5, 8)
        st.size = rand(0.5, 0.75)
        st.spawn = false
        st.o.set(0, 0); st.v.set(0, 0); st.pop = 0
        u = 0
      }
      if (u < 0) { o.visible = false; return }
      o.visible = true

      bp.set(st.pos.x, st.pos.y + u * 0.7, st.pos.z)
      ndcOf(o.parent, camera, bp, tmp)
      const prox = reduced ? 0 : pointerPush(st, tmp.x, tmp.y, aspect, dt, 0.26, 70)

      for (const tap of taps) {
        const d = Math.hypot((tmp.x - tap.x) * aspect, tmp.y - tap.y)
        if (d < 0.11 && st.pop === 0) {
          st.pop = 1
          st.born = t - st.life * 0.82 // fade out quickly after the pop
          st.v.y += 1.2
        }
      }
      springStep(st, dt)
      applyOffset(o.parent, camera, bp, st.o, aspect, o.position)
      st.pop = Math.max(0, st.pop - dt * 1.6)

      const a = Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (t - st.born) / st.life)))), 0.8)
      const sc = st.size * (0.55 + 0.45 * Math.min(1, u * 4)) * (1 + prox * 0.4 + st.pop * 0.9)
      o.children[0].scale.set(sc * 2, sc * 2, 1)
      o.children[0].material.opacity = Math.min(1, a * 0.28 + prox * 0.35 + st.pop * 0.5)
      o.children[1].scale.set(sc, sc, 1)
      o.children[1].material.map = textures[st.tex]
      o.children[1].material.opacity = Math.min(1, a * 0.95 + prox * 0.2)
    })
  })

  return (
    <>
      {state.map((_, i) => (
        <group key={i} ref={(el) => (refs.current[i] = el)} visible={false}>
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

/* =====================================================================
   Gold coins: real PBR meshes. They orbit, fly away from the cursor on
   springs, tumble faster when disturbed, and get tossed by clicks.
   ===================================================================== */
function Coins({ count }) {
  const group = useRef()
  const meshes = useRef([])
  const { camera } = useThree()
  const lastTap = useRef(0)
  const tmp = useMemo(() => new THREE.Vector3(), [])
  const bp = useMemo(() => new THREE.Vector3(), [])

  const { geo, mats } = useMemo(() => {
    const g = new THREE.CylinderGeometry(1, 1, 0.16, 72, 1)
    g.rotateX(Math.PI / 2)
    const edge = new THREE.MeshStandardMaterial({ color: '#d4953a', metalness: 1, roughness: 0.32, envMapIntensity: 1.3 })
    const tex = makeCoinTextures()
    const faces = tex.map(
      (map) => new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 2.2, metalness: 1, roughness: 0.3, envMapIntensity: 1.9 })
    )
    return { geo: g, mats: faces.map((f) => [edge, f, f]), tex }
  }, [])

  const coins = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        angle: (i / count) * 6.283 + rand(-0.3, 0.3),
        radius: rand(2.7, 4.3),
        y: rand(-0.6, 3.4),
        speed: rand(0.05, 0.1) * (i % 2 ? 1 : -1),
        phase: rand(0, 6.28),
        size: rand(0.3, 0.44),
        mat: i % 3,
        o: new THREE.Vector2(),
        v: new THREE.Vector2(),
        w: new THREE.Vector3(rand(-0.5, 0.5), rand(0.6, 1.2), rand(-0.3, 0.3)),
        base: new THREE.Vector3(),
        pop: 0,
      })),
    [count]
  )

  useFrame((s, dt) => {
    dt = Math.min(dt, 0.05)
    const t = s.clock.elapsedTime
    const aspect = store.aspect
    const g = group.current
    const taps = store.taps.filter((k) => k.id > lastTap.current)
    if (taps.length) lastTap.current = taps[taps.length - 1].id

    coins.forEach((c, i) => {
      const m = meshes.current[i]
      if (!m) return
      c.angle += c.speed * dt
      c.base.set(
        Math.cos(c.angle) * c.radius * 0.9 + 0.9,
        c.y + Math.sin(t * 0.6 + c.phase) * 0.25,
        Math.sin(c.angle) * c.radius * 0.55 - 0.4
      )
      ndcOf(g, camera, c.base, tmp)
      const prox = reduced ? 0 : pointerPush(c, tmp.x, tmp.y, aspect, dt, 0.3, 120)

      // pointer makes them spin up
      if (prox > 0) {
        c.w.y += prox * dt * 36 * (c.speed > 0 ? 1 : -1)
        c.w.x += prox * dt * 22
      }

      for (const tap of taps) {
        const dx = (tmp.x - tap.x) * aspect, dy = tmp.y - tap.y
        const d = Math.hypot(dx, dy)
        if (d < 0.55) {
          const k = 1 - d / 0.55
          const inv = 1 / (d || 1e-3)
          c.v.x += dx * inv * k * 7
          c.v.y += dy * inv * k * 7
          c.w.x += rand(-1, 1) * 14 * k
          c.w.y += rand(-1, 1) * 18 * k
          if (d < 0.1) { c.v.y += 6; c.w.y += 26; c.pop = 1 }
        }
      }

      springStep(c, dt, 16, 4.2)
      applyOffset(g, camera, c.base, c.o, aspect, m.position)

      // damped tumble back to a lazy idle spin
      const idle = 0.7
      c.w.x += (0.35 - c.w.x) * (1 - Math.exp(-dt * 1.4))
      c.w.y += (idle * Math.sign(c.speed) - c.w.y) * (1 - Math.exp(-dt * 1.2))
      c.w.z += (0.15 - c.w.z) * (1 - Math.exp(-dt * 1.4))
      m.rotation.x += c.w.x * dt
      m.rotation.y += c.w.y * dt
      m.rotation.z += c.w.z * dt
      c.pop = Math.max(0, c.pop - dt * 1.8)

      const appear = reduced ? 1 : easeOutBack(clamp((t - (3.8 + i * 0.2)) / 0.9, 0, 1))
      const sc = c.size * appear * (1 + prox * 0.3 + c.pop * 0.35)
      m.scale.setScalar(Math.max(0.0001, sc))
      m.visible = appear > 0.001
    })
  })

  return (
    <group ref={group}>
      {coins.map((c, i) => (
        <mesh key={i} ref={(el) => (meshes.current[i] = el)} geometry={geo} material={mats[c.mat]} visible={false} />
      ))}
    </group>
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
            p.x += sin(uTime*0.2 + aSeed*3.0)*0.6; p.y += sin(uTime*0.15 + aSeed*5.0)*0.5;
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

/* ---- ground glow & rings (they pulse on clicks) ---- */
function Ground() {
  const glow = useMemo(() => makeGlow(), [])
  const sprite = useRef()
  const rings = useMemo(() => {
    const arr = []
    for (const r of [1.4, 2.4, 3.6, 5.0]) {
      const pts = []
      for (let i = 0; i <= 160; i++) { const a = (i / 160) * 6.283; pts.push(new THREE.Vector3(Math.cos(a) * r, GROUND_Y, Math.sin(a) * r)) }
      arr.push(new THREE.BufferGeometry().setFromPoints(pts))
    }
    return arr
  }, [])
  useFrame(() => {
    if (sprite.current) sprite.current.material.opacity = 0.55 + store.flash * 0.35
  })
  return (
    <>
      <sprite ref={sprite} position={[0, GROUND_Y + 0.05, 0]} scale={[9, 3.2, 1]}>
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

/* ---- warm light that follows the pointer (catches the coins) ---- */
function PointerLight() {
  const ref = useRef()
  const v = useMemo(() => new THREE.Vector3(), [])
  useFrame((s, dt) => {
    v.set(store.ndc.x, store.ndc.y, 0.5).unproject(s.camera).sub(s.camera.position).normalize()
    const target = s.camera.position.clone().addScaledVector(v, 9)
    ref.current.position.lerp(target, 1 - Math.exp(-dt * 8))
    const goal = store.active ? 42 + store.flash * 160 : 12
    ref.current.intensity += (goal - ref.current.intensity) * (1 - Math.exp(-dt * 6))
  })
  return <pointLight ref={ref} color="#ffb04a" distance={16} decay={1.6} intensity={12} position={[0, 0, 6]} />
}

/* ---- camera, layout, intro, drag + scroll rotation ---- */
function Rig({ spinChildren, children }) {
  const spin = useRef()
  const r = useRef({ auto: 0, drag: 0, dragV: 0, tilt: 0, scrollS: 0 })
  const { size, camera } = useThree()
  const aspect = size.width / size.height
  const wide = aspect > 1.15
  const x = wide ? Math.min(2.7, aspect * 1.2) : 0
  const y = wide ? -0.2 : 2.3
  const sc = wide ? 1.4 : Math.max(0.62, aspect * 1.25)

  useFrame((s, dt) => {
    dt = Math.min(dt, 0.05)
    const t = s.clock.elapsedTime
    const q = r.current
    store.aspect = aspect
    store.flash = Math.max(0, store.flash - dt * 1.7)

    const intro = reduced ? 1 : easeOutCubic(clamp((t - 0.1) / 5, 0, 1))
    q.auto += dt * (reduced ? 0.015 : 0.05)
    const dx = store.dragDX, dy = store.dragDY
    store.dragDX = 0; store.dragDY = 0
    if (store.down) {
      q.drag += dx * 0.0055
      q.dragV = q.dragV * 0.6 + ((dx * 0.0055) / Math.max(dt, 0.008)) * 0.4
      q.tilt += dy * 0.0035
    } else {
      q.drag += q.dragV * dt
      q.dragV *= Math.exp(-dt * 2.0)
      q.tilt *= Math.exp(-dt * 1.4)
    }
    q.tilt = clamp(q.tilt, -0.4, 0.4)
    q.scrollS += (Math.min(store.scroll, 1.5) - q.scrollS) * (1 - Math.exp(-dt * 3))

    spin.current.rotation.y = q.auto + q.drag + q.scrollS * 1.3 + (1 - intro) * 2.4
    spin.current.rotation.x = q.tilt

    const k = 1 - Math.exp(-dt * 2.5)
    const mx = reduced || !store.active ? 0 : store.ndc.x
    const my = reduced || !store.active ? 0 : store.ndc.y
    camera.position.x += (mx * 0.9 - camera.position.x) * k
    camera.position.y += (1.2 + my * 0.5 - camera.position.y) * k
    camera.position.z = 13.5 + (1 - intro) * 9 - Math.min(q.scrollS, 1) * 2.5
    camera.lookAt(0, 0.2, 0)
  })

  return (
    <group position={[x, y, 0]} scale={sc}>
      <group ref={spin}>{spinChildren}</group>
      {children}
    </group>
  )
}

/* ---- post: bloom, vignette, RGB-split on click, film grain ---- */
function Post({ isSmall }) {
  const ca = useRef()
  useFrame(() => {
    if (!ca.current) return
    const o = 0.0006 + store.flash * store.flash * 0.006
    ca.current.offset.set(o, o)
  })
  return (
    <EffectComposer multisampling={0} disableNormalPass>
      <Bloom intensity={0.95} luminanceThreshold={0.3} luminanceSmoothing={0.75} mipmapBlur />
      <ChromaticAberration ref={ca} offset={new THREE.Vector2(0.0006, 0.0006)} radialModulation={false} modulationOffset={0} />
      <Vignette eskil={false} offset={0.25} darkness={0.75} />
      {isSmall ? null : <Noise opacity={0.04} blendFunction={BlendFunction.SOFT_LIGHT} />}
    </EffectComposer>
  )
}

function Scene() {
  const isSmall = small()
  const tree = useMemo(() => buildTree({ maxDepth: isSmall ? 7 : 8, seed: 11 }), [isSmall])
  return (
    <>
      <fog attach="fog" args={['#04140d', 12, 30]} />
      <Environment resolution={128}>
        <Lightformer form="rect" intensity={5} color="#ffd9a0" position={[6, 6, 4]} scale={[10, 4, 1]} />
        <Lightformer form="rect" intensity={3} color="#ff8a2b" position={[-7, 2, -3]} scale={[8, 6, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#8a6a30" position={[0, -6, 2]} scale={[14, 4, 1]} />
        <Lightformer form="circle" intensity={2.5} color="#ffffff" position={[0, 8, 0]} scale={6} />
      </Environment>
      <PointerLight />
      <Fireflies count={isSmall ? 160 : 420} />
      <Rig
        spinChildren={
          <>
            <Ground />
            <Filaments tree={tree} />
            <Symbols tree={tree} count={isSmall ? 12 : 22} />
          </>
        }
      >
        <Coins count={isSmall ? 5 : 9} />
      </Rig>
      <Post isSmall={isSmall} />
    </>
  )
}

export default function TreeScene() {
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [0, 1.2, 22.5], fov: 42, near: 0.1, far: 80 }}
      gl={{ antialias: false, alpha: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0)
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.1
      }}
    >
      <Scene />
    </Canvas>
  )
}
