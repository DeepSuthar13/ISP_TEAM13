// Shared, mutable interaction state. The page writes it from DOM events and the
// 3D scene reads it every frame, so nothing re-renders React.
export const store = {
  ndc: { x: 0, y: 0 }, // pointer in normalised device coords, y up
  active: false, // pointer is over the page (or a finger is down)
  down: false, // pointer pressed on empty space (dragging the tree)
  dragDX: 0,
  dragDY: 0,
  aspect: 1,
  scroll: 0, // scrollY / innerHeight
  taps: [], // recent clicks: { id, x, y } in ndc
  tapId: 0,
  flash: 0, // 1 right after a click, decays: drives the RGB-split flash
  launch: { phase: 'ask', start: 0 }, // home-page rocket: ask | go | gone | land (start = performance.now() in ms)
}

export function pushTap(x, y) {
  store.taps.push({ id: ++store.tapId, x, y })
  if (store.taps.length > 6) store.taps.shift()
  store.flash = 1
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3)
export const easeOutBack = (t) => {
  const c1 = 1.70158, c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
