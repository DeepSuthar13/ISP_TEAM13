import * as THREE from 'three'

// Procedural neural tree: recursive limbs drawn as twisting copper/gold filament
// bundles, plus roots below ground and synaptic arcs linking neighbouring tips.
// Every vertex stores `dist` (path length from the base) so the shader can send
// energy pulses outward through the branches.

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const COPPER = new THREE.Color('#b4601c')
const GOLD = new THREE.Color('#ffc247')

export const GROUND_Y = -3.2
const SIDE = 0.035

export function buildTree({ seed = 11, maxDepth = 8, cap = 32000, roots = true } = {}) {
  const rnd = mulberry32(seed)
  const L = { pos: [], col: [], dist: [], rand: [], depth: [] }
  const N = { pos: [], phase: [], size: [], dist: [], rand: [], depth: [] }
  const tips = []
  let segs = 0

  const c0 = new THREE.Color()
  const c1 = new THREE.Color()
  const up = new THREE.Vector3(0, 1, 0)

  function perpTo(d) {
    const a = Math.abs(d.y) < 0.9 ? up : new THREE.Vector3(1, 0, 0)
    return new THREE.Vector3().crossVectors(d, a).normalize()
  }

  function pushVert(p, color, dist, rand, depth) {
    L.pos.push(p.x, p.y, p.z)
    L.col.push(color.r, color.g, color.b)
    L.dist.push(dist)
    L.rand.push(rand)
    L.depth.push(depth)
  }

  function node(p, depthN, dist, rand, size) {
    N.pos.push(p.x, p.y, p.z)
    N.phase.push(rnd() * 6.283)
    N.size.push(size)
    N.dist.push(dist)
    N.rand.push(rand)
    N.depth.push(depthN)
  }

  function grow(origin, dir, len, depth, dist0, limb, isRoot) {
    if (segs > cap) return
    const steps = depth < 2 ? 12 : depth < 5 ? 7 : 4
    const strands = depth === 0 ? 5 : depth === 1 ? 3 : depth === 2 ? 2 : 1
    const curl = isRoot ? 0.55 : 0.4
    const stepLen = len / steps

    const pts = [origin.clone()]
    const dists = [dist0]
    const spawns = []
    const d = dir.clone()
    const p = origin.clone()
    let dist = dist0
    for (let i = 1; i <= steps; i++) {
      d.x += (rnd() - 0.5) * curl
      d.y += (rnd() - 0.5) * curl + (isRoot ? -0.02 : 0.045)
      d.z += (rnd() - 0.5) * curl
      d.normalize()
      p.addScaledVector(d, stepLen)
      dist += stepLen
      pts.push(p.clone())
      dists.push(dist)
      if (i >= 2 && i < steps && depth < maxDepth - 2 && rnd() < SIDE) {
        const sd = d.clone()
        const pp = perpTo(d).applyAxisAngle(d, rnd() * 6.283)
        sd.multiplyScalar(Math.cos(0.9)).addScaledVector(pp, Math.sin(0.9))
        spawns.push({ p: p.clone(), d: sd.normalize(), dist, len: len * 0.5 })
      }
    }

    const t = depth / maxDepth
    const bright = isRoot ? 0.35 : 1
    c0.copy(COPPER).lerp(GOLD, Math.pow(t, 0.85)).multiplyScalar(bright)
    c1.copy(COPPER).lerp(GOLD, Math.pow(Math.min(1, t + 1 / maxDepth), 0.85)).multiplyScalar(bright)
    const r0 = 0.05 * Math.pow(0.62, depth)
    const dn = depth / maxDepth

    for (let s = 0; s < strands; s++) {
      const phase = (s / strands) * 6.283
      for (let i = 0; i < steps; i++) {
        const tg = pts[i + 1].clone().sub(pts[i]).normalize()
        const u = perpTo(tg)
        const v = new THREE.Vector3().crossVectors(tg, u)
        const rA = strands > 1 ? r0 * (1 - (i / steps) * 0.3) : 0
        const rB = strands > 1 ? r0 * (1 - ((i + 1) / steps) * 0.3) : 0
        const aA = i * 0.7 + phase
        const aB = (i + 1) * 0.7 + phase
        const pa = pts[i].clone().addScaledVector(u, Math.cos(aA) * rA).addScaledVector(v, Math.sin(aA) * rA)
        const pb = pts[i + 1].clone().addScaledVector(u, Math.cos(aB) * rB).addScaledVector(v, Math.sin(aB) * rB)
        const ca = c0.clone().lerp(c1, i / steps)
        const cb = c0.clone().lerp(c1, (i + 1) / steps)
        pushVert(pa, ca, dists[i], limb, dn)
        pushVert(pb, cb, dists[i + 1], limb, dn)
        segs++
      }
    }

    const end = pts[steps]
    if (depth >= maxDepth) {
      node(end, 1, dist, limb, 7 + rnd() * 7)
      if (!isRoot) tips.push({ p: end.clone(), dist, rand: limb })
      return
    }
    node(end, dn, dist, limb, depth < 3 ? 6 : 3 + rnd() * 3)

    for (const sp of spawns) grow(sp.p, sp.d, sp.len, depth + 1, sp.dist, limb, isRoot)

    const n = depth === 0 ? 3 : rnd() < 0.62 ? 2 : 3
    const az0 = rnd() * 6.283
    const base = perpTo(d)
    for (let k = 0; k < n; k++) {
      const ang = 0.35 + rnd() * 0.5
      const az = az0 + (k / n) * 6.283 + (rnd() - 0.5) * 0.8
      const pp = base.clone().applyAxisAngle(d, az)
      const nd = d.clone().multiplyScalar(Math.cos(ang)).addScaledVector(pp, Math.sin(ang))
      nd.y += isRoot ? -0.04 : 0.1
      nd.normalize()
      const childLimb = depth === 0 ? rnd() : limb
      grow(end, nd, len * (0.72 + rnd() * 0.1), depth + 1, dist, childLimb, isRoot)
    }
  }

  const base = new THREE.Vector3(0, GROUND_Y, 0)
  grow(base, new THREE.Vector3(0, 1, 0), 1.25, 0, 0, rnd(), false)
  if (roots) {
    for (let r = 0; r < 5; r++) {
      const a = (r / 5) * 6.283 + rnd()
      const rd = new THREE.Vector3(Math.cos(a) * 0.9, -0.55, Math.sin(a) * 0.9).normalize()
      grow(base, rd, 0.9, 2, 0, rnd(), true)
    }
  }

  // ---- synaptic arcs between neighbouring tips ----
  const A = { pos: [], col: [], dist: [], rand: [], depth: [] }
  const cell = 0.9
  const grid = new Map()
  const key = (x, y, z) => `${x},${y},${z}`
  tips.forEach((t, i) => {
    const k = key(Math.floor(t.p.x / cell), Math.floor(t.p.y / cell), Math.floor(t.p.z / cell))
    if (!grid.has(k)) grid.set(k, [])
    grid.get(k).push(i)
  })
  const seen = new Set()
  const arcCol = new THREE.Color('#e8a53a')
  let arcs = 0
  for (let i = 0; i < tips.length && arcs < 2600; i++) {
    const t = tips[i]
    const cx = Math.floor(t.p.x / cell), cy = Math.floor(t.p.y / cell), cz = Math.floor(t.p.z / cell)
    const near = []
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const g = grid.get(key(cx + x, cy + y, cz + z))
      if (g) for (const j of g) if (j !== i) near.push([j, t.p.distanceTo(tips[j].p)])
    }
    near.sort((a, b) => a[1] - b[1])
    let made = 0
    for (const [j, dd] of near) {
      if (made >= 2) break
      if (dd < 0.12 || dd > 1.2) continue
      const kk = i < j ? `${i}-${j}` : `${j}-${i}`
      if (seen.has(kk)) continue
      seen.add(kk)
      const a = t.p, b = tips[j].p
      const mid = a.clone().lerp(b, 0.5)
      mid.y += 0.12 + dd * 0.25
      mid.x += (rnd() - 0.5) * 0.2
      mid.z += (rnd() - 0.5) * 0.2
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b)
      const S = 8
      let prev = a
      for (let s = 1; s <= S; s++) {
        const cur = curve.getPoint(s / S)
        const d0 = t.dist + ((s - 1) / S) * dd
        const d1 = t.dist + (s / S) * dd
        for (const [pt, dd2] of [[prev, d0], [cur, d1]]) {
          A.pos.push(pt.x, pt.y, pt.z)
          A.col.push(arcCol.r, arcCol.g, arcCol.b)
          A.dist.push(dd2)
          A.rand.push(t.rand)
          A.depth.push(0.2)
        }
        prev = cur
      }
      made++
      arcs++
    }
  }

  let maxDist = 0
  for (const d of L.dist) if (d > maxDist) maxDist = d
  for (const d of A.dist) if (d > maxDist) maxDist = d
  const f = (a) => new Float32Array(a)
  return {
    lines: { pos: f(L.pos), col: f(L.col), dist: f(L.dist), rand: f(L.rand), depth: f(L.depth) },
    arcs: { pos: f(A.pos), col: f(A.col), dist: f(A.dist), rand: f(A.rand), depth: f(A.depth) },
    nodes: { pos: f(N.pos), phase: f(N.phase), size: f(N.size), dist: f(N.dist), rand: f(N.rand), depth: f(N.depth) },
    tips,
    stats: { maxDist, segments: segs, nodes: N.phase.length, arcs, tips: tips.length },
  }
}
