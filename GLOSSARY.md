# Glossary

- **Analyst**: NBFC credit-team member who reviews borrowers each month and records a decision.
- **Manager**: approves new staff and any change to a loan's limit or terms.
- **Account Aggregator (AA)**: consent-based network that delivers GST returns and bank statements.
- **Transaction Reader (Agent 1)**: AI agent (Claude Haiku) that labels each bank line.
- **Analysis agent (Agent 2)**: AI agent (Claude Sonnet, medium effort) that judges the whole case on its own, with no thresholds, and writes the report. It only assesses and never advises an action.
- **Facts**: numbers computed by plain code (sales, credits, balances, bounced EMIs). Code counts, the AI judges.
- **Verdict**: given by the Analysis agent: safe, suspicious, concerning, or insufficient data.
- **Signal**: a finding the AI points to, e.g. bank credits well below GST sales, late GST filing, bounced EMI.
- **Decision**: the analyst's own choice (dismiss, watch-list, call, escalate, limit change) with a note.
- **Evidence ID**: ID of the original GST return, bank line or EMI record behind a number, e.g. `gstr3b-2026-12-12`.
- **Safety check**: automatic validation of an AI answer; one retry, then the answer is discarded.

**KYB (know your business).** The checks LoanGuard makes on an NBFC before it gets an account: RBI registration, company record, GSTIN and PAN, a call-back to the authorised person, a signed agreement. Staff are not put through KYC; the NBFC's own admin decides who works in its workspace.

**Organisation (NBFC workspace).** One approved NBFC and everything it owns: its team, borrowers, assessments and decisions. Workspaces are kept completely apart.

**Role.** What a signed-in person may do: *platform* (approves NBFCs, sees no borrower data), *admin* (runs the team, adds and removes borrowers, and can do everything an analyst does), *analyst* (assesses borrowers and records decisions).

**Waiting for data / limited history.** A borrower with no data yet cannot be assessed. One with fewer than 6 months of data is assessed but marked "limited history".

**Sample data.** Stand-in data used in the prototype because there is no live Account Aggregator or GST connection: the Demo NBFC's 5 borrowers, and the demo CSV files in `supabase/sample-files/` that can be uploaded for a new borrower.
- **Supabase**: the hosted service that holds LoanGuard's Postgres database and runs its backend code.
- **Edge Function**: the backend code (`supabase/functions/api`), which Supabase runs on request. It is the only thing that reads or writes the database.
- **Data file (upload)**: a CSV the NBFC uploads for a borrower: GST returns, bank statement or credit report. Checked first, saved to the database whole or not at all.
- **Row level security (RLS)**: a Postgres switch that, with no policies, makes a table unreadable to the public key. LoanGuard turns it on for every table.
