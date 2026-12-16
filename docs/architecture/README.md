# Architecture

## Parts of the system

```mermaid
flowchart LR
    A[Data agent<br/>not built yet] --> B[Borrower file<br/>+ reporting_month]
    B --> C[Code: evidence IDs,<br/>flagged signals, verdict]
    C -->|no concern / insufficient evidence| F[Analyst sees verdict]
    C -->|watch / concern| D[Analysis agent<br/>one model call]
    D --> E[Code checks the reply<br/>retry once, then analysis failed]
    E --> F
    F --> G[Analyst decides<br/>and records it]
    E --> L[(Audit log)]
    G --> L
```

## What each part does

| Part | Who decides | Status |
|---|---|---|
| Data agent (turns raw GST and bank documents into a borrower file, flags missing months) | Agent | Not built |
| Borrower file (evidence rows with code-assigned IDs, reporting month, 12 months of data) | Data agent or pipeline | Shape defined in fixtures |
| Signal checks and verdict | **Code** (`loanguard/verdict.py`) | Built |
| Analysis agent (explains flagged signals, ordered, with reasons and a narrative) | Agent, checked by code | Entry point built, model call not built |
| Reply checks (IDs, figures, rules, retry) | **Code** (`loanguard/analysis.py`) | Built |
| Model call (one function, replaced by a fake in tests) | (`loanguard/model.py`) | Placeholder, live call is a separate task |
| Memo agent and code check of memo figures | Agent / code | Not built (later phase) |
| Analyst decision and audit log | Human | Not built; design pending (see [design](../design/README.md)) |

## Rules the design keeps
- Code computes flags and the verdict. The agent never sets the verdict. See [ADR-0001](../decisions/README.md).
- The model is called only for "watch" and "concern".
- The agent can cite only evidence IDs and figures it was given.
- A rejected reply is never patched. It is retried once, then the borrower gets "analysis failed".
- Every rejected reply writes one JSON log line (borrower ID, attempt, rule).
- Thresholds and window lengths live in `config/thresholds.json`.

## Known limits
Listed in [handoff section 10](../handoff.md): evidence IDs depend on row order; the signal list is checked as a set; file logging is opt-in.
