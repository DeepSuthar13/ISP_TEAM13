# Roast Room: LoanGuard, agent 1 (Analysis agent)

Task 2 of the agent build. We put our first agent, and the product around it, in front of a panel of "billionaires" and let them roast it. Then we asked them business questions about how to design the agent so it still sells after the course ends.

**What was roasted:** the state of the branch `claude/vigilant-feynman-7z14zc`. The Analysis agent is built. Code computes the verdict (ADR 0001), the agent explains the flagged signals, every reply is validated against fixed rules, and a reply that breaks a rule twice becomes "analysis failed". It has 29 passing tests and a demo script using canned replies. The Data agent, the Memo agent and the memo code check are not built yet.

**About the panel.** The four billionaires below are made-up archetypes, not real people, and the quotes are ours. Each one stands for a kind of buyer or investor we will have to convince. Any figure we use is either sourced in the deck (references [1] to [10]) or marked *assumption*.

| Panellist | Who they stand for | What they care about |
|---|---|---|
| **The Banker** | Founded a private bank, now chairs its risk committee | Regulators, audit, how a bank buys |
| **The SaaS King** | Built and sold an enterprise software company | Pricing, sales cycle, whether the sale repeats |
| **The Data Baron** | Backs Indian fintech infrastructure (AA, bureaus, analysers) | Data access, moats, competitors |
| **The Vulture** | Made a fortune buying bad loans | Whether the signals actually predict default |

---

## Round 1: The roast

### The Banker
> "You built the *explaining* agent first. Cute. My risk committee does not buy explanations. It buys **fewer losses and a clean audit**. Your thresholds file literally says `made-up, not validated`. You have three signals and five reasons. My existing EWS has forty-plus triggers. So why would I add a sixth vendor to my core-banking integration list?"

- Point taken: in `config/thresholds.json`, all three thresholds are placeholders.
- Point taken: RBI's 2026 directions require an EWS *linked to core banking* [1]. A tool that does not integrate is a demo, not a product.
- Partly fair. The narrow set of signals is deliberate for v1, but our pitch has to say that out loud instead of hoping nobody counts.

### The SaaS King
> "One SIDBI tender with an ₹8.2 lakh bid deposit is not a market, it's a **rumour with a PDF**. Government tenders take 9 to 18 months and go to the lowest bidder. Who's your second customer? Your third? And how do you charge: per loan, per seat, per memo? You don't know. That's not a business, that's a capstone."

- Point taken: the handoff doc already lists "one SIDBI tender is not proof of a market" as a weak point.
- Point taken: our price is untested (deck slide 6).
- The tender timeline is the panellist's *assumption*. We have not verified it.

### The Data Baron
> "Your Data agent is the thinnest agent in the deck. Your own handoff says so. And you can't even get the data: AA access needs a licensed, Sahamati-certified lender. Perfios already reads GST and bank statements at approval. **What stops them from shipping 'monitoring' as a checkbox next quarter?** Your moat is one sentence: 'we found none that combines…'."

- Point taken: the moat today is a search result, not an asset.
- Point taken: the dependency on Account Aggregator data is real. We cannot be the FIU; the lender has to be.
- Counter: the evidence-row discipline (every figure traces to a row, and code blocks a mismatch) is hard to add on as a checkbox afterwards. It is only a moat if buyers pay for auditability.

### The Vulture
> "I've bought thousands of MSME NPAs. A GST-to-bank gap of 15% is Tuesday for a seasonal kirana wholesaler. **Show me your false-positive rate.** You can't, your data is made up. If your analysts get 200 'watch' memos a week and 190 are noise, they'll ignore all 200, and the one real fraud sails through. Alert fatigue kills every EWS."

- Point taken: this is our **riskiest assumption** (handoff §6). No public false-positive data exists, and synthetic data cannot test predictive power.
- Partly answered in the design: "seasonal dip" is in the reason vocabulary, and the agent is only called for watch and concern verdicts. But nothing yet compares a borrower's figures against the *same month last year*.

