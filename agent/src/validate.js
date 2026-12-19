import { LABELS, INFLOW_LABELS } from './features.js'
import { VERDICTS } from './prompts.js'

const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean).length

// Every ₹ or % figure the agent writes must exist in the data it was given.
export function allowedNumbers(obj) {
  const set = new Set()
  const add = (v) => { set.add(+v.toFixed(2)); set.add(+v.toFixed(1)); set.add(Math.round(v)); if (Math.abs(v) >= 100) set.add(+(v / 100).toFixed(2)) } // crore form
  const walk = (v) => {
    if (typeof v === 'number') add(Math.abs(v))
    else if (typeof v === 'string') for (const m of v.match(/\d+(?:\.\d+)?/g) || []) add(parseFloat(m))
    else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  walk(obj)
  return set
}

export function checkNumbers(text, allowed) {
  const bad = []
  const re = /(?:₹\s*([\d,]+(?:\.\d+)?))|(?:([\d,]+(?:\.\d+)?)\s*(?:%|percent|per cent))/gi
  let m
  while ((m = re.exec(String(text || '')))) {
    const n = parseFloat((m[1] ?? m[2]).replace(/,/g, ''))
    if (Number.isNaN(n) || n === 0) continue
    if (![...allowed].some((a) => Math.abs(a - n) <= 0.051)) bad.push(m[0].trim())
  }
  return bad
}

const BANNED = /\b(fraud\w*|NPA|call the (?:borrower|owner)|contact the|confront|reduce the limit|recall the loan|escalate|report(?:ing)? to RBI|should (?:call|contact|reduce|restrict|recall))\b/i

export function validateReader(parsed, lines) {
  const errors = []
  if (!parsed || !Array.isArray(parsed.labels)) return ['"labels" must be an array of {id, label}']
  const want = new Map(lines.map((l) => [l.id, l]))
  const seen = new Set()
  for (const r of parsed.labels) {
    const line = want.get(r?.id)
    if (!line) errors.push(`unknown id ${r?.id}`)
    else if (!LABELS.includes(r.label)) errors.push(`id ${r.id} has invalid label "${r.label}"`)
    else if (seen.has(r.id)) errors.push(`id ${r.id} labelled twice`)
    else if (line.dir === 'credit' && r.label !== 'other' && !INFLOW_LABELS.includes(r.label)) errors.push(`id ${r.id} is money in, so "${r.label}" is not allowed`)
    else if (line.dir === 'debit' && r.label !== 'other' && INFLOW_LABELS.includes(r.label)) errors.push(`id ${r.id} is money out, so "${r.label}" is not allowed`)
    else seen.add(r.id)
  }
  for (const id of want.keys()) if (!seen.has(id) && !errors.some((e) => e.includes(id))) errors.push(`id ${id} has no label`)
  return errors.slice(0, 8)
}

export function validateAnalysis(a, { evidenceIds, allowed }) {
  const errors = [], warnings = []
  if (!a || typeof a !== 'object') return { errors: ['output must be a JSON object'], warnings }
  if (!VERDICTS.includes(a.verdict)) errors.push(`verdict must be one of: ${VERDICTS.join(', ')}`)
  if (typeof a.explanation !== 'string' || !a.explanation.trim()) errors.push('explanation is required')
  else if (words(a.explanation) > 80) errors.push(`explanation has ${words(a.explanation)} words; the maximum is 80`)
  if (words(a.headline) > 25) errors.push(`headline has ${words(a.headline)} words; the maximum is 25`)
  if (!Array.isArray(a.key_signals) || a.key_signals.length === 0) errors.push('key_signals must list at least one signal')
  else if (a.key_signals.length > 5) errors.push('key_signals may list at most 5 signals')
  const cites = (list, label) => {
    if (!Array.isArray(list) || list.length === 0) errors.push(`${label} needs evidence_ids`)
    for (const id of list || []) if (!evidenceIds.has(id)) errors.push(`evidence id "${id}" does not exist`)
  }
  for (const s of a.key_signals || []) {
    cites(s.evidence_ids, `signal "${s.signal}"`)
    if (!['low', 'medium', 'high'].includes(s.severity)) errors.push(`signal "${s.signal}" severity must be low, medium or high`)
  }
  if (a.possible_reasons != null && !Array.isArray(a.possible_reasons)) errors.push('possible_reasons must be an array')
  for (const r of a.possible_reasons || []) cites(r.evidence_ids, `reason "${r.reason}"`)
  if ((a.possible_reasons || []).length > 3) errors.push('possible_reasons may list at most 3')
  const text = [a.headline, a.explanation, ...(a.key_signals || []).flatMap((s) => [s.signal, s.detail]), ...(a.possible_reasons || []).map((r) => r.reason), ...(a.reassuring_factors || [])].join(' ')
  const bad = checkNumbers(text, allowed)
  if (bad.length) errors.push(`these figures are not in the data: ${[...new Set(bad)].join(', ')}`)
  const hit = text.match(BANNED)
  if (hit) errors.push(`do not use "${hit[0]}": you only assess, you never advise what to do or label fraud`)
  if (typeof a.confidence !== 'number' || a.confidence < 0 || a.confidence > 1) warnings.push('confidence should be a number between 0 and 1')
  return { errors: errors.slice(0, 8), warnings }
}
