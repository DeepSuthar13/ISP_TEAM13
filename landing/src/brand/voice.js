/* One narrator for the whole site, on the browser's built-in voice (speechSynthesis).
   Some browsers (notably Chrome on Windows) ignore cancel() for a line that is queued but has not started yet, so a paused
   or closed video could keep talking. Every line here carries a number; stopping bumps the number, and any line that starts
   afterwards cancels itself. A short watchdog also keeps cancelling for a moment after a stop. */

export const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window

let gen = 0
let watchdog = null
const synth = () => window.speechSynthesis

function clearWatchdog() { if (watchdog) { clearInterval(watchdog); watchdog = null } }

export function pickVoice(lang = 'en-IN') {
  if (!hasSpeech) return null
  const v = synth().getVoices(), want = lang.toLowerCase()
  return v.find((x) => x.lang?.toLowerCase() === want) || v.find((x) => x.lang?.toLowerCase().startsWith(want.slice(0, 2)) && /IN$/i.test(x.lang))
    || (want.startsWith('en') ? v.find((x) => /en-GB/i.test(x.lang)) || v.find((x) => /^en/i.test(x.lang)) : null) || null
}

// Speaks the lines in order, replacing anything already being said. lines: [{ text, lang, rate, pitch }]
export function say(lines, { onEnd } = {}) {
  if (!hasSpeech) return
  clearWatchdog()
  const my = ++gen
  const s = synth()
  s.cancel(); s.resume()
  lines.forEach((l, i) => {
    const u = new SpeechSynthesisUtterance(l.text)
    const v = pickVoice(l.lang || 'en-IN'); if (v) u.voice = v
    u.lang = v ? v.lang : l.lang || 'en-IN'; u.rate = l.rate || 1; u.pitch = l.pitch || 1
    u.onstart = () => { if (my !== gen) s.cancel() }
    if (i === lines.length - 1) u.onend = () => { if (my === gen) onEnd?.() }
    s.speak(u)
  })
}

// Stops talking now, and keeps any late line from starting for the next few seconds.
export function hush() {
  gen++
  if (!hasSpeech) return
  const s = synth()
  s.cancel()
  clearWatchdog()
  let n = 0
  watchdog = setInterval(() => {
    if (s.speaking || s.pending) s.cancel()
    if (++n > 20) clearWatchdog()
  }, 150)
}

if (typeof window !== 'undefined') {
  addEventListener('pagehide', hush)
  document.addEventListener('visibilitychange', () => { if (document.hidden) hush() })
}
