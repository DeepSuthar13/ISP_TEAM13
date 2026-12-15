# LoanGuard

LoanGuard is an early-warning review of small MSME loans. Agents surface evidence-backed concerns for a human credit analyst, who decides what happens next. Agents never act on borrowers or loan terms.

## Language

**Borrower file**:
The clean, complete monthly record for one borrower: GST returns, bank statements and repayment record, prepared by the Data agent.
_Avoid_: Case, profile, dossier

**Figure**:
A number calculated by code from a borrower file, such as a GST-to-bank-credit gap. Agents may cite figures but never create them.
_Avoid_: Metric, stat, value

**Evidence row**:
A single source entry (a GST return line or a bank-statement entry) with a stable ID, which a figure or warning sign points to.
_Avoid_: Record, source, reference

**Signal**:
One of the three v1 checks that code evaluates on a borrower file: GST sales against bank credits, late GST filings, bounced EMIs.
_Avoid_: Indicator, flag, rule

**Flagged signal**:
A signal whose figure crosses its threshold, as decided by code. Only flagged signals may become warning signs.
_Avoid_: Triggered rule, positive result

**Lookback window**:
The latest three months of a borrower file, which drive the warning signs.

**Baseline**:
The twelve-month figures supplied alongside the lookback window for context. Agents cite them but never average or compute them.

**Warning sign**:
A signal that the Analysis agent has judged relevant for a borrower, backed by one or more evidence row IDs.
_Avoid_: Alert, issue, red flag

**Verdict**:
The overall level for a borrower: no concern, watch, concern, or insufficient evidence. Code computes it from the flagged signals and missing months; the Analysis agent never sets it.
_Avoid_: Score, rating, risk level

**Reason**:
A possible explanation for a warning sign, chosen from a fixed list and always tied to at least one signal. A reason is a possibility, never a fact.
_Avoid_: Cause, diagnosis, root cause

**Reason vocabulary**:
The fixed list of reasons: seasonal dip, client payment delay, cash-flow strain, filing or data error, unexplained.

**Insufficient evidence**:
A verdict returned when the latest three months or the baseline has a gap, or when the Data agent has flagged missing months. It carries no reasons.

**Analysis failed**:
A status, not a verdict, for a borrower whose model reply broke a rule twice. It carries the code verdict and flagged signals, but no reasons and no narrative, and the analyst sees the failure.

**Config**:
The file holding thresholds and the missing-month rule. Its values are placeholders marked "made-up, not validated" until the risk team replaces them.

**Analysis agent**:
The LLM step that reads a borrower file, its figures and its verdict, and explains which flagged signals matter together and why, with an ordered list of flagged signals, reasons and a short narrative. It is called only for "watch" and "concern" verdicts. It cites only supplied IDs and figures, never calculates, never sets the verdict, and never names a verdict label in its narrative.
_Avoid_: Reviewer, judge, model

**Signal ordering**:
The agent's ranking of the flagged signals, most important first. It must list exactly the set of flagged signals, no more and no fewer.

**Data agent**:
The step that turns raw GST and bank documents into a borrower file and flags missing months.
