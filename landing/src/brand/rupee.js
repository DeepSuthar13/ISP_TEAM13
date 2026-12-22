// The rupee sign drawn as strokes (no font needed, so it looks the same on every computer).
// Box 100 x 100: top bar, second bar, the bowl, and the diagonal leg.
export const RUPEE_D = 'M24 16H80M24 37H80M24 16H44Q68 16 68 37Q68 58 44 58H28L68 92'

export function drawRupee(g, cx, cy, size, color, weight = 10) {
  const k = size / 100
  g.save()
  g.translate(cx - 50 * k, cy - 54 * k); g.scale(k, k)
  g.strokeStyle = color; g.lineWidth = weight; g.lineCap = 'round'; g.lineJoin = 'round'
  g.stroke(new Path2D(RUPEE_D))
  g.restore()
}
