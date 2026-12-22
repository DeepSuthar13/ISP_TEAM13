import * as THREE from 'three'

// Gold-on-forest glass badges for the floating transaction symbols.
const S = 256

function badge(draw) {
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')
  g.beginPath()
  g.roundRect(14, 14, S - 28, S - 28, 58)
  const f = g.createLinearGradient(0, 0, S, S)
  f.addColorStop(0, 'rgba(46,92,60,0.55)')
  f.addColorStop(1, 'rgba(8,28,18,0.7)')
  g.fillStyle = f
  g.fill()
  g.lineWidth = 3
  const st = g.createLinearGradient(0, 0, S, S)
  st.addColorStop(0, 'rgba(255,224,150,0.95)')
  st.addColorStop(1, 'rgba(190,110,40,0.45)')
  g.strokeStyle = st
  g.stroke()
  g.shadowColor = '#ffb23a'
  g.shadowBlur = 16
  g.fillStyle = '#ffe3a0'
  g.strokeStyle = '#ffe3a0'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = 9
  g.lineCap = 'round'
  g.lineJoin = 'round'
  draw(g)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

const label = (txt, size) => (g) => {
  g.font = `700 ${size}px "Fraunces", "Space Grotesk", Inter, system-ui, serif`
  let s = size
  while (g.measureText(txt).width > S - 70 && s > 30) { s -= 4; g.font = `700 ${s}px "Fraunces", Inter, serif` }
  g.fillText(txt, S / 2, S / 2 + 4)
}

const bank = (g) => {
  g.beginPath(); g.moveTo(48, 104); g.lineTo(128, 56); g.lineTo(208, 104); g.closePath(); g.stroke()
  for (const x of [74, 111, 148, 185]) { g.beginPath(); g.moveTo(x, 118); g.lineTo(x, 172); g.stroke() }
  g.beginPath(); g.moveTo(52, 192); g.lineTo(204, 192); g.stroke()
}
const chart = (g) => {
  g.beginPath(); g.moveTo(56, 176); g.lineTo(100, 126); g.lineTo(136, 152); g.lineTo(198, 78); g.stroke()
  g.beginPath(); g.moveTo(166, 78); g.lineTo(198, 78); g.lineTo(198, 110); g.stroke()
}
const check = (g) => {
  g.beginPath(); g.arc(128, 128, 62, 0, 6.283); g.stroke()
  g.beginPath(); g.moveTo(100, 130); g.lineTo(122, 152); g.lineTo(160, 106); g.stroke()
}

export function makeSymbols() {
  return [
    badge(label('₹', 130)),
    badge(label('$', 130)),
    badge(label('€', 130)),
    badge(label('UPI', 88)),
    badge(label('GST', 88)),
    badge(label('EMI', 88)),
    badge(label('NEFT', 72)),
    badge(label('+₹4.2L', 64)),
    badge(label('−₹1.1L', 64)),
    badge(bank),
    badge(chart),
    badge(check),
  ]
}

export function makeGlow() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,240,200,1)')
  r.addColorStop(0.25, 'rgba(255,170,60,0.55)')
  r.addColorStop(1, 'rgba(180,90,20,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// Embossed gold coin faces (₹, $, €). Redrawn once webfonts are ready.
function drawCoin(c, sym) {
  const g = c.getContext('2d')
  const grd = g.createRadialGradient(190, 170, 20, 256, 256, 320)
  grd.addColorStop(0, '#fff0b8')
  grd.addColorStop(0.45, '#e6b24a')
  grd.addColorStop(1, '#a8661c')
  g.fillStyle = grd
  g.fillRect(0, 0, 512, 512)
  g.lineWidth = 16
  g.strokeStyle = 'rgba(110,62,8,0.6)'
  g.beginPath(); g.arc(256, 256, 238, 0, 6.283); g.stroke()
  g.lineWidth = 6
  g.strokeStyle = 'rgba(255,244,200,0.7)'
  g.beginPath(); g.arc(256, 256, 214, 0, 6.283); g.stroke()
  g.fillStyle = 'rgba(120,70,12,0.55)'
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * 6.283
    g.beginPath(); g.arc(256 + Math.cos(a) * 190, 256 + Math.sin(a) * 190, 5, 0, 6.283); g.fill()
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '700 250px Fraunces, "Segoe UI", Arial, sans-serif'
  g.fillStyle = 'rgba(95,52,6,0.75)'
  g.fillText(sym, 262, 272)
  g.fillStyle = 'rgba(255,250,220,0.8)'
  g.fillText(sym, 250, 250)
  const t = g.createLinearGradient(0, 150, 0, 370)
  t.addColorStop(0, '#ffe29a')
  t.addColorStop(1, '#c98a2c')
  g.fillStyle = t
  g.fillText(sym, 256, 262)
}

export function makeCoinTextures() {
  return ['₹', '$', '€'].map((sym) => {
    const c = document.createElement('canvas')
    c.width = c.height = 512
    drawCoin(c, sym)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    document.fonts?.load('700 200px Fraunces').then(() => { drawCoin(c, sym); t.needsUpdate = true }).catch(() => {})
    return t
  })
}
