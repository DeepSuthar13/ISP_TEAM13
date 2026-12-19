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

## Website (mock UI for the wireframe screens)
```bash
pip install -r requirements.txt
python -m loanguard web            # then open http://127.0.0.1:8000
```
Sign in with `priya@yournbfc.example` (analyst) or `neha@yournbfc.example` (manager), any password.
With no `ANTHROPIC_API_KEY` it uses the offline stand-in (not AI) and simulates the Kiran Auto Parts AI failure.
With a key set it calls Claude for real.

## Command line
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

## Put it on the web (public URL)
The site is a plain Python server, so any container host works. Easiest: **Render** (free plan).
1. Push this repo to GitHub (already done) and sign in at render.com with GitHub.
2. New + > Blueprint > pick `DeepSuthar13/ISP_TEAM13` (it reads `render.yaml`) > Apply.
3. When it finishes you get `https://loanguard-xxxx.onrender.com`. Anyone can open it.
4. Optional: set `ANTHROPIC_API_KEY` in the service's Environment tab to run the real Claude agents.
   Without it the site runs the offline stand-in (not AI). Each borrower is analysed once and cached,
   so API cost is bounded to about 5 borrowers x 4 calls per restart.
Docker anywhere else: `docker build -t loanguard loanguard && docker run -p 8000:8000 loanguard`.
Demo only: sign-in is a mock and decisions are stored in a file that resets on redeploy.