### Roast scorecard (panel's view, out of 10)

| | Banker | SaaS King | Data Baron | Vulture |
|---|---|---|---|---|
| Problem is real | 8 | 7 | 8 | 9 |
| Agent design is safe | 9 | 6 | 7 | 7 |
| Will someone pay | 5 | 3 | 4 | 5 |
| Defensible | 4 | 3 | 3 | 4 |

**Panel consensus:** *"The safety design is the best thing here. Code owns the verdict and the agent can't invent numbers. Sell **that**. The business case is a hypothesis with good footnotes."*

---

## Round 2: Our business questions to the billionaires

We asked about designing the agent so it sells after the course. Each question has the panel's answer, then what we will do about it.

### Q1. Who exactly signs the cheque, and what makes them sign?
**The Banker:** "The Chief Risk Officer signs. Credit monitoring uses it. Internal audit vetoes it. Design for the veto first. The CRO needs one number: *how many accounts did this flag before they turned SMA-1 or SMA-2?* Audit needs one artefact: *show me why the model said this.* You already have the second. Build the first."
**What we do:** keep the evidence-row trail as the main selling point. Add a "flagged before SMA" metric to the pilot plan (see Q5).

### Q2. How should we price it?
**The SaaS King:** "Not per seat; risk teams are tiny. Not per memo; that punishes you for being useful. Charge **per monitored loan per month**, with a floor. It scales with their book, and they budget for it like bureau pulls. Start with a paid pilot capped at a fixed fee so procurement can approve it without a tender."
**What we do:** pricing model = per active monitored loan per month, with a minimum and a fixed-fee pilot. The actual rupee figure is an *assumption* to test in lender interviews. We do **not** quote a number yet.

### Q3. NBFCs or banks first?
**The SaaS King and the Banker, who agree for once:** "NBFCs. Middle- and upper-layer NBFCs now need an EWS framework [2]. They decide in weeks, not tender cycles. Banks come later, when you can show a reference NBFC customer and pass an InfoSec review."
**What we do:** this matches deck slide 6. NBFCs first stays the plan. The SIDBI tender is a signal of demand, not our first sale.

### Q4. We can't access AA data ourselves. Is that a dealbreaker?
**The Data Baron:** "No, it's your distribution model. **Don't be a data company. Be the software the lender runs on its own consented data.** The lender is the FIU and already pulls AA data for underwriting. You plug in after that pull. Ship as something that runs inside their cloud or VPC, so no borrower data leaves the lender. That also kills half the InfoSec questions."
**What we do:** the Data agent's input contract stays a "borrower file" the *lender* supplies. Add "runs in lender's environment; LoanGuard never stores borrower data" as a design rule.

### Q5. How do we prove the signals work without real data?
**The Vulture:** "Run a **retro-pilot**. Ask one NBFC for 24 months of anonymised history on loans that later went bad and loans that didn't. Run LoanGuard as if it were month 1 and replay forward. Count how many bad loans got a watch or concern verdict *before* they went 30+ DPD, and how many good loans got noise. That's your sales deck. Nothing else matters."
**What we do:** the retro-pilot becomes the main post-course milestone. The agent design already supports it, because verdicts are deterministic code and replays are reproducible. We need a replay harness that steps `reporting_month` forward.

### Q6. How do we stop analysts ignoring the memos (alert fatigue)?
**The Vulture:** "Make the analyst's dismissal *teach* the system. Every dismiss needs a reason from a short list. Track precision per signal per lender. If a signal is noise for a lender, the risk team raises its threshold *in config*, not the model."
**The Banker:** "And cap volume. A ranked queue with the top 20 a day beats 200 unranked memos."
**What we do:** capture the analyst's decision and a dismiss reason with every memo. Report precision per signal. Thresholds stay in config, owned by the risk team, so this fits ADR 0001. Add a year-over-year same-month baseline so the "seasonal dip" reason is backed by a figure.

