# Design

Wireframes of the website pages will be added here. They show layout and content, not final styling. 

| # | Page | Purpose |
|---|---|---|
| 1 | Home | Introduces LoanGuard and the analyst's workflow |
| 2 | Analyst queue | Borrowers ranked by verdict, with insufficient-evidence and analysis-failed items |
| 3 | Borrower memo | Verdict, ordered signals, reasons with evidence IDs, and the narrative |
| 4 | Evidence trail | The evidence rows behind each signal, so the analyst can check every figure |
| 5 | Record decision | The analyst chooses: dismiss, watch-list, call the borrower, or escalate |
| 6 | Audit log | Every decision and every rejected model reply, for risk managers |

## Design rules
- The agent's text is always labelled as an explanation, never as a fact.
- Code's verdict is shown separately from the agent's narrative.
- Every figure links to its evidence row.
- The analyst's decision is a separate, explicit step. Nothing happens to a borrower automatically.
- "Analysis failed" and "insufficient evidence" are shown as clear states, not hidden.
