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

# Session 4 (visual redesign)

- **Built:** an original LoanGuard logo and favicon; 3D banknote-style mascots and a gold rupee sign in the hero and sign-in scene; a 15-second animated "How it works" explainer (real-time 3D, with play, pause, replay, scene markers, subtitles and optional browser voice narration); scroll-drifting coins, a banknote-style portrait watermark and small motion touches. The whole site stays on the light theme.
- **Stuck on:** nothing blocking. The narration uses the browser's built-in voice, so how it sounds depends on the device. It could not be heard or tried on a real GPU here.
- **Decided:** only the look changed. No sign-in, upload, analysis or database behaviour was touched. The note artwork is original line art labelled as a sample, not copied from any real banknote.
- **Built (later in session 4):** a home-page question from the mascot with a "Let's go" rocket launch (countdown, flame, smoke, a burst of rupee coins) that lands again when you scroll back up; a large LoanGuard note with an original line drawing of Gandhi; drifting notes and a rupee coin that rolls down a rail as you scroll; headings that rise word by word, cards that fly or fan in, and a small buddy that walks while you scroll. Rupee signs are now drawn as shapes, so they look right on every computer. The "Sample data" badge is gone from the borrower list.
- **Changed (end of session 4):** the About page now opens on its own launch screen: "Ready for lift-off?", a rocket on a pad, and "Let's go" runs the countdown and lift-off, then "Namaste! Welcome to LoanGuard" and "लोनगार्ड में आपका स्वागत है" (with optional browser voice) before the page appears. Links to a section (such as About from the console) skip it, and there is a Skip button. The rocket was taken out of the hero.
- Report page: added a per-borrower **video explanation** (`landing/src/video/`). A "Watch why … is rated …" banner opens a narrated, subtitled player built from the stored assessment (no extra AI call): verdict intro, 12-month GST vs bank-credit chart, one card per warning sign with its evidence ids, credit-score gauge and balance bars, reassuring factors, data gaps, and a "LoanGuard assesses. You decide." close. Controls: play/pause, replay, jump to part, mute, full screen; Esc closes, Space pauses. Narration uses the browser's built-in voice (en-IN when available). Checked end to end with the mock analyst on desktop and phone sizes.
- Gandhi portrait: the LoanGuard notes (hero note, mascot bodies, drifting notes, the watermark seal) now use a real public-domain photograph of Mahatma Gandhi (Elliott & Fry, London, 1931, from Wikimedia Commons; credit in `landing/public/CREDITS.md`), lightly toned in each note's ink colour. The notes stay our own design marked "not legal tender"; we did not copy the real ₹500 note or the watermarked stock photo, because reproducing Indian currency can break RBI rules and the stock photo is copyrighted. The line drawing remains as the fallback while the photo loads.
- Final changes (session 4): Gandhi removed everywhere (the photo, the line drawing and its file); the notes, mascots and watermark seal now carry the LoanGuard shield-and-₹ emblem. The earlier Gandhi bullets above describe what was later taken out.
- Videos: all narration now goes through one helper (`landing/src/brand/voice.js`). Pause and close stop the voice straight away and stay stopped, even on browsers that ignore a cancel for a queued line; leaving or hiding the tab also stops it. Space on a focused button no longer pauses and resumes at once.
- Sign out: it cleared the session but the sign-in page never appeared (the page transition got stuck). It now reloads straight onto the sign-in page.
- Add a borrower: the "outstanding today" and EMI boxes are gone. EMI and total repayment (and the interest inside it) are worked out live from loan amount, rate and tenure; the server saves the same EMI and treats a new loan as fully outstanding.
- Shared team view, labelled: assessments stay shared within an NBFC (one portfolio, one team), but each one now records who ran it and when. The borrower list and the borrower page show "Assessed by you" or "Assessed by Arpit · 21 Dec, 7:05 pm"; a teammate can press "Run my own" to run a fresh assessment, which replaces the team's current one and carries their name. Assessments saved before this change say "Assessed earlier by your team".
- Company access (KYB): every new company's request is saved as "pending" and shown only in the LoanGuard administrator's account (the emails in `PLATFORM_ADMINS`). That account sees only company requests, never borrower data, and can **Give access** (after ticking every check) or **Deny** (with a reason). Until access is given, the company's admin email gets "Your request is not approved yet"; a denied company is told so, with the reason. Giving access makes that email the company's admin.
- Sign-in safety: classroom login (`DEMO_LOGIN=on`) now works only for the Demo NBFC team, because it has no password. The administrator and approved companies must use Google sign-in. `DEMO_LOGIN=all` lets everyone type an email, for testing on your own computer only. The administrator's email is set in `.env` / Supabase secrets, not in the code, because the repository is public.
