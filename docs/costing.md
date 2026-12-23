# What LoanGuard costs to run

Written for the venture studio question: "what does one case cost, and what does it cost at scale?"
It follows the course lecture *Trace, debug and cost an agent*: **cost per case = everything it takes,
divided by the cases that came out right.**

Figures marked **measured** come from our own code. Figures marked **assumption** are examples:
replace them with real quotes before showing them to anyone. Prices were checked on 23 December 2026;
they change, so check them again.

## 1. The AI: what one assessment costs

One assessment of one borrower makes **one AI call** with Gemini (the Transaction Reader labels the bank
lines with built-in patterns, at no cost). If the AI's answer breaks a rule (for example a figure that is
not in the data), LoanGuard asks again, so a few assessments make two calls.

- **Measured:** what we send per call is 15,400 to 19,400 characters (median 18,600) for our test borrowers:
  about **5,000 to 6,500 tokens in**.
- **Assumption until the exam is run:** the answer, including the model's thinking, is about 800 to 2,500 tokens out.
- **Price:** cost = tokens in × price in + tokens out × price out.

| AI (analyst) | $ per million in / out | One assessment, typical | With one retry, worst |
|---|---|---|---|
| Gemini 3.5 Flash-Lite (what we use) | 0.30 / 2.50 | **about ₹0.5** | about ₹1.5 |
| Groq Llama 3.3 70B (our backup) | 0.59 / 0.79 | about ₹0.4 | about ₹1.1 |
| Claude Haiku 5.5 | 0.10 / 0.50 | about ₹0.1 | about ₹0.3 |
| Claude Sonnet 5.5 | 2 / 10 | about ₹2.5 | about ₹7 |

At $1 = ₹92, "typical" is 6,000 tokens in and 1,500 out.

**To get the real number:** run the exam (`supabase/dev/eval/README.md`). It counts the real tokens of 35 assessments and prints **₹ per borrower**. That is the figure to quote.

**On the live site,** every saved assessment keeps its token counts. To see this month's total, paste this into Supabase → SQL Editor and multiply by the prices above:

```sql
select count(*) as assessments,
       sum((result->'usage'->'analyst'->>'input_tokens')::int)  as tokens_in,
       sum((result->'usage'->'analyst'->>'output_tokens')::int) as tokens_out
from analysis_results
where created_at >= date_trunc('month', now());
```

Ways LoanGuard already keeps the AI bill down:
- an assessment is **saved and reused**: opening a borrower again costs nothing; only Reset, new data or "Run my own" pays again;
- every number is worked out **in code**, and the bank lines are labelled by **patterns**, so the AI reads a short summary, not thousands of rows;
- there is no "assess every borrower" button any more, so nobody starts hundreds of runs by accident;
- the retry has a fixed limit, so it cannot loop.

## 2. The rest of the bill

Example: one NBFC with **500 MSME loans**, each checked **once a month**.

| Cost | Per month | Notes |
|---|---|---|
| AI, 550 assessments (500 + 10% re-runs) | **about ₹275** (up to ₹825) | measured size × paid prices above |
| Supabase Pro (database and backend) | about ₹2,300 ($25) | shared by every NBFC on LoanGuard; the free plan pauses when idle, so not for real customers |
| Vercel Pro (website) | about ₹1,840 ($20 per member) | the free Hobby plan is for non-commercial use only |
| Domain name | about ₹85 | about ₹1,000 a year |
| Google sign-in | ₹0 | |
| **Data: Account Aggregator, credit bureau, GST** | **get quotes** | LoanGuard reads files the NBFC uploads today. Fetching them automatically costs a fee per pull, and it will likely be bigger than the AI bill. |
| **People: an analyst checks the flagged borrowers** | assumption: about ₹9,400 | if 25% are flagged and each takes 15 minutes, at ₹300 an hour (₹50,000 a month salary) |
| Running the exam | about ₹20 a run | 35 assessments |

What a venture studio will take from this:
- The **AI is the smallest line**. People's time and data fees are the big costs, and LoanGuard's job is to cut the people's time: an analyst looks closely at the flagged quarter instead of all 500.
- Cost per loan per month (AI + hosting share + data fees) is the floor for what to charge an NBFC per loan.
- Cost per **right** assessment matters, not per assessment: a cheaper AI that gets more wrong costs more in people's time. The exam gives both numbers.

## 3. Limits before it runs (the "blank cheque" rule)

- The Gemini **free tier** is a hard limit today: it refuses requests above its quota, so the bill cannot grow. Free-tier data may be used by Google to improve its products, so **real borrower data needs the paid tier**.
- On a paid tier, set a **monthly budget with an alert** in Google Cloud Billing (Billing → Budgets & alerts) at, for example, ₹2,000 for a pilot.
- Each AI call has a time limit and at most one retry, then the backup AI, then the labelled rule-based quick check: one assessment can never run forever.

## 4. Four numbers to watch (from the lecture)

| Number | Where to read it |
|---|---|
| **Right**: how many pass the exam | `node eval/run.mjs` |
| **Fast**: seconds per assessment | the exam report, and `duration_ms` in each saved assessment |
| **Cheap**: ₹ per assessment | the exam report, and the SQL query above |
| **Overruled**: how often a person disagreed | the Decisions page: decisions of "Dismiss" on borrowers LoanGuard flagged |

Sources: [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing) · [Groq pricing](https://groq.com/pricing) · [Claude pricing](https://platform.claude.com/docs/en/about-claude/pricing) · [Supabase pricing](https://supabase.com/pricing) · [Vercel pricing](https://vercel.com/pricing)
