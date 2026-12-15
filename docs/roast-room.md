# Roast Room: LoanGuard, agent 1 (Analysis agent)

Task 2 of the agent build. We took our first agent, and the product around it, to the Roast Room. The Roast Room is a council of simulated billionaire advisors, each built from that person's public work (`roast-room/`, from the AI Automation Society Roast Room tool). We asked them a business question about designing LoanGuard so it sells after the course ends.

- **Full council record:** [`docs/roast-room-council/2026-12-15-loanguard-sell-after-course/`](roast-room-council/2026-12-15-loanguard-sell-after-course/): the brief, Round 1 and Round 2 cards from every seat, the Chair's notes, and the verdict.
- **Verdict:** [`verdict.md`](roast-room-council/2026-12-15-loanguard-sell-after-course/verdict.md)
- **Quote check:** the tool's `check_quotes.py` verified all 29 quotes word for word against the advisors' brains.

The advisors are simulations built from each person's public work. They are not the people, and they do not speak for them.

## What was roasted

The branch `claude/vigilant-feynman-7z14zc` (Task 1). The Analysis agent is built. Code computes the verdict (ADR 0001), the agent explains the flagged signals, every reply is validated against fixed rules, and a reply that breaks a rule twice becomes "analysis failed". It has 29 passing tests and a demo with canned replies. The Data agent, the Memo agent and the memo code check are not built yet.

## Our question to the billionaires

**How should LoanGuard be designed and sold so it still sells after the course?**

- **A.** Sell direct to NBFCs. It runs inside the lender's environment, is priced per monitored loan, and starts with a retro-pilot on one NBFC's history.
- **B.** License through a vendor lenders already use (a bank-statement analyser or Account Aggregator tech provider).
- **C.** Don't commercialise. Keep it a course or open-source project.

We gave no lean. The council decided.

## The board (all nine seats, quick mode: two rounds)

| Seat | Weight | Why they sat |
|---|---|---|
| Alex Hormozi (offers, pricing) | 3 | How to sell and price is his pillar |
| Paul Graham (product, startups) | 3 | Zero lender conversations: does anyone want this? |
| Jeff Bezos (strategy) | 2 | A vs B is a strategic bet with different reversibility |
| Warren Buffett (money) | 2 | Downside for a team with no cash |
| Naval Ravikant (leverage) | 2 | Own the customer, or rent a partner's channel |
| Codie Sanchez (deals) | 2 | Partner deal terms versus going direct |
| Elon Musk (first principles) | 2 | What is the real constraint? |
| Gary Vaynerchuk (attention) | 1 | Enterprise sale, so attention only at the edges |
| Gino Wickman (operations) | 1 | No operations yet |

## Verdict: GO WITH CONDITIONS on option A

Option scores: **A 7.2 · B 4.1 · C 2.1** (weighted). Confidence 6/10, spread 2. All nine seats ended on A.

**The call:** sell direct to NBFCs, narrowly. Run one **free backtest** of agent 1 on one NBFC's anonymised closed loans, **inside the lender's own systems** so no data leaves. Get a **per-loan price signed before the backtest starts**, owed only if the backtest hits the bar. Keep a partner (B) as a **non-exclusive fallback for data**, not as the first sale.

## Main takeaways

1. **Proof is the constraint, not code or distribution.** On made-up data, a lender's belief that LoanGuard works is zero. Only a backtest on a real loan book changes that (Hormozi, Value Equation). Every seat said to stop adding agent code before talking to lenders.
2. **Only the lender holds the outcome labels.** Which loans actually went 90+ days overdue sits with the lender. A vendor partner can't give us that, so B adds a gatekeeper without solving the problem (Elon).
3. **The moat is the learning, not the software.** The code is cheap to copy. What builds up is knowing which signals came before which defaults, and selling direct keeps that with us (Naval).
4. **No vendor licenses an unproven module.** Codie, the only seat for B, moved to A for this reason.
5. **Free backtest, priced conversion.** A fee before any proof blocks the data we need (Elon). Free with no commitment only gets polite yeses (Hormozi, Graham, Naval). So: free backtest, price signed up front, paid only if it works.
6. **Lower the data ask.** "Ask to sit in their office for a week and run the code on 200 closed loans on their machine" (Graham). Register an LLP, use an NDA through the college, and write a one-page security note (Wickman, Codie, Elon).
7. **Somebody has to own sales after graduation.** The most likely way this dies is drift, not a decision (Wickman). Name one owner by 31 Jan 2027.
8. **Never risk ruin.** No SIDBI bid deposit (₹8.2 lakh), no debt, no personal guarantees (Buffett).

## The bar the council set for the backtest

Flag **at least 50%** of loans that went 90+ days overdue, **60 or more days early**, while flagging **no more than 10%** of the book. Six seats named this same bar on their own.

## Dates

| By | What |
|---|---|
| 31 Jan 2027 | One named sales owner; 100 outreaches and 10 calls with NBFC credit heads |
| 15 Feb 2027 | 15 conversations logged |
| 15 Mar 2027 | One signed backtest letter with a conditional price; otherwise switch to a non-exclusive vendor for data |
| 30 Jun 2027 | Paid pilot signed, if the backtest cleared the bar |

**Kill criteria:** no signed data agreement after 15 to 20 real conversations, or a backtest that misses the bar. Then stop and choose B or C.

## What we change in the agent design because of the roast

| # | Change | Why (seat) |
|---|---|---|
| 1 | Backtest harness: replay agent 1 month by month (stepping `reporting_month`) over closed loans and report the share of defaults flagged, how early, and the share of the book flagged | The whole sales case rests on this number (Hormozi, Elon, Bezos) |
| 2 | Runs entirely inside the lender's environment; no borrower data leaves | Answers the data-trust constraint (all seats) |
| 3 | Thresholds per lender in config, changed by the risk team, never by the model | Fits ADR 0001; tuning becomes the lender's own learning (Naval) |
| 4 | Record the analyst's decision and a dismiss reason with every memo | Shows precision and fights alert fatigue (Buffett, Graham) |
| 5 | Stable evidence IDs from source-system keys | Audit can't accept IDs that renumber (handoff §10) |
| 6 | Pause agents 2 to 4 until agent 1 shows lift on a real backtest | "Delete the step" (Elon), "playing house" (Graham) |

None of these changes affects ADR 0001. Code still computes every verdict and figure.

## Questions to take into lender interviews

1. What did your last 20 MSME defaults look like 90 days before? (Hormozi)
2. What did you miss last year on loans under ₹3 crore? (Graham)
3. Could we run our code on 200 closed loans on your machine, so no data leaves? (Graham, Elon)
4. If a backtest flagged half your defaults 60 days early, what would you pay per loan per month? (Hormozi, Naval)
5. What would your infosec or internal audit need to see from us? (Buffett, Wickman)
