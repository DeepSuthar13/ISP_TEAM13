import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { allowedNumbers, checkNumbers, validateAnalysis, validateReader } from '../../functions/_shared/validate.js'
import { getProvider, getProviders, geminiKeys } from '../../functions/_shared/llm.js'
import { signToken, verifyToken } from '../../functions/_shared/session.js'
import { verifyGoogle, list } from '../../functions/_shared/auth.js'
import { loadEnv } from '../server.mjs'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readForm } from '../../functions/_shared/borrowers.js'
import { parseCsv, readFiles, templates, SPECS } from '../../functions/_shared/ingest.js'
import { sampleFiles } from './helpers.js'

const stop = (srv) => { srv.close(); srv.closeAllConnections?.() }

test('reader validation: every line once, valid label, direction respected', () => {
  const lines = [{ id: 'a', dir: 'credit' }, { id: 'b', dir: 'debit' }]
  assert.deepEqual(validateReader({ labels: [{ id: 'a', label: 'customer_payment' }, { id: 'b', label: 'rent' }] }, lines), [])
  assert.ok(validateReader({ labels: [{ id: 'a', label: 'customer_payment' }] }, lines).some((e) => /no label/.test(e)))
  assert.ok(validateReader({ labels: [{ id: 'a', label: 'rent' }, { id: 'b', label: 'rent' }] }, lines).some((e) => /money in/.test(e)))
  assert.ok(validateReader({ labels: [{ id: 'a', label: 'customer_payment' }, { id: 'b', label: 'customer_payment' }] }, lines).some((e) => /money out/.test(e)))
  assert.ok(validateReader({ labels: [{ id: 'a', label: 'bogus' }, { id: 'b', label: 'rent' }] }, lines).some((e) => /invalid label/.test(e)))
})

test('analysis validation: evidence ids, length, verdict words, no advice, no fraud', () => {
  const ctx = { evidenceIds: new Set(['GSTR3B-B001-122025']), allowed: new Set([20]) }
  const ok = { verdict: 'suspicious', confidence: 0.6, headline: 'Short.', explanation: 'Short.', key_signals: [{ signal: 'x', detail: 'd', severity: 'low', evidence_ids: ['GSTR3B-B001-122025'] }] }
  assert.equal(validateAnalysis(ok, ctx).errors.length, 0)
  const errs = (patch) => validateAnalysis({ ...ok, ...patch }, ctx).errors.join('|')
  assert.match(errs({ verdict: 'watch' }), /verdict must be one of/)
  assert.match(errs({ verdict: 'no concern' }), /verdict must be one of/)
  assert.match(errs({ key_signals: [{ signal: 'x', severity: 'low', evidence_ids: ['made-up'] }] }), /does not exist/)
  assert.match(errs({ explanation: 'word '.repeat(90) }), /words/)
  assert.match(errs({ explanation: 'You should call the borrower now.' }), /do not use/)
  assert.match(errs({ headline: 'This looks like fraud.' }), /do not use/)
  assert.match(errs({ explanation: 'The gap is 77%.' }), /not in the data/)
})

