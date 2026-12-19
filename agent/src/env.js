import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

// Tiny .env loader so there are no dependencies. Real environment variables win.
export const loaded = [] // names of settings read from .env (never values)
export function loadEnv() {
  loaded.length = 0
  const file = join(dirname(fileURLToPath(import.meta.url)), '..', '.env')
  if (!existsSync(file)) return
  const buf = readFileSync(file)
  // Windows editors may save UTF-16 or add a BOM; handle both.
  const text = (buf[0] === 0xff && buf[1] === 0xfe ? buf.toString('utf16le') : buf.toString('utf8')).replace(/^\uFEFF/, '')
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (!m) continue
    const v = m[2].replace(/^["']|["']$/g, '')
    if (v !== '') loaded.push(m[1])
    if (process.env[m[1]] === undefined && v !== '') process.env[m[1]] = v
  }
}
