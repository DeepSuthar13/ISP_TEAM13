import * as THREE from 'three'
import { PORTRAIT } from '../brand/portrait.js'

/* Procedural textures, drawn once on a canvas: a banknote-style face (guilloche lines, security thread, a 24-spoke wheel,
   an oval portrait medallion) used on the mascots' bodies, and small label cards for the explainer.
   They are LoanGuard "sample notes": original artwork, not a copy of any real note. */

const cache = new Map()
const make = (key, w, h, draw, repeat) => {
  if (cache.has(key)) return cache.get(key)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace
  cache.set(key, t); return t
}

export const PALETTES = {
  teal: { bg0: '#e9fbf5', bg1: '#b9e9dc', ink: '#0b6e62', deep: '#0b3d4a', accent: '#f5b83d' },
  saffron: { bg0: '#fff3df', bg1: '#ffd9a3', ink: '#b45a0a', deep: '#5a2a06', accent: '#12b886' },
  indigo: { bg0: '#eef0ff', bg1: '#c9d0fb', ink: '#3b46b3', deep: '#1b2260', accent: '#f5b83d' },
}

// Draws the engraved portrait (line art from brand/portrait.js) inside an oval.
export function drawPortrait(g, cx, cy, width, ink, paper = 'rgba(255,255,255,0.55)') {
  const k = width / 200
  g.save()
  g.translate(cx - 100 * k, cy - 120 * k); g.scale(k, k)
  g.lineCap = 'round'; g.lineJoin = 'round'
  g.strokeStyle = ink; g.lineWidth = 2.1
  g.fillStyle = paper
  const head = new Path2D(PORTRAIT.lines[0]); g.fill(head)
  const shawl = new Path2D('M34 240L34 208Q58 182 82 174L118 174Q142 182 166 208L166 240Z'); g.fill(shawl)
  g.globalAlpha = 0.9
  for (const d of PORTRAIT.lines) g.stroke(new Path2D(d))
  g.globalAlpha = 0.55; g.lineWidth = 1.1
  for (const d of PORTRAIT.hatch) g.stroke(new Path2D(d))
  g.restore()
}

function rosette(g, cx, cy, R, ink, alpha) {
  g.save(); g.strokeStyle = ink; g.lineWidth = 0.9; g.globalAlpha = alpha
  for (let i = 0; i < 46; i++) {
    g.beginPath()
    for (let a = 0; a <= 360; a += 3) {
      const t = (a * Math.PI) / 180, r = R * (0.62 + 0.38 * (i / 46)) * (1 + 0.05 * Math.sin(14 * t + i * 0.22))
      const x = cx + Math.cos(t) * r, y = cy + Math.sin(t) * r * 1.22
      a ? g.lineTo(x, y) : g.moveTo(x, y)
    }
    g.stroke()
  }
  g.restore()
}
function waves(g, w, y0, amp, ink, alpha, n = 12, step = 4) {
  g.save(); g.strokeStyle = ink; g.lineWidth = 0.9; g.globalAlpha = alpha
  for (let k = 0; k < n; k++) { g.beginPath(); for (let x = 0; x <= w; x += 6) { const y = y0 + k * step + Math.sin(x * 0.03 + k * 0.4) * amp; x ? g.lineTo(x, y) : g.moveTo(x, y) } g.stroke() }
  g.restore()
}
function wheel(g, cx, cy, r, ink) {
  g.save(); g.strokeStyle = ink; g.lineWidth = 1.4; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); g.beginPath(); g.arc(cx, cy, r * 0.2, 0, 7); g.stroke()
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * r * 0.2, cy + Math.sin(a) * r * 0.2); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke() }
  g.restore()
}