test('anthropic provider: effort configurable per role, no temperature, refusal handled', async () => {
  const seen = []
  const srv = http.createServer(async (req, res) => {
    let b = ''
    for await (const c of req) b += c
    seen.push(JSON.parse(b))
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(seen.length === 3 ? { stop_reason: 'refusal', content: [] } : { stop_reason: 'end_turn', content: [{ type: 'text', text: '{"ok":true}' }] }))
  })
  await new Promise((r) => srv.listen(0, r))
  const base = `http://127.0.0.1:${srv.address().port}`
  const env = { LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'ak', LLM_BASE_URL: base, ANALYST_EFFORT: 'high', READER_MODEL: 'claude-haiku-5-5', ANALYST_MODEL: 'claude-sonnet-5-5' }
  const analyst = getProvider(env, 'analyst'), reader = getProvider({ ...env, READER_EFFORT: 'none' }, 'reader')
  assert.equal(await analyst.chat({ system: 'S', user: 'U', temperature: 0.2 }), '{"ok":true}')
  await reader.chat({ system: 'S', user: 'U' })
  await assert.rejects(analyst.chat({ system: 'S', user: 'U' }), /declined/)
  stop(srv)
  assert.deepEqual(seen[0].output_config, { effort: 'high' })
  assert.ok(!('output_config' in seen[1]) && !('temperature' in seen[0]))
  assert.equal(getProvider({ LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k' }, 'analyst').effort, 'medium')
  assert.equal(getProvider({ LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k' }, 'reader').model, 'claude-haiku-5-5')
  assert.equal(getProvider({ ANTHROPIC_API_KEY: 'k' }, 'analyst').name, 'anthropic') // a key alone is enough
})

test('gemini provider builds the right request', async () => {
  let seen
  const srv = http.createServer(async (req, res) => {
    let b = ''
    for await (const c of req) b += c
    seen = { url: req.url, key: req.headers['x-goog-api-key'], body: JSON.parse(b) }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }))
  })
  await new Promise((r) => srv.listen(0, r))
  const p = getProvider({ LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'gk', LLM_MODEL: 'gemini-test', LLM_BASE_URL: `http://127.0.0.1:${srv.address().port}` })
  assert.equal(await p.chat({ system: 'S', user: 'U' }), '{"ok":true}')
  stop(srv)
  assert.equal(seen.url, '/models/gemini-test:generateContent')
  assert.equal(seen.key, 'gk')
  assert.equal(seen.body.systemInstruction.parts[0].text, 'S')
})

test('provider setup errors are clear', () => {
  assert.equal(getProvider({}), null)
  assert.throws(() => getProvider({ LLM_PROVIDER: 'anthropic' }), /ANTHROPIC_API_KEY is not set/)
  assert.throws(() => getProvider({ LLM_PROVIDER: 'groq' }), /GROQ_API_KEY is not set/)
  assert.throws(() => getProvider({ LLM_PROVIDER: 'nope' }), /Unknown LLM_PROVIDER/)
  assert.throws(() => getProvider({ LLM_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'k', ANALYST_EFFORT: 'extreme' }, 'analyst'), /not valid/)
})

test('google sign-in: checks audience, issuer and expiry (who may enter is decided in access.js)', async () => {
  
  const ok = { aud: 'cid', iss: 'accounts.google.com', email_verified: 'true', exp: String(Math.floor(Date.now() / 1000) + 600), email: 'Priya@Corp.example', name: 'Priya S' }
  const f = (t, good = true) => async () => ({ ok: good, json: async () => t })
  const env = { GOOGLE_CLIENT_ID: 'cid' }
  assert.equal((await verifyGoogle('tok', env, f(ok))).email, 'priya@corp.example')
  await assert.rejects(() => verifyGoogle('tok', env, f({ ...ok, aud: 'other' })), /not issued for LoanGuard/)
  await assert.rejects(() => verifyGoogle('tok', env, f({ ...ok, exp: '1' })), /expired/)
  await assert.rejects(() => verifyGoogle('tok', env, f(ok, false)), /did not accept/)
  await assert.rejects(() => verifyGoogle('tok', {}, f(ok)), /not set up/)
})

test('Gemini: several keys are read, and a busy key hands over to the next one', async () => {
  assert.deepEqual(geminiKeys({ GEMINI_API_KEY: 'a', GEMINI_API_KEY_2: 'b', GEMINI_API_KEYS: 'c, a' }), ['a', 'c', 'b'])
  const seen = []
  const srv = http.createServer((req, res) => {
    const k = req.headers['x-goog-api-key']; seen.push(k)
    req.resume()
    if (k === 'k1') { res.statusCode = 429; return res.end('quota') }
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }))
  })
  await new Promise((r) => srv.listen(0, r))
  try {
    const p = getProvider({ LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'k1', GEMINI_API_KEY_2: 'k2', LLM_BASE_URL: `http://127.0.0.1:${srv.address().port}` })
    assert.equal(await p.chat({ system: 's', user: 'u' }), '{"ok":true}')
    assert.deepEqual(seen, ['k1', 'k2'])
    await p.chat({ system: 's', user: 'u' })
    assert.equal(seen.at(-1), 'k2') // stays on the key that worked
  } finally { srv.close() }
})

