# The exam: how accurate is LoanGuard?

To say "LoanGuard is X% accurate" honestly, you need borrowers whose right answer was decided **before** the AI saw them, and you need enough of them. Our mock data has only 5 borrowers, so one mistake moves the score by 20%. The exam therefore has **35 test borrowers**:

- the **5 mock borrowers**, with the expected rating from `sample-data/answer_key.json`;
- **30 copies** of them with known problems planted in their files: EMIs returned unpaid, GST returns filed late or not at all, sales that never reach the bank, a draining balance, a falling credit score, a burst of loan enquiries, GSTR-3B below GSTR-1, shrinking sales, or whole files missing. A few are healthy businesses with small, harmless oddities, to check that LoanGuard does not cry wolf.

Each case in `cases.mjs` has the expected rating and one line saying why. These are **our team's judgement**: read them, and change any you disagree with **before** you run the exam, never after you see the AI's answer.

| Expected rating | Cases |
|---|---|
| safe | 9 |
| suspicious | 12 |
| concerning | 10 |
| insufficient data | 4 |

## Run it (Windows PowerShell)

The exam uses the AI set up in `supabase/dev/.env` (the same `LLM_PROVIDER` and key as the website).

```powershell
cd C:\Users\priya\ISP_TEAM13\supabase\dev
node eval/run.mjs
```

It takes about 5 minutes (it waits 4 seconds between borrowers so a free tier does not refuse). With Gemini 3.5 Flash-Lite at paid prices it costs about ₹20 for all 35. On the free tier it costs nothing.

Other ways to run it:

| Command | What it does |
|---|---|
| `node eval/run.mjs --rules` | The built-in rule-based quick check, no AI, free. Our baseline: 27 of 35 (77%). |
| `node eval/run.mjs --only E11,E31` | Just these cases, to try it out. The website is not updated. |
| `node eval/run.mjs --pause 10` | Waits 10 seconds between borrowers, if the AI says "too many requests". |

## What you get

The screen and `eval/results/<date>-<model>.md` show:

| Number | What it means |
|---|---|
| **Right verdict** | The exact rating matched the one we expected. This is the headline number. |
| **Problems caught** | Of the borrowers that really have a problem, how many were rated suspicious or concerning. For an early-warning tool this matters most. |
| **False alarms** | Healthy borrowers that were flagged. Too many and analysts stop trusting it. |
| **Serious cases missed** | Concerning borrowers called safe. This should be 0. |
| **Problems named** | Whether the reasons actually mention the planted problem, not only the right rating. |
| **Seconds, tokens and ₹ per borrower** | Measured from this run, priced with `prices.mjs`. |

## The line on the website

After a **full** run with a **real** AI (not `--rules`, not `--only`, not the mock), the exam writes `landing/src/data/accuracy.json`. The home page then shows, under the four ratings:

> **86%** Tested on 35 borrowers whose right rating we fixed in advance. LoanGuard gave the expected rating for 30 of 35, and rated 21 of 22 borrowers with a real problem as suspicious or concerning.
> *Gemini · gemini-3.5-flash-lite · 23 Dec 2026 · test borrowers made from our mock data, not real loans · about ₹0.5 per assessment*

(Those figures are only an example. Until you run the exam, the line is hidden.)

Then commit, push and let Vercel redeploy:

```powershell
cd C:\Users\priya\ISP_TEAM13
git add landing/src/data/accuracy.json supabase/dev/eval/results
git commit -m "Exam results"
git push origin claude/serene-carson-25jbbf
```

## Be honest about what the number means

- The AI does not answer exactly the same way every time. Run the exam **twice**; if the two scores differ, keep the lower one on the website.
- The test borrowers are made from **our mock data**, not real loans, and the expected ratings are **our judgement**. Say so when you show the number (the website line already does).
- It measures how well LoanGuard **rates the warning signs in the data**. It does not measure whether a borrower will really default. That would need real loan histories.
- When the AI gets one wrong, read its reasons in the report. Sometimes the AI is right and our expected rating was wrong: then fix the case, write down why, and run the exam again. Do not change a case only to raise the score.
- Every mistake you fix is a new case for the exam (a regression test), so the exam grows over time.