// The front of a mascot's body: a banknote, portrait orientation (512 x 768).
export const noteTexture = (name = 'teal') => make('note-' + name, 512, 768, (g, w, h) => {
  const P = PALETTES[name]
  const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, P.bg0); bg.addColorStop(1, P.bg1)
  g.fillStyle = bg; g.fillRect(0, 0, w, h)
  waves(g, w, 20, 7, P.ink, 0.35, 14, 4); waves(g, w, h - 78, 7, P.ink, 0.35, 14, 4)
  rosette(g, w / 2, 352, 205, P.ink, 0.34)
  // frame
  g.strokeStyle = P.ink; g.lineWidth = 5; g.strokeRect(16, 16, w - 32, h - 32)
  g.lineWidth = 1.6; g.strokeRect(28, 28, w - 56, h - 56)
  // security thread
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(88, 28, 12, h - 56)
  g.fillStyle = P.deep; for (let y = 40; y < h - 50; y += 26) g.fillRect(91, y, 6, 12)
  // portrait medallion
  g.save(); g.beginPath(); g.ellipse(w / 2 + 14, 352, 150, 196, 0, 0, 7); g.clip()
  const m = g.createRadialGradient(w / 2 + 14, 330, 20, w / 2 + 14, 352, 200); m.addColorStop(0, 'rgba(255,255,255,0.9)'); m.addColorStop(1, 'rgba(255,255,255,0.25)')
  g.fillStyle = m; g.fillRect(0, 0, w, h)
  drawPortrait(g, w / 2 + 14, 372, 300, P.deep, 'rgba(255,255,255,0.5)')
  g.restore()
  g.strokeStyle = P.ink; g.lineWidth = 6; g.beginPath(); g.ellipse(w / 2 + 14, 352, 154, 200, 0, 0, 7); g.stroke()
  g.lineWidth = 1.4; g.beginPath(); g.ellipse(w / 2 + 14, 352, 164, 210, 0, 0, 7); g.stroke()
  // denominations and text
  g.fillStyle = P.deep; g.textAlign = 'left'; g.textBaseline = 'alphabetic'
  g.font = '700 74px Georgia, "Times New Roman", serif'; g.fillText('₹', 52, 124)
  g.font = '700 22px Georgia, serif'; g.fillText('LOANGUARD', 128, 70)
  g.font = '600 13px Georgia, serif'; g.globalAlpha = 0.8; g.fillText('SAMPLE NOTE · NOT LEGAL TENDER', 128, 92); g.globalAlpha = 1
  g.textAlign = 'right'; g.font = '700 56px Georgia, serif'; g.fillText('₹', w - 52, h - 56)
  g.font = '700 15px "Courier New", monospace'; g.fillText('1G 000013', w - 52, h - 96)
  wheel(g, 76, h - 90, 34, P.ink)
  // little gold seal
  g.fillStyle = P.accent; g.beginPath(); g.arc(w - 74, 84, 22, 0, 7); g.fill(); g.strokeStyle = P.deep; g.lineWidth = 2; g.stroke(); g.fillStyle = P.deep; g.textAlign = 'center'; g.font = '700 22px Georgia'; g.fillText('₹', w - 74, 93)
})

export const noteBack = (name = 'teal') => make('noteback-' + name, 256, 384, (g, w, h) => {
  const P = PALETTES[name]
  g.fillStyle = P.bg1; g.fillRect(0, 0, w, h); waves(g, w, 30, 6, P.ink, 0.4, 28, 10); rosette(g, w / 2, h / 2, 100, P.ink, 0.35); wheel(g, w / 2, h / 2, 40, P.deep)
  g.strokeStyle = P.ink; g.lineWidth = 4; g.strokeRect(10, 10, w - 20, h - 20)
})

// A small card with text, for the explainer's documents and flags.
export function cardTexture({ key, w = 512, h = 320, title, lines = [], color = '#12b886', icon = '', bg = '#ffffff', fg = '#0b2a4a', tag }) {
  return make('card-' + key, w, h, (g) => {
    g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, h, 34); g.fill()
    g.fillStyle = color; g.beginPath(); g.roundRect(0, 0, w, 92, [34, 34, 0, 0]); g.fill()
    g.fillStyle = '#fff'; g.font = '700 40px Inter, system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText((icon ? icon + '  ' : '') + title, 32, 48)
    if (tag) { g.font = '600 24px Inter, system-ui, sans-serif'; g.textAlign = 'right'; g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillText(tag, w - 30, 48); g.textAlign = 'left' }
    lines.forEach((l, i) => {
      const y = 140 + i * 52
      if (typeof l === 'string') { g.fillStyle = fg; g.globalAlpha = 0.85; g.font = '500 30px Inter, system-ui, sans-serif'; g.fillText(l, 32, y); g.globalAlpha = 1 }
      else { g.fillStyle = 'rgba(11,42,74,0.12)'; g.beginPath(); g.roundRect(32, y - 14, w * l.w, 24, 12); g.fill() }
    })
  })
}