test('signed sessions reject tampering and expiry', async () => {
  const t = await signToken('k1', { email: 'a@b.example' })
  assert.equal((await verifyToken('k1', t)).email, 'a@b.example')
  assert.equal(await verifyToken('k2', t), null)
  assert.equal(await verifyToken('k1', t.replace(/^./, (c) => (c === 'A' ? 'B' : 'A'))), null)
  assert.equal(await verifyToken('k1', t, Date.now() + 9 * 3600 * 1000), null)
  assert.equal(await verifyToken('k1', ''), null)
  assert.equal(await verifyToken('', t), null)
})

test('pattern reader is the default except with Claude', () => {
  const p = getProviders({ LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'x' })
  assert.equal(p.reader.name, 'patterns'); assert.equal(p.analyst.name, 'gemini')
  assert.equal(getProviders({ LLM_PROVIDER: 'gemini', GEMINI_API_KEY: 'x', READER: 'ai' }).reader.name, 'gemini')
})

test('the add form needs only the loan terms; PAN, GSTIN, city and sector may be blank', () => {
  const f = readForm({ name: 'Kavya Packaging', loan_lakh: '40', interest_rate_pct: '12', tenure_months: '60' })
  assert.ok(f.ok); assert.equal(f.value.emi, 88978); assert.equal(f.value.outstanding, 4000000)
  assert.equal(f.value.gstin, null); assert.equal(f.value.pan, null); assert.equal(f.value.city, null)
  assert.ok(!readForm({ name: 'K', loan_lakh: '40', interest_rate_pct: '12', tenure_months: '60' }).ok)
  assert.ok(readForm({ name: 'X', pan: 'x', gstin: 'x', loan_lakh: 0, interest_rate_pct: 99, tenure_months: 1 }).errors.length >= 5)
  assert.match(readForm({ name: 'Acme', pan: 'ABCDE1234F', gstin: '27ZZZZZ9999Z1Z5', loan_lakh: 40, interest_rate_pct: 12, tenure_months: 60 }).errors.join(), /does not contain this PAN/)
  assert.ok(!readForm({ name: 'Acme', loan_lakh: 40, outstanding_lakh: 50, interest_rate_pct: 12, tenure_months: 60 }).ok)
})

/* ---------------- uploaded files ---------------- */
const ctx = { borrowerId: 'B042', gstin: '27ABCDE1234F1Z5', pan: 'ABCDE1234F' }

test('CSV reader handles quotes, commas and line breaks inside quotes, BOM and CRLF', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n\r\n"two\nlines",3\r\n'), [['a', 'b'], ['x, y', 'say "hi"'], ['two\nlines', '3']])
  assert.deepEqual(parseCsv('a\tb\n1\t2'), [['a', 'b'], ['1', '2']])
})

test('the demo files and the templates are accepted, each file is recognised by its columns', () => {
  for (const kind of ['healthy', 'mixed', 'stressed']) {
    const r = readFiles(sampleFiles(kind), ctx)
    assert.ok(r.ok, r.errors.join('; '))
    assert.deepEqual(r.summary.map((s) => s.table).sort(), Object.keys(SPECS).sort())
    assert.equal(r.tables.gstr3b.length, 12)
    assert.ok(r.tables.bank_statement[0].narration === 'OPENING BALANCE' && r.tables.bank_statement[0].source_id === 'BANK-B042-00000')
    assert.ok(r.tables.cibil_monthly.every((x) => x.source_id.startsWith('CIBIL-B042-') && x.borrower_id === 'B042'))
  }
  for (const t of templates()) assert.ok(readFiles([{ name: 'whatever.csv', text: t.csv }], ctx).ok, t.table)
})

