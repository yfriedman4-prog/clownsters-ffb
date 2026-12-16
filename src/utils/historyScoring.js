import { buildManagerCareerScoring } from './scoringAnalytics.js'

// Filter after normalization so a range never changes a season's league average.
export function scoringByManager(scoring, start, end) {
  let rows = scoring.careers
  if (start != null && end != null) {
    rows = start === end
      ? scoring.managerSeasons.filter(row => row.season === start)
      : buildManagerCareerScoring(scoring.games.filter(row => row.season >= start && row.season <= end))
  }
  return new Map(rows.map(row => [row.managerId, row]))
}

export function compareScores(a, b, direction) {
  if (!Number.isFinite(a)) return Number.isFinite(b) ? 1 : 0
  if (!Number.isFinite(b)) return -1
  return direction === 'asc' ? a - b : b - a
}

export function nextSort(current, key) {
  return { key, direction: current.key === key && current.direction === 'desc' ? 'asc' : 'desc' }
}
