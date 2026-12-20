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

## Other commands

```bash
node src/cli.js B004          # analyse one borrower in the terminal
npm test                      # 13 tests (use a fake Claude server, no key needed)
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
