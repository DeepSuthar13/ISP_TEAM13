# 1. The AI judges without thresholds; a person decides

Status: accepted (Session 3). Replaces the Session 2 decision "fixed rules set the verdict".

## Context
The wireframe had fixed code rules produce the verdict, with AI only explaining it. The team wants the analysis agent to use its own judgment.

## Decision
- Code only computes facts. No thresholds, no rule check.
- The Analysis agent (Claude Sonnet, medium effort) returns one of `safe`, `suspicious`, `concerning`, `insufficient data`, with reasons and evidence IDs.
- It only assesses. It gives no advice to call, confront or change a loan. The wireframe's "questions to ask the owner" and rule check were dropped.
- The Transaction Reader (Claude Haiku) labels each bank line.
- A person makes every decision on the Decide screen.

## Consequences
- Safety checks (figures must exist in the data, evidence IDs must exist, banned advice and "fraud") replace rule-based control. Failing twice shows "AI failed", never a guess.
- The verdict can vary between runs; results are cached and the raw evidence is always shown.
- RBI deadline and SMA classification are out of scope for the AI.
