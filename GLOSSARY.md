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