test('file problems are reported with the file name and row, and nothing partial is returned', () => {
  const g3 = 'return_period,filing_status,due_date,outward_taxable_value\n032026,FILED,2026-04-20,100\n032026,FILED,2026-04-20,100\n'
  const r1 = readFiles([{ name: 'a.csv', text: g3 }], ctx)
  assert.ok(!r1.ok); assert.match(r1.errors.join(' '), /return period 032026 appears twice/); assert.deepEqual(r1.tables, {})
  const bad = readFiles([{ name: 'bank.csv', text: 'txn_date,narration,debit,credit,balance\n2026-13-45,X,1,,5\n2026-03-01,Y,abc,,5\n2026-03-02,Z,,,5\n' }], ctx)
  assert.match(bad.errors.join(' '), /bank\.csv, row 2: txn_date: "2026-13-45" is not a real date/)
  assert.match(bad.errors.join(' '), /row 3: debit: "abc" is not a number/)
  assert.match(readFiles([{ name: 'x.csv', text: 'foo,bar\n1,2\n' }], ctx).errors.join(), /could not tell what this file holds/)
  assert.match(readFiles([{ name: 'm.csv', text: 'month,sma_status\n2026-03,Standard\n' }], ctx).errors.join(), /cibil_score is missing/)
  assert.match(readFiles([{ name: 'a.csv', text: g3.split('\n').slice(0, 2).join('\n') }, { name: 'b.csv', text: g3.split('\n').slice(0, 2).join('\n') }], ctx).errors.join(), /already another/)
  assert.ok(!readFiles([], ctx).ok)
  assert.match(readFiles([{ name: 'bank.csv', text: 'txn_date,narration,debit,credit,balance\n2026-03-01,A,5,5,100\n' }], ctx).errors.join(), /both a debit and a credit/)
})

test('dates written day-first and Indian-style amounts are understood; a missing opening balance is worked out', () => {
  const r = readFiles([{ name: 'bank_statement.csv', text: 'txn_date,narration,debit,credit,balance\n05/03/2026,NEFT/A,"1,000.50",,"9,000.00"\n06-03-2026,NEFT/B,,500,9500\n' }], ctx)
  assert.ok(r.ok, r.errors.join())
  const rows = r.tables.bank_statement
  assert.equal(rows[0].narration, 'OPENING BALANCE'); assert.equal(rows[0].balance, 10000.5)
  assert.equal(rows[1].txn_date, '2026-03-05'); assert.equal(rows[1].debit, 1000.5); assert.equal(rows[2].credit, 500)
  assert.match(r.warnings.join(), /no opening balance/)
})

test('settings: a note after # is not part of the value (a copied example line still works)', () => {
  assert.deepEqual(list('boss@lg.example   # the super admin'), ['boss@lg.example'])
  assert.deepEqual(list(' A@x.example , b@y.example '), ['a@x.example', 'b@y.example'])
  const dir = mkdtempSync(join(tmpdir(), 'lgenv-')), file = join(dir, '.env')
  writeFileSync(file, 'LG_T_ONE=boss@lg.example   # who approves\r\nLG_T_TWO="keep # this"\nLG_T_THREE=abc#def\n# LG_T_FOUR=off\n')
  loadEnv(file)
  assert.equal(process.env.LG_T_ONE, 'boss@lg.example'); assert.equal(process.env.LG_T_TWO, 'keep # this'); assert.equal(process.env.LG_T_THREE, 'abc#def'); assert.equal(process.env.LG_T_FOUR, undefined)
})

test('the exam: 35 test borrowers with an expected rating, and the planted problems really are in their files', async () => {
  const { buildExam } = await import('../eval/cases.mjs')
  const { getBorrower } = await import('../../functions/_shared/data.js')
  const { computeFacts: facts } = await import('../../functions/_shared/features.js')
  const { readByPatterns: read } = await import('../../functions/_shared/patterns.js')
  const { data, cases } = buildExam()
  assert.equal(cases.length, 35)
  assert.equal(new Set(cases.map((c) => c.id)).size, 35)
  assert.ok(cases.every((c) => ['safe', 'suspicious', 'concerning', 'insufficient data'].includes(c.expected) && c.why))
  const f = (id) => { const b = getBorrower(id, data); return { b, f: facts(b, read(b, () => {}).labels) } }
  assert.equal(f('E31').f.windows.full_12_months.emi_returned_count, 3)               // three EMIs bounced
  assert.ok(f('E11').f.windows.full_12_months.bank_credits_vs_gstr1_pct < 65)          // sales not reaching the bank
  assert.ok(f('E15').f.trends.balance_change_pct <= -65)                                // balance drained
  assert.equal(f('E41').b.bank.length, 0)                                               // no bank statement
  for (const c of cases) assert.ok(f(c.id).b.bank.every((r) => r.balance >= 0 || c.base === 'B004'), c.id) // nobody is overdrawn by our changes
  assert.equal(f('B001').f.windows.full_12_months.bank_credits_vs_gstr1_pct, f('E01').f.windows.full_12_months.bank_credits_vs_gstr1_pct) // copies start identical
})

