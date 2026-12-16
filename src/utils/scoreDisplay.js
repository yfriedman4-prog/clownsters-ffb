// Presentation only. Keep numbers in the models, chart data and sort keys.
const points = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatScore(value) {
  return Number.isFinite(value) ? points.format(value === 0 ? 0 : value) : '—'
}

export function formatAdjustedPPG(row) {
  return row?.normalizationStatus === 'pending' ? 'Pending' : formatScore(row?.adjustedPPG)
}

export function formatPPGPlus(value) {
  return Number.isFinite(value) ? value.toFixed(1) : '—'
}

export function formatRawPPG({ pointsPerGame, games }) {
  return games > 0 ? formatScore(pointsPerGame) : '—'
}
