export const LAKH = 100000
export const PERIOD = { from: '2025-12', to: '2026-11', check: '2026-12', data_arrived: '2026-12-01' }
export const MONTHS = ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11']

// GST return periods look like "122025" (MMYYYY); the rest of the code uses "2025-12".
export const periodToMonth = (p) => `${String(p).slice(2)}-${String(p).slice(0, 2)}`
export const monthLabel = (m) => new Date(m + '-15').toLocaleString('en-IN', { month: 'short', year: 'numeric' })
