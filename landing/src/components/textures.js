import * as THREE from 'three'

// Glass badge icons drawn on a canvas, so there are no image assets to load.
const SIZE = 256

function badge(draw, accent = '#38d6ff') {
  const c = document.createElement('canvas')
  c.width = c.height = SIZE
  const g = c.getContext('2d')
  const r = 56
  const m = 14
  g.beginPath()
  g.roundRect(m, m, SIZE - m * 2, SIZE - m * 2, r)
  const fill = g.createLinearGradient(0, 0, SIZE, SIZE)
  fill.addColorStop(0, 'rgba(40,120,255,0.38)')
  fill.addColorStop(1, 'rgba(6,24,64,0.55)')
  g.fillStyle = fill
  g.fill()
  g.lineWidth = 3
  const stroke = g.createLinearGradient(0, 0, SIZE, SIZE)
  stroke.addColorStop(0, 'rgba(160,230,255,0.95)')
  stroke.addColorStop(1, 'rgba(40,120,255,0.35)')
  g.strokeStyle = stroke
  g.stroke()
  g.shadowColor = accent
  g.shadowBlur = 18
  g.fillStyle = '#eaf8ff'
  g.strokeStyle = '#eaf8ff'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  draw(g)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

const text = (label, size = 92) => (g) => {
  g.font = `700 ${size}px "Space Grotesk", Inter, system-ui, sans-serif`
  g.fillText(label, SIZE / 2, SIZE / 2 + 4)
}

function bank(g) {
  g.lineWidth = 9
  g.lineJoin = 'round'
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(48, 104); g.lineTo(128, 56); g.lineTo(208, 104); g.closePath()
  g.stroke()
  for (const x of [74, 111, 148, 185]) {
    g.beginPath(); g.moveTo(x, 118); g.lineTo(x, 172); g.stroke()
  }
  g.beginPath(); g.moveTo(52, 192); g.lineTo(204, 192); g.stroke()
}

function shield(g) {
  g.lineWidth = 9
  g.lineJoin = 'round'
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(128, 50)
  g.lineTo(190, 74); g.lineTo(190, 128)
  g.quadraticCurveTo(190, 180, 128, 208)
  g.quadraticCurveTo(66, 180, 66, 128)
  g.lineTo(66, 74); g.closePath()
  g.stroke()
  g.beginPath(); g.moveTo(98, 128); g.lineTo(120, 150); g.lineTo(160, 104); g.stroke()
}

function chart(g) {
  g.lineWidth = 9
  g.lineJoin = 'round'
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(56, 176); g.lineTo(100, 126); g.lineTo(136, 152); g.lineTo(198, 78)
  g.stroke()
  g.beginPath(); g.moveTo(166, 78); g.lineTo(198, 78); g.lineTo(198, 110); g.stroke()
}

export function makeSymbolTextures() {
  return {
    upi: badge(text('UPI', 84)),
    bank: badge(bank),
    gst: badge(text('GST', 84)),
    inr: badge(text('₹', 120)),
    usd: badge(text('$', 120)),
    shield: badge(shield),
    chart: badge(chart),
    eur: badge(text('€', 120)),
  }
}

export function makeGlowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.25, 'rgba(120,220,255,0.7)')
  grad.addColorStop(1, 'rgba(0,80,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}
