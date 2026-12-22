import * as THREE from 'three'
import { drawRupee } from '../brand/rupee.js'

/* Procedural textures, drawn once on a canvas: a banknote-style face (guilloche lines, security thread, a 24-spoke wheel,
   an oval window with the LoanGuard shield emblem) used on the mascots' bodies, and small label cards for the explainer.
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

// The LoanGuard emblem for the note's oval window: fine guilloche rings, a green shield and a white rupee sign.
const SHIELD = 'M0 -78 L62 -54 V2 Q62 52 0 82 Q-62 52 -62 2 V-54 Z'
export function drawEmblem(g, cx, cy, width, ink) {
  const k = width / 200
  g.save(); g.translate(cx, cy); g.scale(k, k)
  g.strokeStyle = ink; g.lineWidth = 1.1; g.globalAlpha = 0.3
  for (let r = 92; r <= 140; r += 8) { g.beginPath(); g.ellipse(0, 0, r, r * 1.25, 0, 0, 7); g.stroke() }
  g.globalAlpha = 1
  const sh = new Path2D(SHIELD)
  const gr = g.createLinearGradient(0, -78, 0, 82); gr.addColorStop(0, '#1fd1a0'); gr.addColorStop(1, '#0b6e62')
  g.shadowColor = 'rgba(11,42,74,0.25)'; g.shadowBlur = 14; g.shadowOffsetY = 6
  g.fillStyle = gr; g.fill(sh); g.shadowColor = 'transparent'
  g.lineWidth = 5; g.strokeStyle = ink; g.stroke(sh)
  g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.6)'; g.save(); g.scale(0.84, 0.84); g.stroke(sh); g.restore()
  g.restore()
  drawRupee(g, cx, cy + 2 * k, 92 * k, '#ffffff', 12)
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
  // emblem window
  g.save(); g.beginPath(); g.ellipse(w / 2 + 14, 352, 150, 196, 0, 0, 7); g.clip()
  const m = g.createRadialGradient(w / 2 + 14, 330, 20, w / 2 + 14, 352, 200); m.addColorStop(0, 'rgba(255,255,255,0.9)'); m.addColorStop(1, 'rgba(255,255,255,0.25)')
  g.fillStyle = m; g.fillRect(0, 0, w, h)
  drawEmblem(g, w / 2 + 14, 352, 300, P.deep)
  g.restore()
  g.strokeStyle = P.ink; g.lineWidth = 6; g.beginPath(); g.ellipse(w / 2 + 14, 352, 154, 200, 0, 0, 7); g.stroke()
  g.lineWidth = 1.4; g.beginPath(); g.ellipse(w / 2 + 14, 352, 164, 210, 0, 0, 7); g.stroke()
  // denominations and text
  g.fillStyle = P.deep; g.textAlign = 'left'; g.textBaseline = 'alphabetic'
  drawRupee(g, 82, 100, 74, P.deep, 11)
  g.font = '700 22px Georgia, serif'; g.fillText('LOANGUARD', 128, 70)
  g.font = '600 13px Georgia, serif'; g.globalAlpha = 0.8; g.fillText('TRUST NOTE · NOT LEGAL TENDER', 128, 92); g.globalAlpha = 1
  drawRupee(g, w - 80, h - 70, 56, P.deep, 11); g.textAlign = 'right'
  g.font = '700 15px "Courier New", monospace'; g.fillText('1G 000013', w - 52, h - 96)
  wheel(g, 76, h - 90, 34, P.ink)
  // little gold seal
  g.fillStyle = P.accent; g.beginPath(); g.arc(w - 74, 84, 22, 0, 7); g.fill(); g.strokeStyle = P.deep; g.lineWidth = 2; g.stroke(); drawRupee(g, w - 74, 86, 28, P.deep, 11)
})

// A large landscape note for the hero, with the LoanGuard emblem in its window (1024 x 480).
export const bigNoteTexture = () => make('bignote', 1024, 480, (g, w, h) => {
  const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#f2fbf6'); bg.addColorStop(0.55, '#d7f1e6'); bg.addColorStop(1, '#f9e7c4')
  g.fillStyle = bg; g.fillRect(0, 0, w, h)
  waves(g, w, 18, 6, '#0b6e62', 0.3, 10, 4); waves(g, w, h - 60, 6, '#0b6e62', 0.3, 10, 4)
  rosette(g, 300, h / 2, 170, '#0b6e62', 0.28); rosette(g, 860, h / 2, 120, '#b45a0a', 0.22)
  g.strokeStyle = '#0b6e62'; g.lineWidth = 6; g.strokeRect(14, 14, w - 28, h - 28); g.lineWidth = 1.6; g.strokeRect(26, 26, w - 52, h - 52)
  // security thread
  g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(470, 26, 14, h - 52)
  g.fillStyle = '#0b3d4a'; for (let y = 40; y < h - 40; y += 28) g.fillRect(473, y, 8, 14)
  // emblem window
  const cx = 690, cy = 240
  g.save(); g.beginPath(); g.ellipse(cx, cy, 150, 190, 0, 0, 7); g.clip()
  const m = g.createRadialGradient(cx, cy - 30, 20, cx, cy, 210); m.addColorStop(0, '#ffffff'); m.addColorStop(1, 'rgba(255,255,255,0.35)')
  g.fillStyle = m; g.fillRect(0, 0, w, h)
  drawEmblem(g, cx, cy, 290, '#0b3d4a')
  g.restore()
  g.strokeStyle = '#0b6e62'; g.lineWidth = 7; g.beginPath(); g.ellipse(cx, cy, 154, 194, 0, 0, 7); g.stroke()
  g.lineWidth = 1.5; g.beginPath(); g.ellipse(cx, cy, 166, 206, 0, 0, 7); g.stroke()
  // left side: rupee sign, name in English and Hindi
  drawRupee(g, 150, 140, 150, '#0b3d4a', 11)
  g.fillStyle = '#0b3d4a'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'
  g.font = '700 44px Georgia, "Times New Roman", serif'; g.fillText('LOANGUARD', 64, 290)
  g.font = '600 34px "Nirmala UI", "Noto Sans Devanagari", "Mangal", sans-serif'; g.fillText('लोनगार्ड · भरोसा', 64, 336)
  g.font = '600 16px Georgia, serif'; g.globalAlpha = 0.75; g.fillText('TRUST NOTE · NOT LEGAL TENDER', 64, 372); g.globalAlpha = 1
  g.font = '700 22px "Courier New", monospace'; g.fillText('1G 000013', 64, 420)
  wheel(g, 400, 380, 44, '#0b6e62')
  // right edge: gold seal with a rupee
  g.fillStyle = '#f5b83d'; g.beginPath(); g.arc(930, 110, 46, 0, 7); g.fill(); g.strokeStyle = '#7a4a06'; g.lineWidth = 3; g.stroke()
  drawRupee(g, 930, 112, 54, '#7a4a06', 11)
  drawRupee(g, 930, 380, 90, '#0b3d4a', 11)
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
