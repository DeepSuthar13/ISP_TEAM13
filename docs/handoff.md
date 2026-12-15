# LoanGuard: project handoff summary

Paste this to any AI that has no context. It says what the project is, what has been decided, what is only an assumption, and what is still open. Nothing in the product has been built yet; everything under "Design" is a plan.

## 1. Context
- Course project: ISP course "Reimagining Finance with Agentic AI: Designing the Financial Apps of the Future via AI Coding", Ahmedabad University (ISP 138, 2026).
- Team (Group 13, 4 members): Arpit Gajera AU2340051, Deep Suthar AU2340232, Priyanshu Rupala AU2340207, Vishrut Patel AU2340216.
- Final idea chosen: **LoanGuard**. It was picked after comparing three ideas: LoanGuard (early-warning monitoring of MSME loans), a pre-disbursement condition checker, and a loan restructuring recommendation assistant.
- About two weeks are available to build. The deck plans only "week one" (see section 5).
- Done so far: idea cards and README/LOG text for the course steps, deep research on three ideas, a hallucination-check of the research, a 400-word reflection, and a 10-slide deck (LoanGuard_Group_13_v3.pptx) with speaker notes and a sources slide.

## 2. The idea in one paragraph
Lenders in India that give small loans to MSMEs (micro, small and medium enterprises) mostly notice trouble only when a payment is already late. LoanGuard is a set of three AI agents that reads a borrower's monthly GST returns, bank statements and repayment record, spots early warning signs, and writes a short memo for a credit analyst. The analyst, a person, decides what to do. Agents never act on their own.

## 3. Design (planned, not built)

**Input per borrower:** borrower ID, the borrower's consent, GST returns (GSTR-1 and GSTR-3B), about 12 months of bank statements, and the repayment record. In real use these could arrive through India's Account Aggregator network with consent. In our prototype all data is made up.

**Pipeline (agents are LLM-based, code does the exact work):**
1. **Data agent:** reads the documents, which arrive in messy formats, and puts them into one clean file. Flags missing months. Passes the clean file on. If it fails: the borrower is marked "data missing" and no memo is written.
2. **Code (not AI):** calculates the signals: GST sales against bank credits, late GST filings, bounced EMIs. Also does the risk ranking and alert thresholds. (Exact rules and thresholds are not yet defined.)
3. **Analysis agent:** gets the clean file and the calculated figures, judges which signals matter together and suggests possible reasons. If it is wrong: a false alarm costs the analyst a few minutes because evidence rows are shown; a missed warning leaves today's monitoring in place.
4. **Memo agent:** writes a short memo: what changed, possible reasons, questions for the borrower.
5. **Code check (not AI):** checks that every figure in the memo matches a source row. A mismatch blocks the memo. This is code and not a fourth AI agent because exact matching is what code does best.
6. **Credit analyst (human):** gets memos ranked by risk score and sees the evidence rows behind each. Decides: dismiss, put on a watch-list, call the borrower, or escalate. A manager approves any change to a limit or loan terms.

**Agents never:** contact the borrower, change a limit or terms, label an account as fraud or NPA, report to RBI, or move money.

**Output:** for each flagged borrower, a short memo with evidence rows, in a list ranked by risk, plus the analyst's recorded decision. If everything is down, lenders keep their existing monitoring; LoanGuard adds to it and replaces nothing.

**Why three agents:** each has one job and one kind of input, so each can be tested alone and a failure can be located. This is a design choice. One agent could do the work; the split is for testing and safe failure.

