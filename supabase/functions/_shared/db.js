// Everything the backend reads from or writes to Postgres. `sql` is a postgres.js client (see the two entry points).
// Every function that touches borrower data takes the organisation id, so one NBFC can never reach another's rows.
export const ROLES = ['admin', 'analyst']
export const DEMO_ID = 'demo'
export const CHECKS = [
  ['rbi', 'RBI registration found on the RBI list of registered NBFCs, and it is active'],
  ['mca', 'Company details match the Ministry of Corporate Affairs record (CIN, name)'],
  ['gst_pan', 'GSTIN and PAN are valid and match the company name'],
  ['callback', 'Authorised person confirmed by phone or email using contact details WE found ourselves'],
  ['contract', 'Service and data processing agreement signed'],
]
// The seven data tables and the name the rest of the code uses for each.
export const DATA_TABLES = { gstr1_summary: 'gstr1_summary', gstr1_invoices: 'gstr1_invoices', gstr3b: 'gstr3b', bank_statement: 'bank', cibil_accounts: 'cibil_accounts', cibil_monthly: 'cibil_monthly' }

// postgres.js options. Numbers come back as numbers (not text) and dates as 'YYYY-MM-DD' text (not Date objects).
// prepare:false is needed for Supabase's connection pooler (transaction mode).
export const sqlOptions = {
  prepare: false, max: 4, idle_timeout: 20, connect_timeout: 15,
  types: {
    numeric: { to: 1700, from: [1700], serialize: (x) => String(x), parse: (x) => Number(x) },
    bigint: { to: 20, from: [20], serialize: (x) => String(x), parse: (x) => Number(x) },
    date: { to: 1082, from: [1082], serialize: (x) => x, parse: (x) => x },
  },
}

export class UserError extends Error { constructor(message, status = 400) { super(message); this.status = status } }
const lower = (s) => String(s || '').trim().toLowerCase()
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, '0')).join('')
const orgOut = (o) => o && { ...o, checks: o.checks || {} }

/* ---------------- organisations (KYB) ---------------- */
// Every company, for the super admin: the requests, plus the built-in Demo NBFC that existed before requests did.
// Each carries its admins' emails (who signs in as that company's admin) and nothing else about its team or data.
export async function listCompanies(sql, demoAdmins = []) {
  const orgs = (await sql`select * from organisations order by demo desc, created_at desc`).map(orgOut)
  const admins = await sql`select org_id, email from org_members where role = 'admin' order by added_at`
  const of = (id) => admins.filter((a) => a.org_id === id).map((a) => a.email)
  return orgs.map((o) => o.demo
    ? { ...o, status: 'approved', built_in: true, admins: [...new Set([...demoAdmins, ...of(o.id)])], contact_email: demoAdmins[0] || of(o.id)[0] || null,
        reviewed_by: 'set up before company requests', reviewed_at: o.created_at }
    : { ...o, admins: o.status === 'approved' ? of(o.id) : [] })
}
export const getOrg = async (sql, id) => orgOut((await sql`select * from organisations where id = ${id}`)[0])

export async function requestOrg(sql, f) {
  const dup = await sql`select 1 from organisations where status <> 'rejected' and (cin = ${f.cin} or gstin = ${f.gstin} or rbi_reg = ${f.rbi_reg}) limit 1`
  if (dup.length) throw new UserError('A request for this company (same GSTIN, CIN or RBI registration) already exists.', 409)
  const id = 'o' + rid()
  const checks = Object.fromEntries(CHECKS.map(([k]) => [k, false]))
  try {
    await sql`insert into organisations (id, name, status, cin, gstin, pan, rbi_reg, category, contact_name, contact_email, contact_phone, checks)
      values (${id}, ${f.name}, 'pending', ${f.cin}, ${f.gstin}, ${f.pan}, ${f.rbi_reg}, ${f.category}, ${f.contact_name}, ${f.contact_email}, ${f.contact_phone}, ${sql.json(checks)})`
  } catch (e) { if (e.code === '23505') throw new UserError('A request for this company (same GSTIN, CIN or RBI registration) already exists.', 409); throw e }
  return { id }
}

