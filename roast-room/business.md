# Idea card: LoanGuard (ISP 138, Group 13)

Source: our deck "LoanGuard_Group_13_v3". Student project; nothing is sold yet.

## What it is
An early-warning tool for small MSME loans (below ₹3 crore) at Indian lenders. Every month it
reads a borrower's GST returns, bank statements and EMI repayment record, and gives a credit
analyst a short memo: what changed, possible reasons, and questions to ask the borrower.
The analyst decides; LoanGuard never contacts borrowers, changes limits, labels fraud/NPA or
moves money.

How it works: three AI agents (Data → Analysis → Memo). Calculations, risk score and a
figure check are plain code; any memo with a number that doesn't match its source row is
blocked.

## Why we think it matters
- Unsecured business loans to MSMEs: 7.2% were 90+ days overdue in March 2026, vs 1.8% for
  all commercial credit (TransUnion CIBIL–SIDBI MSME Pulse).
- SIDBI's own early-warning alerts start at ₹3 crore, so smaller loans fall below the line.
- GST returns are fetchable via the Account Aggregator network (since Nov 2022).
- RBI's 2026 fraud directions require early-warning systems at banks and upper/middle-layer
  NBFCs. SIDBI issued an EWS tender in July 2026 (₹8.2 lakh bid deposit, 60 months).

## Competition (from their websites)
BCT Digital rt360 (large corporates), Perfios CAM (approval stage), Credhive (public filings,
news), FinBox CollectX (collections). We found none combining monthly GST + bank signals for
small MSME loans with an explained memo.

## Who would pay
First: upper/middle-layer NBFCs (must have an EWS framework). Later: banks via tenders.
Budget owner: risk management. Price: untested.

## Status and resources
- Team: 4 final-year B.Tech students, part-time, course project.
- Built: week-one prototype on one made-up borrower; automated tests passing; no real data.
- Cash: ₹0 (assumed); no revenue, no customers, no lender conversations yet.

## Known weak spots (our own)
- Unproven that GST/bank signals flag stress earlier than days-overdue without too many false
  alarms. No public false-positive data; needs a pilot lender's historical data.
- Main way it fails: alert fatigue — analysts ignore the alerts.
- Getting real data needs borrower consent through Account Aggregator, and a lender partner.
