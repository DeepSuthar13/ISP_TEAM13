# LoanGuard backend (Supabase)

The backend is one **Supabase Edge Function** called `api`, and all data is in **Supabase Postgres**. Nothing is read from Excel or saved to files any more.

```
browser (landing/)  ──►  Edge Function "api"  ──►  Postgres (your Supabase database)
                              │
                              └──►  Gemini / Claude (the AI), called by the function
```

| Folder | What it is |
|---|---|
| `migrations/` | The SQL that adds the app's tables to the database you already made. Run once. |
| `functions/api/index.ts` | The Edge Function (Deno). It is only 10 lines: it connects to Postgres and hands every request to the shared code. |
| `functions/_shared/` | All the real code (plain JavaScript): sign-in, roles, KYB, borrowers, file upload, the AI agents, decisions. |
| `dev/` | The same code on your own computer (`node server.mjs`), plus the tests. Handy for demos without deploying. |
| `dev/eval/` | The exam: 35 test borrowers with known answers, to measure accuracy and cost per assessment. See its README. |
| `sample-files/` | Demo CSV files (healthy, mixed, stressed) to upload when you add a borrower. |
| `config.toml` | Tells the Supabase tool not to demand a Supabase login on `api` (we use our own, see below). |

## What is in the database

Your seven tables are kept as they are (`borrowers`, `gstr1_summary`, `gstr1_invoices`, `gstr3b`, `bank_statement`, `cibil_accounts`, `cibil_monthly`). The migration adds:

| Table | Why it is needed |
|---|---|
| `organisations` | One row per NBFC: its KYB details, the checks a platform admin ticked, approved / pending / rejected. A built-in `demo` row ("Demo NBFC") owns your 5 existing borrowers. |
| `org_members` | Which email belongs to which NBFC, and as `admin` or `analyst`. |
| `decisions` | The officer's decision on each borrower. **Append-only**: the database itself refuses edits and deletes. |
| `analysis_results` | The saved AI assessment for a borrower, so it is not paid for twice. Cleared automatically when new data is uploaded. |
| `data_uploads` | An audit trail: which file was uploaded for which borrower, how many rows, by whom, when. |
| `access_request_hits` | Counts "request access" calls per address, to stop flooding. |

Changes to `borrowers`: new columns `org_id` (every borrower belongs to one NBFC), `data_source`, `added_by`, `added_at`; `gstin` and `pan` may now be empty; the name is unique **inside one NBFC** instead of across the whole table; borrower numbers (B006, B007, …) come from one sequence.

**Security.** Row level security is switched on for every table with *no policies*, and access is revoked from the public (`anon`, `authenticated`) roles. So the public key that sits in a website can read **nothing**; only the Edge Function, which connects with the database password, reads and writes data. Every query it runs is filtered by the signed-in person's NBFC, so one NBFC can never see another's borrowers. The platform admin (who approves NBFCs) is refused every borrower route.

## One-time set-up

You need your Supabase project and its connection string. **Treat the connection string and every key as a password: put them only in the places below, never in chat, never in git.**

### 1. Create the app tables

Open your project → **SQL Editor** → **New query**. Open `supabase/migrations/20261221000000_loanguard_app.sql` in Notepad, copy everything, paste it into the editor, press **Run**. It says "Success". (Running it twice is harmless.)

Then do the same with `supabase/migrations/20261222000000_remove_company.sql` (it lets the super admin remove a whole company), and then `supabase/migrations/20261223000000_reset_and_remove_borrower.sql` (it lets a team reset or remove one borrower, and leaves only the admin and analyst roles). Decisions otherwise stay impossible to edit or delete.

Check: **Table Editor** now shows `organisations`, `org_members`, `decisions` and the others, and `borrowers` has an `org_id` column with `demo` in it.

### 2. Try it on your own computer first

In PowerShell, in the project folder:

```powershell
cd supabase\dev
copy .env.example .env
notepad .env
```

Fill in, then save and close Notepad:

- `DATABASE_URL`: Supabase → **Project Settings → Database → Connection string → "Transaction pooler"** (URI). Replace `[YOUR-PASSWORD]` with your database password. If the password has characters like `@ # / ?`, write them URL-encoded (`@` = `%40`, `#` = `%23`, `/` = `%2F`).
- `SESSION_SECRET`: any long random text. To make one: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- Your AI key (for example `LLM_PROVIDER=gemini` and `GEMINI_API_KEY=...`), as before.
- `ALLOWED_EMAILS` (your team, for the Demo NBFC) and `PLATFORM_ADMINS` (who approves new NBFCs), as before.