export async function reviewOrg(sql, id, { action, checks, note, by }) {
  return sql.begin(async (tx) => {
    const o = (await tx`select * from organisations where id = ${id} and not demo for update`)[0]
    if (!o) throw new UserError('Unknown request')
    if (o.status !== 'pending') throw new UserError(`This request was already ${o.status}.`)
    const ticked = { ...(o.checks || {}), ...Object.fromEntries(CHECKS.map(([k]) => [k, !!checks?.[k]])) }
    const why = String(note || '').trim()
    let status
    if (action === 'approve') {
      if (CHECKS.some(([k]) => !ticked[k])) throw new UserError('Tick every verification check before giving access.')
      status = 'approved'
      const email = lower(o.contact_email)
      if ((await tx`select 1 from org_members where email = ${email}`).length) throw new UserError('This email already belongs to a LoanGuard team.')
      await tx`insert into org_members (email, org_id, role, name, added_by) values (${email}, ${o.id}, 'admin', ${o.contact_name}, ${by})`
    } else if (action === 'reject') {
      if (!why) throw new UserError('Add a short reason for denying.')
      status = 'rejected'
    } else throw new UserError('Unknown action')
    return orgOut((await tx`update organisations set status = ${status}, checks = ${tx.json(ticked)}, reviewed_by = ${by}, reviewed_at = now(), review_note = ${why} where id = ${id} returning *`)[0])
  })
}

// The super admin removes a company: its request, workspace, team, borrowers, their data files, assessments and
// decisions are all deleted in one transaction, so nobody from it can sign in again. The built-in Demo NBFC cannot be removed here.
export async function removeCompany(sql, id) {
  return sql.begin(async (tx) => {
    const o = (await tx`select id, name, demo from organisations where id = ${id} for update`)[0]
    if (!o) throw new UserError('Unknown company', 404)
    if (o.demo) throw new UserError('The built-in Demo NBFC cannot be removed here. Remove its emails from ALLOWED_EMAILS instead.')
    await tx`select set_config('loanguard.remove_company', ${id}, true)`
    const ids = (await tx`select borrower_id from borrowers where org_id = ${id}`).map((r) => r.borrower_id)
    const counts = { members: (await tx`select count(*)::int as n from org_members where org_id = ${id}`)[0].n, borrowers: ids.length }
    await tx`delete from decisions where org_id = ${id}`
    if (ids.length) for (const t of Object.keys(DATA_TABLES)) await tx`delete from ${tx(t)} where borrower_id in ${tx(ids)}`
    await tx`delete from analysis_results where org_id = ${id}`
    await tx`delete from data_uploads where org_id = ${id}`
    await tx`delete from borrowers where org_id = ${id}`
    await tx`delete from organisations where id = ${id}` // the team (org_members) goes with it
    return { removed: o.name, ...counts }
  })
}

// Reset one borrower: its saved assessment and its decisions are deleted, so the team starts again from scratch.
// The borrower and its data files stay. Returns null if the borrower is not in this company.
export async function resetBorrower(sql, orgId, id) {
  return sql.begin(async (tx) => {
    if (!(await tx`select 1 from borrowers where borrower_id = ${id} and org_id = ${orgId} for update`).length) return null
    await tx`select set_config('loanguard.remove_borrower', ${orgId + ':' + id}, true)`
    const assessments = (await tx`delete from analysis_results where org_id = ${orgId} and borrower_id = ${id} returning 1`).length
    const decisions = (await tx`delete from decisions where org_id = ${orgId} and borrower_id = ${id} returning 1`).length
    return { assessments, decisions }
  })
}

// Remove one borrower completely: its data files, upload records, assessments, decisions and the borrower itself,
// in one transaction, for the whole team. Returns null if the borrower is not in this company.
export async function removeBorrower(sql, orgId, id) {
  return sql.begin(async (tx) => {
    const b = (await tx`select borrower_id, name from borrowers where borrower_id = ${id} and org_id = ${orgId} for update`)[0]
    if (!b) return null
    await tx`select set_config('loanguard.remove_borrower', ${orgId + ':' + id}, true)`
    await tx`delete from decisions where org_id = ${orgId} and borrower_id = ${id}`
    for (const t of Object.keys(DATA_TABLES)) await tx`delete from ${tx(t)} where borrower_id = ${id}`
    await tx`delete from analysis_results where borrower_id = ${id}`
    await tx`delete from data_uploads where borrower_id = ${id}`
    await tx`delete from borrowers where borrower_id = ${id}`
    return { removed: b.name }
  })
}

