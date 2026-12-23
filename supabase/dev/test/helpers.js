// Test database: a throwaway Postgres database built the way the real one is: the team's seven tables, the Excel data inserted,
// then the LoanGuard migration applied on top. Needs a Postgres you can create databases in (TEST_PG_URL, default below).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import postgres from 'postgres'
import { sqlOptions } from '../../functions/_shared/db.js'

const here = dirname(fileURLToPath(import.meta.url))
const ADMIN = process.env.TEST_PG_URL || 'postgres://postgres:pw@localhost:5432/postgres'
export const root = join(here, '..', '..', '..')
export const read = (...p) => readFileSync(join(root, ...p), 'utf8')

export async function makeDb() {
  const admin = postgres(ADMIN, { max: 1, connect_timeout: 3, onnotice: () => {} })
  try { await admin`select 1` } catch { await admin.end({ timeout: 1 }).catch(() => {}); return null }
  const name = 'lg_test_' + Math.random().toString(36).slice(2, 10)
  await admin.unsafe(`create database ${name}`)
  const url = ADMIN.replace(/\/[^/]*$/, '/' + name)
  const sql = postgres(url, { ...sqlOptions, onnotice: () => {} })
  await sql.unsafe(read('supabase', 'dev', 'test', 'fixtures', 'base_schema.sql'))
  await seed(sql) // the data already in Supabase
  await sql.unsafe(read('supabase', 'migrations', '20261221000000_loanguard_app.sql'))
  await sql.unsafe(read('supabase', 'migrations', '20261222000000_remove_company.sql'))
  await sql.unsafe(read('supabase', 'migrations', '20261223000000_reset_and_remove_borrower.sql'))
  return { sql, url, async drop() { await sql.end({ timeout: 2 }); await admin.unsafe(`drop database ${name} with (force)`); await admin.end({ timeout: 2 }) } }
}

// What the team did once from the Excel workbook, standing in for it here (sample-data/mock.json is that workbook converted).
export async function seed(sql) {
  const m = JSON.parse(read('sample-data', 'mock.json'))
  const ins = async (table, rows, cols) => { for (let i = 0; i < rows.length; i += 500) await sql`insert into ${sql(table)} ${sql(rows.slice(i, i + 500), ...cols)}` }
  const keys = (rows) => Object.keys(rows[0])
  await ins('borrowers', m.borrowers.map(({ outstanding_as_on_2026_11_30: outstanding, ...r }) => ({ ...r, outstanding })), [...Object.keys(m.borrowers[0]).filter((k) => k !== 'outstanding_as_on_2026_11_30'), 'outstanding'])
  for (const [t, k] of [['gstr1_summary', 'gstr1_summary'], ['gstr1_invoices', 'gstr1_invoices'], ['gstr3b', 'gstr3b'], ['bank_statement', 'bank'], ['cibil_accounts', 'cibil_accounts'], ['cibil_monthly', 'cibil_monthly']]) await ins(t, m[k], keys(m[k]))
}

export const csvOf = (...p) => ({ name: p[p.length - 1], text: read('supabase', 'sample-files', ...p) })
export const sampleFiles = (kind) => ['gstr1_summary', 'gstr1_invoices', 'gstr3b', 'bank_statement', 'cibil_accounts', 'cibil_monthly'].map((t) => csvOf(kind, t + '.csv'))
