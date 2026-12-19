# Session 1

- **Built:** team repository, README, ideas
- **Stuck on:** choosing one idea from our shortlist of lending workflows, and checking which companies in India already offer something similar
- **Decided:** our project is LoanGuard, an AI early-warning agent for small MSME loans

# Session 2

- **Built:** colour wireframe of 10 screens (PDF), summarised in `docs/wireframe/README.md`; added `GLOSSARY.md`
- **Decided:** fixed rules set the verdict, two AI agents (Transaction Reader, Analysis) explain, and a person always decides

# Session 3

- **Built:** neural-tree landing page and a working console website (all wireframe screens); the agent in `agent/` (Haiku reader, Sonnet-medium analyst, server, tests, scoring against the answer sheet)
- **Stuck on:** the live Claude API could not be tested here (no key), so it is tested against a fake server only
- **Decided:** the AI judges with no thresholds and gives one of four verdicts (safe, suspicious, concerning, insufficient data); it never advises an action and a person decides (see `docs/adr/0001-ai-judges-without-thresholds.md`)