Then:

```powershell
npm install
cd ..\..\landing
npm run build
cd ..\supabase\dev
node server.mjs
```

Open `http://localhost:8787/app.html`. The first lines printed say whether the database connects.

### 3. Put the backend on Supabase

Use `npx`, so there is nothing to install. Your project reference is the short code in your project's address (`https://supabase.com/dashboard/project/<REF>`).

```powershell
cd ..\..
npx supabase login
npx supabase link --project-ref YOUR_REF
npx supabase secrets set --env-file supabase\dev\.env
npx supabase functions deploy api --no-verify-jwt
```

`secrets set --env-file` sends the settings in your `.env` to Supabase as secrets (they are stored there, not in git). The Edge Function needs `SESSION_SECRET`, your AI key, `LLM_PROVIDER`, and the sign-in settings. It does **not** need `DATABASE_URL`: Supabase gives every function its own database address. (If you do keep `DATABASE_URL`, the function uses that instead.)

For the hosted function the AI must answer inside about two minutes, so also set short retry waits:

```powershell
npx supabase secrets set LLM_RETRY_WAITS_MS=3000,6000,10000
```

Check it: open `https://YOUR_REF.supabase.co/functions/v1/api/status` in a browser. You should see `{"google_client_id":...,"configured":true,...}`.

`--no-verify-jwt` is needed because people sign in with LoanGuard's own tokens (Google sign-in + KYB roles), not with Supabase Auth. The function checks its own token on every call, and refuses everything except `status`, sign-in and "request access" without one.

### 4. Put the website somewhere

The website (`landing/`) is static files and cannot be served by an Edge Function (Supabase serves HTML from functions as plain text). Host `landing/dist` on any static host (Netlify, Vercel, GitHub Pages, Cloudflare Pages). Build it so it knows where the backend is:

```powershell
cd landing
$env:VITE_API_URL="https://YOUR_REF.supabase.co/functions/v1"
npm run build
```

Then upload `landing/dist` to the host. In Google Cloud → your OAuth client → **Authorised JavaScript origins**, add the website's address.

## Adding borrowers: the files

On **Add borrower**, type the loan terms and choose the CSV files **together** (up to six; a borrower cannot be added without files). Each is recognised by its column names:

| File | Holds | Must have columns |
|---|---|---|
| `gstr1_summary.csv` | GST sales returns, month by month | `return_period` (MMYYYY), `filing_status`, `total_taxable_value` |
| `gstr1_invoices.csv` | Every sales invoice | `invoice_no`, `invoice_date`, `buyer_name`, `taxable_value` |
| `gstr3b.csv` | GST payment returns | `return_period`, `filing_status`, `due_date`, `outward_taxable_value` |
| `bank_statement.csv` | Every credit and debit | `txn_date`, `narration`, `balance` and a `debit` or `credit` |
| `cibil_accounts.csv` | The credit report's loan accounts | `cibil_score`, `lender` |
| `cibil_monthly.csv` | Credit score, days past due and enquiries by month | `month` (2026-03), `cibil_score` |

The page has a template for each. Dates may be `2026-03-15` or `15/03/2026`; amounts may contain commas. Everything is checked before anything is saved. If any file has a problem the whole upload is refused with the file name and row number, so the database never holds half a borrower. Valid files are stored in the seven tables above, the ids (`BANK-B006-00001`, …) are made by the server, and `data_uploads` records who uploaded what. Uploading a kind again (from the borrower's page) replaces the earlier rows of that kind and clears the old assessment.

## Tests

```powershell
cd supabase\dev
npm install
npm test
```

The tests build a throwaway Postgres database exactly like yours (your seven tables, the Excel data inserted, the migration applied) and run the real code against it. They need a local Postgres you can create databases in; set `TEST_PG_URL` (default `postgres://postgres:pw@localhost:5432/postgres`). Without one, the database tests are skipped.

## Things to know

- **Where data lives.** Choose the **Mumbai (ap-south-1)** region for the Supabase project, so borrower data stays in India. The AI call is different: Gemini and Claude process the case file (no names, no narrations, no tax ids) outside India. Raise this with your guide before using real NBFC data.
- **Time limit.** An Edge Function must answer within about 150 seconds (free plan). One assessment is a single AI call with the built-in reader, which fits. Reading 12 months of bank lines with an AI (`READER=ai`) may not.
- **Sessions** last 8 hours. Roles are re-read from the database on every request, so removing someone takes effect at once.
- The old Excel workbook and its JSON copy are kept in `sample-data/` for reference and for the tests. The backend never opens them.
