// Presentation only. Keep numbers in the models, chart data and sort keys.
const points = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatScore(value) {
  return Number.isFinite(value) ? points.format(value === 0 ? 0 : value) : '—'
}

export function formatPPGPlus(value) {
  return Number.isFinite(value) ? value.toFixed(1) : '—'
}

// Legacy summaries expose one-decimal PPG for ranking. Use their original
// totals for display without changing that ranking or its tie groups.
export function formatRawPPG({ pointsFor, games }) {
  return Number.isFinite(pointsFor) && Number.isFinite(games) && games > 0
    ? formatScore(pointsFor / games)
    : '—'
}
