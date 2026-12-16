# Products

## What LoanGuard is
An early-warning review for small MSME loans (about ₹10 lakh to ₹3 crore) at banks and NBFCs. Lenders rarely watch these loans closely, so problems usually show up only after a payment is missed.

## Who uses it
- **Credit analysts** at banks and NBFCs, who read each flagged borrower and decide what to do.
- **Risk managers**, who own the thresholds and review the audit log.

## What it does (v1)
1. Reads each borrower's monthly file: GST returns, bank statements and the repayment record (made-up data in the prototype).
2. Code checks three signals over the latest three months: GST sales against bank credits, late GST filings, and bounced EMIs.
3. Code sets a verdict: no concern, watch, concern, or insufficient evidence.
4. For "watch" and "concern" borrowers, an Analysis agent explains which signals matter most and why, citing evidence rows.
5. The analyst sees the verdict, the signals, the reasons and the evidence, and records a decision.

## What it does not do
- It never contacts a borrower, changes a limit or loan terms, labels an account as fraud or NPA, reports to RBI, or moves money.
- It does not replace existing monitoring. Lenders keep their current process.
- It does not predict defaults. Reasons are possibilities, not facts.

## Status
Prototype. Thresholds are placeholders marked "made-up, not validated". The live model call is not built yet. See [planning](../planning/README.md).

## Background
[Handoff summary](../handoff.md) · [Glossary](../../GLOSSARY.md)