## 4. Business case in the deck (all figures were checked against sources)
- **Pain:** 7.2% of unsecured MSME business loans were 90+ days overdue in March 2026, against 1.8% across all commercial credit (TransUnion CIBIL–SIDBI MSME Pulse, Jul 2026; latest quarter provisional). SIDBI's own early-warning alerts start at loans of 3 crore and above, so smaller loans fall below that line. No public figure exists for analyst time per alert.
- **Competitors (what each offers and its gap for small MSME loans):** BCT Digital rt360 (large corporate accounts at a large public sector bank); Perfios CAM (approval-stage credit memo; its page does not describe monitoring); Credhive (public filings, directors, cases, news; bank statements not mentioned); FinBox CollectX (flags risky borrowers before EMI due dates, aimed at collections for digital loan books). The claim is only "we found none" that combines monthly GST and bank-statement signals for small MSME loans with an explained memo. Vendors may offer more than their websites show.
- **Who pays:** upper- and middle-layer NBFCs (RBI requires an early-warning framework), then banks and development finance institutions that buy through tenders, such as SIDBI. NBFCs first is an assumption (faster buying, lighter integration than banks). Budget owner: risk management and credit monitoring (SIDBI's tender came from its Risk Management Vertical; the same for NBFCs is an assumption). Only price figure verified: SIDBI's bid deposit of Rs 8.2 lakh (Rs 8,20,000) for a 60-month tender. That is a deposit, not the contract value. Contract value is not public and our own price is untested.
- **Why now:** Nov 2022 RBI added GSTN as an Account Aggregator data provider (GSTR-1 and GSTR-3B); Aug 2025 RBI FREE-AI report (seven principles; guidance, not binding); Jul 2026 RBI fraud risk management directions (banks need an early-warning system integrated with core banking; upper- and middle-layer NBFCs need an early-warning framework); Jul 2026 SIDBI early-warning tender (issued 1 Jul 2026, requires bank-statement analysis).

## 5. Build plan (week one only, on the slide)
1. Make up one borrower: a year of GST returns, bank statements and a repayment record. No real customer data.
2. Data agent loads it into one clean file; code calculates three signals.
3. Analysis agent picks what matters; Memo agent writes the note.
4. Code checks every figure in the memo against its source row; also feed it a memo with a wrong figure to see it blocked.
Not in week one: real bank or GST data, a live Account Aggregator connection, a trained prediction model.

Real data is not obtainable by the team: fetching through the Account Aggregator network requires a regulated, licensed lender that is certified through Sahamati. Setu offers a sandbox with mock data; it is not confirmed that GST returns are included, and its mock data is one account with 15 to 30 transactions, too small for our 12-month story. So the plan uses self-made data.

## 6. Known limits and risks (kept in speaker notes, not on slides)
- **Riskiest assumption:** that GST and bank signals flag stress earlier than days overdue without too many false alarms. No public false-positive data was found. Made-up data tests the plumbing, not predictive power; that needs a pilot lender's historical data.
- **Main failure mode:** alert fatigue, analysts ignore alerts.
- Weak points: one SIDBI tender is not proof of a market; "must have an early-warning framework" does not mean "must buy software" (lenders could build in-house); the Data agent is the thinnest "agent".

## 7. Deck (10 slides, maroon 801D1B and off-white, Georgia headings, Arial body)
1 Title; 2 Three agents (flow plus "why separate agents" line); 3 People decide, agents never act alone, and what happens if an agent fails; 4 Is the pain real; 5 Who else solves it; 6 Who would pay; 7 Why now; 8 Week one; 9 Sources (10 hyperlinked); 10 Thank you.
Professor's checklist covered: at least 3 agents with single jobs, handoffs, human gates, why separate agents, what if one fails, the four business questions with checked sources, week-one build, riskiest assumption and main failure (notes only).

## 8. Sources used in the deck (10)
1. RBI Commercial Banks Fraud Risk Management Directions 2026 (https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=13641)
2. RBI NBFC Fraud Risk Management Directions 2026 (https://rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=13590)
3. RBI notification, 23 Nov 2022, GSTN as financial information provider (https://rbi.org.in/Scripts/NotificationUser.aspx?Id=12412&Mode=0)
4. RBI FREE-AI report, 13 Aug 2025
5. TransUnion CIBIL–SIDBI MSME Pulse, Jul 2026
6. SIDBI early-warning system RfP, issued 1 Jul 2026
7. BCT Digital case study (rt360)
8. Perfios CAM product page
9. Credhive portfolio monitoring page
10. FinBox CollectX blog
Not opened and so not used as evidence: a Times of India article on Perfios and NeSL, and perfios.com/credit-monitoring-platform. If the article shows a live monitoring product, the Perfios row on slide 5 must change.

## 9. Open items
- Tech stack, which LLM, and how the code ranking and thresholds work are not decided.
- Manually confirm 7.2% on p.15 of the MSME Pulse PDF (the PDF text was scrambled, label was matched by order).
- Open every source link before presenting.
- Interviews with lenders (not yet done) would test: NBFC buy-versus-build, budget owner, price, analyst time per alert.

## 10. Known limits of the current build (added during review)
- **Evidence IDs depend on row order.** Code builds each ID from the source type, month and the row's position among rows of that source. Inserting or reordering rows renumbers later IDs for that source. Stable only for the same input file. A stable key from the source system would remove this limit; not built yet.
- **Ordered signal list is checked as a set.** The reply's signal list must contain exactly the flagged signals; its order is not checked.
- **File logging is opt-in.** The Analysis entry point logs nothing unless a caller passes a log writer (for example, the file writer for logs/analysis_failures.jsonl).

## 11. Reporting month in the Analysis input
- Every borrower file now carries a `reporting_month` (a YYYY-MM string). It is supplied by the Data agent or the pipeline, not computed by the Analysis agent.
- The 3-month lookback window and the 12-month baseline are computed by counting back from `reporting_month`. Months after the last row in the file count as gaps, so a trailing gap gives "insufficient evidence".
- The window lengths come from `config/thresholds.json` (`lookback_months`, `baseline_months`).