/* ---------------- people ---------------- */
export const listUsers = (sql, orgId) => sql`select email, org_id, role, name, added_by, added_at from org_members where org_id = ${orgId} order by added_at`

export async function addUser(sql, { email, org_id, role, name, added_by }) {
  email = lower(email)
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new UserError('Enter a valid email address.')
  if (!ROLES.includes(role)) throw new UserError('Role must be admin or analyst.')
  try {
    return (await sql`insert into org_members (email, org_id, role, name, added_by) values (${email}, ${org_id}, ${role}, ${String(name || '').trim() || null}, ${added_by || null}) returning email, org_id, role, name, added_by, added_at`)[0]
  } catch (e) { if (e.code === '23505') throw new UserError('This email already belongs to a LoanGuard team.'); throw e }
}

const adminCount = async (tx, orgId) => (await tx`select count(*)::int as n from org_members where org_id = ${orgId} and role = 'admin'`)[0].n

export async function removeUser(sql, orgId, email) {
  email = lower(email)
  return sql.begin(async (tx) => {
    const u = (await tx`select * from org_members where email = ${email} and org_id = ${orgId} for update`)[0]
    if (!u) throw new UserError('No such person in your team.')
    if (u.role === 'admin' && (await adminCount(tx, orgId)) < 2) throw new UserError('You cannot remove the only admin.')
    await tx`delete from org_members where email = ${email}`
  })
}

export async function setRole(sql, orgId, email, role) {
  email = lower(email)
  if (!ROLES.includes(role)) throw new UserError('Role must be admin or analyst.')
  return sql.begin(async (tx) => {
    const u = (await tx`select * from org_members where email = ${email} and org_id = ${orgId} for update`)[0]
    if (!u) throw new UserError('No such person in your team.')
    if (u.role === 'admin' && role !== 'admin' && (await adminCount(tx, orgId)) < 2) throw new UserError('There must be at least one admin.')
    return (await tx`update org_members set role = ${role} where email = ${email} returning email, org_id, role, name, added_by, added_at`)[0]
  })
}

// Which approved organisation (if any) this email belongs to.
export async function membership(sql, email) {
  const r = (await sql`select m.role, m.name, o.id, o.name as org_name, o.demo from org_members m join organisations o on o.id = m.org_id where m.email = ${lower(email)} and o.status = 'approved'`)[0]
  return r ? { org: { id: r.id, name: r.org_name, demo: r.demo }, role: r.role, name: r.name } : null
}
// The latest access request made with this email (pending, or denied), so sign-in can say where it stands.
export const requestFor = async (sql, email) => (await sql`select * from organisations where not demo and status in ('pending', 'rejected') and lower(contact_email) = ${lower(email)} order by (status = 'pending') desc, created_at desc limit 1`)[0] || null

// Stops one address flooding the approval list: at most `limit` requests an hour.
export async function tooManyRequests(sql, ip, limit = 5) {
  await sql`delete from access_request_hits where at < now() - interval '1 day'`
  const n = (await sql`select count(*)::int as n from access_request_hits where ip = ${ip} and at > now() - interval '1 hour'`)[0].n
  if (n >= limit) return true
  await sql`insert into access_request_hits (ip) values (${ip})`
  return false
}

/* ---------------- borrowers and their data ---------------- */
// One organisation's borrowers with all their data, in the shape data.js expects. Pass `id` for just one borrower.
export async function loadData(sql, orgId, id = null) {
  const only = id ? sql`and b.borrower_id = ${id}` : sql``
  const child = (table) => sql`select c.* from ${sql(table)} c join borrowers b on b.borrower_id = c.borrower_id where b.org_id = ${orgId} ${only}`
  const [borrowers, gstr1_summary, gstr1_invoices, gstr3b, bank, cibil_accounts, cibil_monthly] = await Promise.all([
    sql`select b.* from borrowers b where b.org_id = ${orgId} ${only} order by b.borrower_id`,
    sql`select c.* from gstr1_summary c join borrowers b on b.borrower_id = c.borrower_id where b.org_id = ${orgId} ${only} order by c.return_period`,
    sql`select c.* from gstr1_invoices c join borrowers b on b.borrower_id = c.borrower_id where b.org_id = ${orgId} ${only} order by c.invoice_date, c.source_id`,
    sql`select c.* from gstr3b c join borrowers b on b.borrower_id = c.borrower_id where b.org_id = ${orgId} ${only} order by c.return_period`,
    sql`select c.* from bank_statement c join borrowers b on b.borrower_id = c.borrower_id where b.org_id = ${orgId} ${only} order by c.source_id`,
    child('cibil_accounts'), child('cibil_monthly'),
  ])
  return { borrowers, gstr1_summary, gstr1_invoices, gstr3b, bank, cibil_accounts, cibil_monthly }
}

