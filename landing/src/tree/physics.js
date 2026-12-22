import * as THREE from 'three'
import { store } from './store.js'

const _v = new THREE.Vector3()

// Screen-space spring objects: we project an object's resting position to the
// screen, add a springy 2D offset, then unproject at the same depth.
export function ndcOf(parent, camera, baseLocal, out) {
  out.copy(baseLocal)
  parent.localToWorld(out)
  return out.project(camera)
}

export function applyOffset(parent, camera, baseLocal, off, aspect, out) {
  _v.copy(baseLocal)
  parent.localToWorld(_v)
  _v.project(camera)
  _v.x += off.x / aspect
  _v.y += off.y
  _v.unproject(camera)
  parent.worldToLocal(_v)
  out.copy(_v)
}

// Pushes the spring away from the pointer. Returns proximity 0..1.
export function pointerPush(s, nx, ny, aspect, dt, R = 0.3, power = 90) {
  if (!store.active) return 0
  const dx = (nx - store.ndc.x) * aspect
  const dy = ny - store.ndc.y
  const dist = Math.hypot(dx, dy)
  if (dist >= R) return 0
  const prox = 1 - dist / R
  const inv = 1 / (dist || 1e-3)
  s.v.x += dx * inv * prox * prox * power * dt
  s.v.y += dy * inv * prox * prox * power * dt
  return prox
}

export function springStep(s, dt, k = 18, c = 4.6) {
  s.v.x += (-k * s.o.x - c * s.v.x) * dt
  s.v.y += (-k * s.o.y - c * s.v.y) * dt
  s.o.x += s.v.x * dt
  s.o.y += s.v.y * dt
}
