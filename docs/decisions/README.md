# Decisions

This section holds the architecture decision records (ADRs) and the project glossary.

- **Glossary:** [GLOSSARY.md](../../GLOSSARY.md), the project's vocabulary and the words to avoid.
- **ADRs:** kept in [docs/adr/](../adr/), numbered in order.

## Records so far
| # | Decision |
|---|---|
| [0001](../adr/0001-code-computes-verdict.md) | Code computes the verdict; the Analysis agent only explains it, and is called only for "watch" and "concern" |

## When to write an ADR
Write one only when all three are true: the decision is hard to reverse, a future reader would wonder why it was done that way, and there was a real trade-off between options.

## Adding one
Create `docs/adr/NNNN-short-title.md` with the next number, then add a row to the table above.
