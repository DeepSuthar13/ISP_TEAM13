# LoanGuard wireframe (colour mockup, Group 13)

Source: [`Group13_Wireframe.pdf`](Group13_Wireframe.pdf), 11 pages. All names, numbers and companies in it are made up.

**Rule of the product:** fixed rules find the problem, AI explains it, and a person decides. LoanGuard never calls a borrower, changes a loan or reports to RBI by itself.

## Users and example

- **Analyst** (Priya S.): checks warnings every day and decides what to do.
- **Manager** (Neha D.): approves any change to a loan's limit or terms.
- Both work at an NBFC. Example borrower: **Shree Textiles** (B-003), a cloth trader in Surat with a ₹50 lakh loan.

## Who does what

| Part | Role |
|---|---|
| Agent 1: **Transaction Reader** | Labels each bank line (customer payment, cash, owner's company, EMI, tax, other). Never sets a verdict. |
| Agent 2: **Analysis** | Explains which warnings matter and why, then writes the report and call questions. Never calculates numbers or changes the verdict. |
| **Rule check** | Fixed code: numbers, safety checks and the verdict. |
| **Person** | The analyst or manager decides. |

## Verdicts (set only by fixed rules)

| Verdict | Meaning |
|---|---|
| concern | 2 or more warning signs |
| watch | 1 warning sign |
| no concern | no warning signs |
| insufficient evidence | months of data are missing (no AI agent runs) |

Example thresholds on screen 6: sales vs bank gap warns at 15%, late GST filings warn at 1, bounced EMIs are checked too.

## Screens

| # | Screen | What it shows |
|---|---|---|
| 1 | Sign in | NBFC staff only; role decides what you see (analysts review, managers also approve loan changes). |
| 2 | Request access / Reset password | No public sign-up: the manager approves new staff. Reset link works 15 minutes, once; new password needs 10+ characters, a number and a symbol. |
| 3 | Borrowers to review | Counts per verdict, list sorted most serious first, with warning signs and the analyst's decision status. |
| 4 | Data received | GST returns, bank statements (via Account Aggregator, with consent) and the EMI record (NBFC's own system), 12 of 12 months. Raw numbers only, no verdict. |
| 5 | Agent 1: Transaction Reader | Bank lines before and after labelling. Safety check: labelled total must equal bank total and each line gets exactly one label; retry once if not. Caught ₹2.0 lakh that came from the owner's other company. |
| 6 | Agent 2: Analysis | Rule check result, warnings ranked, up to 2 reasons from a fixed list, explanation of 80 words or fewer. The AI sees borrower names hidden (B-003, XXXX7890). |
| 7 | Report and call questions | One-page report (printable) plus questions to ask the owner. No advice on the loan. |
| 8 | When the AI fails | After two rejected attempts the AI answer is thrown away. The verdict, warning signs, labels and evidence still show, and the borrower stays at the top. |
| 9 | Evidence rows | Every number links to an evidence ID (e.g. `gstr3b-2026-12-12`, `bank-2026-12-03`, `emi-2026-12`). Text in records is treated as data only. |
| 10 | Record decision | Dismiss, watch-list, call the borrower, escalate to manager, or request a limit/terms change (needs manager approval). A short note is required. Saved with name and time, cannot be edited later. |

## AI safety checks (from the wireframe)

- Every number in the answer matches the data exactly.
- Only evidence IDs the AI was given are used; every reason points to a warning and its evidence.
- Reasons come from a fixed list: seasonal dip, client payment delay, cash-flow strain, filing or data error, unexplained. Maximum 2.
- 80 words or fewer; the AI does not state the verdict; it ranks exactly the flagged warnings.
- On a broken rule the AI gets one retry; a second failure discards the answer (screen 8).
- Borrower names are hidden from the AI and swapped back afterwards.
