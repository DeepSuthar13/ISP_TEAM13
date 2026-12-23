// What the AI providers charge, in US dollars per million tokens (paid tier, standard rate).
// Prices change: check the source links again before you quote a cost to anyone, and update the date.
// Free tiers (Gemini's, Groq's) cost nothing but have low rate limits, and Google may use free-tier
// data to improve its products: real borrower data needs a paid tier.
export const CHECKED = '23 December 2026'
export const USD_TO_INR = Number(process.env.USD_INR) || 92 // the rate the course slides used; set USD_INR to change it

export const PRICES = {
  // https://ai.google.dev/gemini-api/docs/pricing
  'gemini-3.5-flash-lite': { in: 0.30, out: 2.50 },
  // https://groq.com/pricing
  'llama-3.3-70b-versatile': { in: 0.59, out: 0.79 },
  // https://platform.claude.com/docs/en/about-claude/pricing
  'claude-haiku-5-5': { in: 0.10, out: 0.50 },
  'claude-sonnet-5-5': { in: 2.00, out: 10.00 },
  'claude-opus-5-5': { in: 4.00, out: 20.00 },
  // offline stand-ins: no AI, no cost
  'mock-heuristic': { in: 0, out: 0 },
  'built-in patterns (no AI call)': { in: 0, out: 0 },
}

// Rupees for one run's tokens. Unknown models give null, so a missing price is never shown as free.
export function rupees(model, input, output) {
  const p = PRICES[model]
  if (!p) return null
  return ((input * p.in + output * p.out) / 1e6) * USD_TO_INR
}
