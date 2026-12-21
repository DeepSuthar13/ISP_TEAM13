# LoanGuard agent

Two AI agents plus a small server for the LoanGuard console.

| Step | Who | What it does |
|---|---|---|
| Facts | **code** | Adds up GST sales, bank credits, balances, bounced EMIs, CIBIL. Only counting, no judging. |
| 1. Transaction Reader | **built-in patterns** by default (**Claude Haiku** `claude-haiku-5-5` with `READER=ai`, the default with a Claude key) | Labels every bank line (customer payment, cash, owner's own money, EMI, tax, supplier...). Patterns need no AI call, so free tiers are not overloaded; AI mode is 12 calls per borrower. |
| 2. Analysis agent | **Claude Sonnet** (`claude-sonnet-5-5`, effort `medium`) | Looks at the whole case and gives a verdict: `safe`, `suspicious`, `concerning` or `insufficient data`, with reasons and evidence IDs. |
| Decide | **a person** | The analyst chooses dismiss / watch-list / call / escalate / limit change, with a note. |

**The analysis agent decides on its own** (optional guideline hints with `GUIDELINES=on`). It only *assesses*: it never says "call the borrower" or "reduce the limit". Safety checks reject any answer that quotes a number not in the data, cites a missing evidence ID, advises an action or says "fraud"; one retry, then the answer is thrown away. The screen then shows a **rule-based result**, clearly labelled "AI unavailable" (simple if/else on the numbers, `src/fallback.js`), and keeps the AI's failure reason.
The data's answer sheet (`data/answer_key.json`) is never sent to the agents. Only `npm run score` reads it, to compare.

## Run on Windows

Needs [Node.js 18+](https://nodejs.org). The agent has no npm dependencies.

```bash
cd agent
copy .env.example .env
```

Open `agent\.env`, paste your key after `ANTHROPIC_API_KEY=`, save. Then:

```bash
node src/server.js
```

Build the website once (in a second terminal), then open <http://localhost:8787/app.html>:

```bash
cd landing
npm install
npm run build
```

For live editing of the website instead: `cd landing && npm run dev`, then open <http://localhost:5173/app.html> (it forwards `/api` to the agent on port 8787).

Sign-in is a demo: any e-mail and password work. There is no real login.

## No key yet? Try the screens offline

```bash
set LLM_PROVIDER=mock
node src/server.js
```

Mock mode is a crude script, **not an AI**. Every screen shows a "mock" label and a banner.

## API key and cost

The Claude API key comes from <https://console.anthropic.com> and is **separate from a claude.ai or Claude Code subscription**, billed per use. One borrower is 12 small Haiku calls plus one Sonnet call; I expect a few US cents per borrower, but I have not measured it. The run screen shows the real token counts. Free alternatives: set `LLM_PROVIDER=gemini` or `groq` (see `.env.example`).

## Backup Gemini keys

The free Gemini allowance is counted per Google project. Each teammate can create a key from their own Google account and
add it as `GEMINI_API_KEY_2`, `GEMINI_API_KEY_3`, ... in `.env` (or comma-separate them in `GEMINI_API_KEYS`). If one key is
busy, out of quota or rejected, the next is used straight away; the agent only waits when every key has failed.

## Who can sign in (companies, roles, KYB)

LoanGuard is for approved NBFCs only. There is no public sign-up.

| Role | What it can do |
|---|---|
| **platform** (LoanGuard's own admin) | Checks and approves NBFCs that ask for access (KYB). Cannot open any NBFC's borrower data. |
| **admin** (an NBFC's admin) | Manages the NBFC's team, adds or imports borrowers, runs assessments, records decisions. |
| **analyst** | Runs assessments and records decisions. |
| **auditor** | Reads everything, changes nothing. |

How a new NBFC gets in:
1. Someone from the NBFC fills in **Request access** (company name, CIN, RBI registration, GSTIN, PAN, authorised person).
2. The platform admin opens **NBFC requests**, does the checks by hand (RBI list of registered NBFCs, MCA, GSTIN/PAN, a call-back on contact details found independently, signed agreement), ticks each check, and approves.
3. Approval creates that NBFC's own empty workspace and makes its authorised person the admin.
4. The admin signs in with Google and adds analysts and auditors under **Team**. Removing someone ends their access immediately.

Each NBFC's borrowers, assessments and decisions live in `.store/orgs/<id>/` and are never shown to another NBFC.

Settings in `agent\.env`:
- `GOOGLE_CLIENT_ID` turns Google sign-in on (see below).
- `PLATFORM_ADMINS=you@gmail.com` the people who approve new NBFCs.
- `ALLOWED_EMAILS=a@gmail.com,b@gmail.com` the team for the built-in **Demo NBFC** (sample borrowers). They are its admins. `ALLOWED_DOMAINS=` admits a whole email domain to the Demo NBFC as analysts.
- `DEMO_LOGIN=on` (classroom only, off by default) lets someone sign in with just an email, without Google, but only if that email already has access.
- `SESSION_SECRET` (optional) signs the login tokens. If missing, a random one is saved in `.store/session.secret`.

Nobody can sign in unless at least one of `PLATFORM_ADMINS`, `ALLOWED_EMAILS` or `ALLOWED_DOMAINS` is set, or an NBFC has been approved. The server prints a warning if none is.

Every request to the server is checked: a signed session token, then the person's role, then their NBFC. The decision log records the signed-in person, not a name typed in the request.

## Adding borrowers

Borrowers normally arrive from the NBFC's loan system and the Account Aggregator. This prototype has no live bank or GST connection, so there are three stand-ins (admins only, on the **Borrowers** page):
- **Add borrower** form: the loan details, then either *wait for the data feed* (the borrower shows "waiting for data") or *sample data* (12 months of generated GST, bank and credit data, scaled to the loan and always labelled "Sample data": healthy, mixed or stressed).
- **Import a data file** (JSON): download the template on the same page. The file is checked before anything is saved.
- **Attach sample data** later, from a waiting borrower's page.

A borrower with no data cannot be assessed. One with under 6 months of data is marked "limited history" and the assessment says how little there is (usually "insufficient data").

## Google sign-in

1. Go to <https://console.cloud.google.com/apis/credentials>, create a project if asked, then **Create credentials, OAuth client ID, Web application**.
2. Under **Authorised JavaScript origins** add `http://localhost:8787` (and `http://localhost:5173` if you use `npm run dev`, and your website address once deployed).
3. Copy the client ID (it ends in `.apps.googleusercontent.com`; it is not a secret) into `agent\.env` as `GOOGLE_CLIENT_ID=...`, then restart the server.
4. Keep the Google consent screen in **Testing** mode and list your team as test users, so strangers cannot even reach the sign-in.

The server asks Google to confirm each login. Google only proves who the person is. Whether they may enter, and as what, is decided by the rules above.

## Other commands

```bash
node src/cli.js B004          # analyse one borrower in the terminal
npm test                      # 21 tests (use a fake Claude server, no key needed)
npm run score                 # run all five borrowers and print the answer sheet beside the findings
python scripts/xlsx_to_json.py data/LoanGuard_mock_data.xlsx   # rebuild data/mock.json (needs openpyxl)
```

## API

`GET /api/status`, `/api/borrowers`, `/api/borrowers/:id/data`, `/api/borrowers/:id/analysis`; `POST /api/analyze {id, fresh}` (streams progress); `GET/POST /api/decisions` (append-only file `.store/decisions.jsonl`). Results are cached in `.cache/`.

## Honest limits

- The live Claude call could not be tested while building (no key in the build environment). It is tested against a fake local server for the exact request shape (model, `output_config.effort`, no `temperature`), retries and failures. Run one real borrower first.
- Sonnet 5.5 rejects non-default `temperature`, so none is sent. Medium effort is set with `output_config.effort`.
- The mock data is fictional.

## Free AI keys that work with this

One AI call per borrower (the analysis) is all that is needed with the default pattern Reader: `LLM_PROVIDER=gemini` or `groq` (see `.env.example`; use `node scripts/models.mjs` to list the model names your key can use). If the AI is busy or fails, you still get a labelled rule-based result.