### Q7. What's our moat if Perfios or FinBox adds monitoring?
**The Data Baron:** "Three things, in this order. (1) **Auditability as a product**: no number in a memo that code didn't compute, and every claim traced to a row. Make it certifiable against RBI's FREE-AI 'Understandable by Design' principle [4]. (2) **Lender-specific tuning data**: after 12 months, your thresholds and dismissal history at a lender are switching costs. (3) **Small-loan focus**: incumbents' unit economics push them toward big tickets. Be the best at ₹10 lakh to ₹3 crore."
**What we do:** position LoanGuard as an "explainable, auditable EWS for the sub-₹3 crore MSME book". It sits next to the lender's existing analyser instead of competing with it.

### Q8. Could a lender just build this in-house?
**The SaaS King:** "Sure, the same way they could build their own core banking. They won't, if you are cheaper than one risk analyst's salary and already passed their audit. Your enemy isn't in-house build, it's **'do nothing'**. Price below one analyst's salary and the decision is easy."
**What we do:** frame the price against one credit-monitoring FTE. An *assumption* for interviews: does the pilot replace analyst hours, or let the same team cover more loans?

### Q9. If we only have two weeks, what do we cut?
**All four:** "Cut anything that isn't on the path to the retro-pilot. A pretty UI: cut. A live LLM provider choice: defer, because the agent is provider-agnostic already (`call_model` is injected). **Keep:** Data agent → verdict → Analysis agent → Memo agent → code check, end to end on synthetic data, plus the decision log."
**What we do:** this matches the week-one plan on slide 8. We add the decision log as a stretch goal.

### Q10. One sentence we should be able to say to a buyer after the course?
**The Banker:** *"LoanGuard reads the GST and bank data you already pull, and every month it tells your analysts which small MSME loans changed and why, with every number traced to a source row, before the EMI bounces."*

---

## What we change in the agent design because of the roast

| # | Change | Why (who pushed) | Where |
|---|---|---|---|
| 1 | Record the analyst's decision and a dismiss reason for every memo | Alert fatigue, and lender-specific tuning becomes a moat (Vulture, Data Baron) | New, after the Memo agent |
| 2 | Report precision per signal from the decision log | Proves value, guides threshold changes (Vulture) | New report, code only |
| 3 | Add a same-month-last-year figure to the baseline | So the "seasonal dip" reason has a figure behind it (Vulture) | `loanguard/verdict.py` figures |
| 4 | Thresholds per lender in config, changed by the risk team, never by the model | Fits ADR 0001; makes tuning auditable (Banker) | `config/thresholds.json` |
| 5 | Replay harness: step `reporting_month` across history | Enables the retro-pilot (Vulture) | New script |
| 6 | Stable evidence IDs from source-system keys | Audit can't accept IDs that renumber (Banker); known limit in handoff §10 | `loanguard/verdict.py` |
| 7 | Design rule: runs in the lender's environment, stores no borrower data | Removes AA licence problem and InfoSec objections (Data Baron) | Glossary / ADR candidate |
| 8 | Ranked queue with a daily cap | Analysts act on the top of the list (Banker) | Memo ordering |

None of these changes affects the safety rule in ADR 0001. Code still computes every verdict and figure.

## Questions to take into lender interviews

1. How many MSME loans under ₹3 crore does one credit-monitoring analyst watch today? How long does one warning sign take to review?
2. Would you share 24 months of anonymised loan history for a retro-pilot? What approval would that need?
3. Who owns the EWS budget: risk, credit monitoring, or IT?
4. Do you pay for bureau pulls or bank-statement analysis per loan? What range is acceptable *per loan per month* for monitoring?
5. What would make your internal audit reject a vendor's AI memo?

## Verdict of the Roast Room

- **Survived:** the safety architecture. The code-owned verdict, the validated agent replies, the evidence-row trail and the rule that people decide.
- **Burned:** the market proof (one tender), pricing (none), the moat (one search sentence) and predictive power (untested).
- **Next step that matters most:** a retro-pilot with one NBFC. Every panellist pointed there.
