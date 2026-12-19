# LoanGuard backend (agents + rules)

Fixed rules find the problem, two AI agents explain it, a person decides.

```
data API (AA / GST / loan system) -> rules.py (verdict) -> Agent 1 Transaction Reader
                                                        -> Agent 2 Analysis (only if >=1 warning)
                                                        -> validators (retry once, else discard) -> analyst
```

| File | Role |
|---|---|
| `mock_api.py` | Mock data API with the 5 wireframe borrowers (replace with a real provider) |
| `datasource.py` | The only place that knows the API schema |
| `rules.py` | Gap %, late GST, bounced EMI, verdict. No AI. |
| `agents.py` | Agent 1 + Agent 2 prompts and all safety checks |
| `llm.py` | Claude API client (`LOANGUARD_READER_MODEL`, `LOANGUARD_ANALYST_MODEL`) |
| `offline_llm.py` | Rule-based stand-in for dev/tests. **Not an AI.** |
| `decisions.py` | Append-only decision log |

## Run
```bash
pip install -r requirements.txt
export ANTHROPIC_API_KEY=...               # real agents
python -m loanguard run                    # all borrowers, embedded mock API
python -m loanguard run --borrower B-003   # one borrower with report questions + evidence
python -m loanguard run --offline          # no key needed (stand-in, dev only)
python -m loanguard run --api-url https://your-provider   # real data API (adapt datasource.py)
python -m loanguard decide B-003 call_borrower --user "Priya S." --note "Ask about Shah Trading"
python -m pytest
```