export async function nextBorrowerId(sql) {
  const n = (await sql`select nextval('borrower_seq')::int as n`)[0].n
  return 'B' + String(n).padStart(3, '0')
}

// Looks one borrower up in this organisation only (or returns null).
export const borrowerRow = async (sql, orgId, id) => (await sql`select * from borrowers where borrower_id = ${id} and org_id = ${orgId}`)[0] || null

export async function insertBorrower(tx, orgId, id, v, by, source) {
  try {
    await tx`insert into borrowers (borrower_id, org_id, name, gstin, pan, city, state_code, sector, loan_sanctioned, interest_rate_pct, tenure_months, emi, outstanding, data_as_on, data_source, added_by)
      values (${id}, ${orgId}, ${v.name}, ${v.gstin}, ${v.pan}, ${v.city}, ${v.gstin ? v.gstin.slice(0, 2) : null}, ${v.sector}, ${v.loan_sanctioned}, ${v.interest_rate_pct}, ${v.tenure_months}, ${v.emi}, ${v.outstanding}, current_date, ${source}, ${by})`
  } catch (e) {
    if (e.code === '23505' && /org_name/.test(e.constraint_name || '')) throw new UserError('A borrower with this name is already on file.', 409)
    if (e.code === '23505' && /org_gstin/.test(e.constraint_name || '')) throw new UserError('A borrower with this GSTIN is already on file.', 409)
    throw e
  }
}

// Bulk insert in slices, so a big bank statement stays within the database's limit on parameters.
export async function insertRows(tx, table, rows, cols) {
  for (let i = 0; i < rows.length; i += 1000) await tx`insert into ${tx(table)} ${tx(rows.slice(i, i + 1000), ...cols)}`
}

/* ---------------- decisions (append-only; the database refuses edits and deletes) ---------------- */
export const listDecisions = async (sql, orgId) =>
  (await sql`select id, borrower_id, choice, note, by_name as by, by_email, role, created_at as at from decisions where org_id = ${orgId} order by created_at, id`)
    .map((d) => ({ ...d, at: new Date(d.at).toISOString() }))

export async function addDecision(sql, orgId, d) {
  const id = `D-${Date.now()}-${rid().slice(0, 4)}`
  const r = (await sql`insert into decisions (id, org_id, borrower_id, choice, note, by_name, by_email, role) values (${id}, ${orgId}, ${d.borrower_id}, ${d.choice}, ${d.note}, ${d.by}, ${d.by_email}, ${d.role}) returning created_at`)[0]
  return { id, borrower_id: d.borrower_id, choice: d.choice, note: d.note, by: d.by, by_email: d.by_email, role: d.role, at: new Date(r.created_at).toISOString() }
}

/* ---------------- saved assessments ---------------- */
export const getAnalysis = async (sql, orgId, id, key) => (await sql`select result from analysis_results where org_id = ${orgId} and borrower_id = ${id} and config_key = ${key}`)[0]?.result || null
export const listAnalyses = async (sql, orgId, key) => new Map((await sql`select borrower_id, result from analysis_results where org_id = ${orgId} and config_key = ${key}`).map((r) => [r.borrower_id, r.result]))
export const saveAnalysis = (sql, orgId, id, key, result) => sql`insert into analysis_results (org_id, borrower_id, config_key, result) values (${orgId}, ${id}, ${key}, ${sql.json(result)})
  on conflict (borrower_id, config_key) do update set result = excluded.result, created_at = now()`
// New data for a borrower makes any saved assessment out of date.
export const dropAnalysis = (sql, id) => sql`delete from analysis_results where borrower_id = ${id}`
