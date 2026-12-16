# Engineering

## Repository layout
| Path | Contents |
|---|---|
| `loanguard/verdict.py` | Evidence IDs, signal checks, verdict (code only) |
| `loanguard/analysis.py` | Analysis entry point, reply checks, retry, failure status, logging |
| `loanguard/model.py` | Single model-call function (placeholder, faked in tests) |
| `config/thresholds.json` | Placeholder thresholds and window lengths, marked "made-up, not validated" |
| `tests/` | Unit tests, four made-up fixtures, saved bad replies |
| `scripts/demo.py` | Demo with labelled test replies (no live model) |
| `docs/` | This documentation |
| `GLOSSARY.md`, `docs/adr/` | Project vocabulary and decision records |

## Run the tests
```bash
python3 -m unittest tests.test_verdict tests.test_analysis tests.test_wording tests.test_demo tests.test_docs
```

## Run the demo
```bash
python3 scripts/demo.py
```

## Conventions
- **Test first.** Each change starts with a failing test, then the smallest code that passes.
- **One seam.** The Analysis entry point takes the model call as a function, so tests use a fake.
- **Made-up data only.** Fixtures are invented. No real borrower data in the repo.
- **Logs are git-ignored.** The file log writer writes to `logs/analysis_failures.jsonl`, which is ignored.
- **Vocabulary.** Use the terms in `GLOSSARY.md`: verdict, flagged signal, evidence row, reason, analysis failed.
- **Code, not the agent, decides.** Anything about flags, verdicts and the rules for accepting a reply belongs in code.

## Known limits
See [handoff section 10](../handoff.md).
