# Glossary

- **Analyst**: NBFC credit-team member who reviews borrowers each month and records a decision.
- **Manager**: approves new staff and any change to a loan's limit or terms.
- **Account Aggregator (AA)**: consent-based network that delivers GST returns and bank statements.
- **Transaction Reader (Agent 1)**: AI agent that labels each bank line.
- **Analysis (Agent 2)**: AI agent that explains the warnings and writes the report and call questions.
- **Rule check**: fixed code that computes warning signs and the verdict. The AI never does this.
- **Verdict**: concern (2+ warnings), watch (1), no concern (0), insufficient evidence (data months missing).
- **Warning sign**: a rule-check flag, e.g. sales vs bank gap, late GST filing, bounced EMI.
- **Evidence ID**: ID of the original GST return, bank line or EMI record behind a number, e.g. `gstr3b-2026-12-12`.
- **Safety check**: automatic validation of an AI answer; one retry, then the answer is discarded.
