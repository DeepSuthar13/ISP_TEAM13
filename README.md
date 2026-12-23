# LoanGuard

- Team

| Name | Roll No |
|---|---|
| Deep Suthar | AU2340232 |
| Arpit Gajera | AU2340051 |
| Vishrut Patel | AU2340216 |
| Priyanshu Rupala | AU2340207 |

- Idea so far
  - LoanGuard is an AI early-warning agent for small MSME loans (about ₹10 lakh to ₹3 crore) at banks and NBFCs. Lenders rarely watch these loans closely, so problems show up only after a payment is missed.
  - Every month, with the borrower's consent, the agent fetches GST returns and bank statements through the Account Aggregator network. It looks for warning signs such as missed GST filings, gaps between GST sales and bank credits, falling balances and bounced EMIs.
  - For each warning it writes a short alert memo for the credit analyst. The memo says what changed and the possible reasons, and links every figure to the exact GST return or bank entry behind it.
  - The AI only assesses (safe, suspicious, concerning, insufficient data) with no fixed thresholds; it never advises an action. The analyst decides what to do: close the alert, watch-list the borrower, call them or escalate. The agent never contacts a borrower or changes a limit.
  - Buyers: risk teams at public sector banks, SIDBI and NBFCs in RBI's Upper and Middle Layers. RBI's 2026 fraud rules require these lenders to run an early-warning system.

- Wireframe
  - Colour mockup of the 10 screens, from sign in to recording the analyst's decision: [docs/wireframe/README.md](docs/wireframe/README.md) (PDF: [docs/wireframe/Group13_Wireframe.pdf](docs/wireframe/Group13_Wireframe.pdf)).
  - Two AI agents: Transaction Reader (Claude Haiku, labels bank lines) and Analysis (Claude Sonnet, medium effort). The Analysis agent judges on its own with no thresholds (safe, suspicious, concerning, insufficient data), and a person makes every decision.

- Run it
  - Backend (Supabase: database + Edge Function) and set-up steps: [supabase/README.md](supabase/README.md). Website: [landing/README.md](landing/README.md). The console opens at `/app.html`.

- Cost and accuracy
  - What one assessment costs, and the whole monthly bill for an NBFC: [docs/costing.md](docs/costing.md).
  - The exam that measures how accurate LoanGuard is (35 test borrowers with known answers), and how its result reaches the website: [supabase/dev/eval/README.md](supabase/dev/eval/README.md).

- Contribution
  - All members set up their laptops and signed up for the GitHub Student Developer Pack.
  - Deep Suthar:
    - Created our team's GitHub repository and invited teammates as collaborators.
    - Explored lending workflows with Claude Code and shortlisted the ones a bank would pay for.
    - Wrote our idea cards in ideas.md.
    - Ran Claude Deep Research on our agent idea and Rerun Deep Research on revised URL.
  - Arpit Gajera:
    - Accepted the invitation and cloned the team repository.
    - Explored a second finance area and proposed further agent ideas.
    - Ran the competition check, opened every company's website to confirm it exists, and wrote our "Nobody yet does" sentences.
    - Checked the competitor details (Crisil, BCT Digital, Moody's, CRIF, Perfios, FinBox) used in the presentation.
  - Priyanshu Rupala:
    - Kept the repository and README up to date and synced the team's changes.
    - Ran Claude Deep Research on LoanGuard.
    - Opened every URL in the research, removed broken and unsupported sources, and had the research revised using only verified links.
    - Built the presentation on the AI agent and the four questions (pain, competitors, buyers, why now).
  - Vishrut Patel:
    - Joined the repository and filled in the Group Formation sheet.
    - Used NotebookLM to summarise and cross-check the research reports.
    - Traced the key figures (MSME stress, RBI fraud data, Account Aggregator data) to original RBI, SIDBI and Sahamati sources.
    - Reviewed the final presentation and its references for accuracy.
